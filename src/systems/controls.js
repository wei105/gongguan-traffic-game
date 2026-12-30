import * as THREE from 'three';
import { PLAY_BOUNDS } from '../scene/mapBuilder.js';

const EYE_HEIGHT = 1.72;
const MOVE_SPEED = 8.0;
const PLAYER_RADIUS = 0.45; // 0.45m circular collision radius for smooth wall sliding
const MAX_PITCH = THREE.MathUtils.degToRad(75);

function shortestAngleDiff(from, to) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Exact 2D Circle vs AABB overlap check
 */
function circleOverlapsAABB(cx, cz, r, box) {
  const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
  const dx = cx - closestX;
  const dz = cz - closestZ;
  return dx * dx + dz * dz < r * r;
}

/**
 * Check if player circle at (cx, cz) overlaps any static collider or settled wreck
 */
function hitsObstacle(cx, cz, r, colliders, wrecks) {
  if (colliders) {
    for (let i = 0; i < colliders.length; i++) {
      if (circleOverlapsAABB(cx, cz, r, colliders[i])) return true;
    }
  }
  if (wrecks) {
    for (let i = 0; i < wrecks.length; i++) {
      const w = wrecks[i];
      const dx = cx - w.mesh.position.x;
      const dz = cz - w.mesh.position.z;
      const minR = w.dims.w * 0.58 + r;
      if (dx * dx + dz * dz < minR * minR) return true;
    }
  }
  return false;
}

/**
 * First-Person Controls System
 * - Simultaneous Multi-Touch: Left virtual joystick (joyPointerId) + Right screen drag look (lookPointerId)
 * - Desktop Parallel Support: WASD movement + Mouse drag or Double-click Pointer Lock + Left/Right click (Q/E) commands + F Align
 * - 0.25s Smooth View Alignment (對齊方向) to current or last movement direction
 * - Independent X/Z Axis Wall-Sliding Collision (never clips through walls/poles and never gets stuck)
 */
export function createControlsSystem({
  camera,
  canvas,
  joystickZone,
  joystickKnob,
  btnStop,
  btnGo,
  btnAlign,
  onCommand,
  onFirstGesture
}) {
  const playerPos = new THREE.Vector3(-12.2, EYE_HEIGHT, 12.8);
  let yaw = -0.62;
  let pitch = -0.06;

  const moveDir = { x: 0, z: 0 };
  let isMoving = false;
  let lastMoveYaw = yaw;

  let aligning = false;
  let alignElapsed = 0;
  const ALIGN_DURATION = 0.25;
  let alignStartYaw = 0;
  let alignTargetYaw = 0;
  let alignStartPitch = 0;

  const keys = new Set();

  let joyPointerId = null;
  const joyVec = { x: 0, y: 0 };

  let lookPointerId = null;
  let lookPointerType = '';
  let lastLookX = 0;
  let lastLookY = 0;
  let dragAccum = 0;

  let enabled = false;

  camera.rotation.order = 'YXZ';

  function syncCameraTransform() {
    camera.position.copy(playerPos);
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    camera.rotation.z = 0;
  }

  function triggerAlignDirection() {
    if (!enabled) return;
    if (onFirstGesture) onFirstGesture();
    alignStartYaw = yaw;
    alignTargetYaw = lastMoveYaw;
    alignStartPitch = pitch;
    alignElapsed = 0;
    aligning = true;
  }

  // --- 1. Virtual Joystick Multi-Touch Events ---
  function updateJoystickFromEvent(e) {
    const rect = joystickZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(28, rect.width * 0.36);

    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);

    const kx = dist > 0.5 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0.5 ? Math.sin(angle) * clamped : 0;

    joyVec.x = kx / maxR;
    joyVec.y = ky / maxR;
    joystickKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
  }

  function resetJoystick() {
    joyPointerId = null;
    joyVec.x = 0;
    joyVec.y = 0;
    joystickKnob.style.transform = 'translate(0px, 0px)';
  }

  joystickZone.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    e.preventDefault();
    e.stopPropagation();
    if (onFirstGesture) onFirstGesture();
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    try {
      joystickZone.setPointerCapture(e.pointerId);
    } catch (_err) {}
    updateJoystickFromEvent(e);
  });

  joystickZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromEvent(e);
  });

  const endJoy = (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    e.stopPropagation();
    resetJoystick();
  };
  joystickZone.addEventListener('pointerup', endJoy);
  joystickZone.addEventListener('pointercancel', endJoy);

  // Prevent iPadOS Safari double-tap-to-zoom on joystick & action buttons via passive:false touchend
  const preventTouchZoom = (el) => {
    el.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
  };
  preventTouchZoom(joystickZone);
  preventTouchZoom(canvas);

  // --- 2. Action Buttons ---
  const bindActionBtn = (btn, handler) => {
    preventTouchZoom(btn);
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!enabled) return;
      if (onFirstGesture) onFirstGesture();
      handler();
    });
  };

  bindActionBtn(btnStop, () => onCommand('STOP'));
  bindActionBtn(btnGo, () => onCommand('GO'));
  bindActionBtn(btnAlign, () => triggerAlignDirection());

  // --- 3. Screen Blank Area Camera Look ---
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Desktop-only double-click Pointer Lock (skip on touch/iPad devices to avoid zoom conflicts)
  canvas.addEventListener('dblclick', (e) => {
    e.preventDefault();
    if (!enabled) return;
    const isFineMouse = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    if (isFineMouse && canvas.requestPointerLock && document.pointerLockElement !== canvas) {
      try {
        canvas.requestPointerLock();
      } catch (_err) {}
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    if (onFirstGesture) onFirstGesture();

    if (document.pointerLockElement === canvas && e.pointerType === 'mouse') {
      if (e.button === 0) onCommand('STOP');
      else if (e.button === 2) onCommand('GO');
      return;
    }

    if (e.pointerType === 'mouse' && e.button === 2) {
      e.preventDefault();
      onCommand('GO');
      return;
    }

    if (lookPointerId === null && e.pointerId !== joyPointerId) {
      lookPointerId = e.pointerId;
      lookPointerType = e.pointerType || 'mouse';
      lastLookX = e.clientX;
      lastLookY = e.clientY;
      dragAccum = 0;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_err) {}
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!enabled) return;

    if (document.pointerLockElement === canvas && e.pointerType === 'mouse') {
      aligning = false;
      yaw -= e.movementX * 0.0024;
      pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -MAX_PITCH, MAX_PITCH);
      return;
    }

    if (e.pointerId !== lookPointerId) return;
    const dx = e.clientX - lastLookX;
    const dy = e.clientY - lastLookY;
    lastLookX = e.clientX;
    lastLookY = e.clientY;
    dragAccum += Math.hypot(dx, dy);

    const sens = lookPointerType === 'touch' ? 0.0046 : 0.0034;
    if (lookPointerType !== 'mouse' || dragAccum > 4) {
      aligning = false;
      yaw -= dx * sens;
      pitch = THREE.MathUtils.clamp(pitch - dy * sens, -MAX_PITCH, MAX_PITCH);
    }
  });

  const endLook = (e) => {
    if (e.pointerId !== lookPointerId) return;
    if (enabled && lookPointerType === 'mouse' && e.type === 'pointerup' && e.button === 0 && dragAccum <= 5) {
      onCommand('STOP');
    }
    lookPointerId = null;
  };
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);

  // --- 4. Keyboard Controls ---
  window.addEventListener('keydown', (e) => {
    if (!enabled) return;
    if (onFirstGesture) onFirstGesture();
    const code = e.code;
    keys.add(code);

    if (code === 'KeyQ' && !e.repeat) {
      onCommand('STOP');
    } else if (code === 'KeyE' && !e.repeat) {
      onCommand('GO');
    } else if (code === 'KeyF' && !e.repeat) {
      triggerAlignDirection();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    resetJoystick();
    lookPointerId = null;
  });

  function reset() {
    playerPos.set(-12.2, EYE_HEIGHT, 12.8);
    yaw = -0.62;
    pitch = -0.06;
    lastMoveYaw = yaw;
    aligning = false;
    moveDir.x = 0;
    moveDir.z = 0;
    isMoving = false;
    keys.clear();
    resetJoystick();
    lookPointerId = null;
    syncCameraTransform();
  }

  function setEnabled(flag) {
    enabled = flag;
    if (!flag) {
      keys.clear();
      resetJoystick();
      lookPointerId = null;
      if (document.pointerLockElement === canvas && document.exitPointerLock) {
        try {
          document.exitPointerLock();
        } catch (_e) {}
      }
    }
  }

  /**
   * Safety depenetration in case a flying crash wreck settles overlapping the player
   */
  function depenetrateIfNeeded(colliders, wrecks) {
    if (wrecks) {
      for (const w of wrecks) {
        const dx = playerPos.x - w.mesh.position.x;
        const dz = playerPos.z - w.mesh.position.z;
        const minR = w.dims.w * 0.58 + PLAYER_RADIUS;
        const dSq = dx * dx + dz * dz;
        if (dSq < minR * minR) {
          const d = Math.sqrt(dSq) || 0.01;
          const pushX = w.mesh.position.x + (dx / d) * (minR + 0.04);
          const pushZ = w.mesh.position.z + (dz / d) * (minR + 0.04);
          if (!hitsObstacle(pushX, pushZ, PLAYER_RADIUS, colliders, null)) {
            playerPos.x = THREE.MathUtils.clamp(pushX, -PLAY_BOUNDS, PLAY_BOUNDS);
            playerPos.z = THREE.MathUtils.clamp(pushZ, -PLAY_BOUNDS, PLAY_BOUNDS);
          }
        }
      }
    }
  }

  /**
   * Frame Update: Independent X & Z axis collision for smooth wall sliding + 0.25s Align Lerp
   */
  function update(dt, colliders, wrecks) {
    if (aligning) {
      alignElapsed += dt;
      const t = Math.min(1, alignElapsed / ALIGN_DURATION);
      const ease = 1 - Math.pow(1 - t, 3);
      const diff = shortestAngleDiff(alignStartYaw, alignTargetYaw);
      yaw = alignStartYaw + diff * ease;
      pitch = THREE.MathUtils.lerp(alignStartPitch, -0.05, ease);
      if (t >= 1) aligning = false;
    }

    depenetrateIfNeeded(colliders, wrecks);

    let inX = joyVec.x;
    let inForward = -joyVec.y;

    if (keys.has('KeyW') || keys.has('ArrowUp')) inForward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) inForward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) inX += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) inX -= 1;

    const mag = Math.hypot(inX, inForward);
    if (mag > 0.04) {
      const scale = Math.min(1, mag) / mag;
      const lx = inX * scale;
      const lf = inForward * scale;

      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      const wx = fwdX * lf + rightX * lx;
      const wz = fwdZ * lf + rightZ * lx;
      const wLen = Math.hypot(wx, wz) || 1;

      moveDir.x = wx / wLen;
      moveDir.z = wz / wLen;
      isMoving = true;

      if (!aligning) {
        lastMoveYaw = Math.atan2(-moveDir.x, -moveDir.z);
      }

      const stepScale = Math.min(1, mag);
      const stepX = wx * MOVE_SPEED * stepScale * dt;
      const stepZ = wz * MOVE_SPEED * stepScale * dt;

      // Independent X-axis check first (slides cleanly along Z walls!)
      const candX = THREE.MathUtils.clamp(playerPos.x + stepX, -PLAY_BOUNDS, PLAY_BOUNDS);
      let resolvedX = playerPos.x;
      if (!hitsObstacle(candX, playerPos.z, PLAYER_RADIUS, colliders, wrecks)) {
        resolvedX = candX;
      }

      // Independent Z-axis check next (slides cleanly along X walls!)
      const candZ = THREE.MathUtils.clamp(playerPos.z + stepZ, -PLAY_BOUNDS, PLAY_BOUNDS);
      let resolvedZ = playerPos.z;
      if (!hitsObstacle(resolvedX, candZ, PLAYER_RADIUS, colliders, wrecks)) {
        resolvedZ = candZ;
      }

      playerPos.x = resolvedX;
      playerPos.z = resolvedZ;
    } else {
      isMoving = false;
      moveDir.x = 0;
      moveDir.z = 0;
    }

    syncCameraTransform();
  }

  return {
    playerPos,
    getYaw: () => yaw,
    getPitch: () => pitch,
    getMoveState: () => ({ isMoving, dirX: moveDir.x, dirZ: moveDir.z }),
    triggerAlignDirection,
    setEnabled,
    reset,
    update
  };
}
