import * as THREE from 'three';

/**
 * Road & Intersection Constants (World meters: +X = East, -X = West, -Z = North, +Z = South)
 */
export const MAP_EXTENT = 90; // Ground plane [-90, 90] => 180m x 180m
export const PLAY_BOUNDS = 42; // Officer walkable range [-42, 42]

const DEG = Math.PI / 180;
const NE_ANGLE = -38 * DEG;
export const AXIS_NE = { x: Math.cos(NE_ANGLE), z: Math.sin(NE_ANGLE) }; // (+0.788, -0.616)

const E_ANGLE = 10 * DEG;
export const AXIS_E = { x: Math.cos(E_ANGLE), z: Math.sin(E_ANGLE) }; // (+0.985, +0.174)
export const ANCHOR_E = { x: 13.0, z: 2.8 };

const SE_ANGLE = 48 * DEG;
export const AXIS_SE = { x: Math.cos(SE_ANGLE), z: Math.sin(SE_ANGLE) }; // (+0.669, +0.743)
export const ANCHOR_SE = { x: 11.5, z: 11.5 };

export const WAITING_BOXES = {
  SE: { id: 'WB_SE', label: '東南側機車待轉格（往羅斯福路北）', x: 11.4, z: 11.4, w: 3.4, d: 2.6, heading: 0, phaseGroup: 'NS' },
  NE: { id: 'WB_NE', label: '東北側機車待轉格（往福和橋西）', x: 11.2, z: -10.4, w: 2.6, d: 3.2, heading: Math.PI / 2, phaseGroup: 'EW' },
  SW: { id: 'WB_SW', label: '西南側機車待轉格（往基隆路東北）', x: -11.4, z: 10.4, w: 2.6, d: 3.2, heading: -Math.PI * 0.35, phaseGroup: 'EW' },
  NW: { id: 'WB_NW', label: '西北側機車待轉格（往羅斯福路南）', x: -11.4, z: -11.0, w: 3.2, d: 2.6, heading: Math.PI, phaseGroup: 'NS' }
};

export const STOP_ZONES_DEF = [
  { id: 'ZONE_N_GEN', label: '羅斯福路北段（往南一般車道）', x: -8.5, z: -23.5, w: 8.6, d: 8.0, rotY: Math.PI, phaseGroup: 'NS' },
  { id: 'ZONE_N_BUS', label: '羅斯福路北段（往南公車專用道）', x: -2.0, z: -23.5, w: 3.4, d: 8.0, rotY: Math.PI, phaseGroup: 'NS' },
  { id: 'ZONE_S_GEN', label: '羅斯福路南段（往北一般車道）', x: 8.5, z: 23.5, w: 8.6, d: 8.0, rotY: 0, phaseGroup: 'NS' },
  { id: 'ZONE_S_BUS', label: '羅斯福路南段（往北公車專用道）', x: 2.0, z: 23.5, w: 3.4, d: 8.0, rotY: 0, phaseGroup: 'NS' },
  { id: 'ZONE_W_FUHE', label: '福和橋下橋處（往東／東北車道）', x: -23.5, z: 5.3, w: 9.2, d: 8.0, rotY: -Math.PI / 2, phaseGroup: 'EW' },
  {
    id: 'ZONE_NE_KEELUNG',
    label: '基隆路四段（往西南進城車道）',
    x: AXIS_NE.x * 26.5 - (-AXIS_NE.z) * 4.8,
    z: AXIS_NE.z * 26.5 - AXIS_NE.x * 4.8,
    w: 8.4,
    d: 8.0,
    rotY: Math.atan2(-AXIS_NE.x, -AXIS_NE.z) + Math.PI,
    phaseGroup: 'EW'
  },
  {
    id: 'ZONE_E_ALLEY',
    label: '東側小岔路（144巷匯入處）',
    x: ANCHOR_E.x + AXIS_E.x * 13.5 - (-AXIS_E.z) * 2.0,
    z: ANCHOR_E.z + AXIS_E.z * 13.5 - AXIS_E.x * 2.0,
    w: 4.2,
    d: 6.5,
    rotY: Math.atan2(-AXIS_E.x, -AXIS_E.z) + Math.PI,
    phaseGroup: 'SIDE'
  },
  {
    id: 'ZONE_SE_ALLEY',
    label: '東南斜交岔路（119巷匯入處）',
    x: ANCHOR_SE.x + AXIS_SE.x * 14.0 - (-AXIS_SE.z) * 2.1,
    z: ANCHOR_SE.z + AXIS_SE.z * 14.0 - AXIS_SE.x * 2.1,
    w: 4.4,
    d: 6.5,
    rotY: Math.atan2(-AXIS_SE.x, -AXIS_SE.z) + Math.PI,
    phaseGroup: 'SIDE'
  }
];

/**
 * Create a realistic tiled Taiwanese building facade CanvasTexture (ceramic tiles, aluminum windows, balconies)
 */
function createTaiwanFacadeTexture(baseHex, groutHex, floors = 4, cols = 4, accentHex = '#475569') {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Ceramic tile base
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle tile grid (台灣常見二丁掛／方塊磁磚)
  ctx.strokeStyle = groutHex;
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 0; x < w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Slight weathering streaks under floor slabs
  const floorH = h / floors;
  const colW = w / cols;
  for (let f = 0; f < floors; f++) {
    const fy = f * floorH;
    // Floor slab ledge
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.fillRect(0, fy, w, 6);

    for (let col = 0; col < cols; col++) {
      const wx = col * colW + colW * 0.16;
      const ww = colW * 0.68;
      const wy = fy + floorH * 0.22;
      const wh = floorH * 0.52;

      // Aluminum window frame
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Dark tinted glass pane with soft sky reflection gradient
      const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      g.addColorStop(0, '#1e3a5f');
      g.addColorStop(0.55, '#0f2744');
      g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, ww, wh);

      // Diagonal reflection sheen
      ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
      ctx.beginPath();
      ctx.moveTo(wx + 2, wy + 2);
      ctx.lineTo(wx + ww * 0.5, wy + 2);
      ctx.lineTo(wx + 2, wy + wh * 0.55);
      ctx.closePath();
      ctx.fill();

      // Center aluminum mullion
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(wx + ww * 0.48, wy, 3, wh);
      ctx.fillRect(wx, wy + wh * 0.52, ww, 2);

      // Balcony railing bars below window
      ctx.fillStyle = accentHex;
      ctx.fillRect(wx - 2, wy + wh + 5, ww + 4, 3);
      for (let rx = wx; rx <= wx + ww; rx += 7) {
        ctx.fillRect(rx, wy + wh + 5, 2, floorH * 0.18);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Create Traditional Chinese Glowing Shop Sign Texture (Horizontal or Vertical)
 */
function createShopSignTexture(text, bgHex, textHex = '#ffffff', borderHex = '#fde047', vertical = false) {
  const c = document.createElement('canvas');
  c.width = vertical ? 128 : 384;
  c.height = vertical ? 384 : 112;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    const chars = Array.from(text);
    const fontSize = Math.min(62, Math.floor((c.height - 36) / Math.max(1, chars.length)));
    ctx.font = `900 ${fontSize}px "Microsoft JhengHei", "PingFang TC", sans-serif`;
    const step = (c.height - 32) / chars.length;
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, c.width / 2, 16 + step * (idx + 0.5));
    });
  } else {
    ctx.font = '900 54px "Microsoft JhengHei", "PingFang TC", sans-serif';
    ctx.fillText(text, c.width / 2, c.height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Create weathered high-res asphalt & Gongguan road markings texture (2048 x 2048)
 */
function createIntersectionTexture(renderer) {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const scale = size / (MAP_EXTENT * 2);
  const cx = size / 2;
  const cy = size / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 1. Concrete Sidewalk Paving Base (溫暖紅磚／灰白交錯台北人行道)
  ctx.fillStyle = '#a3acb8';
  ctx.fillRect(-MAP_EXTENT, -MAP_EXTENT, MAP_EXTENT * 2, MAP_EXTENT * 2);

  // Sidewalk brick tile pattern
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
  ctx.lineWidth = 0.14;
  for (let i = -MAP_EXTENT; i <= MAP_EXTENT; i += 2.0) {
    ctx.beginPath();
    ctx.moveTo(i, -MAP_EXTENT);
    ctx.lineTo(i, MAP_EXTENT);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-MAP_EXTENT, i);
    ctx.lineTo(MAP_EXTENT, i);
    ctx.stroke();
  }

  // Warm NTU Campus lawn behind NW wall
  ctx.fillStyle = '#4f824e';
  ctx.fillRect(-MAP_EXTENT, -MAP_EXTENT, MAP_EXTENT - 17.5, MAP_EXTENT - 14.5);

  // Helper to paint rotated strip
  const fillRoadArm = (ax, az, angleRad, lenStart, lenEnd, width, color = '#2f353e') => {
    ctx.save();
    ctx.translate(ax, az);
    ctx.rotate(angleRad);
    ctx.fillStyle = color;
    ctx.fillRect(lenStart, -width / 2, lenEnd - lenStart, width);
    ctx.restore();
  };

  // 2. Sidewalk Curbs + Asphalt Roadway
  const asphalt = '#2c323b';
  const curbLine = '#d4dbe4';

  fillRoadArm(0, 0, Math.PI / 2, -MAP_EXTENT, MAP_EXTENT, 27.6, curbLine);
  fillRoadArm(0, 0, Math.PI, 0, MAP_EXTENT, 21.6, curbLine);
  fillRoadArm(0, 0, NE_ANGLE, 0, MAP_EXTENT * 1.3, 19.6, curbLine);
  fillRoadArm(ANCHOR_E.x, ANCHOR_E.z, E_ANGLE, 0, MAP_EXTENT, 9.3, curbLine);
  fillRoadArm(ANCHOR_SE.x, ANCHOR_SE.z, SE_ANGLE, 0, MAP_EXTENT, 9.7, curbLine);

  // Central expanded intersection asphalt box
  ctx.fillStyle = asphalt;
  ctx.beginPath();
  ctx.moveTo(-19, -18);
  ctx.lineTo(15, -20);
  ctx.lineTo(24, -8);
  ctx.lineTo(22, 6);
  ctx.lineTo(21, 18);
  ctx.lineTo(13, 21);
  ctx.lineTo(-15, 19);
  ctx.lineTo(-20, 10);
  ctx.lineTo(-20, -10);
  ctx.closePath();
  ctx.fill();

  fillRoadArm(0, 0, Math.PI / 2, -MAP_EXTENT, MAP_EXTENT, 26.0, asphalt);
  fillRoadArm(0, 0, Math.PI, 0, MAP_EXTENT, 20.0, asphalt);
  fillRoadArm(0, 0, NE_ANGLE, 0, MAP_EXTENT * 1.3, 18.0, asphalt);
  fillRoadArm(ANCHOR_E.x, ANCHOR_E.z, E_ANGLE, 0, MAP_EXTENT, 8.0, asphalt);
  fillRoadArm(ANCHOR_SE.x, ANCHOR_SE.z, SE_ANGLE, 0, MAP_EXTENT, 8.4, asphalt);

  // 2b. Subtle Asphalt Grain Noise & Tire-Track Wear (柏油微粒雜訊與車轍感)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const nx = (rand() - 0.5) * 140;
    const nz = (rand() - 0.5) * 140;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(nx, nz, 0.45 + rand() * 0.7, 0.45 + rand() * 0.7);
  }

  // Subtle darker wheel-rut tracks along main lanes
  ctx.fillStyle = 'rgba(15, 20, 28, 0.22)';
  for (const lx of [-9.6, -6.2, -2.0, 2.0, 6.2, 9.6]) {
    ctx.fillRect(lx - 0.75, -MAP_EXTENT, 0.35, MAP_EXTENT * 2);
    ctx.fillRect(lx + 0.40, -MAP_EXTENT, 0.35, MAP_EXTENT * 2);
  }
  for (const lz of [-5.6, -2.4, 2.4, 5.6]) {
    ctx.fillRect(-MAP_EXTENT, lz - 0.7, MAP_EXTENT - 16, 0.35);
    ctx.fillRect(-MAP_EXTENT, lz + 0.35, MAP_EXTENT - 16, 0.35);
  }

  // 3. Dedicated Central Bus-Only Lane (羅斯福路中央公車專用道)
  ctx.fillStyle = '#243c59';
  ctx.fillRect(-3.7, -MAP_EXTENT, 3.4, MAP_EXTENT - 19.5);
  ctx.fillRect(0.3, -MAP_EXTENT, 3.4, MAP_EXTENT - 19.5);
  ctx.fillRect(-3.7, 19.5, 3.4, MAP_EXTENT - 19.5);
  ctx.fillRect(0.3, 19.5, 3.4, MAP_EXTENT - 19.5);

  ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
  ctx.fillRect(-3.7, -14.5, 7.4, 29.0);

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 0.22;
  for (const zRange of [[-MAP_EXTENT, -19.5], [19.5, MAP_EXTENT]]) {
    ctx.beginPath();
    ctx.moveTo(-0.14, zRange[0]);
    ctx.lineTo(-0.14, zRange[1]);
    ctx.moveTo(0.14, zRange[0]);
    ctx.lineTo(0.14, zRange[1]);
    ctx.stroke();
  }

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 0.28;
  for (const xEdge of [-3.7, 3.7]) {
    ctx.beginPath();
    ctx.moveTo(xEdge, -MAP_EXTENT);
    ctx.lineTo(xEdge, -19.5);
    ctx.moveTo(xEdge, 19.5);
    ctx.lineTo(xEdge, MAP_EXTENT);
    ctx.stroke();
  }

  ctx.save();
  ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.font = 'bold 1.5px "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const zPos of [-28, -48, 28, 48]) {
    ctx.fillText('公車', 2.0, zPos - 1.0);
    ctx.fillText('專用', 2.0, zPos + 1.0);
    ctx.save();
    ctx.translate(-2.0, zPos);
    ctx.rotate(Math.PI);
    ctx.fillText('公車', 0, -1.0);
    ctx.fillText('專用', 0, 1.0);
    ctx.restore();
  }
  ctx.restore();

  // 4. Roosevelt Rd General Lane Dividers & Stop Lines
  const drawDashedLine = (x1, z1, x2, z2, color = '#f1f5f9', width = 0.2, dash = [2.2, 2.2]) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x1, z1);
    ctx.lineTo(x2, z2);
    ctx.stroke();
    ctx.restore();
  };

  for (const sign of [-1, 1]) {
    const zStart = sign < 0 ? -MAP_EXTENT : 19.5;
    const zEnd = sign < 0 ? -19.5 : MAP_EXTENT;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-4.3, zStart, 0.6, zEnd - zStart);
    ctx.fillRect(3.7, zStart, 0.6, zEnd - zStart);

    drawDashedLine(-7.9, zStart, -7.9, zEnd);
    drawDashedLine(7.9, zStart, 7.9, zEnd);
    drawDashedLine(-10.8, zStart, -10.8, zEnd, '#e2e8f0', 0.18, []);
    drawDashedLine(10.8, zStart, 10.8, zEnd, '#e2e8f0', 0.18, []);
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-13.0, -19.8, 12.7, 0.55);
  ctx.fillRect(0.3, 19.25, 12.7, 0.55);

  // 5. West Arm (福和橋下橋處)
  ctx.save();
  ctx.rotate(Math.PI);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(19.5, -0.6, MAP_EXTENT - 19.5, 1.2);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 0.22;
  ctx.strokeRect(19.5, -0.6, MAP_EXTENT - 19.5, 1.2);
  for (const zOff of [-4.0, 4.0]) drawDashedLine(19.5, zOff, MAP_EXTENT, zOff);
  for (const zOff of [-7.1, 7.1]) drawDashedLine(19.5, zOff, MAP_EXTENT, zOff, '#e2e8f0', 0.18, []);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(19.25, -10.0, 0.55, 9.4);
  ctx.restore();

  // 6. NE Arm (基隆路四段)
  ctx.save();
  ctx.rotate(NE_ANGLE);
  ctx.fillStyle = '#e7d3b0';
  ctx.fillRect(23.2, -1.0, MAP_EXTENT * 1.2, 2.0);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 0.24;
  ctx.strokeRect(23.2, -1.0, MAP_EXTENT * 1.2, 2.0);
  for (const off of [-4.1, 4.1]) drawDashedLine(23.2, off, MAP_EXTENT * 1.2, off);
  for (const off of [-6.8, 6.8]) drawDashedLine(23.2, off, MAP_EXTENT * 1.2, off, '#e2e8f0', 0.18, []);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(22.8, -9.0, 0.55, 8.0);
  ctx.restore();

  // 7. East & SE Diagonal Small Branch Roads
  const drawSmallBranchMarkings = (anchor, angle, halfW, stopDist) => {
    ctx.save();
    ctx.translate(anchor.x, anchor.z);
    ctx.rotate(angle);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.moveTo(stopDist, -0.12);
    ctx.lineTo(MAP_EXTENT, -0.12);
    ctx.moveTo(stopDist, 0.12);
    ctx.lineTo(MAP_EXTENT, 0.12);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(stopDist - 0.45, -halfW, 0.45, halfW);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(stopDist - 3.6, -halfW + 0.3, 2.6, halfW * 2 - 0.6);
    ctx.fillStyle = '#f8fafc';
    for (let y = -halfW + 0.6; y <= halfW - 0.9; y += 0.95) {
      ctx.fillRect(stopDist - 3.45, y, 2.3, 0.5);
    }
    ctx.restore();
  };
  drawSmallBranchMarkings(ANCHOR_E, E_ANGLE, 4.0, 10.2);
  drawSmallBranchMarkings(ANCHOR_SE, SE_ANGLE, 4.2, 10.6);

  // 8. East / SE Green Traffic Islands
  const drawGreenIsland = (pts) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = '#65a30d';
    ctx.fill();
    ctx.lineWidth = 0.45;
    ctx.strokeStyle = '#d4dbe4';
    ctx.stroke();
    ctx.restore();
  };
  drawGreenIsland([
    [13.8, 13.8],
    [15.0, 7.2],
    [20.2, 8.2],
    [21.5, 13.5],
    [17.2, 17.5]
  ]);
  drawGreenIsland([
    [15.6, -2.2],
    [22.5, -7.2],
    [23.8, -0.5]
  ]);

  // 9. Main Pedestrian Zebra Crosswalks (綠底防滑斑馬線紋理)
  const drawZebraCrosswalk = (cx0, cz0, rot, length, depth) => {
    ctx.save();
    ctx.translate(cx0, cz0);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(21, 128, 61, 0.72)';
    ctx.fillRect(-length / 2, -depth / 2, length, depth);
    ctx.fillStyle = '#f1f5f9';
    const step = 1.25;
    for (let x = -length / 2 + 0.4; x <= length / 2 - 0.8; x += step) {
      ctx.fillRect(x, -depth / 2 + 0.25, 0.68, depth - 0.5);
    }
    ctx.restore();
  };

  drawZebraCrosswalk(0, -16.5, 0, 25.4, 3.8);
  drawZebraCrosswalk(0, 16.5, 0, 25.4, 3.8);
  drawZebraCrosswalk(-16.5, 0, Math.PI / 2, 19.4, 3.8);
  drawZebraCrosswalk(AXIS_NE.x * 20.0, AXIS_NE.z * 20.0, NE_ANGLE + Math.PI / 2, 17.4, 3.6);

  // 10. Curved Turning Guide Dashes
  ctx.save();
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
  ctx.lineWidth = 0.18;
  ctx.setLineDash([1.1, 1.3]);
  ctx.beginPath();
  ctx.moveTo(-14.5, 2.4);
  ctx.quadraticCurveTo(1.5, 2.0, AXIS_NE.x * 18 + 1.6, AXIS_NE.z * 18 + 2.0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(AXIS_NE.x * 18 - 1.6, AXIS_NE.z * 18 - 2.0);
  ctx.quadraticCurveTo(-1.0, -2.5, -14.5, -2.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6.2, 14.5);
  ctx.quadraticCurveTo(4.5, -1.8, -14.5, -2.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6.2, -14.5);
  ctx.quadraticCurveTo(-4.0, 2.5, AXIS_NE.x * 18 + 1.6, AXIS_NE.z * 18 + 2.0);
  ctx.stroke();
  ctx.restore();

  // 11. Four Scooter Waiting Boxes (機車待轉格)
  for (const key of Object.keys(WAITING_BOXES)) {
    const wb = WAITING_BOXES[key];
    ctx.save();
    ctx.translate(wb.x, wb.z);
    ctx.fillStyle = key === 'SE' ? 'rgba(250, 204, 21, 0.24)' : 'rgba(248, 250, 252, 0.15)';
    ctx.fillRect(-wb.w / 2, -wb.d / 2, wb.w, wb.d);
    ctx.lineWidth = 0.24;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(-wb.w / 2, -wb.d / 2, wb.w, wb.d);

    ctx.rotate(-wb.heading);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 0.95px "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('待轉區', 0, 0);
    ctx.restore();
  }

  // 12. Lane Directional Arrows
  const drawArrow = (x, z, rot, type = 'straight') => {
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
    ctx.fillRect(-0.18, -1.2, 0.36, 2.4);
    if (type === 'straight' || type === 'left-straight') {
      ctx.beginPath();
      ctx.moveTo(0, -2.1);
      ctx.lineTo(-0.65, -1.1);
      ctx.lineTo(0.65, -1.1);
      ctx.closePath();
      ctx.fill();
    }
    if (type === 'left' || type === 'left-straight') {
      ctx.fillRect(-0.9, -0.4, 0.8, 0.34);
      ctx.beginPath();
      ctx.moveTo(-1.45, -0.23);
      ctx.lineTo(-0.85, -0.72);
      ctx.lineTo(-0.85, 0.26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  drawArrow(-6.2, -24.5, Math.PI, 'left-straight');
  drawArrow(-9.6, -24.5, Math.PI, 'straight');
  drawArrow(-2.0, -24.5, Math.PI, 'straight');
  drawArrow(6.2, 24.5, 0, 'left-straight');
  drawArrow(9.6, 24.5, 0, 'straight');
  drawArrow(2.0, 24.5, 0, 'straight');
  drawArrow(-24.5, 2.4, Math.PI / 2, 'left-straight');
  drawArrow(-24.5, 5.6, Math.PI / 2, 'straight');

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (renderer && renderer.capabilities) {
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  texture.needsUpdate = true;
  return texture;
}

function createZonePadTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(8, 8, 112, 112);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.moveTo(64, 22);
  ctx.lineTo(96, 58);
  ctx.lineTo(76, 58);
  ctx.lineTo(76, 102);
  ctx.lineTo(52, 102);
  ctx.lineTo(52, 58);
  ctx.lineTo(32, 58);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build Detailed Stylized Low-Poly Taiwan Streetscape & Comprehensive Static Colliders List
 */
function buildTaiwanStreetscape(scene, eveningLights) {
  const envGroup = new THREE.Group();
  const colliders = []; // 2D AABB list: { minX, maxX, minZ, maxZ, tag }

  const registerBoxCollider = (cx, cz, w, d, tag = 'obstacle') => {
    colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      tag
    });
  };

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
  const icoGeo = new THREE.IcosahedronGeometry(1, 1);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85, metalness: 0.05 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.85 });
  const glassShopMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.4 });
  const shelterGlassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.44
  });
  const acUnitMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6, metalness: 0.25 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.88, metalness: 0.05 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.9 });
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.88 });

  const addMesh = (parent, geo, mat, sx, sy, sz, x, y, z, castShadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Multi-layered Rounded Low-Poly Tree with Tree Pit (多層次圓潤樹冠＋樹穴)
  const addStylizedTree = (x, z, isPalm = false, withCollider = true) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Stone tree pit & soil
    addMesh(g, boxGeo, concreteMat, 1.55, 0.18, 1.55, 0, 0.09, 0, false);
    addMesh(g, boxGeo, soilMat, 1.25, 0.2, 1.25, 0, 0.11, 0, false);

    if (isPalm) {
      // NTU Royal Palm (台大椰子樹)
      addMesh(g, cylGeo, palmTrunkMat, 0.24, 6.4, 0.24, 0, 3.2, 0);
      addMesh(g, cylGeo, new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.75 }), 0.26, 0.8, 0.26, 0, 6.5, 0);
      const frondMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.72 });
      const frondLightMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.7 });
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(boxGeo, i % 2 === 0 ? frondMat : frondLightMat);
        frond.scale.set(0.42, 0.12, 2.35);
        frond.position.set(Math.sin(ang) * 1.15, 6.75, Math.cos(ang) * 1.15);
        frond.rotation.y = ang;
        frond.rotation.x = 0.26;
        frond.castShadow = true;
        g.add(frond);
      }
    } else {
      // Layered rounded canopy (多層次漸層綠葉圓潤樹冠)
      addMesh(g, cylGeo, trunkMat, 0.22, 2.5, 0.22, 0, 1.25, 0);
      const greens = [0x166534, 0x15803d, 0x22c55e, 0x4ade80];
      const clusters = [
        { ox: 0, oy: 3.55, oz: 0, r: 1.55, c: greens[0] },
        { ox: -0.9, oy: 3.15, oz: 0.5, r: 1.05, c: greens[1] },
        { ox: 0.85, oy: 3.25, oz: -0.45, r: 1.1, c: greens[1] },
        { ox: 0.15, oy: 4.35, oz: 0.2, r: 1.12, c: greens[2] },
        { ox: -0.35, oy: 4.1, oz: -0.55, r: 0.88, c: greens[3] }
      ];
      for (const cl of clusters) {
        const mat = new THREE.MeshStandardMaterial({ color: cl.c, roughness: 0.82, flatShading: true });
        addMesh(g, icoGeo, mat, cl.r, cl.r * 0.88, cl.r, cl.ox, cl.oy, cl.oz);
      }
    }

    envGroup.add(g);
    if (withCollider) {
      registerBoxCollider(x, z, 1.45, 1.45, 'tree_pit');
    }
  };

  /**
   * Build Multi-Stage Taiwanese Commercial Building with Open 1F Arcade (騎樓), Pillars, Tiled 2F+, AC Units & Signs
   */
  const addTaiwanArcadeBuilding = ({
    x, z, w, h, d,
    tileBase, tileGrout, accent,
    arcadeSide, // 'N' | 'S' | 'E' | 'W' (which side has the open 1F walkway & pillars)
    horizSign,  // { text, bg, fg, border }
    vertSign    // { text, bg, fg, border }
  }) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const arcadeH = 3.8;
    const arcadeDepth = 2.6;
    const upperH = h - arcadeH;
    const facadeTex = createTaiwanFacadeTexture(tileBase, tileGrout, Math.max(2, Math.round(upperH / 3.4)), Math.max(2, Math.round(w / 3.5)), accent);
    const upperMat = new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.72, metalness: 0.08 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });

    // 1. Upper 2F+ building volume
    addMesh(g, boxGeo, upperMat, w, upperH, d, 0, arcadeH + upperH / 2, 0);
    // Roof parapet & rooftop water tank (台灣經典不鏽鋼水塔!)
    addMesh(g, boxGeo, roofMat, w + 0.3, 0.7, d + 0.3, 0, h + 0.35, 0);
    addMesh(g, cylGeo, steelMat, 0.9, 2.0, 0.9, -w * 0.2, h + 1.4, -d * 0.15);

    // 2. 1F Recessed Shop Core (so 1F arcade walkway is genuinely open!) + Arcade Pillars (騎樓柱體)
    let coreW = w;
    let coreD = d;
    let coreOX = 0;
    let coreOZ = 0;
    const pillarLocalPts = [];

    if (arcadeSide === 'N') {
      coreD = d - arcadeDepth;
      coreOZ = arcadeDepth / 2;
      const pz = -d / 2 + 0.45;
      for (let px = -w / 2 + 0.55; px <= w / 2 - 0.5; px += Math.max(3.2, (w - 1.1) / 3)) {
        pillarLocalPts.push([px, pz]);
      }
    } else if (arcadeSide === 'S') {
      coreD = d - arcadeDepth;
      coreOZ = -arcadeDepth / 2;
      const pz = d / 2 - 0.45;
      for (let px = -w / 2 + 0.55; px <= w / 2 - 0.5; px += Math.max(3.2, (w - 1.1) / 3)) {
        pillarLocalPts.push([px, pz]);
      }
    } else if (arcadeSide === 'E') {
      coreW = w - arcadeDepth;
      coreOX = -arcadeDepth / 2;
      const px = w / 2 - 0.45;
      for (let pz = -d / 2 + 0.55; pz <= d / 2 - 0.5; pz += Math.max(3.2, (d - 1.1) / 3)) {
        pillarLocalPts.push([px, pz]);
      }
    } else {
      // 'W'
      coreW = w - arcadeDepth;
      coreOX = arcadeDepth / 2;
      const px = -w / 2 + 0.45;
      for (let pz = -d / 2 + 0.55; pz <= d / 2 - 0.5; pz += Math.max(3.2, (d - 1.1) / 3)) {
        pillarLocalPts.push([px, pz]);
      }
    }

    // Recessed 1F storefront wall & dark glass windows
    const shopWallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 });
    addMesh(g, boxGeo, shopWallMat, coreW, arcadeH, coreD, coreOX, arcadeH / 2, coreOZ);
    addMesh(g, boxGeo, glassShopMat, coreW + 0.08, arcadeH * 0.68, coreD + 0.08, coreOX, arcadeH * 0.42, coreOZ, false);
    // Warm interior shop glow strip at 1F
    const shopGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.25,
      roughness: 0.4
    });
    addMesh(g, boxGeo, shopGlowMat, coreW * 0.72, 0.35, coreD + 0.12, coreOX, arcadeH * 0.82, coreOZ, false);
    eveningLights.push({ mat: shopGlowMat, dayIntensity: 0.2, nightIntensity: 1.1 });

    // Register recessed 1F shop interior collider
    registerBoxCollider(x + coreOX, z + coreOZ, coreW, coreD, 'building_core');

    // Place 1F Arcade Pillars + register every pillar collider!
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.78 });
    for (const [px, pz] of pillarLocalPts) {
      addMesh(g, boxGeo, pillarMat, 0.68, arcadeH, 0.68, px, arcadeH / 2, pz);
      registerBoxCollider(x + px, z + pz, 0.72, 0.72, 'arcade_pillar');
    }

    // 3. External AC Outdoor Units (冷氣室外機方塊) along upper facade
    const acFaceZ = arcadeSide === 'N' ? -d / 2 - 0.22 : arcadeSide === 'S' ? d / 2 + 0.22 : 0;
    const acFaceX = arcadeSide === 'E' ? w / 2 + 0.22 : arcadeSide === 'W' ? -w / 2 - 0.22 : 0;
    for (let fy = arcadeH + 1.8; fy < h - 1.2; fy += 3.6) {
      if (arcadeSide === 'N' || arcadeSide === 'S') {
        addMesh(g, boxGeo, acUnitMat, 0.85, 0.62, 0.42, -w * 0.28, fy, acFaceZ);
        addMesh(g, boxGeo, acUnitMat, 0.85, 0.62, 0.42, w * 0.28, fy + 0.3, acFaceZ);
      } else {
        addMesh(g, boxGeo, acUnitMat, 0.42, 0.62, 0.85, acFaceX, fy, -d * 0.24);
        addMesh(g, boxGeo, acUnitMat, 0.42, 0.62, 0.85, acFaceX, fy + 0.3, d * 0.24);
      }
    }

    // 4. Horizontal Glowing Shop Signboard (橫式繁體中文店招)
    if (horizSign) {
      const sTex = createShopSignTexture(horizSign.text, horizSign.bg, horizSign.fg, horizSign.border, false);
      const sMat = new THREE.MeshStandardMaterial({
        map: sTex,
        emissiveMap: sTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.22,
        roughness: 0.35
      });
      eveningLights.push({ mat: sMat, dayIntensity: 0.2, nightIntensity: 0.95 });

      const signMesh = new THREE.Mesh(boxGeo, sMat);
      if (arcadeSide === 'N' || arcadeSide === 'S') {
        signMesh.scale.set(Math.min(w * 0.86, 8.6), 1.7, 0.26);
        signMesh.position.set(0, arcadeH + 0.65, arcadeSide === 'N' ? -d / 2 - 0.16 : d / 2 + 0.16);
      } else {
        signMesh.scale.set(0.26, 1.7, Math.min(d * 0.86, 8.6));
        signMesh.position.set(arcadeSide === 'E' ? w / 2 + 0.16 : -w / 2 - 0.16, arcadeH + 0.65, 0);
      }
      g.add(signMesh);
    }

    // 5. Vertical Protruding Taiwan Street Sign (直式發光招牌)
    if (vertSign) {
      const vTex = createShopSignTexture(vertSign.text, vertSign.bg, vertSign.fg, vertSign.border, true);
      const vMat = new THREE.MeshStandardMaterial({
        map: vTex,
        emissiveMap: vTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.25,
        roughness: 0.3
      });
      eveningLights.push({ mat: vMat, dayIntensity: 0.22, nightIntensity: 1.1 });

      const vMesh = new THREE.Mesh(boxGeo, vMat);
      if (arcadeSide === 'N' || arcadeSide === 'S') {
        vMesh.scale.set(0.24, 5.2, 1.45);
        vMesh.position.set(w * 0.36, arcadeH + 4.0, arcadeSide === 'N' ? -d / 2 - 0.95 : d / 2 + 0.95);
      } else {
        vMesh.scale.set(1.45, 5.2, 0.24);
        vMesh.position.set(arcadeSide === 'E' ? w / 2 + 0.95 : -w / 2 - 0.95, arcadeH + 4.0, -d * 0.32);
      }
      g.add(vMesh);
    }

    envGroup.add(g);
  };

  // === 1. NW Corner: NTU Red-Brick Campus Wall, Gatehouse, Brick Academic Building & Palm Trees ===
  // Red-brick campus wall with stone cap
  addMesh(envGroup, boxGeo, brickMat, 27, 1.85, 0.65, -33.5, 0.92, -14.2);
  addMesh(envGroup, boxGeo, concreteMat, 27.2, 0.22, 0.82, -33.5, 1.92, -14.2);
  addMesh(envGroup, boxGeo, brickMat, 0.65, 1.85, 29, -17.5, 0.92, -30.5);
  addMesh(envGroup, boxGeo, concreteMat, 0.82, 0.22, 29.2, -17.5, 1.92, -30.5);
  // Corner NTU brick gatehouse pillar
  addMesh(envGroup, boxGeo, brickMat, 3.2, 3.8, 3.2, -18.8, 1.9, -15.5);
  addMesh(envGroup, boxGeo, concreteMat, 3.7, 0.45, 3.7, -18.8, 4.0, -15.5);
  registerBoxCollider(-32.5, -30.5, 30.8, 33.2, 'ntu_campus');

  // NTU Academic red-brick building
  const ntuTex = createTaiwanFacadeTexture('#9a3b2c', '#7c2d12', 3, 5, '#78350f');
  addMesh(envGroup, boxGeo, new THREE.MeshStandardMaterial({ map: ntuTex, roughness: 0.82 }), 18, 12.5, 12, -33, 6.25, -32);
  addMesh(envGroup, boxGeo, concreteMat, 19, 1.0, 13, -33, 13.0, -32);

  for (let i = 0; i < 4; i++) {
    addStylizedTree(-21.5 - i * 5.5, -18.0, true, false);
    addStylizedTree(-21.5, -23.5 - i * 5.5, true, false);
  }

  // === 2. SW Corner: Shuiyuan Market & Gongguan Commercial Arcade (水源市場、手搖飲、便利商店、公館麵店) ===
  addTaiwanArcadeBuilding({
    x: -26.5, z: 24.5, w: 14.5, h: 16.5, d: 12.5,
    tileBase: '#0284c7', tileGrout: '#0369a1', accent: '#38bdf8',
    arcadeSide: 'N',
    horizSign: { text: '水源市場‧手搖飲', bg: '#0c4a6e', fg: '#ffffff', border: '#38bdf8' },
    vertSign: { text: '公館麵店', bg: '#b91c1c', fg: '#fef08a', border: '#ffffff' }
  });
  addTaiwanArcadeBuilding({
    x: -24.5, z: 39.5, w: 11.5, h: 19.5, d: 11.5,
    tileBase: '#e2e8f0', tileGrout: '#cbd5e1', accent: '#64748b',
    arcadeSide: 'E',
    horizSign: { text: '24H 便利商店', bg: '#15803d', fg: '#ffffff', border: '#f97316' },
    vertSign: { text: '藥局', bg: '#047857', fg: '#ffffff', border: '#a7f3d0' }
  });
  addTaiwanArcadeBuilding({
    x: -39.5, z: 24.0, w: 9.0, h: 14.0, d: 10.5,
    tileBase: '#f5e6d3', tileGrout: '#d6c3ac', accent: '#92400e',
    arcadeSide: 'N',
    horizSign: { text: '公館書局', bg: '#1d4ed8', fg: '#ffffff', border: '#fde047' },
    vertSign: null
  });

  // === 3. SE Corner: Gongguan South Arcade Shops ===
  addTaiwanArcadeBuilding({
    x: 26.5, z: 35.5, w: 14.0, h: 18.0, d: 12.0,
    tileBase: '#e7e5e4', tileGrout: '#d6d3d1', accent: '#57534e',
    arcadeSide: 'W',
    horizSign: { text: '公館牛肉麵', bg: '#991b1b', fg: '#fde047', border: '#ffffff' },
    vertSign: { text: '手搖飲', bg: '#d97706', fg: '#ffffff', border: '#fef08a' }
  });
  addTaiwanArcadeBuilding({
    x: 38.5, z: 21.0, w: 10.5, h: 15.5, d: 10.5,
    tileBase: '#dbeafe', tileGrout: '#bfdbfe', accent: '#3b82f6',
    arcadeSide: 'W',
    horizSign: { text: '台大藥局', bg: '#0f766e', fg: '#ffffff', border: '#5eead4' },
    vertSign: null
  });

  // === 4. NE Corner: Office / Bookshop / Convenience Store ===
  addTaiwanArcadeBuilding({
    x: 25.0, z: -36.0, w: 13.5, h: 21.5, d: 13.0,
    tileBase: '#cbd5e1', tileGrout: '#94a3b8', accent: '#475569',
    arcadeSide: 'W',
    horizSign: { text: '台大書局‧文具', bg: '#1e3a8a', fg: '#ffffff', border: '#60a5fa' },
    vertSign: { text: '便利商店', bg: '#ea580c', fg: '#ffffff', border: '#ffffff' }
  });
  addTaiwanArcadeBuilding({
    x: 40.5, z: -13.5, w: 11.0, h: 16.5, d: 10.5,
    tileBase: '#f1f5f9', tileGrout: '#cbd5e1', accent: '#64748b',
    arcadeSide: 'S',
    horizSign: { text: '公館咖啡‧影印', bg: '#4338ca', fg: '#fef08a', border: '#c7d2fe' },
    vertSign: null
  });

  // === 5. East & SE Green Traffic Island Planters + Layered Trees (大型花台與多層次行道樹) ===
  const addPlanterIsland = (x, z, w, d) => {
    addMesh(envGroup, boxGeo, concreteMat, w, 0.42, d, x, 0.21, z);
    addMesh(envGroup, boxGeo, new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.9 }), w - 0.35, 0.46, d - 0.35, x, 0.24, z, false);
    registerBoxCollider(x, z, w, d, 'planter');
  };
  addPlanterIsland(17.8, 12.2, 3.6, 4.4);
  addStylizedTree(17.8, 12.2, false, false);
  addPlanterIsland(20.5, -3.2, 3.2, 2.8);
  addStylizedTree(20.5, -3.2, false, false);

  // Sidewalk street trees (outside crosswalk corridors!)
  addStylizedTree(-16.0, 22.5, false, true);
  addStylizedTree(16.0, -25.0, false, true);
  addStylizedTree(-25.0, -12.6, false, true);

  // === 6. Detailed Bus-Only Lane Shelters (半透明玻璃頂棚、路線站牌、不鏽鋼欄杆、行人庇護島) ===
  const buildDetailedBusShelter = (x, z) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Raised bus boarding island curb
    addMesh(g, boxGeo, concreteMat, 0.9, 0.24, 10.5, 0, 0.12, 0, false);

    // Stainless steel support posts
    for (const pz of [-3.9, 0, 3.9]) {
      addMesh(g, cylGeo, steelMat, 0.08, 2.8, 0.08, 0, 1.45, pz);
    }

    // Semi-transparent tinted glass canopy & back windbreak glass
    addMesh(g, boxGeo, darkMetalMat, 1.55, 0.1, 9.2, 0, 2.86, 0);
    addMesh(g, boxGeo, shelterGlassMat, 1.42, 0.06, 8.8, 0, 2.82, 0, false);
    addMesh(g, boxGeo, shelterGlassMat, 0.08, 2.1, 7.6, 0, 1.55, 0, false);

    // Stainless steel safety railings (不鏽鋼欄杆)
    addMesh(g, cylGeo, steelMat, 0.04, 8.8, 0.04, 0, 0.92, 0).rotation.x = Math.PI / 2;
    addMesh(g, boxGeo, darkMetalMat, 0.42, 0.48, 2.4, 0, 0.44, -2.0); // Bench

    // Glowing Route Signboard (公車路線站牌)
    const rTex = createShopSignTexture('羅斯福路幹線 236', '#0369a1', '#ffffff', '#38bdf8', false);
    const rMat = new THREE.MeshStandardMaterial({
      map: rTex,
      emissiveMap: rTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.25,
      roughness: 0.3
    });
    eveningLights.push({ mat: rMat, dayIntensity: 0.2, nightIntensity: 0.95 });
    addMesh(g, boxGeo, rMat, 0.16, 1.45, 2.2, 0, 1.55, 2.0, false);

    envGroup.add(g);
    registerBoxCollider(x, z, 1.1, 9.8, 'bus_shelter');
  };
  buildDetailedBusShelter(-4.0, -28.0);
  buildDetailedBusShelter(4.0, 28.0);

  // Pedestrian Refuge Islands (行人庇護島 at North & South Roosevelt medians just outside crosswalks)
  const addRefugeIsland = (x, z) => {
    addMesh(envGroup, boxGeo, concreteMat, 0.8, 0.22, 2.4, x, 0.11, z, false);
    // Yellow/black safety bollards
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.2 });
    addMesh(envGroup, cylGeo, bollardMat, 0.11, 0.95, 0.11, x, 0.55, z - 0.85);
    addMesh(envGroup, cylGeo, bollardMat, 0.11, 0.95, 0.11, x, 0.55, z + 0.85);
    registerBoxCollider(x, z, 0.85, 2.4, 'refuge_island');
  };
  addRefugeIsland(0, -21.2);
  addRefugeIsland(0, 21.2);

  // === 7. Taipower Green Utility Transformer Boxes (台灣街頭綠色變電箱) ===
  const addTransformerBox = (x, z) => {
    const tMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55, metalness: 0.3 });
    addMesh(envGroup, boxGeo, concreteMat, 1.5, 0.22, 1.1, x, 0.11, z, false);
    addMesh(envGroup, boxGeo, tMat, 1.3, 1.35, 0.92, x, 0.88, z);
    // Hazard yellow stripe
    addMesh(envGroup, boxGeo, new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }), 1.32, 0.14, 0.94, x, 0.42, z, false);
    registerBoxCollider(x, z, 1.5, 1.1, 'transformer_box');
  };
  addTransformerBox(-15.8, -21.5);
  addTransformerBox(15.8, 22.8);

  // === 8. Fuhe Bridge Overhead Gantry + Median Divider Guardrail (分隔島護欄) ===
  const buildFuheGantry = () => {
    const g = new THREE.Group();
    g.position.set(-28.0, 0, 0);
    addMesh(g, cylGeo, darkMetalMat, 0.28, 7.2, 0.28, 0, 3.6, -10.8);
    addMesh(g, cylGeo, darkMetalMat, 0.28, 7.2, 0.28, 0, 3.6, 10.8);
    addMesh(g, boxGeo, darkMetalMat, 0.4, 0.42, 22.2, -0.28, 6.2, 0);

    registerBoxCollider(-28.0, -10.8, 0.8, 0.8, 'gantry_pole');
    registerBoxCollider(-28.0, 10.8, 0.8, 0.8, 'gantry_pole');

    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 128;
    const sctx = sc.getContext('2d');
    sctx.fillStyle = '#065f46';
    sctx.fillRect(0, 0, 512, 128);
    sctx.strokeStyle = '#ffffff';
    sctx.lineWidth = 6;
    sctx.strokeRect(6, 6, 500, 116);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 34px "Microsoft JhengHei", sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText('福和橋下橋 → 基隆路 / 羅斯福路', 256, 50);
    sctx.fillStyle = '#fde047';
    sctx.font = 'bold 30px "Microsoft JhengHei", sans-serif';
    sctx.fillText('⚠ 本向機車維持兩段式左轉', 256, 98);

    const signTex = new THREE.CanvasTexture(sc);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 2.0, 9.2),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    board.position.set(0, 5.9, 4.8);
    g.add(board);

    // Concrete median barrier wall along Fuhe Bridge approach
    addMesh(g, boxGeo, concreteMat, 45, 0.92, 1.0, -23.5, 0.46, 0);
    registerBoxCollider(-51.5, 0, 45, 1.1, 'fuhe_median');

    // Keelung Rd NE concrete median guardrail segments (past crosswalk)
    for (let d = 26; d <= 44; d += 4.5) {
      const mx = AXIS_NE.x * d;
      const mz = AXIS_NE.z * d;
      const seg = addMesh(envGroup, boxGeo, concreteMat, 4.2, 0.72, 1.1, mx, 0.36, mz);
      seg.rotation.y = -NE_ANGLE;
      registerBoxCollider(mx, mz, 2.2, 2.2, 'keelung_median');
    }

    envGroup.add(g);
  };
  buildFuheGantry();

  // === 9. Street Lamps (路燈桿＋發光燈頭＋底座碰撞) ===
  const streetLampLights = [];
  const lampCoords = [
    [-15.2, -19.2],
    [15.2, -19.2],
    [-15.2, 19.2],
    [15.2, 19.2]
  ];
  for (const [lx, lz] of lampCoords) {
    addMesh(envGroup, cylGeo, darkMetalMat, 0.14, 6.4, 0.14, lx, 3.2, lz);
    addMesh(envGroup, boxGeo, darkMetalMat, 0.45, 0.55, 0.45, lx, 0.28, lz);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xffb347,
      emissiveIntensity: 0.15
    });
    eveningLights.push({ mat: bulbMat, dayIntensity: 0.15, nightIntensity: 1.8 });
    addMesh(envGroup, boxGeo, bulbMat, 0.65, 0.18, 0.32, lx * 0.92, 6.35, lz * 0.92, false);

    const pt = new THREE.PointLight(0xffb347, 0, 26, 1.5);
    pt.position.set(lx, 6.2, lz);
    scene.add(pt);
    streetLampLights.push(pt);
    registerBoxCollider(lx, lz, 0.55, 0.55, 'street_lamp');
  }

  scene.add(envGroup);
  return { envGroup, colliders, streetLampLights };
}

/**
 * Create a live numeric countdown display CanvasTexture for L-cantilever traffic signal poles
 */
function createCountdownDisplay() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  let lastKey = '';

  function update(sec, colorHex) {
    const val = Math.max(0, Math.ceil(sec));
    const key = `${val}_${colorHex}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 60, 60);
    ctx.fillStyle = colorHex;
    ctx.font = 'bold 38px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(val).padStart(2, '0'), 32, 34);
    tex.needsUpdate = true;
  }

  return { tex, update };
}

/**
 * Build L-Shaped Cantilever Traffic Signal Poles + Countdown Box + Colliders
 */
function buildTrafficSignals(scene, colliders) {
  const signalGroup = new THREE.Group();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.2 });

  const poles = [
    { x: -13.8, z: -13.8, armRotY: 0, phaseGroup: 'NS', pedCrossGroup: 'EW' },
    { x: 13.8, z: 13.8, armRotY: Math.PI, phaseGroup: 'NS', pedCrossGroup: 'EW' },
    { x: -14.0, z: 11.4, armRotY: -Math.PI / 2, phaseGroup: 'EW', pedCrossGroup: 'NS' },
    {
      x: AXIS_NE.x * 17.5 - (-AXIS_NE.z) * 9.5,
      z: AXIS_NE.z * 17.5 - AXIS_NE.x * 9.5,
      armRotY: Math.atan2(AXIS_NE.x, AXIS_NE.z),
      phaseGroup: 'EW',
      pedCrossGroup: 'NS'
    },
    { x: 16.5, z: 9.2, armRotY: Math.PI / 2 + 0.35, phaseGroup: 'SIDE', pedCrossGroup: 'NS' }
  ];

  const signalControllers = [];

  for (const cfg of poles) {
    const g = new THREE.Group();
    g.position.set(cfg.x, 0, cfg.z);
    g.rotation.y = cfg.armRotY;

    // Base plinth + Cylindrical L-cantilever pole
    const base = new THREE.Mesh(boxGeo, housingMat);
    base.scale.set(0.54, 0.45, 0.54);
    base.position.set(0, 0.225, 0);
    g.add(base);

    const vPole = new THREE.Mesh(cylGeo, poleMat);
    vPole.scale.set(0.16, 5.7, 0.16);
    vPole.position.set(0, 2.85, 0);
    vPole.castShadow = true;
    g.add(vPole);

    const hArm = new THREE.Mesh(cylGeo, poleMat);
    hArm.scale.set(0.11, 4.6, 0.11);
    hArm.rotation.z = Math.PI / 2;
    hArm.position.set(2.2, 5.45, 0);
    g.add(hArm);

    // Register traffic light pole base collider
    colliders.push({
      minX: cfg.x - 0.35,
      maxX: cfg.x + 0.35,
      minZ: cfg.z - 0.35,
      maxZ: cfg.z + 0.35,
      tag: 'signal_pole'
    });

    // Vehicle 3-light housing + visor hoods
    const housing = new THREE.Mesh(boxGeo, housingMat);
    housing.scale.set(2.15, 0.7, 0.52);
    housing.position.set(2.85, 5.45, 0);
    g.add(housing);

    const makeLamp = (lx, ly, lz, w, h, d, hexOff) => {
      const mat = new THREE.MeshBasicMaterial({ color: hexOff });
      const lamp = new THREE.Mesh(boxGeo, mat);
      lamp.scale.set(w, h, d);
      lamp.position.set(lx, ly, lz);
      g.add(lamp);
      return mat;
    };

    const redMat = makeLamp(2.2, 5.45, 0, 0.42, 0.42, 0.58, 0x3b1111);
    const yellowMat = makeLamp(2.85, 5.45, 0, 0.42, 0.42, 0.58, 0x3b300c);
    const greenMat = makeLamp(3.5, 5.45, 0, 0.42, 0.42, 0.58, 0x0d381e);

    // Visor brow over vehicle lights
    const visor = new THREE.Mesh(boxGeo, housingMat);
    visor.scale.set(2.2, 0.1, 0.72);
    visor.position.set(2.85, 5.82, 0);
    g.add(visor);

    // Live Countdown Seconds Display Box next to traffic light (倒數秒數顯示框)
    const countdown = createCountdownDisplay();
    const cdMat = new THREE.MeshBasicMaterial({ map: countdown.tex });
    const cdBox = new THREE.Mesh(boxGeo, cdMat);
    cdBox.scale.set(0.68, 0.68, 0.52);
    cdBox.position.set(4.32, 5.45, 0);
    g.add(cdBox);

    // Pedestrian 2-lamp box on pole
    const pedBox = new THREE.Mesh(boxGeo, housingMat);
    pedBox.scale.set(0.5, 0.96, 0.5);
    pedBox.position.set(0, 2.48, 0);
    g.add(pedBox);

    const pedRedMat = makeLamp(0, 2.7, 0, 0.56, 0.34, 0.56, 0x3b1111);
    const pedGreenMat = makeLamp(0, 2.24, 0, 0.56, 0.34, 0.56, 0x0d381e);

    signalGroup.add(g);
    signalControllers.push({
      phaseGroup: cfg.phaseGroup,
      pedCrossGroup: cfg.pedCrossGroup,
      redMat,
      yellowMat,
      greenMat,
      pedRedMat,
      pedGreenMat,
      countdown
    });
  }

  scene.add(signalGroup);
  return signalControllers;
}

function buildStopZoneMeshes(scene) {
  const padTex = createZonePadTexture();
  const zoneMap = new Map();
  const raycastMeshes = [];

  for (const def of STOP_ZONES_DEF) {
    const geo = new THREE.PlaneGeometry(def.w, def.d);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: padTex,
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.16,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(def.x, 0.04, def.z);
    mesh.rotation.y = def.rotY;
    mesh.userData = {
      targetType: 'zone',
      zoneId: def.id,
      label: def.label,
      phaseGroup: def.phaseGroup
    };

    const badgeGroup = new THREE.Group();
    badgeGroup.position.set(def.x, 2.7, def.z);
    badgeGroup.visible = false;

    const badgeMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const badgeMesh = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 0.25), badgeMat);
    badgeGroup.add(badgeMesh);

    const postMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 });
    const postMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.08), postMat);
    postMesh.position.y = -1.35;
    badgeGroup.add(postMesh);

    scene.add(mesh);
    scene.add(badgeGroup);

    const record = {
      ...def,
      mesh,
      mat,
      badgeGroup,
      badgeMat,
      overrideCmd: null,
      overrideTimer: 0
    };
    zoneMap.set(def.id, record);
    raycastMeshes.push(mesh);
  }

  return { zoneMap, raycastMeshes };
}

/**
 * Main Map & Shift Lighting Builder
 */
export function createGongguanMap(scene, renderer) {
  // 1. Ground plane with crisp procedural CanvasTexture
  const roadTexture = createIntersectionTexture(renderer);
  const groundGeo = new THREE.PlaneGeometry(MAP_EXTENT * 2, MAP_EXTENT * 2);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: roadTexture,
    roughness: 0.88,
    metalness: 0.04
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // 2. Lights
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x475569, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.4);
  sunLight.position.set(35, 55, 25);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 140;
  const d = 48;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0008;
  scene.add(sunLight);

  const eveningEmissiveMats = [];

  // 3. Detailed Taiwan Streetscape + Static Colliders
  const { colliders, streetLampLights } = buildTaiwanStreetscape(scene, eveningEmissiveMats);

  // 4. L-Cantilever Traffic Signal Poles + Countdown Box + Pole Colliders
  const signalControllers = buildTrafficSignals(scene, colliders);

  // 5. Lane Stop Zones
  const { zoneMap, raycastMeshes: zoneMeshes } = buildStopZoneMeshes(scene);

  // 6. Traffic Signal Cycle State Machine
  const PHASES = [
    { group: 'NS', state: 'GREEN', pedGroup: 'EW', dur: 14.0 },
    { group: 'NS', state: 'YELLOW', pedGroup: null, dur: 3.0 },
    { group: 'NONE', state: 'RED', pedGroup: null, dur: 1.2 },
    { group: 'EW', state: 'GREEN', pedGroup: 'NS', dur: 13.0 },
    { group: 'EW', state: 'YELLOW', pedGroup: null, dur: 3.0 },
    { group: 'NONE', state: 'RED', pedGroup: null, dur: 1.2 },
    { group: 'SIDE', state: 'GREEN', pedGroup: null, dur: 6.5 },
    { group: 'SIDE', state: 'YELLOW', pedGroup: null, dur: 2.3 },
    { group: 'NONE', state: 'RED', pedGroup: null, dur: 1.0 }
  ];

  let phaseIdx = 0;
  let phaseTimer = PHASES[0].dur;

  function getSignalState(phaseGroup) {
    const cur = PHASES[phaseIdx];
    if (cur.group === phaseGroup) return cur.state;
    return 'RED';
  }

  function getPedSignalState(pedCrossGroup) {
    const cur = PHASES[phaseIdx];
    if (cur.pedGroup === pedCrossGroup) return 'GREEN';
    return 'RED';
  }

  function getRemainingUntilNextGreen(phaseGroup) {
    const cur = PHASES[phaseIdx];
    if (cur.group === phaseGroup) return phaseTimer;
    let total = phaseTimer;
    for (let step = 1; step < PHASES.length; step++) {
      const p = PHASES[(phaseIdx + step) % PHASES.length];
      if (p.group === phaseGroup && p.state === 'GREEN') break;
      total += p.dur;
    }
    return total;
  }

  function syncSignalLamps(elapsed) {
    const blink = Math.floor(elapsed * 5) % 2 === 0;
    for (const sc of signalControllers) {
      const st = getSignalState(sc.phaseGroup);
      sc.redMat.color.setHex(st === 'RED' ? 0xff2a2a : 0x3b1111);
      sc.yellowMat.color.setHex(st === 'YELLOW' ? 0xfacc15 : 0x3b300c);
      sc.greenMat.color.setHex(st === 'GREEN' ? 0x22c55e : 0x0d381e);

      const remSec = getRemainingUntilNextGreen(sc.phaseGroup);
      const cdColor = st === 'GREEN' ? '#4ade80' : st === 'YELLOW' ? '#facc15' : '#f87171';
      sc.countdown.update(remSec, cdColor);

      const pst = getPedSignalState(sc.pedCrossGroup);
      const cur = PHASES[phaseIdx];
      const pedHurry = pst === 'GREEN' && phaseTimer < 3.5;
      sc.pedRedMat.color.setHex(pst === 'RED' ? 0xff3333 : 0x3b1111);
      sc.pedGreenMat.color.setHex(
        pst === 'GREEN' && (!pedHurry || blink || cur.dur < 4) ? 0x22c55e : 0x0d381e
      );
    }
  }

  function resetSignals() {
    phaseIdx = 0;
    phaseTimer = PHASES[0].dur;
    for (const z of zoneMap.values()) {
      z.overrideCmd = null;
      z.overrideTimer = 0;
      z.badgeGroup.visible = false;
    }
    syncSignalLamps(0);
  }

  function updateSignalsAndZones(dt, elapsed, hoveredZoneId) {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      phaseIdx = (phaseIdx + 1) % PHASES.length;
      phaseTimer = PHASES[phaseIdx].dur;
    }
    syncSignalLamps(elapsed);

    for (const z of zoneMap.values()) {
      if (z.overrideTimer > 0) {
        z.overrideTimer -= dt;
        if (z.overrideTimer <= 0) {
          z.overrideTimer = 0;
          z.overrideCmd = null;
          z.badgeGroup.visible = false;
        } else {
          z.badgeGroup.visible = true;
          z.badgeGroup.rotation.y += dt * 2.2;
          z.badgeMat.color.setHex(z.overrideCmd === 'STOP' ? 0xef4444 : 0x22c55e);
        }
      }

      const isHovered = z.id === hoveredZoneId;
      if (z.overrideCmd === 'STOP') {
        z.mat.color.setHex(0xef4444);
        z.mat.opacity = isHovered ? 0.62 : 0.44;
      } else if (z.overrideCmd === 'GO') {
        z.mat.color.setHex(0x22c55e);
        z.mat.opacity = isHovered ? 0.62 : 0.44;
      } else if (isHovered) {
        z.mat.color.setHex(0xfacc15);
        z.mat.opacity = 0.48;
      } else {
        z.mat.color.setHex(0x94a3b8);
        z.mat.opacity = 0.14;
      }
    }
  }

  function setZoneCommand(zoneId, cmd, duration = 8.0) {
    const z = zoneMap.get(zoneId);
    if (!z) return;
    z.overrideCmd = cmd;
    z.overrideTimer = duration;
    z.badgeGroup.visible = true;
    z.badgeMat.color.setHex(cmd === 'STOP' ? 0xef4444 : 0x22c55e);
  }

  /**
   * Apply Atmospheric Shift Lighting with Soft THREE.FogExp2
   */
  let currentNightMode = false;
  function applyShiftLighting(shiftId) {
    if (shiftId === 'morning' || shiftId === 'safe') {
      currentNightMode = false;
      scene.background = new THREE.Color(0x93d5f6);
      scene.fog = new THREE.FogExp2(0x93d5f6, 0.0085);
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.groundColor.setHex(0x64748b);
      hemiLight.intensity = 1.0;
      sunLight.color.setHex(0xfff7ed);
      sunLight.intensity = 1.45;
      sunLight.position.set(42, 48, -22);
    } else if (shiftId === 'lunch') {
      currentNightMode = false;
      scene.background = new THREE.Color(0xc4e9ff);
      scene.fog = new THREE.FogExp2(0xc4e9ff, 0.0068);
      hemiLight.color.setHex(0xffffff);
      hemiLight.groundColor.setHex(0x6b7280);
      hemiLight.intensity = 1.12;
      sunLight.color.setHex(0xffffff);
      sunLight.intensity = 1.78;
      sunLight.position.set(10, 75, 8);
    } else {
      currentNightMode = true;
      scene.background = new THREE.Color(0xd96b43);
      scene.fog = new THREE.FogExp2(0xc95f3f, 0.0112);
      hemiLight.color.setHex(0xfdba74);
      hemiLight.groundColor.setHex(0x312e81);
      hemiLight.intensity = 0.78;
      sunLight.color.setHex(0xff7b29);
      sunLight.intensity = 1.38;
      sunLight.position.set(-58, 18, 14);
    }

    for (const pt of streetLampLights) {
      pt.intensity = currentNightMode ? 2.6 : 0;
    }
    for (const item of eveningEmissiveMats) {
      item.mat.emissiveIntensity = currentNightMode ? item.nightIntensity : item.dayIntensity;
    }
  }

  applyShiftLighting('morning');
  syncSignalLamps(0);

  return {
    colliders,
    buildingColliders: colliders, // Backwards-compatible alias
    zoneMap,
    zoneMeshes,
    getSignalState,
    getPedSignalState,
    updateSignalsAndZones,
    setZoneCommand,
    resetSignals,
    applyShiftLighting,
    isNightMode: () => currentNightMode
  };
}
