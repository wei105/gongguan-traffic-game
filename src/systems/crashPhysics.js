import * as THREE from 'three';

const PARTICLE_GEO = new THREE.BoxGeometry(1, 1, 1);

/**
 * Tiered Crash Physics, Voxel Smoke/Debris Particles & Taiwanese Crash Speech Bubbles
 * - Minor Crash (輕微擦撞): Bounce apart, white smoke puff, hazard blinkers, 2.5s pause, comic argument bubbles!
 * - Severe Crash (嚴重車禍): Exaggerated 3D rigid-body fly/flip/stack (疊羅漢), dark black smoke plumes, permanent roadblock, angry argument bubbles!
 */
export function createCrashPhysicsSystem(scene, audio, speechBubbles = null) {
  const MAX_PARTICLES = 160;
  const particles = [];
  const particleGroup = new THREE.Group();
  scene.add(particleGroup);

  for (let i = 0; i < MAX_PARTICLES; i++) {
    const mat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85
    });
    const mesh = new THREE.Mesh(PARTICLE_GEO, mat);
    mesh.visible = false;
    particleGroup.add(mesh);
    particles.push({
      mesh,
      mat,
      active: false,
      age: 0,
      life: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      startScale: 0.3,
      endScale: 1.0
    });
  }

  let nextParticleIdx = 0;

  function spawnParticle(cfg) {
    const p = particles[nextParticleIdx];
    nextParticleIdx = (nextParticleIdx + 1) % MAX_PARTICLES;
    p.active = true;
    p.age = 0;
    p.life = cfg.life;
    p.vx = cfg.vx;
    p.vy = cfg.vy;
    p.vz = cfg.vz;
    p.gravity = cfg.gravity || 0;
    p.startScale = cfg.startScale;
    p.endScale = cfg.endScale;
    p.mat.color.setHex(cfg.color);
    p.mat.opacity = cfg.opacity ?? 0.85;
    p.mesh.position.set(cfg.x, cfg.y, cfg.z);
    p.mesh.scale.setScalar(cfg.startScale);
    p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    p.mesh.visible = true;
  }

  function emitWhiteSmokeBurst(x, z, count = 12) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.6 + Math.random() * 1.8;
      spawnParticle({
        x: x + (Math.random() - 0.5) * 0.8,
        y: 0.55 + Math.random() * 0.5,
        z: z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(ang) * spd,
        vy: 1.2 + Math.random() * 1.6,
        vz: Math.sin(ang) * spd,
        gravity: -0.4,
        life: 0.9 + Math.random() * 0.6,
        startScale: 0.25,
        endScale: 0.95,
        color: Math.random() < 0.5 ? 0xf8fafc : 0xe2e8f0,
        opacity: 0.82
      });
    }
  }

  function emitSevereExplosionBurst(x, z) {
    const debrisColors = [0xf97316, 0xfacc15, 0xef4444, 0x334155];
    for (let i = 0; i < 20; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 6.5;
      spawnParticle({
        x: x + (Math.random() - 0.5) * 1.2,
        y: 0.8 + Math.random() * 0.8,
        z: z + (Math.random() - 0.5) * 1.2,
        vx: Math.cos(ang) * spd,
        vy: 4.0 + Math.random() * 6.5,
        vz: Math.sin(ang) * spd,
        gravity: -18.0,
        life: 0.85 + Math.random() * 0.6,
        startScale: 0.24,
        endScale: 0.14,
        color: debrisColors[i % debrisColors.length],
        opacity: 0.95
      });
    }
  }

  function emitBlackSmokePuff(x, y, z) {
    spawnParticle({
      x: x + (Math.random() - 0.5) * 0.9,
      y: y + 0.6,
      z: z + (Math.random() - 0.5) * 0.9,
      vx: (Math.random() - 0.5) * 0.8,
      vy: 2.0 + Math.random() * 1.5,
      vz: (Math.random() - 0.5) * 0.8,
      gravity: 0.35,
      life: 1.5 + Math.random() * 0.9,
      startScale: 0.42,
      endScale: 1.65,
      color: Math.random() < 0.6 ? 0x18181b : 0x27272a,
      opacity: 0.88
    });
  }

  const wrecks = [];
  let severeCrashCount = 0;

  function getCollisionCircles(v) {
    const pos = v.mesh.position;
    const sinH = Math.sin(v.heading);
    const cosH = Math.cos(v.heading);
    const r = v.dims.w * 0.47;

    if (v.type === 'bus') {
      return [-3.3, -1.1, 1.1, 3.3].map((off) => ({
        x: pos.x + sinH * off,
        z: pos.z + cosH * off,
        r
      }));
    }
    if (v.type === 'car') {
      return [-1.08, 1.08].map((off) => ({
        x: pos.x + sinH * off,
        z: pos.z + cosH * off,
        r
      }));
    }
    return [-0.45, 0.45].map((off) => ({
      x: pos.x + sinH * off,
      z: pos.z + cosH * off,
      r: Math.max(0.42, r)
    }));
  }

  function checkVehicleOverlap(a, b) {
    const dx0 = a.mesh.position.x - b.mesh.position.x;
    const dz0 = a.mesh.position.z - b.mesh.position.z;
    const maxR = (a.dims.length + b.dims.length) * 0.6;
    if (dx0 * dx0 + dz0 * dz0 > maxR * maxR) return null;

    const ca = getCollisionCircles(a);
    const cb = getCollisionCircles(b);
    for (const c1 of ca) {
      for (const c2 of cb) {
        const dx = c1.x - c2.x;
        const dz = c1.z - c2.z;
        const minDist = c1.r + c2.r;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          const dist = Math.sqrt(dSq) || 0.01;
          return {
            nx: dx / dist,
            nz: dz / dist,
            penetration: minDist - dist,
            cx: (c1.x + c2.x) * 0.5,
            cz: (c1.z + c2.z) * 0.5
          };
        }
      }
    }
    return null;
  }

  function convertToSevereWreck(v, impulseX, impulseZ, contactX, contactZ) {
    if (v.isWreck) {
      v.rb.vy = Math.max(v.rb.vy, 3.8 + Math.random() * 2.5);
      v.rb.vx += impulseX * 0.45;
      v.rb.vz += impulseZ * 0.45;
      v.rb.wx += (Math.random() - 0.5) * 6;
      v.rb.wz += (Math.random() - 0.5) * 6;
      v.rb.settled = false;
      return;
    }

    v.isWreck = true;
    v.speed = 0;
    v.highlightBox.visible = false;
    v.cmdBadge.visible = false;

    const massFactor = v.type === 'bus' ? 0.52 : v.type === 'car' ? 0.95 : 1.35;
    const upKick = (7.2 + Math.random() * 5.2) * massFactor;

    v.rb = {
      vx: impulseX * massFactor,
      vy: Math.max(4.8, upKick),
      vz: impulseZ * massFactor,
      wx: (Math.random() < 0.5 ? 1 : -1) * (4.5 + Math.random() * 5.5) * massFactor,
      wy: (Math.random() - 0.5) * 5.0,
      wz: (Math.random() < 0.5 ? 1 : -1) * (4.8 + Math.random() * 6.0) * massFactor,
      bounces: 0,
      settled: false,
      smokeTimer: 0,
      restHeight: v.dims.h * 0.65
    };

    wrecks.push(v);
    emitSevereExplosionBurst(contactX, contactZ);
  }

  function resolveCollisions(activeVehicles, isSafeMode = false) {
    // 1. Active vs Active collisions
    for (let i = 0; i < activeVehicles.length; i++) {
      const a = activeVehicles[i];
      if (a.isWreck) continue;

      for (let j = i + 1; j < activeVehicles.length; j++) {
        const b = activeVehicles[j];
        if (b.isWreck) continue;

        const pairKey = a.id < b.id ? `${a.id}_${b.id}` : `${b.id}_${a.id}`;
        if (a.pairGrace.has(pairKey)) continue;

        if (
          Math.abs(a.mesh.position.x) > 34 ||
          Math.abs(a.mesh.position.z) > 34 ||
          Math.abs(b.mesh.position.x) > 34 ||
          Math.abs(b.mesh.position.z) > 34
        ) {
          continue;
        }

        const hit = checkVehicleOverlap(a, b);
        if (!hit) continue;

        // Safe Mode guarantee: vehicles NEVER self-crash unless at least one was released on RED by police GO!
        const isPoliceGoConflict =
          a.forcedByPoliceGo ||
          b.forcedByPoliceGo ||
          (a.policeGoRecently || 0) > 0 ||
          (b.policeGoRecently || 0) > 0;

        if (isSafeMode && !isPoliceGoConflict) {
          // Gracefully yield the lower-priority vehicle without causing any crash
          if (a.id > b.id) a.speed = 0;
          else b.speed = 0;
          continue;
        }

        const avx = Math.sin(a.heading) * a.speed;
        const avz = Math.cos(a.heading) * a.speed;
        const bvx = Math.sin(b.heading) * b.speed;
        const bvz = Math.cos(b.heading) * b.speed;

        const rvx = avx - bvx;
        const rvz = avz - bvz;
        const relSpeed = Math.hypot(rvx, rvz);

        const headingAlign = Math.cos(a.heading - b.heading);
        if (headingAlign > 0.84 && relSpeed < 4.2 && !a.samboTriggered && !b.samboTriggered) {
          if (a.s < b.s) a.speed = Math.min(a.speed, b.speed * 0.7);
          else b.speed = Math.min(b.speed, a.speed * 0.7);
          continue;
        }

        if (a.speed < 0.8 && b.speed < 0.8) continue;

        const isSamboFault = a.samboSpeeding || b.samboSpeeding || a.samboTriggered || b.samboTriggered;
        const faultBoost = isSamboFault ? 5.2 : isPoliceGoConflict ? 5.6 : 0;
        const busMomentumBoost = (a.type === 'bus' || b.type === 'bus') && (isSamboFault || isPoliceGoConflict) ? 2.2 : 0.6;
        const effectiveImpact = relSpeed + faultBoost + busMomentumBoost;

        if (effectiveImpact >= 14.2) {
          // === SEVERE CRASH ===
          severeCrashCount++;
          audio.playSpatial(a.mesh, 'crash_severe', 0.95, 0.95 + Math.random() * 0.1);

          const outSpeed = Math.min(11.5, Math.max(4.5, relSpeed * 0.55));
          convertToSevereWreck(a, hit.nx * outSpeed + bvx * 0.35, hit.nz * outSpeed + bvz * 0.35, hit.cx, hit.cz);
          convertToSevereWreck(b, -hit.nx * outSpeed + avx * 0.35, -hit.nz * outSpeed + avz * 0.35, hit.cx, hit.cz);

          if (speechBubbles) speechBubbles.triggerCrashQuarrel(a, b, true);
          break;
        } else {
          // === MINOR CRASH ===
          const push = Math.min(0.65, hit.penetration * 0.55 + 0.24);
          a.latOffset += (Math.cos(a.heading) * hit.nx - Math.sin(a.heading) * hit.nz) * push;
          b.latOffset -= (Math.cos(a.heading) * hit.nx - Math.sin(a.heading) * hit.nz) * push;

          a.speed = 0;
          b.speed = 0;
          a.minorStunTimer = 2.5;
          b.minorStunTimer = 2.5;
          a.hazardTimer = 4.5;
          b.hazardTimer = 4.5;
          a.pairGrace.set(pairKey, 4.2);
          b.pairGrace.set(pairKey, 4.2);

          emitWhiteSmokeBurst(hit.cx, hit.cz, 12);
          audio.playSpatial(a.mesh, 'crash_minor', 0.82, 0.95 + Math.random() * 0.15);

          if (speechBubbles) speechBubbles.triggerCrashQuarrel(a, b, false);
        }
      }
    }

    // 2. Active speeding vehicles hitting Permanent Wrecks
    for (let i = 0; i < activeVehicles.length; i++) {
      const a = activeVehicles[i];
      if (a.isWreck || a.speed < 4.5) continue;

      for (let wIdx = 0; wIdx < wrecks.length; wIdx++) {
        const w = wrecks[wIdx];
        if (a === w) continue;
        const hit = checkVehicleOverlap(a, w);
        if (!hit) continue;

        if (isSafeMode && !(a.forcedByPoliceGo || (a.policeGoRecently || 0) > 0)) {
          a.speed = 0;
          continue;
        }

        if ((a.speed >= 9.2 && (a.samboSpeeding || a.forcedByPoliceGo || (a.policeGoRecently || 0) > 0)) || a.samboSpeeding) {
          severeCrashCount++;
          audio.playSpatial(a.mesh, 'crash_severe', 0.9, 1.02);
          const avx = Math.sin(a.heading) * a.speed;
          const avz = Math.cos(a.heading) * a.speed;
          convertToSevereWreck(a, hit.nx * 3.5 + avx * 0.3, hit.nz * 3.5 + avz * 0.3, hit.cx, hit.cz);
          convertToSevereWreck(w, -hit.nx * 2.5, -hit.nz * 2.5, hit.cx, hit.cz);
          if (speechBubbles) speechBubbles.triggerCrashQuarrel(a, w, true);
          break;
        } else {
          a.speed = 0;
          a.minorStunTimer = 2.5;
          a.hazardTimer = 4.0;
          emitWhiteSmokeBurst(hit.cx, hit.cz, 8);
          audio.playSpatial(a.mesh, 'crash_minor', 0.7);
          if (speechBubbles) speechBubbles.triggerCrashQuarrel(a, w, false);
          break;
        }
      }
    }
  }

  function update(dt) {
    for (let i = 0; i < wrecks.length; i++) {
      const w = wrecks[i];
      const rb = w.rb;
      const pos = w.mesh.position;

      rb.smokeTimer -= dt;
      if (rb.smokeTimer <= 0) {
        rb.smokeTimer = 0.14 + Math.random() * 0.10;
        emitBlackSmokePuff(pos.x, pos.y, pos.z);
      }

      if (rb.settled) continue;

      rb.vy -= 22.0 * dt;
      pos.x += rb.vx * dt;
      pos.y += rb.vy * dt;
      pos.z += rb.vz * dt;

      pos.x = THREE.MathUtils.clamp(pos.x, -38, 38);
      pos.z = THREE.MathUtils.clamp(pos.z, -38, 38);

      w.mesh.rotation.x += rb.wx * dt;
      w.mesh.rotation.y += rb.wy * dt;
      w.mesh.rotation.z += rb.wz * dt;

      let floorY = 0.35;
      for (let j = 0; j < wrecks.length; j++) {
        if (i === j) continue;
        const other = wrecks[j];
        if (!other.rb.settled) continue;
        const dx = pos.x - other.mesh.position.x;
        const dz = pos.z - other.mesh.position.z;
        const stackRadius = (w.dims.w + other.dims.w) * 0.58;
        if (dx * dx + dz * dz < stackRadius * stackRadius) {
          floorY = Math.max(floorY, other.mesh.position.y + other.dims.h * 0.68);
        }
      }

      if (pos.y <= floorY) {
        pos.y = floorY;
        if (Math.abs(rb.vy) > 2.6 && rb.bounces < 3) {
          rb.vy = -rb.vy * 0.36;
          rb.vx *= 0.58;
          rb.vz *= 0.58;
          rb.wx *= 0.55;
          rb.wy *= 0.55;
          rb.wz *= 0.55;
          rb.bounces++;
        } else {
          rb.vy = 0;
          rb.vx *= 0.82;
          rb.vz *= 0.82;
          rb.wx *= 0.8;
          rb.wy *= 0.8;
          rb.wz *= 0.8;
          if (Math.hypot(rb.vx, rb.vz) < 0.25 && Math.hypot(rb.wx, rb.wz) < 0.35) {
            rb.settled = true;
          }
        }
      }
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.vy += p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.12 && p.gravity < -5) {
        p.mesh.position.y = 0.12;
        p.vy = -p.vy * 0.4;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = (1 - t) * 0.85;
    }
  }

  function reset() {
    wrecks.length = 0;
    severeCrashCount = 0;
    for (const p of particles) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  function getMinimapCrashPoints() {
    return wrecks.map((w) => ({
      x: w.mesh.position.x,
      z: w.mesh.position.z
    }));
  }

  return {
    wrecks,
    resolveCollisions,
    update,
    reset,
    getSevereCrashCount: () => severeCrashCount,
    getMinimapCrashPoints
  };
}
