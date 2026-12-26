import * as THREE from 'three';

/**
 * Auto-probed custom horn filenames under public/audio/ (served by Vite at /audio/<name>)
 * Missing files are silently skipped; falls back to synthesized Web Audio horns if none exist.
 */
export const DEFAULT_CUSTOM_HORN_FILES = [
  'horn.mp3',
  'horn.wav',
  'horn1.mp3',
  'horn2.mp3',
  'horn3.mp3',
  'horn4.mp3',
  'horn5.mp3',
  'horn1.wav',
  'horn2.wav',
  'horn3.wav',
  'horn4.wav',
  'horn5.wav'
];

/**
 * 3D Spatial Audio System (Web Audio API + Three.js PositionalAudio)
 * - Auto-loads custom horn audio files from public/audio/ into PositionalAudio
 * - Randomizes playbackRate (0.94 ~ 1.06) per honk for natural acoustic variety
 * - Safe fallback to procedural synthesized Web Audio horns if no files are present
 */
export function createAudioSystem(camera) {
  let listener = null;
  let ctx = null;
  let unlocked = false;
  const buffers = {};
  const spatialPool = [];
  let directWhistle = null;

  const customHornBuffers = [];
  let autoProbeStarted = false;

  function ensureInit() {
    if (listener) return true;
    try {
      listener = new THREE.AudioListener();
      camera.add(listener);
      ctx = listener.context;
      buildAllBuffers();
      for (let i = 0; i < 16; i++) {
        const pa = new THREE.PositionalAudio(listener);
        pa.setRefDistance(7);
        pa.setMaxDistance(75);
        pa.setRolloffFactor(1.35);
        pa.setDistanceModel('inverse');
        spatialPool.push({ pa, busyUntil: 0 });
      }
      directWhistle = new THREE.Audio(listener);
      return true;
    } catch (_err) {
      return false;
    }
  }

  /**
   * Silently probe public/audio/ for any supported custom horn audio files
   */
  async function probePublicCustomHorns() {
    if (autoProbeStarted) return;
    autoProbeStarted = true;
    if (!ensureInit() || !ctx) return;

    const loaded = [];
    await Promise.all(
      DEFAULT_CUSTOM_HORN_FILES.map(async (fileName) => {
        try {
          const base = (import.meta.env && import.meta.env.BASE_URL) || './';
          const url = `${base.endsWith('/') ? base : `${base}/`}audio/${fileName}`;
          const res = await fetch(url, { cache: 'no-cache' });
          if (!res.ok) return;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          // Guard against Vite SPA HTML fallback for non-existent static files
          if (ct.includes('text/html')) return;
          const arrBuf = await res.arrayBuffer();
          if (!arrBuf || arrBuf.byteLength < 128) return;
          const audioBuf = await ctx.decodeAudioData(arrBuf.slice(0));
          if (audioBuf && audioBuf.duration > 0.02) {
            loaded.push(audioBuf);
          }
        } catch (_silentSkip) {
          // Silently skip missing or unreadable optional files
        }
      })
    );

    if (loaded.length > 0) {
      customHornBuffers.push(...loaded);
    }
  }

  function unlock() {
    if (!ensureInit()) return;
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
    probePublicCustomHorns();
  }

  function makeBuffer(duration, renderSample) {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      data[i] = Math.max(-1, Math.min(1, renderSample(t, duration, i)));
    }
    return buffer;
  }

  function richWave(freq, t) {
    const p = (t * freq) % 1;
    const saw = 2 * p - 1;
    const sq = p < 0.5 ? 1 : -1;
    return 0.55 * Math.sin(2 * Math.PI * freq * t) + 0.3 * saw + 0.15 * sq;
  }

  function buildAllBuffers() {
    buffers.horn_car = makeBuffer(0.36, (t, dur) => {
      const env = Math.min(1, t / 0.015) * Math.min(1, (dur - t) / 0.03);
      return env * 0.45 * (richWave(415, t) + richWave(512, t));
    });

    buffers.horn_bus = makeBuffer(0.50, (t, dur) => {
      const env = Math.min(1, t / 0.025) * Math.min(1, (dur - t) / 0.05);
      return env * 0.52 * (richWave(165, t) + 0.85 * richWave(208, t) + 0.4 * richWave(330, t));
    });

    buffers.horn_scooter = makeBuffer(0.30, (t) => {
      const gate = (t > 0.0 && t < 0.11) || (t > 0.15 && t < 0.29) ? 1 : 0;
      return gate * 0.42 * (richWave(710, t) + 0.8 * richWave(855, t));
    });

    let lpState = 0;
    buffers.brake_screech = makeBuffer(0.46, (t, dur) => {
      const env = Math.min(1, t / 0.02) * Math.pow(1 - t / dur, 0.45);
      const f1 = 1680 - t * 620 + Math.sin(t * 95) * 85;
      const f2 = 2340 - t * 780;
      const noise = Math.random() * 2 - 1;
      lpState = lpState * 0.72 + noise * 0.28;
      const squeal =
        0.52 * Math.sin(2 * Math.PI * f1 * t) +
        0.34 * Math.sin(2 * Math.PI * f2 * t) +
        0.32 * (noise - lpState);
      return env * 0.55 * squeal;
    });

    buffers.whistle_stop = makeBuffer(0.52, (t, dur) => {
      const env = Math.min(1, t / 0.012) * Math.min(1, (dur - t) / 0.04);
      const pea = 0.62 + 0.38 * Math.sin(2 * Math.PI * 34 * t);
      const air = (Math.random() * 2 - 1) * 0.12;
      const tone =
        0.65 * Math.sin(2 * Math.PI * 2840 * t) +
        0.42 * Math.sin(2 * Math.PI * 3110 * t) +
        air;
      return env * pea * 0.42 * tone;
    });

    buffers.whistle_go = makeBuffer(0.44, (t) => {
      let env = 0;
      if (t < 0.14) {
        env = Math.min(1, t / 0.01) * Math.min(1, (0.14 - t) / 0.02);
      } else if (t >= 0.19 && t < 0.43) {
        env = Math.min(1, (t - 0.19) / 0.01) * Math.min(1, (0.43 - t) / 0.03);
      }
      const pea = 0.64 + 0.36 * Math.sin(2 * Math.PI * 36 * t);
      const tone =
        0.65 * Math.sin(2 * Math.PI * 2980 * t) +
        0.4 * Math.sin(2 * Math.PI * 3240 * t) +
        (Math.random() * 2 - 1) * 0.1;
      return env * pea * 0.4 * tone;
    });

    buffers.crash_minor = makeBuffer(0.36, (t, dur) => {
      const env = Math.exp(-t * 11.5) * (1 - t / dur);
      const thud = Math.sin(2 * Math.PI * (145 * Math.exp(-t * 6)) * t);
      const clang = Math.sin(2 * Math.PI * 780 * t) * Math.exp(-t * 22);
      const crunch = (Math.random() * 2 - 1) * 0.65;
      return env * 0.72 * (0.55 * thud + 0.35 * clang + 0.45 * crunch);
    });

    buffers.crash_severe = makeBuffer(0.95, (t, dur) => {
      const boomEnv = Math.exp(-t * 4.5);
      const boom = Math.sin(2 * Math.PI * (92 * Math.exp(-t * 3.2)) * t) * boomEnv;
      const metalEnv = Math.exp(-t * 3.2) * (1 - t / dur);
      const metal = (Math.random() * 2 - 1) * metalEnv;
      const shardGate = Math.sin(t * 210) > 0.65 ? 1 : 0.2;
      const glass =
        Math.sin(2 * Math.PI * (3400 + (t * 1700) % 1400) * t) *
        shardGate *
        Math.exp(-t * 5.0);
      return 0.88 * (0.65 * boom + 0.55 * metal + 0.28 * glass);
    });
  }

  function playWhistle(cmd) {
    unlock();
    if (!unlocked || !directWhistle || !ctx) return;
    const buf = cmd === 'STOP' ? buffers.whistle_stop : buffers.whistle_go;
    if (!buf) return;
    try {
      if (directWhistle.isPlaying) directWhistle.stop();
      directWhistle.setBuffer(buf);
      directWhistle.setVolume(0.5);
      directWhistle.play();
    } catch (_e) {}
  }

  function playSpatialBuffer(targetObj, buf, volume = 0.75, playbackRate = 1.0) {
    if (!unlocked) unlock();
    if (!listener || !ctx || !buf || !targetObj) return;

    const now = ctx.currentTime;
    let slot = spatialPool.find((s) => now >= s.busyUntil && !s.pa.isPlaying);
    if (!slot) {
      slot = spatialPool.reduce((a, b) => (a.busyUntil < b.busyUntil ? a : b));
      try {
        if (slot.pa.isPlaying) slot.pa.stop();
      } catch (_e) {}
    }

    try {
      if (slot.pa.parent) slot.pa.parent.remove(slot.pa);
      targetObj.add(slot.pa);
      slot.pa.position.set(0, 1.0, 0);
      slot.pa.setBuffer(buf);
      slot.pa.setVolume(volume);
      slot.pa.setPlaybackRate(playbackRate);
      slot.pa.play();
      slot.busyUntil = now + buf.duration / Math.max(0.5, playbackRate) + 0.05;
    } catch (_e) {}
  }

  function playSpatial(targetObj, soundKey, volume = 0.75, playbackRate = 1.0) {
    if (!ensureInit()) return;
    const buf = buffers[soundKey];
    if (!buf) return;
    playSpatialBuffer(targetObj, buf, volume, playbackRate);
  }

  function playHornForVehicle(vehicle) {
    if (!ensureInit()) return;
    const rate = 0.94 + Math.random() * 0.12; // 0.94 ~ 1.06

    if (customHornBuffers.length > 0) {
      const customBuf = customHornBuffers[Math.floor(Math.random() * customHornBuffers.length)];
      playSpatialBuffer(vehicle.mesh, customBuf, 0.78, rate);
      return;
    }

    let key = 'horn_car';
    let synthRate = rate;
    if (vehicle.type === 'bus') {
      key = 'horn_bus';
    } else if (vehicle.type === 'scooter' || vehicle.type === 'delivery') {
      key = 'horn_scooter';
    } else if (vehicle.type === 'bike') {
      key = 'horn_scooter';
      synthRate = 1.32;
    }
    playSpatialBuffer(vehicle.mesh, buffers[key], 0.72, synthRate);
  }

  return {
    unlock,
    playWhistle,
    playSpatial,
    playHornForVehicle,
    probePublicCustomHorns
  };
}
