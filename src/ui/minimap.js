import {
  AXIS_NE,
  ANCHOR_E,
  ANCHOR_SE,
  WAITING_BOXES
} from '../scene/mapBuilder.js';

const VIEW_SPAN = 48; // World meters [-48, +48] shown on North-Up minimap

/**
 * 2D Canvas Top-Down Positioning Minimap (North-Up)
 * - Static pre-rendered base layer: Gongguan roads, central Bus-Only lane, side alleys, green islands, crosswalks, waiting boxes
 * - Dynamic layer: Player position dot, camera FOV cone, movement direction arrow, and flashing red Severe Crash alerts
 */
export function createMinimap(canvas) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width; // 240x240 internal resolution
  const half = size / 2;
  const scale = half / VIEW_SPAN;

  // Pre-render static intersection layout onto an offscreen canvas
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = size;
  bgCanvas.height = size;
  const bctx = bgCanvas.getContext('2d');

  function buildStaticBackground() {
    bctx.clearRect(0, 0, size, size);

    // Semi-transparent dark backdrop
    bctx.fillStyle = 'rgba(11, 17, 30, 0.90)';
    bctx.fillRect(0, 0, size, size);

    bctx.save();
    bctx.translate(half, half);
    bctx.scale(scale, scale);

    const neAngle = Math.atan2(AXIS_NE.z, AXIS_NE.x);
    const eAngle = 10 * (Math.PI / 180);
    const seAngle = 48 * (Math.PI / 180);

    const drawArm = (ax, az, rot, s0, s1, w, fill, stroke = '#64748b') => {
      bctx.save();
      bctx.translate(ax, az);
      bctx.rotate(rot);
      bctx.fillStyle = fill;
      bctx.fillRect(s0, -w / 2, s1 - s0, w);
      if (stroke) {
        bctx.strokeStyle = stroke;
        bctx.lineWidth = 0.65;
        bctx.strokeRect(s0, -w / 2, s1 - s0, w);
      }
      bctx.restore();
    };

    const roadFill = '#334155';

    // Road outlines first
    drawArm(0, 0, Math.PI / 2, -60, 60, 26.0, roadFill); // Roosevelt N-S
    drawArm(0, 0, Math.PI, 0, 60, 20.0, roadFill); // Fuhe Bridge West
    drawArm(0, 0, neAngle, 0, 70, 18.0, roadFill); // Keelung Rd NE
    drawArm(ANCHOR_E.x, ANCHOR_E.z, eAngle, 0, 60, 8.0, roadFill); // East small alley
    drawArm(ANCHOR_SE.x, ANCHOR_SE.z, seAngle, 0, 60, 8.4, roadFill); // SE diagonal small alley

    // Clean central plaza fill (erases internal stroke overlaps)
    bctx.fillStyle = roadFill;
    bctx.beginPath();
    bctx.moveTo(-18, -17);
    bctx.lineTo(14, -18);
    bctx.lineTo(22, -7);
    bctx.lineTo(20, 17);
    bctx.lineTo(13, 19);
    bctx.lineTo(-14, 18);
    bctx.lineTo(-19, 10);
    bctx.lineTo(-19, -10);
    bctx.closePath();
    bctx.fill();

    // Re-fill arms cleanly without stroke so interior is seamless
    drawArm(0, 0, Math.PI / 2, -60, 60, 25.0, roadFill, null);
    drawArm(0, 0, Math.PI, 0, 60, 19.0, roadFill, null);
    drawArm(0, 0, neAngle, 0, 70, 17.0, roadFill, null);
    drawArm(ANCHOR_E.x, ANCHOR_E.z, eAngle, 0, 60, 7.2, roadFill, null);
    drawArm(ANCHOR_SE.x, ANCHOR_SE.z, seAngle, 0, 60, 7.6, roadFill, null);

    // Central Bus-Only Lane (羅斯福路公車專用道)
    bctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    bctx.fillRect(-3.7, -60, 7.4, 40.5);
    bctx.fillRect(-3.7, 19.5, 7.4, 40.5);
    bctx.strokeStyle = '#38bdf8';
    bctx.lineWidth = 0.55;
    bctx.beginPath();
    bctx.moveTo(-3.7, -60);
    bctx.lineTo(-3.7, -19.5);
    bctx.moveTo(3.7, -60);
    bctx.lineTo(3.7, -19.5);
    bctx.moveTo(-3.7, 19.5);
    bctx.lineTo(-3.7, 60);
    bctx.moveTo(3.7, 19.5);
    bctx.lineTo(3.7, 60);
    bctx.stroke();

    // Center double-yellow median hints on NE Keelung & West Fuhe
    bctx.save();
    bctx.rotate(neAngle);
    bctx.fillStyle = '#d6bc8b';
    bctx.fillRect(23.2, -1.0, 50, 2.0);
    bctx.restore();

    bctx.fillStyle = '#94a3b8';
    bctx.fillRect(-60, -0.6, 40.5, 1.2);

    // Signature East Green Traffic Islands
    const drawIsland = (pts) => {
      bctx.beginPath();
      bctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) bctx.lineTo(pts[i][0], pts[i][1]);
      bctx.closePath();
      bctx.fillStyle = '#4ade80';
      bctx.fill();
    };
    drawIsland([
      [13.8, 13.8],
      [15.0, 7.2],
      [20.2, 8.2],
      [21.5, 13.5],
      [17.2, 17.5]
    ]);
    drawIsland([
      [15.6, -2.2],
      [22.5, -7.2],
      [23.8, -0.5]
    ]);

    // Zebra Crosswalks (斑馬線)
    const drawMiniCrosswalk = (x, z, rot, len, d) => {
      bctx.save();
      bctx.translate(x, z);
      bctx.rotate(rot);
      bctx.fillStyle = 'rgba(34, 197, 94, 0.5)';
      bctx.fillRect(-len / 2, -d / 2, len, d);
      bctx.fillStyle = '#e2e8f0';
      for (let s = -len / 2 + 0.8; s <= len / 2 - 1.2; s += 2.4) {
        bctx.fillRect(s, -d / 2 + 0.3, 1.2, d - 0.6);
      }
      bctx.restore();
    };
    drawMiniCrosswalk(0, -16.5, 0, 25, 3.6);
    drawMiniCrosswalk(0, 16.5, 0, 25, 3.6);
    drawMiniCrosswalk(-16.5, 0, Math.PI / 2, 19, 3.6);
    drawMiniCrosswalk(AXIS_NE.x * 20, AXIS_NE.z * 20, neAngle + Math.PI / 2, 17, 3.4);

    // 4 Scooter Two-Stage Waiting Boxes (機車待轉格)
    for (const key of Object.keys(WAITING_BOXES)) {
      const wb = WAITING_BOXES[key];
      bctx.fillStyle = key === 'SE' ? 'rgba(250, 204, 21, 0.55)' : 'rgba(248, 250, 252, 0.35)';
      bctx.fillRect(wb.x - wb.w / 2, wb.z - wb.d / 2, wb.w, wb.d);
      bctx.strokeStyle = '#fde047';
      bctx.lineWidth = 0.55;
      bctx.strokeRect(wb.x - wb.w / 2, wb.z - wb.d / 2, wb.w, wb.d);
    }

    bctx.restore();

    // North-Up Compass Label ('N') & Legend labels
    bctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    bctx.fillRect(half - 13, 3, 26, 17);
    bctx.fillStyle = '#f8fafc';
    bctx.font = 'bold 12px system-ui, sans-serif';
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillText('▲N', half, 12);

    bctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
    bctx.font = '10px "Microsoft JhengHei", sans-serif';
    bctx.fillText('羅斯福路', half, size - 8);
    bctx.textAlign = 'left';
    bctx.fillText('福和橋', 6, half - 14);
    bctx.textAlign = 'right';
    bctx.fillText('基隆路', size - 6, 26);
  }

  buildStaticBackground();

  /**
   * Render dynamic player position, camera FOV cone, movement arrow, and crash roadblocks
   */
  function render({ playerPos, yaw, hFovRad, moveState, crashPoints, elapsed }) {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(bgCanvas, 0, 0);

    // 1. Flashing Red Alert Dots for Severe Crash Permanent Roadblocks
    if (crashPoints && crashPoints.length > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 10.0);
      for (const pt of crashPoints) {
        const cx = half + pt.x * scale;
        const cy = half + pt.z * scale;

        // Expanding outer warning ring
        ctx.beginPath();
        ctx.arc(cx, cy, 6 + pulse * 6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(239, 68, 68, ${(0.9 - pulse * 0.5).toFixed(2)})`;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Flashing bright red core
        ctx.beginPath();
        ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
        ctx.fillStyle = pulse > 0.35 ? '#ef4444' : '#fca5a5';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // Map Player World (X, Z) -> North-Up Canvas (px, py)
    const px = half + playerPos.x * scale;
    const py = half + playerPos.z * scale;

    // 2. Camera Facing FOV Cone (目前視角面朝的視野扇形)
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const viewAngle = Math.atan2(fwdZ, fwdX);
    const coneRadius = 46;
    const halfFov = Math.max(0.32, Math.min(1.1, hFovRad * 0.5));

    const grad = ctx.createRadialGradient(px, py, 2, px, py, coneRadius);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.52)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.03)');

    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, coneRadius, viewAngle - halfFov, viewAngle + halfFov);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(
      px + Math.cos(viewAngle - halfFov) * coneRadius,
      py + Math.sin(viewAngle - halfFov) * coneRadius
    );
    ctx.moveTo(px, py);
    ctx.lineTo(
      px + Math.cos(viewAngle + halfFov) * coneRadius,
      py + Math.sin(viewAngle + halfFov) * coneRadius
    );
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3. Movement Direction Arrow (移動時的移動方向箭頭)
    if (moveState && moveState.isMoving) {
      const mAng = Math.atan2(moveState.dirZ, moveState.dirX);
      const arrowLen = 20;
      const tipX = px + Math.cos(mAng) * arrowLen;
      const tipY = py + Math.sin(mAng) * arrowLen;

      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.fillStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.translate(tipX, tipY);
      ctx.rotate(mAng);
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(-4.5, -4);
      ctx.lineTo(-4.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 4. Player Position Dot (玩家位置圓點)
    ctx.beginPath();
    ctx.arc(px, py, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }

  return { render };
}
