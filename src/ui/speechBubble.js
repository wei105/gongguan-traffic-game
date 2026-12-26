import * as THREE from 'three';

/**
 * Taiwanese Crash Argument Dialogue Pools
 */
const MINOR_LINES = [
  '會不會開車啊！',
  '有沒有在看路？',
  '你怎麼切出來的！',
  '駕照雞腿換的喔？',
  '沒看到我打方向燈喔？',
  '剛牽的新車欸！',
  '趕時間逆？',
  '眼睛長在哪裡啦！'
];

const SEVERE_EXTRA_LINES = [
  '叫警察來啦！',
  '三寶不要出門害人好不好！',
  '哇靠整台報銷了！',
  '行車紀錄器都拍下來了！',
  '這樣也能撞是怎樣！'
];

/**
 * Draw a crisp high-res white comic speech bubble with black border & bottom tail
 */
function createSpeechBubbleTexture(text, isSevere) {
  const w = 512;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.clearRect(0, 0, w, h);

  const bx = 18;
  const by = 14;
  const bw = w - 36;
  const bh = 128;
  const r = 28;

  // Soft drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  // Rounded speech rectangle + bottom pointer tail
  ctx.beginPath();
  ctx.moveTo(bx + r, by);
  ctx.lineTo(bx + bw - r, by);
  ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
  ctx.lineTo(bx + bw, by + bh - r);
  ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
  ctx.lineTo(w / 2 + 20, by + bh);
  ctx.lineTo(w / 2, by + bh + 34);
  ctx.lineTo(w / 2 - 20, by + bh);
  ctx.lineTo(bx + r, by + bh);
  ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
  ctx.lineTo(bx, by + r);
  ctx.quadraticCurveTo(bx, by, bx + r, by);
  ctx.closePath();

  ctx.fillStyle = isSevere ? '#fffbeb' : '#ffffff';
  ctx.fill();
  ctx.restore();

  // Crisp comic outline
  ctx.strokeStyle = isSevere ? '#b91c1c' : '#0f172a';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Bold Traditional Chinese text (auto-fit font size so long lines stay crisp)
  ctx.fillStyle = isSevere ? '#991b1b' : '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = text.length > 10 ? 34 : text.length > 8 ? 38 : 42;
  ctx.font = `900 ${fontSize}px "Microsoft JhengHei", "PingFang TC", sans-serif`;
  ctx.fillText(text, w / 2, by + bh / 2 + 2, bw - 34);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3D World-Space Comic Speech Bubble Manager (THREE.Sprite)
 * - Always faces camera, never occluded by vehicles (depthTest: false, renderOrder: 999)
 * - Elastic pop-in scale, staggered 0.45s dual-driver quarrel rhythm, 4s hold + smooth fade & GPU disposal
 */
export function createSpeechBubbleSystem(scene, camera) {
  const activeBubbles = [];
  const pendingQueue = [];
  let lastPickedText = '';

  function pickNonRepeatingLines(isSevere, count = 2) {
    const pool = isSevere ? [...SEVERE_EXTRA_LINES, ...MINOR_LINES] : [...MINOR_LINES];
    // Shuffle Fisher-Yates
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    // Avoid immediately repeating the last used opening line
    if (pool[0] === lastPickedText && pool.length > 1) {
      [pool[0], pool[1]] = [pool[1], pool[0]];
    }
    lastPickedText = pool[0];
    return pool.slice(0, count);
  }

  function spawnBubbleNow(targetVehicle, text, isSevere) {
    if (!targetVehicle || !targetVehicle.mesh) return;

    const tex = createSpeechBubbleTexture(text, isSevere);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1,
      depthTest: false,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 999;

    const heightOffset = Math.min(3.0, Math.max(2.25, targetVehicle.dims.h + 1.05));
    const pos = targetVehicle.mesh.position;
    sprite.position.set(pos.x, pos.y + heightOffset, pos.z);
    sprite.scale.set(0.01, 0.01, 1);

    scene.add(sprite);
    activeBubbles.push({
      sprite,
      tex,
      mat,
      vehicle: targetVehicle,
      heightOffset,
      fallbackX: pos.x,
      fallbackY: pos.y + heightOffset,
      fallbackZ: pos.z,
      age: 0,
      holdDuration: 4.0,
      fadeDuration: 0.45
    });
  }

  /**
   * Trigger a staggered two-driver quarrel above vehicles A and B (B delayed by 0.45s)
   */
  function triggerCrashQuarrel(vehicleA, vehicleB, isSevere) {
    const [lineA, lineB] = pickNonRepeatingLines(isSevere, 2);
    spawnBubbleNow(vehicleA, lineA, isSevere);
    if (vehicleB && vehicleB !== vehicleA) {
      pendingQueue.push({
        delay: 0.45,
        vehicle: vehicleB,
        text: lineB,
        isSevere
      });
    }
  }

  function update(dt) {
    // 1. Process delayed second-driver responses (0.45s stagger)
    for (let i = pendingQueue.length - 1; i >= 0; i--) {
      const item = pendingQueue[i];
      item.delay -= dt;
      if (item.delay <= 0) {
        pendingQueue.splice(i, 1);
        spawnBubbleNow(item.vehicle, item.text, item.isSevere);
      }
    }

    // 2. Animate active speech bubbles & clean up expired GPU resources
    for (let i = activeBubbles.length - 1; i >= 0; i--) {
      const b = activeBubbles[i];
      b.age += dt;

      const totalLife = b.holdDuration + b.fadeDuration;
      if (b.age >= totalLife) {
        scene.remove(b.sprite);
        b.tex.dispose();
        b.mat.dispose();
        activeBubbles.splice(i, 1);
        continue;
      }

      // Follow vehicle position while still in scene
      if (b.vehicle && b.vehicle.mesh && b.vehicle.mesh.parent) {
        const vp = b.vehicle.mesh.position;
        b.fallbackX = vp.x;
        b.fallbackY = Math.min(4.2, vp.y + b.heightOffset);
        b.fallbackZ = vp.z;
      }
      b.sprite.position.set(b.fallbackX, b.fallbackY + Math.min(0.25, b.age * 0.08), b.fallbackZ);

      // Elastic pop-in scale (overshoot bounce in first 0.28s)
      let pop = 1.0;
      if (b.age < 0.28) {
        const t = b.age / 0.28;
        // Back-out spring curve
        const c1 = 2.1;
        const c3 = c1 + 1;
        pop = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        pop = Math.max(0.05, pop);
      }

      // Distance-clamped readable scaling (neither too tiny far away nor screen-blocking up close)
      const dist = camera.position.distanceTo(b.sprite.position);
      const distScale = THREE.MathUtils.clamp(0.62 + dist * 0.022, 0.72, 1.48);
      const baseW = 3.6 * distScale * pop;
      const baseH = 1.35 * distScale * pop;
      b.sprite.scale.set(baseW, baseH, 1);

      // Smooth fade-out during final 0.45s
      if (b.age > b.holdDuration) {
        const fadeT = (b.age - b.holdDuration) / b.fadeDuration;
        b.mat.opacity = Math.max(0, 1 - fadeT);
      } else {
        b.mat.opacity = 1;
      }
    }
  }

  function reset() {
    pendingQueue.length = 0;
    for (const b of activeBubbles) {
      scene.remove(b.sprite);
      b.tex.dispose();
      b.mat.dispose();
    }
    activeBubbles.length = 0;
  }

  return {
    triggerCrashQuarrel,
    update,
    reset
  };
}
