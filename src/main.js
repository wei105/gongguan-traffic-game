import * as THREE from 'three';
import { createGongguanMap } from './scene/mapBuilder.js';
import { createFirstPersonBaton } from './entities/vehicleFactory.js';
import { createAudioSystem } from './systems/audio.js';
import { createCrashPhysicsSystem } from './systems/crashPhysics.js';
import { createTrafficAISystem, SHIFT_CONFIGS } from './systems/trafficAI.js';
import { createControlsSystem } from './systems/controls.js';
import { createMinimap } from './ui/minimap.js';
import { createSpeechBubbleSystem } from './ui/speechBubble.js';

const MAX_STUCK_VEHICLES = 7;       // Gridlock Game Over threshold: >= 7 stuck vehicles
const STUCK_CONFIRM_DURATION = 1.5; // Must persist >= 1.5s to confirm Game Over
const BEST_TIME_STORAGE_KEY = 'gongguan_traffic_best_survival_v1';

// DOM Elements
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const startScreen = document.getElementById('start-screen');
const exitConfirmModal = document.getElementById('exit-confirm-modal');
const resultScreen = document.getElementById('result-screen');

const topBar = document.getElementById('top-bar');
const shiftBadge = document.getElementById('shift-badge');
const timerText = document.getElementById('timer-text');
const bestText = document.getElementById('best-text');
const scoreText = document.getElementById('score-text');
const stuckWrap = document.getElementById('stuck-wrap');
const stuckText = document.getElementById('stuck-text');
const stuckFill = document.getElementById('stuck-fill');
const menuBestTime = document.getElementById('menu-best-time');
const btnExit = document.getElementById('btn-exit');
const btnCancelExit = document.getElementById('btn-cancel-exit');
const btnConfirmExit = document.getElementById('btn-confirm-exit');

const crosshairEl = document.getElementById('crosshair');
const targetLabelEl = document.getElementById('target-label');
const minimapCanvas = document.getElementById('minimap-canvas');

const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
const btnStop = document.getElementById('btn-stop');
const btnGo = document.getElementById('btn-go');
const btnAlign = document.getElementById('btn-align');

const resultTitle = document.getElementById('result-title');
const newRecordBadge = document.getElementById('new-record-badge');
const resultReason = document.getElementById('result-reason');
const resTime = document.getElementById('res-time');
const resBest = document.getElementById('res-best');
const resCleared = document.getElementById('res-cleared');
const resCrashes = document.getElementById('res-crashes');
const btnRetry = document.getElementById('btn-retry');
const btnMenu = document.getElementById('btn-menu');

// 1. Initialize Three.js Renderer, Scene & Camera (Zero Black Bars)
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 220);
scene.add(camera);

let currentHFovRad = THREE.MathUtils.degToRad(90);

function updateViewportSize() {
  const width = Math.max(1, Math.round(window.visualViewport?.width || window.innerWidth));
  const height = Math.max(1, Math.round(window.visualViewport?.height || window.innerHeight));
  const aspect = width / height;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);

  // Dynamically boost vertical FOV on portrait mobile screens so horizontal field of view stays wide!
  const vFov = aspect < 1.15 ? THREE.MathUtils.clamp(65 + (1.15 - aspect) * 35, 65, 90) : 65;
  camera.fov = vFov;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();

  const vFovRad = THREE.MathUtils.degToRad(vFov);
  currentHFovRad = 2 * Math.atan(Math.tan(vFovRad * 0.5) * aspect);
  if (typeof batonRef !== 'undefined' && batonRef) {
    batonRef.setViewportAspect(aspect);
  }
}

let batonRef = null;

updateViewportSize();
window.addEventListener('resize', updateViewportSize);
window.addEventListener('orientationchange', () => setTimeout(updateViewportSize, 60));
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateViewportSize);
}

// Global iPadOS / iOS Safari Anti-Zoom Protection
// Blocks Safari proprietary gesture pinch-zoom and rapid double-tap-to-zoom on buttons/HUD
['gesturestart', 'gesturechange', 'gestureend'].forEach((evtName) => {
  document.addEventListener(
    evtName,
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );
});

document.addEventListener(
  'dblclick',
  (e) => {
    e.preventDefault();
  },
  { passive: false }
);

let lastTouchEndAt = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = performance.now();
    const isRapidDoubleTap = now - lastTouchEndAt <= 350;
    lastTouchEndAt = now;
    // Block rapid double-tap zoom everywhere (in-game HUD buttons fire via pointerdown so click isn't needed)
    if (isRapidDoubleTap && !e.target.closest('#start-screen button, #exit-confirm-modal button, #result-screen button')) {
      e.preventDefault();
    }
  },
  { passive: false }
);

// 2. Build Core Game Subsystems
const mapSystem = createGongguanMap(scene, renderer);
const baton = createFirstPersonBaton(camera);
batonRef = baton;
updateViewportSize();
const audio = createAudioSystem(camera);
const speechBubbles = createSpeechBubbleSystem(scene, camera);
const crashSystem = createCrashPhysicsSystem(scene, audio, speechBubbles);
const trafficAI = createTrafficAISystem(scene, mapSystem, crashSystem, audio);
const minimap = createMinimap(minimapCanvas);

// Auto-probe public/audio/ for custom horn audio files silently
audio.probePublicCustomHorns();

// 3. Game State, Best Survival Records & Crosshair Raycast Targeting
let gameState = 'MENU'; // 'MENU' | 'PLAYING' | 'PAUSED' | 'RESULT'
let activeShiftId = 'morning';
let survivalTime = 0;
let stuckOverLimitTimer = 0;
let elapsedTotal = 0;

function loadBestRecords() {
  const fallback = { overall: 0, safe: 0, morning: 0, lunch: 0, evening: 0 };
  try {
    const raw = localStorage.getItem(BEST_TIME_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      overall: Number(parsed.overall) || 0,
      safe: Number(parsed.safe) || 0,
      morning: Number(parsed.morning) || 0,
      lunch: Number(parsed.lunch) || 0,
      evening: Number(parsed.evening) || 0
    };
  } catch (_e) {
    return fallback;
  }
}

function saveBestRecords(records) {
  try {
    localStorage.setItem(BEST_TIME_STORAGE_KEY, JSON.stringify(records));
  } catch (_e) {}
}

const bestRecords = loadBestRecords();
let runStartBest = 0;

const raycaster = new THREE.Raycaster();
raycaster.far = 52;
const CENTER_NDC = new THREE.Vector2(0, 0);
let currentTarget = null; // { kind: 'vehicle'|'pedestrian'|'zone', entity?, zoneId?, label }

function updateCrosshairTarget() {
  raycaster.setFromCamera(CENTER_NDC, camera);

  // Priority 1: Individual active vehicle or pedestrian
  const entityHits = raycaster.intersectObjects(trafficAI.getRaycastTargets(), false);
  if (entityHits.length > 0 && entityHits[0].distance <= 46) {
    const ud = entityHits[0].object.userData;
    if (ud && ud.entity && !ud.entity.isWreck) {
      currentTarget = {
        kind: ud.targetType,
        entity: ud.entity,
        label: ud.entity.label
      };
      crosshairEl.classList.add('has-target');
      targetLabelEl.textContent = currentTarget.label;
      return;
    }
  }

  // Priority 2: Specific Lane Stop Zone on road surface
  const zoneHits = raycaster.intersectObjects(mapSystem.zoneMeshes, false);
  if (zoneHits.length > 0 && zoneHits[0].distance <= 50) {
    const ud = zoneHits[0].object.userData;
    currentTarget = {
      kind: 'zone',
      zoneId: ud.zoneId,
      label: ud.label
    };
    crosshairEl.classList.add('has-target');
    targetLabelEl.textContent = ud.label;
    return;
  }

  currentTarget = null;
  crosshairEl.classList.remove('has-target');
  targetLabelEl.textContent = '';
}

function handlePoliceCommand(cmd) {
  if (gameState !== 'PLAYING') return;

  // Always swing 1st-person baton & blow whistle
  baton.triggerSwing(cmd);
  audio.playWhistle(cmd);

  updateCrosshairTarget();
  if (!currentTarget) return;

  if (currentTarget.kind === 'vehicle' || currentTarget.kind === 'pedestrian') {
    trafficAI.issueEntityCommand(currentTarget.entity, cmd, 8.0);
  } else if (currentTarget.kind === 'zone') {
    mapSystem.setZoneCommand(currentTarget.zoneId, cmd, 8.0);
  }
}

const controls = createControlsSystem({
  camera,
  canvas,
  joystickZone,
  joystickKnob,
  btnStop,
  btnGo,
  btnAlign,
  onCommand: handlePoliceCommand,
  onFirstGesture: () => audio.unlock()
});

// 4. Format MM:SS helper (count-up survival time)
function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function refreshMenuBestDisplay() {
  if (menuBestTime) {
    menuBestTime.textContent = formatTime(bestRecords.overall);
  }
  document.querySelectorAll('[data-best-shift]').forEach((el) => {
    const shift = el.getAttribute('data-best-shift');
    const sec = bestRecords[shift] || 0;
    el.textContent = `最高 ${formatTime(sec)}`;
  });
}

refreshMenuBestDisplay();

function onVehicleCleared(newCount) {
  if (gameState !== 'PLAYING') return;
  scoreText.textContent = `疏導: ${newCount}`;
}

function updateStuckHud(stuckCount) {
  stuckText.textContent = `卡死車輛：${stuckCount} / ${MAX_STUCK_VEHICLES}`;
  const pct = Math.min(100, (stuckCount / MAX_STUCK_VEHICLES) * 100);
  stuckFill.style.width = `${pct.toFixed(1)}%`;

  stuckWrap.classList.remove('stuck-neutral', 'stuck-warn', 'stuck-critical');
  if (stuckCount >= 6) {
    stuckWrap.classList.add('stuck-critical');
    topBar.classList.add('danger');
  } else if (stuckCount >= 4) {
    stuckWrap.classList.add('stuck-warn');
    topBar.classList.remove('danger');
  } else {
    stuckWrap.classList.add('stuck-neutral');
    topBar.classList.remove('danger');
  }
}

// 5. Shift Lifecycle (Start / End / Menu)
function startShift(shiftId) {
  audio.unlock();
  activeShiftId = shiftId;
  const cfg = SHIFT_CONFIGS[shiftId] || SHIFT_CONFIGS.morning;

  mapSystem.applyShiftLighting(shiftId);
  mapSystem.resetSignals();
  baton.setNightGlow(mapSystem.isNightMode());
  baton.pivot.visible = true;

  crashSystem.reset();
  speechBubbles.reset();
  controls.reset();
  controls.setEnabled(true);
  trafficAI.resetForShift(shiftId, onVehicleCleared);

  survivalTime = 0;
  stuckOverLimitTimer = 0;
  currentTarget = null;
  runStartBest = bestRecords.overall;

  shiftBadge.textContent = cfg.name;
  timerText.textContent = formatTime(0);
  if (bestText) {
    bestText.textContent = `最高 ${formatTime(bestRecords.overall)}`;
    bestText.classList.remove('new-record');
  }
  scoreText.textContent = '疏導: 0';
  updateStuckHud(0);

  startScreen.classList.add('hidden');
  exitConfirmModal.classList.add('hidden');
  resultScreen.classList.add('hidden');
  hud.classList.remove('hidden');

  gameState = 'PLAYING';
  updateViewportSize();
}

function openExitConfirm() {
  if (gameState !== 'PLAYING') return;
  gameState = 'PAUSED';
  controls.setEnabled(false);
  exitConfirmModal.classList.remove('hidden');
}

function cancelExitConfirm() {
  if (gameState !== 'PAUSED') return;
  exitConfirmModal.classList.add('hidden');
  controls.setEnabled(true);
  gameState = 'PLAYING';
}

function confirmExitToMenu() {
  if (survivalTime >= 1) {
    if (survivalTime > (bestRecords[activeShiftId] || 0)) {
      bestRecords[activeShiftId] = survivalTime;
    }
    if (survivalTime > bestRecords.overall) {
      bestRecords.overall = survivalTime;
    }
    saveBestRecords(bestRecords);
  }
  exitConfirmModal.classList.add('hidden');
  resultScreen.classList.add('hidden');
  hud.classList.add('hidden');
  controls.setEnabled(false);
  baton.pivot.visible = false;
  refreshMenuBestDisplay();
  startScreen.classList.remove('hidden');
  gameState = 'MENU';
}

function finishShift(reasonText) {
  gameState = 'RESULT';
  controls.setEnabled(false);
  hud.classList.add('hidden');
  resultScreen.classList.remove('hidden');

  const survived = survivalTime;
  const isNewRecord = survived > runStartBest && survived >= 1;

  if (survived > (bestRecords[activeShiftId] || 0)) {
    bestRecords[activeShiftId] = survived;
  }
  if (survived > bestRecords.overall) {
    bestRecords.overall = survived;
  }
  saveBestRecords(bestRecords);
  refreshMenuBestDisplay();

  resultTitle.textContent = '路口癱瘓';
  resultTitle.style.color = '#f87171';
  if (newRecordBadge) {
    newRecordBadge.classList.toggle('hidden', !isNewRecord);
  }
  resultReason.textContent = reasonText;

  resTime.textContent = formatTime(survived);
  if (resBest) resBest.textContent = formatTime(bestRecords.overall);
  resCleared.textContent = String(trafficAI.getClearedCount());
  resCrashes.textContent = String(crashSystem.getSevereCrashCount());
}

// Bind UI Shift Selection & Result Buttons
document.querySelectorAll('.shift-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const shift = btn.getAttribute('data-shift') || 'morning';
    startShift(shift);
  });
});

btnRetry.addEventListener('click', () => {
  startShift(activeShiftId);
});

btnMenu.addEventListener('click', () => {
  confirmExitToMenu();
});

// Top-right Exit Button (fires on pointerdown + blocks iPad touchend double-tap zoom)
if (btnExit) {
  btnExit.addEventListener(
    'touchend',
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );
  btnExit.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openExitConfirm();
  });
}

if (btnCancelExit) {
  btnCancelExit.addEventListener('click', () => {
    cancelExitConfirm();
  });
}

if (btnConfirmExit) {
  btnConfirmExit.addEventListener('click', () => {
    confirmExitToMenu();
  });
}

// Seed calm background preview scene on initial menu load
trafficAI.resetForShift('morning', null);
baton.pivot.visible = false;

// 6. Main Animation Loop
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);

  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  elapsedTotal += dt;

  if (gameState === 'PLAYING') {
    // 1. Controls & Officer Movement (X/Z sliding against all static colliders & wrecks)
    controls.update(dt, mapSystem.colliders, crashSystem.wrecks);
    const moveState = controls.getMoveState();
    baton.update(dt, moveState.isMoving);

    // 2. Crosshair Raycast Detection
    updateCrosshairTarget();
    const hoveredZoneId = currentTarget?.kind === 'zone' ? currentTarget.zoneId : null;
    const hoveredEntity =
      currentTarget?.kind === 'vehicle' || currentTarget?.kind === 'pedestrian'
        ? currentTarget.entity
        : null;

    // 3. Signals, Lane Stop Zones, Traffic AI & Crash Physics
    mapSystem.updateSignalsAndZones(dt, elapsedTotal, hoveredZoneId);
    const aiStats = trafficAI.update(
      dt,
      elapsedTotal,
      controls.playerPos,
      hoveredEntity,
      mapSystem.isNightMode(),
      onVehicleCleared
    );
    crashSystem.update(dt);
    speechBubbles.update(dt);

    // 4. Update 2D North-Up Positioning Minimap
    minimap.render({
      playerPos: controls.playerPos,
      yaw: controls.getYaw(),
      hFovRad: currentHFovRad,
      moveState,
      crashPoints: crashSystem.getMinimapCrashPoints(),
      elapsed: elapsedTotal
    });

    // 5. Endless Survival Timer & Stuck Vehicles Gridlock Detection (>= 7 vehicles for 1.5s)
    survivalTime += dt;
    timerText.textContent = formatTime(survivalTime);

    if (bestText) {
      const liveBest = Math.max(bestRecords.overall, survivalTime);
      bestText.textContent = `最高 ${formatTime(liveBest)}`;
      if (survivalTime > runStartBest && survivalTime >= 1) {
        bestText.classList.add('new-record');
      }
    }

    const stuckCount = aiStats.stuckVehicleCount;
    updateStuckHud(stuckCount);

    if (stuckCount >= MAX_STUCK_VEHICLES) {
      stuckOverLimitTimer += dt;
    } else {
      stuckOverLimitTimer = 0;
    }

    if (stuckOverLimitTimer >= STUCK_CONFIRM_DURATION) {
      finishShift(
        `場上同時有 ${stuckCount} 輛車因事故殘骸或堵塞動彈不得，公館路口徹底癱瘓！`
      );
    }
  } else if (gameState === 'PAUSED') {
    // Keep current 3D frame frozen cleanly behind the Exit Confirmation modal
  } else {
    // Scenic aerial camera orbit while in Menu / Result overlay
    const orbitAng = elapsedTotal * 0.14;
    camera.position.set(Math.cos(orbitAng) * 34, 24, Math.sin(orbitAng) * 34);
    camera.lookAt(0, 0, 0);

    mapSystem.updateSignalsAndZones(dt, elapsedTotal, null);
    trafficAI.update(
      dt,
      elapsedTotal,
      { x: 999, z: 999 },
      null,
      mapSystem.isNightMode(),
      null
    );
    crashSystem.update(dt);
    speechBubbles.update(dt);
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
