import * as THREE from 'three';
import {
  AXIS_NE,
  AXIS_E,
  AXIS_SE,
  ANCHOR_E,
  ANCHOR_SE,
  WAITING_BOXES
} from '../scene/mapBuilder.js';
import {
  createVehicleEntity,
  createPedestrianEntity,
  syncVehicleVisuals
} from '../entities/vehicleFactory.js';

/**
 * Centralized Difficulty & Sambo Frequency Configuration (V2 Rebalanced)
 */
export const DIFFICULTY_CONFIG = {
  safe: {
    name: '安全模式',
    isSafeMode: true,
    spawnInterval: 1.02,
    pedSpawnInterval: 2.5,
    maxVehicles: 30,
    maxPeds: 14,
    samboChance: 0,               // 0% Sambo — never runs red lights or self-crashes
    redLightRunChance: 0,         // 0% red-light running
    impatienceRate: 0.35,         // Calm patient drivers
    redLightGlobalCooldown: 99999,
    policeStopDefyChance: 0,      // 100% obey police STOP
    weights: { car: 0.44, bus: 0.14, scooter: 0.28, delivery: 0.08, bike: 0.06 }
  },
  morning: {
    name: '上班時段',
    isSafeMode: false,
    spawnInterval: 0.94,
    pedSpawnInterval: 2.3,
    maxVehicles: 34,
    maxPeds: 16,
    samboChance: 0.05,            // 5% base Sambo rate
    redLightRunChance: 0.025,     // 2%~3% actual red-light running chance
    impatienceRate: 0.60,         // 40% slower impatience accumulation
    redLightGlobalCooldown: 12.0, // At most 1 red-light runner every 12s
    policeStopDefyChance: 0.02,   // 98% obey explicit Police STOP!
    weights: { car: 0.42, bus: 0.16, scooter: 0.28, delivery: 0.08, bike: 0.06 }
  },
  lunch: {
    name: '午餐外送時段',
    spawnInterval: 0.70,
    pedSpawnInterval: 1.4,
    maxVehicles: 44,
    maxPeds: 22,
    samboChance: 0.12,            // 12% base Sambo rate
    redLightRunChance: 0.07,      // 6%~8% red-light running chance (delivery mostly fast & honking)
    impatienceRate: 1.05,
    redLightGlobalCooldown: 8.0,  // At most 1 red-light runner every 8s
    policeStopDefyChance: 0.035,  // >96% obey explicit Police STOP!
    weights: { car: 0.18, bus: 0.06, scooter: 0.18, delivery: 0.44, bike: 0.14 }
  },
  evening: {
    name: '下班時段',
    spawnInterval: 0.58,
    pedSpawnInterval: 1.6,
    maxVehicles: 52,
    maxPeds: 22,
    samboChance: 0.18,            // 18% base Sambo rate
    redLightRunChance: 0.11,      // 10%~12% red-light running chance
    impatienceRate: 1.25,
    redLightGlobalCooldown: 6.0,  // At most 1 red-light runner every 6s
    policeStopDefyChance: 0.045,  // >95% obey explicit Police STOP!
    weights: { car: 0.34, bus: 0.12, scooter: 0.26, delivery: 0.22, bike: 0.06 }
  }
};

// Backwards-compatible alias
export const SHIFT_CONFIGS = DIFFICULTY_CONFIG;

const BASE_SPEEDS = {
  car: 10.6,
  bus: 9.4,
  scooter: 11.2,
  delivery: 12.8, // Slightly brisker delivery riders
  bike: 6.8
};

const PED_RADIUS = 0.36;

/**
 * Push a pedestrian circle out of any overlapping static AABB collider so they never clip into walls/poles
 */
function resolvePedestrianColliders(pos, radius, colliders) {
  if (!colliders) return;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < radius * radius) {
      if (dSq > 0.00001) {
        const d = Math.sqrt(dSq);
        const push = radius - d + 0.02;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      } else {
        // Inside AABB fallback: push out along nearest edge
        const toLeft = Math.abs(pos.x - b.minX);
        const toRight = Math.abs(b.maxX - pos.x);
        const toTop = Math.abs(pos.z - b.minZ);
        const toBot = Math.abs(b.maxZ - pos.z);
        const m = Math.min(toLeft, toRight, toTop, toBot);
        if (m === toLeft) pos.x = b.minX - radius - 0.02;
        else if (m === toRight) pos.x = b.maxX + radius + 0.02;
        else if (m === toTop) pos.z = b.minZ - radius - 0.02;
        else pos.z = b.maxZ + radius + 0.02;
      }
    }
  }
}

function buildSampledPath(segments) {
  const raw = [];
  for (const seg of segments) {
    if (seg.type === 'line') {
      const dist = Math.hypot(seg.x1 - seg.x0, seg.z1 - seg.z0);
      const steps = Math.max(2, Math.ceil(dist / 1.0));
      for (let i = 0; i <= steps; i++) {
        if (raw.length > 0 && i === 0) continue;
        const t = i / steps;
        raw.push({
          x: THREE.MathUtils.lerp(seg.x0, seg.x1, t),
          z: THREE.MathUtils.lerp(seg.z0, seg.z1, t)
        });
      }
    } else if (seg.type === 'quad') {
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        if (raw.length > 0 && i === 0) continue;
        const t = i / steps;
        const mt = 1 - t;
        raw.push({
          x: mt * mt * seg.x0 + 2 * mt * t * seg.cx + t * t * seg.x1,
          z: mt * mt * seg.z0 + 2 * mt * t * seg.cz + t * t * seg.z1
        });
      }
    }
  }

  const pts = [];
  let accS = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) accS += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    const prev = raw[Math.max(0, i - 1)];
    const next = raw[Math.min(raw.length - 1, i + 1)];
    const heading = Math.atan2(next.x - prev.x, next.z - prev.z);
    pts.push({ x: raw[i].x, z: raw[i].z, s: accS, heading });
  }

  return { pts, totalLength: accS };
}

function sampleAtS(path, s) {
  const pts = path.pts;
  if (s <= 0) return pts[0];
  if (s >= path.totalLength) return pts[pts.length - 1];

  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const p0 = pts[lo];
  const p1 = pts[hi];
  const span = Math.max(0.0001, p1.s - p0.s);
  const t = (s - p0.s) / span;

  let dh = p1.heading - p0.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;

  return {
    x: THREE.MathUtils.lerp(p0.x, p1.x, t),
    z: THREE.MathUtils.lerp(p0.z, p1.z, t),
    heading: p0.heading + dh * t
  };
}

function armPt(anchorX, anchorZ, axis, dist, perpOffset) {
  const px = -axis.z;
  const pz = axis.x;
  return {
    x: anchorX + axis.x * dist + px * perpOffset,
    z: anchorZ + axis.z * dist + pz * perpOffset
  };
}

function buildRouteCatalog() {
  const neInInner = (d) => armPt(0, 0, AXIS_NE, d, -2.6);
  const neInMid = (d) => armPt(0, 0, AXIS_NE, d, -5.4);
  const neInOuter = (d) => armPt(0, 0, AXIS_NE, d, -7.8);
  const neOutInner = (d) => armPt(0, 0, AXIS_NE, d, 2.6);
  const neOutMid = (d) => armPt(0, 0, AXIS_NE, d, 5.4);
  const neOutOuter = (d) => armPt(0, 0, AXIS_NE, d, 7.8);

  const eIn = (d) => armPt(ANCHOR_E.x, ANCHOR_E.z, AXIS_E, d, -2.0);
  const seIn = (d) => armPt(ANCHOR_SE.x, ANCHOR_SE.z, AXIS_SE, d, -2.1);

  return [
    // 1. Dedicated Central Bus-Only Lanes
    {
      id: 'N_BUS_S',
      allowed: ['bus'],
      zoneId: 'ZONE_N_BUS',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 92.0,
      path: buildSampledPath([{ type: 'line', x0: -2.0, z0: -75, x1: -2.0, z1: 75 }])
    },
    {
      id: 'S_BUS_N',
      allowed: ['bus'],
      zoneId: 'ZONE_S_BUS',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 92.0,
      path: buildSampledPath([{ type: 'line', x0: 2.0, z0: 75, x1: 2.0, z1: -75 }])
    },

    // 2. Roosevelt Rd North -> Southbound
    {
      id: 'N_TO_S_MID',
      allowed: ['car', 'scooter', 'delivery'],
      zoneId: 'ZONE_N_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 92.0,
      path: buildSampledPath([{ type: 'line', x0: -9.6, z0: -75, x1: -9.6, z1: 75 }])
    },
    {
      id: 'N_TO_S_OUTER',
      allowed: ['scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_N_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 92.0,
      path: buildSampledPath([{ type: 'line', x0: -11.8, z0: -75, x1: -11.8, z1: 75 }])
    },
    {
      id: 'N_TO_NE_DIRECT_LEFT',
      allowed: ['car', 'scooter', 'delivery'],
      isDirectLeft: true,
      zoneId: 'ZONE_N_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 88.0,
      path: buildSampledPath([
        { type: 'line', x0: -6.2, z0: -75, x1: -6.2, z1: -16 },
        { type: 'quad', x0: -6.2, z0: -16, cx: -4.0, cz: 3.0, x1: neOutInner(20).x, z1: neOutInner(20).z },
        { type: 'line', x0: neOutInner(20).x, z0: neOutInner(20).z, x1: neOutInner(76).x, z1: neOutInner(76).z }
      ])
    },
    {
      id: 'N_TO_W_RIGHT',
      allowed: ['car', 'scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_N_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 76.0,
      path: buildSampledPath([
        { type: 'line', x0: -11.6, z0: -75, x1: -11.6, z1: -16 },
        { type: 'quad', x0: -11.6, z0: -16, cx: -12.0, cz: -8.4, x1: -20, z1: -8.4 },
        { type: 'line', x0: -20, z0: -8.4, x1: -75, z1: -8.4 }
      ])
    },
    {
      id: 'N_TO_NE_2STAGE',
      allowed: ['scooter'],
      isHesitantTwoStage: true,
      zoneId: 'ZONE_N_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 108.0,
      waitingBox: WAITING_BOXES.SW,
      waitBoxS: 85.4,
      path: buildSampledPath([
        { type: 'line', x0: -11.6, z0: -75, x1: WAITING_BOXES.SW.x, z1: WAITING_BOXES.SW.z },
        { type: 'quad', x0: WAITING_BOXES.SW.x, z0: WAITING_BOXES.SW.z, cx: 2.0, cz: 8.5, x1: neOutOuter(22).x, z1: neOutOuter(22).z },
        { type: 'line', x0: neOutOuter(22).x, z0: neOutOuter(22).z, x1: neOutOuter(76).x, z1: neOutOuter(76).z }
      ])
    },

    // 3. Roosevelt Rd South -> Northbound
    {
      id: 'S_TO_N_MID',
      allowed: ['car', 'scooter', 'delivery'],
      zoneId: 'ZONE_S_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 92.0,
      path: buildSampledPath([{ type: 'line', x0: 9.6, z0: 75, x1: 9.6, z1: -75 }])
    },
    {
      id: 'S_TO_N_OUTER',
      allowed: ['scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_S_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 92.0,
      path: buildSampledPath([{ type: 'line', x0: 11.8, z0: 75, x1: 11.8, z1: -75 }])
    },
    {
      id: 'S_TO_W_DIRECT_LEFT',
      allowed: ['car', 'scooter', 'delivery'],
      isDirectLeft: true,
      zoneId: 'ZONE_S_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 88.0,
      path: buildSampledPath([
        { type: 'line', x0: 6.2, z0: 75, x1: 6.2, z1: 16 },
        { type: 'quad', x0: 6.2, z0: 16, cx: 4.5, cz: -2.4, x1: -18, z1: -2.4 },
        { type: 'line', x0: -18, z0: -2.4, x1: -75, z1: -2.4 }
      ])
    },
    {
      id: 'S_TO_NE_RIGHT',
      allowed: ['car', 'scooter', 'delivery'],
      zoneId: 'ZONE_S_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 85.0,
      path: buildSampledPath([
        { type: 'line', x0: 9.8, z0: 75, x1: 9.8, z1: 15 },
        { type: 'quad', x0: 9.8, z0: 15, cx: 11.5, cz: 0.0, x1: neOutOuter(22).x, z1: neOutOuter(22).z },
        { type: 'line', x0: neOutOuter(22).x, z0: neOutOuter(22).z, x1: neOutOuter(76).x, z1: neOutOuter(76).z }
      ])
    },
    {
      id: 'S_TO_W_2STAGE',
      allowed: ['scooter'],
      isHesitantTwoStage: true,
      zoneId: 'ZONE_S_GEN',
      phaseGroup: 'NS',
      stopS: 54.0,
      clearS: 108.0,
      waitingBox: WAITING_BOXES.NE,
      waitBoxS: 85.4,
      path: buildSampledPath([
        { type: 'line', x0: 11.5, z0: 75, x1: WAITING_BOXES.NE.x, z1: WAITING_BOXES.NE.z },
        { type: 'line', x0: WAITING_BOXES.NE.x, z0: WAITING_BOXES.NE.z, x1: -75, z1: -8.4 }
      ])
    },

    // 4. West Arm: Fuhe Bridge Approach
    {
      id: 'W_TO_NE_INNER',
      allowed: ['car'],
      zoneId: 'ZONE_W_FUHE',
      phaseGroup: 'EW',
      stopS: 54.0,
      clearS: 92.0,
      path: buildSampledPath([
        { type: 'line', x0: -75, z0: 2.4, x1: -16, z1: 2.4 },
        { type: 'quad', x0: -16, z0: 2.4, cx: 1.5, cz: 2.2, x1: neOutInner(21).x, z1: neOutInner(21).z },
        { type: 'line', x0: neOutInner(21).x, z0: neOutInner(21).z, x1: neOutInner(76).x, z1: neOutInner(76).z }
      ])
    },
    {
      id: 'W_TO_NE_MID',
      allowed: ['car', 'scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_W_FUHE',
      phaseGroup: 'EW',
      stopS: 54.0,
      clearS: 92.0,
      path: buildSampledPath([
        { type: 'line', x0: -75, z0: 5.6, x1: -16, z1: 5.6 },
        { type: 'quad', x0: -16, z0: 5.6, cx: 3.5, cz: 4.8, x1: neOutMid(21).x, z1: neOutMid(21).z },
        { type: 'line', x0: neOutMid(21).x, z0: neOutMid(21).z, x1: neOutMid(76).x, z1: neOutMid(76).z }
      ])
    },
    {
      id: 'W_TO_N_CAR_LEFT',
      allowed: ['car'],
      samboScooterIllegalDirectLeft: true,
      zoneId: 'ZONE_W_FUHE',
      phaseGroup: 'EW',
      stopS: 54.0,
      clearS: 88.0,
      path: buildSampledPath([
        { type: 'line', x0: -75, z0: 2.4, x1: -16, z1: 2.4 },
        { type: 'quad', x0: -16, z0: 2.4, cx: 6.2, cz: 2.2, x1: 6.2, z1: -18 },
        { type: 'line', x0: 6.2, z0: -18, x1: 6.2, z1: -75 }
      ])
    },
    {
      id: 'W_TO_S_RIGHT',
      allowed: ['car', 'scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_W_FUHE',
      phaseGroup: 'EW',
      stopS: 54.0,
      clearS: 78.0,
      path: buildSampledPath([
        { type: 'line', x0: -75, z0: 8.4, x1: -16, z1: 8.4 },
        { type: 'quad', x0: -16, z0: 8.4, cx: -11.6, cz: 8.8, x1: -11.6, z1: 20 },
        { type: 'line', x0: -11.6, z0: 20, x1: -11.6, z1: 75 }
      ])
    },
    {
      id: 'W_TO_N_MANDATORY_2STAGE',
      allowed: ['scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_W_FUHE',
      phaseGroup: 'EW',
      stopS: 54.0,
      clearS: 112.0,
      waitingBox: WAITING_BOXES.SE,
      waitBoxS: 86.5,
      path: buildSampledPath([
        { type: 'line', x0: -75, z0: 8.4, x1: -14, z1: 8.8 },
        { type: 'line', x0: -14, z0: 8.8, x1: WAITING_BOXES.SE.x, z1: WAITING_BOXES.SE.z },
        { type: 'line', x0: WAITING_BOXES.SE.x, z0: WAITING_BOXES.SE.z, x1: 11.7, z1: -75 }
      ])
    },

    // 5. NE Arm: Keelung Rd Sec. 4 Inbound
    {
      id: 'NE_TO_W_MAIN',
      allowed: ['car', 'scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_NE_KEELUNG',
      phaseGroup: 'EW',
      stopS: 51.0,
      clearS: 92.0,
      path: buildSampledPath([
        { type: 'line', x0: neInMid(76).x, z0: neInMid(76).z, x1: neInMid(20).x, z1: neInMid(20).z },
        { type: 'quad', x0: neInMid(20).x, z0: neInMid(20).z, cx: -2.0, cz: -5.2, x1: -18, z1: -5.6 },
        { type: 'line', x0: -18, z0: -5.6, x1: -75, z1: -5.6 }
      ])
    },
    {
      id: 'NE_TO_S_DIRECT_LEFT',
      allowed: ['car', 'scooter', 'delivery'],
      isDirectLeft: true,
      zoneId: 'ZONE_NE_KEELUNG',
      phaseGroup: 'EW',
      stopS: 51.0,
      clearS: 90.0,
      path: buildSampledPath([
        { type: 'line', x0: neInInner(76).x, z0: neInInner(76).z, x1: neInInner(20).x, z1: neInInner(20).z },
        { type: 'quad', x0: neInInner(20).x, z0: neInInner(20).z, cx: -5.8, cz: -1.0, x1: -6.2, z1: 19 },
        { type: 'line', x0: -6.2, z0: 19, x1: -6.2, z1: 75 }
      ])
    },
    {
      id: 'NE_TO_N_RIGHT',
      allowed: ['car', 'scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_NE_KEELUNG',
      phaseGroup: 'EW',
      stopS: 51.0,
      clearS: 80.0,
      path: buildSampledPath([
        { type: 'line', x0: neInOuter(76).x, z0: neInOuter(76).z, x1: neInOuter(20).x, z1: neInOuter(20).z },
        { type: 'quad', x0: neInOuter(20).x, z0: neInOuter(20).z, cx: 9.6, cz: -14.0, x1: 9.6, z1: -22 },
        { type: 'line', x0: 9.6, z0: -22, x1: 9.6, z1: -75 }
      ])
    },
    {
      id: 'NE_TO_S_2STAGE',
      allowed: ['scooter'],
      isHesitantTwoStage: true,
      zoneId: 'ZONE_NE_KEELUNG',
      phaseGroup: 'EW',
      stopS: 51.0,
      clearS: 108.0,
      waitingBox: WAITING_BOXES.NW,
      waitBoxS: 80.0,
      path: buildSampledPath([
        { type: 'line', x0: neInOuter(76).x, z0: neInOuter(76).z, x1: WAITING_BOXES.NW.x, z1: WAITING_BOXES.NW.z },
        { type: 'line', x0: WAITING_BOXES.NW.x, z0: WAITING_BOXES.NW.z, x1: -11.7, z1: 75 }
      ])
    },

    // 6. East & SE Diagonal Small Branch Roads
    {
      id: 'E_ALLEY_TO_W',
      allowed: ['car', 'scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_E_ALLEY',
      phaseGroup: 'SIDE',
      stopS: 48.0,
      clearS: 84.0,
      path: buildSampledPath([
        { type: 'line', x0: eIn(60).x, z0: eIn(60).z, x1: eIn(9).x, z1: eIn(9).z },
        { type: 'quad', x0: eIn(9).x, z0: eIn(9).z, cx: 4.0, cz: -4.5, x1: -18, z1: -5.6 },
        { type: 'line', x0: -18, z0: -5.6, x1: -75, z1: -5.6 }
      ])
    },
    {
      id: 'E_ALLEY_TO_N',
      allowed: ['scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_E_ALLEY',
      phaseGroup: 'SIDE',
      stopS: 48.0,
      clearS: 78.0,
      path: buildSampledPath([
        { type: 'line', x0: eIn(60).x, z0: eIn(60).z, x1: eIn(9).x, z1: eIn(9).z },
        { type: 'quad', x0: eIn(9).x, z0: eIn(9).z, cx: 11.5, cz: 0.0, x1: 11.6, z1: -19 },
        { type: 'line', x0: 11.6, z0: -19, x1: 11.6, z1: -75 }
      ])
    },
    {
      id: 'SE_ALLEY_TO_N',
      allowed: ['car', 'scooter', 'delivery', 'bike'],
      zoneId: 'ZONE_SE_ALLEY',
      phaseGroup: 'SIDE',
      stopS: 47.0,
      clearS: 85.0,
      path: buildSampledPath([
        { type: 'line', x0: seIn(59).x, z0: seIn(59).z, x1: seIn(9.5).x, z1: seIn(9.5).z },
        { type: 'quad', x0: seIn(9.5).x, z0: seIn(9.5).z, cx: 10.5, cz: 10.0, x1: 9.6, z1: -18 },
        { type: 'line', x0: 9.6, z0: -18, x1: 9.6, z1: -75 }
      ])
    },
    {
      id: 'SE_ALLEY_TO_W',
      allowed: ['scooter', 'delivery'],
      zoneId: 'ZONE_SE_ALLEY',
      phaseGroup: 'SIDE',
      stopS: 47.0,
      clearS: 88.0,
      path: buildSampledPath([
        { type: 'line', x0: seIn(59).x, z0: seIn(59).z, x1: seIn(9.5).x, z1: seIn(9.5).z },
        { type: 'quad', x0: seIn(9.5).x, z0: seIn(9.5).z, cx: 5.0, cz: 2.0, x1: -18, z1: -5.6 },
        { type: 'line', x0: -18, z0: -5.6, x1: -75, z1: -5.6 }
      ])
    }
  ];
}

/**
 * Audited Pedestrian Crosswalk Corridors — strictly inside sidewalks & zebra stripes, clear of all buildings/poles/planters!
 */
const CROSSWALK_PATHS = [
  { id: 'CW_NORTH', pedGroup: 'EW', x0: -14.4, z0: -16.5, x1: 14.4, z1: -16.5, stopT: 0.08, maxSpread: 1.15 },
  { id: 'CW_SOUTH', pedGroup: 'EW', x0: -14.4, z0: 16.5, x1: 14.4, z1: 16.5, stopT: 0.08, maxSpread: 1.15 },
  { id: 'CW_WEST', pedGroup: 'NS', x0: -16.5, z0: -11.4, x1: -16.5, z1: 11.4, stopT: 0.08, maxSpread: 1.1 },
  {
    id: 'CW_NE',
    pedGroup: 'NS',
    x0: AXIS_NE.x * 20.0 + (-AXIS_NE.z) * -9.2,
    z0: AXIS_NE.z * 20.0 + AXIS_NE.x * -9.2,
    x1: AXIS_NE.x * 20.0 + (-AXIS_NE.z) * 9.2,
    z1: AXIS_NE.z * 20.0 + AXIS_NE.x * 9.2,
    stopT: 0.08,
    maxSpread: 0.95
  }
];

const SAMBO_TRAITS = ['redLightRunner', 'ignoreStop', 'erraticTurn', 'speedDemon'];

const TYPE_LABELS = {
  car: '小客車',
  bus: '專用道公車',
  scooter: '一般機車',
  delivery: '外送機車',
  bike: '腳踏車',
  pedestrian: '過馬路行人'
};

export function createTrafficAISystem(scene, mapSystem, crashSystem, audio) {
  const routes = buildRouteCatalog();
  const vehicles = [];
  const pedestrians = [];
  const entityGroup = new THREE.Group();
  scene.add(entityGroup);

  let nextEntityId = 1;
  let shiftCfg = DIFFICULTY_CONFIG.morning;
  let spawnTimer = 0.2;
  let pedSpawnTimer = 0.5;
  let clearedCount = 0;
  let shiftElapsed = 0;
  let globalRedLightCooldown = 0; // Global cooldown: at most 1 red-light runner per window

  function weightedTypePick(weights) {
    const r = Math.random();
    let acc = 0;
    for (const [type, w] of Object.entries(weights)) {
      acc += w;
      if (r <= acc) return type;
    }
    return 'car';
  }

  function pickRouteForType(type, isSambo) {
    const candidates = routes.filter((rt) => {
      if (rt.samboScooterIllegalDirectLeft && isSambo && (type === 'scooter' || type === 'delivery')) {
        return true;
      }
      if (!rt.allowed.includes(type)) return false;
      if (rt.isHesitantTwoStage && Math.random() > 0.30) return false;
      return true;
    });
    if (candidates.length === 0) return routes[2];
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function spawnVehicle(initialS = 0) {
    if (vehicles.length >= shiftCfg.maxVehicles) return;

    const type = weightedTypePick(shiftCfg.weights);
    const isSambo = initialS === 0 && type !== 'bus' && Math.random() < shiftCfg.samboChance;
    const route = pickRouteForType(type, isSambo);

    const startSample = sampleAtS(route.path, initialS);
    for (const other of vehicles) {
      const dx = other.mesh.position.x - startSample.x;
      const dz = other.mesh.position.z - startSample.z;
      if (dx * dx + dz * dz < 64) return;
    }
    for (const w of crashSystem.wrecks) {
      const dx = w.mesh.position.x - startSample.x;
      const dz = w.mesh.position.z - startSample.z;
      if (dx * dx + dz * dz < 64) return;
    }

    const entity = createVehicleEntity(type);
    const id = nextEntityId++;
    const samboTrait = isSambo ? SAMBO_TRAITS[Math.floor(Math.random() * SAMBO_TRAITS.length)] : null;
    // >95% of all vehicles obey explicit police STOP; only rare hardcore Sambo defies it
    const defiesPoliceStop = isSambo && Math.random() < shiftCfg.policeStopDefyChance / Math.max(0.05, shiftCfg.samboChance);

    const baseMaxSpeed = BASE_SPEEDS[type] * (0.92 + Math.random() * 0.16);
    const v = {
      id,
      entityKind: 'vehicle',
      type,
      label: isSambo ? `${TYPE_LABELS[type]}（疑似三寶!）` : TYPE_LABELS[type],
      ...entity,
      route,
      s: initialS,
      speed: baseMaxSpeed * 0.75,
      baseMaxSpeed,
      heading: startSample.heading,
      latOffset: 0,
      targetLatOffset: 0,
      isBraking: false,
      emergencyBrakeTimer: 0,
      brakeSoundCooldown: 0,
      hornCooldown: 1.0 + Math.random() * 2.5,
      impatience: isSambo ? 25 + Math.random() * 18 : Math.random() * 12,
      isSambo,
      samboTrait,
      defiesPoliceStop,
      redLightChecked: false,
      willRunRed: false,
      samboTriggered: false,
      samboSpeeding: false,
      forcedByPoliceGo: false,
      policeGoRecently: 0,
      erraticSwitched: false,
      waitingStage2: false,
      clearedCounted: false,
      policeCmd: null,
      policeCmdTimer: 0,
      minorStunTimer: 0,
      hazardTimer: 0,
      isWreck: false,
      stoppedDuration: 0,
      isStuck: false,
      stuckAnchorS: 0,
      blockedByStuckOrWreck: false,
      pairGrace: new Map()
    };

    v.hitbox.userData = { targetType: 'vehicle', entity: v };
    v.mesh.position.set(startSample.x, 0, startSample.z);
    v.mesh.rotation.y = startSample.heading;

    entityGroup.add(v.mesh);
    vehicles.push(v);
  }

  function spawnPedestrian() {
    if (pedestrians.length >= shiftCfg.maxPeds) return;
    const cw = CROSSWALK_PATHS[Math.floor(Math.random() * CROSSWALK_PATHS.length)];
    const reverse = Math.random() < 0.5;
    const x0 = reverse ? cw.x1 : cw.x0;
    const z0 = reverse ? cw.z1 : cw.z0;
    const x1 = reverse ? cw.x0 : cw.x1;
    const z1 = reverse ? cw.z0 : cw.z1;

    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    const spread = (Math.random() * 2 - 1) * cw.maxSpread;

    const ent = createPedestrianEntity();
    const isJaywalker = Math.random() < shiftCfg.samboChance * 0.35;
    const ped = {
      id: nextEntityId++,
      entityKind: 'pedestrian',
      type: 'pedestrian',
      label: isJaywalker ? '低頭族行人（三寶!）' : TYPE_LABELS.pedestrian,
      ...ent,
      pedGroup: cw.pedGroup,
      sx: x0 + nx * spread,
      sz: z0 + nz * spread,
      ex: x1 + nx * spread,
      ez: z1 + nz * spread,
      totalDist: len,
      progress: 0,
      stopDist: len * cw.stopT,
      walkSpeed: (1.85 + Math.random() * 0.6) * (shiftCfg === DIFFICULTY_CONFIG.lunch ? 1.12 : 1.0),
      speed: 0,
      heading: Math.atan2(dx, dz),
      walkPhase: Math.random() * 6,
      isJaywalker,
      policeCmd: null,
      policeCmdTimer: 0
    };

    ped.hitbox.userData = { targetType: 'pedestrian', entity: ped };
    ped.mesh.position.set(ped.sx, 0, ped.sz);
    resolvePedestrianColliders(ped.mesh.position, PED_RADIUS, mapSystem.colliders);
    ped.mesh.rotation.y = ped.heading;
    entityGroup.add(ped.mesh);
    pedestrians.push(ped);
  }

  function resetForShift(shiftId) {
    shiftCfg = DIFFICULTY_CONFIG[shiftId] || DIFFICULTY_CONFIG.morning;
    clearedCount = 0;
    shiftElapsed = 0;
    globalRedLightCooldown = shiftCfg.redLightGlobalCooldown * 0.6;

    for (const v of vehicles) entityGroup.remove(v.mesh);
    for (const p of pedestrians) entityGroup.remove(p.mesh);
    vehicles.length = 0;
    pedestrians.length = 0;
    spawnTimer = 0.25;
    pedSpawnTimer = 0.4;

    for (const sSeed of [34, 20, 8]) {
      for (let k = 0; k < 4; k++) {
        spawnVehicle(sSeed + Math.random() * 4);
      }
    }
    for (let k = 0; k < 6; k++) {
      spawnPedestrian();
    }
  }

  function issueEntityCommand(entity, cmd, duration = 8.0) {
    if (!entity || entity.isWreck) return;
    entity.policeCmd = cmd;
    entity.policeCmdTimer = duration;
    if (cmd === 'STOP' && !entity.defiesPoliceStop) {
      entity.willRunRed = false;
      entity.samboSpeeding = false;
    }
    if (cmd === 'GO' && entity.waitingStage2) {
      entity.waitingStage2 = false;
    }
  }

  function getRaycastTargets() {
    const list = [];
    for (const v of vehicles) {
      if (!v.isWreck) list.push(v.hitbox);
    }
    for (const p of pedestrians) {
      list.push(p.hitbox);
    }
    return list;
  }

  /**
   * Animate multi-part pedestrian limbs smoothly (walking swing <-> relaxed natural standing pose)
   */
  function animatePedestrianLimbs(p, dt) {
    const { leftArm, rightArm, leftLeg, rightLeg } = p.limbs;
    if (p.speed > 0.1) {
      p.walkPhase += dt * p.speed * 4.4;
      const swing = Math.sin(p.walkPhase);
      const thighAmp = 0.56;
      const armAmp = 0.44;

      leftLeg.thighPivot.rotation.x = swing * thighAmp;
      rightLeg.thighPivot.rotation.x = -swing * thighAmp;
      // Natural knee flexion on the back/lift phase
      leftLeg.calfPivot.rotation.x = Math.max(0, -swing) * 0.55;
      rightLeg.calfPivot.rotation.x = Math.max(0, swing) * 0.55;

      leftArm.upperPivot.rotation.x = -swing * armAmp;
      rightArm.upperPivot.rotation.x = swing * armAmp;
      leftArm.lowerPivot.rotation.x = -0.18 - Math.max(0, swing) * 0.25;
      rightArm.lowerPivot.rotation.x = -0.18 - Math.max(0, -swing) * 0.25;
    } else {
      // Smoothly return to relaxed natural standing posture when waiting at red light
      const relax = Math.min(1, dt * 10);
      leftLeg.thighPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.thighPivot.rotation.x, 0, relax);
      rightLeg.thighPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.thighPivot.rotation.x, 0, relax);
      leftLeg.calfPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.calfPivot.rotation.x, 0, relax);
      rightLeg.calfPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.calfPivot.rotation.x, 0, relax);
      leftArm.upperPivot.rotation.x = THREE.MathUtils.lerp(leftArm.upperPivot.rotation.x, 0.04, relax);
      rightArm.upperPivot.rotation.x = THREE.MathUtils.lerp(rightArm.upperPivot.rotation.x, 0.04, relax);
      leftArm.lowerPivot.rotation.x = THREE.MathUtils.lerp(leftArm.lowerPivot.rotation.x, -0.08, relax);
      rightArm.lowerPivot.rotation.x = THREE.MathUtils.lerp(rightArm.lowerPivot.rotation.x, -0.08, relax);
    }
  }

  function update(dt, elapsed, playerPos, hoveredEntity, isNightMode, onVehicleCleared) {
    shiftElapsed += dt;
    if (globalRedLightCooldown > 0) {
      globalRedLightCooldown = Math.max(0, globalRedLightCooldown - dt);
    }

    // 1. Spawning
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnTimer = shiftCfg.spawnInterval * (0.75 + Math.random() * 0.5);
      spawnVehicle(0);
    }

    pedSpawnTimer -= dt;
    if (pedSpawnTimer <= 0) {
      pedSpawnTimer = shiftCfg.pedSpawnInterval * (0.75 + Math.random() * 0.5);
      spawnPedestrian();
    }

    // 2. Update Pedestrians (with anti-wall-clipping collider protection)
    for (let i = pedestrians.length - 1; i >= 0; i--) {
      const p = pedestrians[i];
      if (p.policeCmdTimer > 0) {
        p.policeCmdTimer -= dt;
        if (p.policeCmdTimer <= 0) p.policeCmd = null;
      }

      const pedSig = mapSystem.getPedSignalState(p.pedGroup);
      const beforeCurb = p.progress < p.stopDist + 0.6;
      let shouldStop = false;

      if (p.policeCmd === 'STOP') {
        shouldStop = true; // Pedestrians reliably respect police STOP
      } else if (p.policeCmd === 'GO') {
        shouldStop = false;
      } else if (beforeCurb && pedSig === 'RED' && !p.isJaywalker) {
        shouldStop = true;
      }

      p.speed = shouldStop ? 0 : p.walkSpeed;
      p.progress += p.speed * dt;

      if (p.progress >= p.totalDist) {
        entityGroup.remove(p.mesh);
        pedestrians.splice(i, 1);
        continue;
      }

      const t = p.progress / p.totalDist;
      p.mesh.position.set(
        THREE.MathUtils.lerp(p.sx, p.ex, t),
        0,
        THREE.MathUtils.lerp(p.sz, p.ez, t)
      );

      // Keep pedestrians strictly outside buildings, arcade pillars, poles, shelters & planters
      resolvePedestrianColliders(p.mesh.position, PED_RADIUS, mapSystem.colliders);

      animatePedestrianLimbs(p, dt);

      p.highlightBox.visible = hoveredEntity === p;
      if (p.policeCmd && p.policeCmdTimer > 0) {
        p.cmdBadge.visible = true;
        p.cmdBadge.rotation.y += dt * 3;
        p.cmdBadgeMat.color.setHex(p.policeCmd === 'STOP' ? 0xef4444 : 0x22c55e);
      } else {
        p.cmdBadge.visible = false;
      }
    }

    // 3. Update Vehicles & Compute Stuck Vehicle Count (Vehicles ONLY, excludes pedestrians)
    let stuckVehicleCount = 0;

    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];

      // Rule 1: Every Severe Crash permanent wreck directly counts as 1 stuck vehicle!
      if (v.isWreck) {
        v.isStuck = true;
        stuckVehicleCount++;
        syncVehicleVisuals(v, dt, elapsed, isNightMode, false);
        continue;
      }

      if (v.policeCmdTimer > 0) {
        v.policeCmdTimer -= dt;
        if (v.policeCmdTimer <= 0) v.policeCmd = null;
      }
      if (v.policeGoRecently > 0) v.policeGoRecently = Math.max(0, v.policeGoRecently - dt);
      if (v.emergencyBrakeTimer > 0) v.emergencyBrakeTimer -= dt;
      if (v.brakeSoundCooldown > 0) v.brakeSoundCooldown -= dt;
      if (v.hornCooldown > 0) v.hornCooldown -= dt;
      if (v.hazardTimer > 0) v.hazardTimer -= dt;

      for (const [k, rem] of v.pairGrace.entries()) {
        if (rem - dt <= 0) v.pairGrace.delete(k);
        else v.pairGrace.set(k, rem - dt);
      }

      if (v.minorStunTimer > 0) {
        v.minorStunTimer -= dt;
        v.speed = 0;
        v.isBraking = true;
        v.stoppedDuration += dt;
        if (!v.isStuck && v.stoppedDuration >= 3.0) {
          v.isStuck = true;
          v.stuckAnchorS = v.s;
        }
        if (v.isStuck) stuckVehicleCount++;
        syncVehicleVisuals(v, dt, elapsed, isNightMode, hoveredEntity === v);
        continue;
      }

      const vPos = v.mesh.position;
      const sinH = Math.sin(v.heading);
      const cosH = Math.cos(v.heading);
      const rx = -cosH;
      const rz = sinH;

      // --- A. Body-Blocking Check (肉身擋車互動) ---
      const pdx = playerPos.x - vPos.x;
      const pdz = playerPos.z - vPos.z;
      const playerForwardDist = pdx * sinH + pdz * cosH;
      const playerSideDist = Math.abs(pdx * rx + pdz * rz);
      const stopFrontThreshold = v.dims.length * 0.5 + 3.8;
      const bodyBlocked =
        playerForwardDist > v.dims.length * 0.32 &&
        playerForwardDist < stopFrontThreshold &&
        playerSideDist < v.dims.w * 0.5 + 0.95;

      if (bodyBlocked) {
        if (v.speed > 2.8 && v.brakeSoundCooldown <= 0) {
          audio.playSpatial(v.mesh, 'brake_screech', 0.85, 0.95 + Math.random() * 0.12);
          v.brakeSoundCooldown = 1.6;
        }
        if (v.speed > 1.2) v.emergencyBrakeTimer = 0.38;
        v.speed = Math.max(0, v.speed - 36 * dt);
        v.isBraking = true;
        if (v.hornCooldown <= 0) {
          audio.playHornForVehicle(v);
          v.hornCooldown = 0.55 + Math.random() * 0.35;
        }
        v.impatience += 12 * dt * shiftCfg.impatienceRate;
        if (v.isStuck) stuckVehicleCount++;
        syncVehicleVisuals(v, dt, elapsed, isNightMode, hoveredEntity === v);
        continue;
      }

      // --- B. Authority Resolution & Rebalanced Global-Cooldown Red-Light Running ---
      const zone = mapSystem.zoneMap.get(v.route.zoneId);
      const zoneCmd = zone && zone.overrideTimer > 0 ? zone.overrideCmd : null;
      const effectiveCmd = v.policeCmd || zoneCmd;
      const signalState = mapSystem.getSignalState(v.route.phaseGroup);
      v.forcedByPoliceGo = effectiveCmd === 'GO' && signalState !== 'GREEN';
      if (v.forcedByPoliceGo && v.s > v.route.stopS - 14 && v.s < v.route.clearS) {
        // Remember police-ordered red-light entry for 7s so even if the light changes mid-box, crashes still trigger!
        v.policeGoRecently = 7.0;
      }

      const distToStop = v.route.stopS - v.s;

      // Erratic Sambo scooter lane-cut between direct left-turn & waiting box
      if (
        shiftElapsed > 6.0 &&
        v.isSambo &&
        !v.erraticSwitched &&
        (v.type === 'scooter' || v.type === 'delivery') &&
        v.samboTrait === 'erraticTurn' &&
        distToStop < 9 &&
        distToStop > -5
      ) {
        v.erraticSwitched = true;
        v.samboTriggered = true;
        v.targetLatOffset = (Math.random() < 0.5 ? -1 : 1) * 2.55;
        audio.playHornForVehicle(v);
      }

      // Once per stop-line approach on RED, evaluate whether this vehicle runs the red light (strictly gated by global cooldown!)
      if (
        !shiftCfg.isSafeMode &&
        shiftElapsed > 5.0 &&
        distToStop >= 0.2 &&
        distToStop < 14.0 &&
        signalState === 'RED' &&
        !v.redLightChecked &&
        effectiveCmd !== 'STOP'
      ) {
        v.redLightChecked = true;
        if (globalRedLightCooldown <= 0 && v.type !== 'bus') {
          // Chance calibrated to match DIFFICULTY_CONFIG.redLightRunChance overall
          const runProb = v.isSambo
            ? Math.min(0.45, shiftCfg.redLightRunChance * 3.0)
            : shiftCfg.redLightRunChance * 0.45;
          if (Math.random() < runProb) {
            v.willRunRed = true;
            v.samboTriggered = true;
            v.samboSpeeding = true;
            v.hazardTimer = Math.max(v.hazardTimer, 3.0);
            globalRedLightCooldown = shiftCfg.redLightGlobalCooldown;
            audio.playHornForVehicle(v);
          }
        }
      } else if (signalState === 'GREEN') {
        v.redLightChecked = false;
      }

      let mustStopAtLine = false;
      let mustStopImmediate = false;

      if (v.policeCmd === 'STOP') {
        // Strong police deterrence: >95% of all vehicles MUST stop!
        if (!v.defiesPoliceStop) {
          if (distToStop > 0.5 && distToStop < 12) mustStopAtLine = true;
          else mustStopImmediate = true;
        }
      } else if (v.policeCmd === 'GO') {
        mustStopAtLine = false;
      } else if (zoneCmd === 'STOP') {
        if (!v.defiesPoliceStop && distToStop >= -0.8 && distToStop < 13) {
          mustStopAtLine = true;
        }
      } else if (zoneCmd === 'GO') {
        mustStopAtLine = false;
      } else {
        if (distToStop >= -0.5 && distToStop < 15) {
          if (signalState === 'RED' || (signalState === 'YELLOW' && distToStop > 3.5)) {
            if (!v.willRunRed) {
              mustStopAtLine = true;
            }
          }
        }
      }

      // --- C. Two-Stage Scooter Waiting Box Logic ---
      if (v.route.waitingBox && v.route.waitBoxS) {
        const distToBox = v.route.waitBoxS - v.s;
        if (!v.waitingStage2 && Math.abs(distToBox) < 1.2 && v.s < v.route.waitBoxS + 0.8) {
          const crossSig = mapSystem.getSignalState(v.route.waitingBox.phaseGroup);
          if (crossSig !== 'GREEN' && v.policeCmd !== 'GO') {
            v.waitingStage2 = true;
          }
        }
        if (v.waitingStage2) {
          const crossSig = mapSystem.getSignalState(v.route.waitingBox.phaseGroup);
          const releaseZoneId = v.route.waitingBox.phaseGroup === 'NS' ? 'ZONE_S_GEN' : 'ZONE_W_FUHE';
          const relZone = mapSystem.zoneMap.get(releaseZoneId);
          const zoneGo = relZone && relZone.overrideTimer > 0 && relZone.overrideCmd === 'GO';

          if (crossSig === 'GREEN' || v.policeCmd === 'GO' || zoneGo) {
            v.waitingStage2 = false;
          } else {
            v.speed = Math.max(0, v.speed - 22 * dt);
            v.isBraking = true;
            let dh = v.route.waitingBox.heading - v.heading;
            while (dh > Math.PI) dh -= Math.PI * 2;
            while (dh < -Math.PI) dh += Math.PI * 2;
            v.heading += dh * Math.min(1, dt * 8);
            v.mesh.rotation.y = v.heading;
            v.impatience += 4.5 * dt * shiftCfg.impatienceRate;
            if (v.isStuck) stuckVehicleCount++;
            syncVehicleVisuals(v, dt, elapsed, isNightMode, hoveredEntity === v);
            continue;
          }
        }
      }

      // --- D. Lead Vehicles, Severe Wrecks & Pedestrians Ahead ---
      let obstacleGap = Infinity;
      let blockedByVehicle = false;
      let closestBlocker = null;

      for (let j = 0; j < vehicles.length; j++) {
        if (i === j) continue;
        const other = vehicles[j];
        const odx = other.mesh.position.x - vPos.x;
        const odz = other.mesh.position.z - vPos.z;
        const fwd = odx * sinH + odz * cosH;
        if (fwd <= 0.2 || fwd > 24) continue;
        const lat = Math.abs(odx * rx + odz * rz);

        const cosDiff = Math.cos(v.heading - other.heading);
        const sameDir = other.isWreck || cosDiff > 0.55;
        if (sameDir) {
          const halfWidthSum = (v.dims.w + other.dims.w) * 0.5 + 0.25;
          if (lat < halfWidthSum) {
            const gap = fwd - (v.dims.length + other.dims.length) * 0.5;
            if (gap < obstacleGap) {
              obstacleGap = gap;
              blockedByVehicle = true;
              closestBlocker = other;
            }
          }
        } else if (!v.samboSpeeding && !v.forcedByPoliceGo && (v.route.isDirectLeft || v.s > v.route.stopS)) {
          const yields = v.route.isDirectLeft ? !other.route.isDirectLeft || v.id > other.id : v.id > other.id;
          const safeFwd = shiftCfg.isSafeMode ? 16.5 : 11.5;
          const safeLatPad = shiftCfg.isSafeMode ? 3.4 : 1.8;
          const canYield = shiftCfg.isSafeMode ? yields : yields && v.impatience < 88;
          if (canYield && other.speed > 0.6 && fwd < safeFwd && lat < (v.dims.w + other.dims.w) * 0.5 + safeLatPad) {
            const crossGap = fwd - (v.dims.length + other.dims.length) * 0.5 - (shiftCfg.isSafeMode ? 2.2 : 1.2);
            if (crossGap < obstacleGap) {
              obstacleGap = Math.max(0.4, crossGap);
              closestBlocker = other;
            }
          }
        }
      }

      v.blockedByStuckOrWreck = Boolean(
        closestBlocker && obstacleGap < 9.5 && (closestBlocker.isWreck || closestBlocker.isStuck)
      );

      // Delivery Scooter Lane-Filtering / Weaving (disabled in Safe Mode to prevent side-swipes)
      if (!shiftCfg.isSafeMode && v.type === 'delivery' && blockedByVehicle && obstacleGap < 4.5 && v.impatience > 18) {
        if (Math.abs(v.targetLatOffset) < 0.3) {
          v.targetLatOffset = (v.id % 2 === 0 ? 1 : -1) * 1.25;
        }
      } else if (!v.erraticSwitched && obstacleGap > 8.5) {
        v.targetLatOffset = 0;
      }

      if (!v.samboSpeeding) {
        for (const p of pedestrians) {
          if (p.progress < 0.8 || p.progress > p.totalDist - 0.8) continue;
          const pdx2 = p.mesh.position.x - vPos.x;
          const pdz2 = p.mesh.position.z - vPos.z;
          const fwd = pdx2 * sinH + pdz2 * cosH;
          const lat = Math.abs(pdx2 * rx + pdz2 * rz);
          if (fwd > 0.5 && fwd < v.dims.length * 0.5 + 3.2 && lat < v.dims.w * 0.5 + 1.0) {
            obstacleGap = Math.min(obstacleGap, fwd - v.dims.length * 0.5 - 0.8);
          }
        }
      }

      // --- E. Desired Speed & Acceleration ---
      let desiredSpeed = v.baseMaxSpeed;
      if (v.samboSpeeding) {
        desiredSpeed = v.baseMaxSpeed * 1.58;
      } else if (effectiveCmd === 'GO') {
        desiredSpeed = v.baseMaxSpeed * 1.18;
      }

      if (mustStopImmediate) {
        desiredSpeed = 0;
      } else if (mustStopAtLine) {
        if (distToStop <= 1.1) desiredSpeed = 0;
        else desiredSpeed = Math.min(desiredSpeed, Math.max(1.2, distToStop * 0.95));
      }

      if (!v.samboSpeeding && obstacleGap < 9.5) {
        if (obstacleGap <= 1.15) desiredSpeed = 0;
        else desiredSpeed = Math.min(desiredSpeed, Math.max(0, (obstacleGap - 1.0) * 1.65));
      }

      if (v.speed < desiredSpeed) {
        const accel = v.samboSpeeding ? 14.5 : 8.5;
        v.speed = Math.min(desiredSpeed, v.speed + accel * dt);
        v.isBraking = false;
      } else {
        const decel = desiredSpeed === 0 ? 20.0 : 13.0;
        v.speed = Math.max(desiredSpeed, v.speed - decel * dt);
        v.isBraking = desiredSpeed < v.speed - 0.5 || desiredSpeed === 0;
      }

      // --- F. Impatience Growth & Spatial Honking ---
      if (v.speed < 1.2) {
        const mult = v.type === 'delivery' ? 1.65 : 1.0;
        v.impatience += 7.2 * mult * shiftCfg.impatienceRate * dt;
        // Delivery riders honk sooner even without running red lights!
        const hornThreshold = v.type === 'delivery' ? 32 : 52;
        if (v.impatience > hornThreshold && v.hornCooldown <= 0) {
          audio.playHornForVehicle(v);
          v.hornCooldown = Math.max(0.95, 3.4 - v.impatience * 0.018) + Math.random() * 1.2;
        }
      } else {
        v.impatience = Math.max(0, v.impatience - 3.5 * dt);
      }

      // --- G. Advance Position Along Curve ---
      v.s += v.speed * dt;
      v.latOffset = THREE.MathUtils.lerp(v.latOffset, v.targetLatOffset, Math.min(1, dt * 3.8));

      if (!v.clearedCounted && v.s >= v.route.clearS) {
        v.clearedCounted = true;
        clearedCount++;
        if (onVehicleCleared) onVehicleCleared(clearedCount);
      }

      if (v.s >= v.route.path.totalLength) {
        entityGroup.remove(v.mesh);
        vehicles.splice(i, 1);
        continue;
      }

      const pt = sampleAtS(v.route.path, v.s);
      const perpX = -Math.cos(pt.heading);
      const perpZ = Math.sin(pt.heading);

      v.heading = pt.heading;
      v.mesh.position.set(pt.x + perpX * v.latOffset, 0, pt.z + perpZ * v.latOffset);
      v.mesh.rotation.y = v.heading;

      // --- H. Stuck Vehicle Detection (V3 Rule + Anti-Reset Protection) ---
      if (v.speed < 0.15) {
        v.stoppedDuration += dt;
      } else {
        v.stoppedDuration = 0;
      }

      if (v.isStuck) {
        // Anti-Reset Rule: Once flagged stuck, NEVER clear even if light turns red,
        // until the vehicle has genuinely advanced forward > 1.0m!
        if (v.s - v.stuckAnchorS > 1.0) {
          v.isStuck = false;
          v.stoppedDuration = 0;
        }
      } else if (v.stoppedDuration >= 3.0) {
        const inCenterBox = Math.abs(v.mesh.position.x) < 16.5 && Math.abs(v.mesh.position.z) < 16.5;
        const normalRedOrPoliceStop = mustStopAtLine || mustStopImmediate || v.waitingStage2;
        if (inCenterBox || !normalRedOrPoliceStop || v.blockedByStuckOrWreck) {
          v.isStuck = true;
          v.stuckAnchorS = v.s;
        }
      }

      if (v.isStuck) {
        stuckVehicleCount++;
      }

      syncVehicleVisuals(v, dt, elapsed, isNightMode, hoveredEntity === v);
    }

    // 4. Pairwise Collision & Tiered Crash Physics (Safe mode passes isSafeMode = true)
    crashSystem.resolveCollisions(vehicles, Boolean(shiftCfg.isSafeMode));

    return {
      stuckVehicleCount,
      clearedCount,
      activeVehicleCount: vehicles.length
    };
  }

  return {
    vehicles,
    pedestrians,
    resetForShift,
    issueEntityCommand,
    getRaycastTargets,
    update,
    getClearedCount: () => clearedCount
  };
}
