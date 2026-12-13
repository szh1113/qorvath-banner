// Qorvath Banner — all artwork is drawn in code on one canvas: terrain,
// unit silhouettes per class, range overlays, particles and floating text.

import { COLS, ROWS } from './data.js';
import { key, tileChar } from './engine.js';

// Board geometry: tiles may stretch a little wide on short screens (the
// 1280x480 screenshot shape) but never beyond a 1.5:1 ratio.
export function layoutBoard(w, h) {
  let tw = w / COLS;
  let th = h / ROWS;
  if (tw / th > 1.5) tw = th * 1.5;
  if (th / tw > 1.15) th = tw * 1.15;
  return { ox: (w - tw * COLS) / 2, oy: (h - th * ROWS) / 2, tw, th, w, h };
}
export const tileCenter = (L, x, y) => [L.ox + (x + 0.5) * L.tw, L.oy + (y + 0.5) * L.th];

// Stable per-tile pseudo-random for decoration that never flickers.
function hash2(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrain(ctx, state, L, time) {
  const pal = state.level.palette;
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const px = L.ox + x * L.tw, py = L.oy + y * L.th;
      const ch = tileChar(state, x, y);
      ctx.fillStyle = (x + y) % 2 ? pal.groundA : pal.groundB;
      ctx.fillRect(px, py, L.tw + 1, L.th + 1);
      const cx = px + L.tw / 2, cy = py + L.th / 2;
      const s = Math.min(L.tw, L.th);

      if (ch === '.') {
        ctx.strokeStyle = 'rgba(46,74,32,0.35)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 3; i++) {
          const gx = px + L.tw * (0.2 + 0.6 * hash2(x, y, i));
          const gy = py + L.th * (0.3 + 0.5 * hash2(y, x, i + 7));
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 2, gy - s * 0.12);
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + 2, gy - s * 0.14);
          ctx.stroke();
        }
      } else if (ch === 'F') {
        ctx.fillStyle = 'rgba(30,64,36,0.35)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + s * 0.3, L.tw * 0.42, s * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        const pines = [[-0.24, 0.08, 0.8], [0.05, -0.12, 1], [0.27, 0.12, 0.72]];
        for (const [ox, oy, sc] of pines) {
          const tx = cx + ox * L.tw, ty = cy + oy * L.th, thgt = s * 0.78 * sc;
          ctx.fillStyle = '#5b4028';
          ctx.fillRect(tx - 2, ty + thgt * 0.28, 4, thgt * 0.22);
          ctx.fillStyle = '#2d5a34';
          for (let tier = 0; tier < 3; tier++) {
            const wTier = s * 0.34 * sc * (1 - tier * 0.24);
            const yTier = ty + thgt * 0.34 - tier * thgt * 0.26;
            ctx.beginPath();
            ctx.moveTo(tx - wTier / 2, yTier);
            ctx.lineTo(tx + wTier / 2, yTier);
            ctx.lineTo(tx, yTier - thgt * 0.34);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = 'rgba(140,200,130,0.5)';
          ctx.beginPath();
          ctx.arc(tx, ty - thgt * 0.42, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (ch === 'H') {
        ctx.fillStyle = '#a08b5a';
        ctx.beginPath();
        ctx.ellipse(cx, cy + s * 0.22, L.tw * 0.44, s * 0.34, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#bfa76e';
        ctx.beginPath();
        ctx.ellipse(cx, cy + s * 0.1, L.tw * 0.3, s * 0.24, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(90,70,35,0.55)';
        ctx.lineWidth = 1.6;
        for (const r of [0.36, 0.24]) {
          ctx.beginPath();
          ctx.ellipse(cx, cy + s * 0.24, L.tw * r, s * r * 0.72, 0, Math.PI * 1.08, Math.PI * 1.92);
          ctx.stroke();
        }
        // little summit pennant
        ctx.strokeStyle = '#5b4028';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.14); ctx.lineTo(cx, cy - s * 0.42); ctx.stroke();
        ctx.fillStyle = '#e8b64c';
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.42); ctx.lineTo(cx + s * 0.2, cy - s * 0.36);
        ctx.lineTo(cx, cy - s * 0.3); ctx.closePath(); ctx.fill();
      } else if (ch === 'W') {
        const grad = ctx.createLinearGradient(px, py, px, py + L.th);
        grad.addColorStop(0, '#3d7ea6');
        grad.addColorStop(1, '#2b5d80');
        ctx.fillStyle = grad;
        ctx.fillRect(px, py, L.tw + 1, L.th + 1);
        ctx.strokeStyle = 'rgba(200,235,250,0.55)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 2; i++) {
          const wy = py + L.th * (0.32 + i * 0.36);
          const drift = Math.sin(time / 700 + x * 1.3 + i * 2) * L.tw * 0.06;
          ctx.beginPath();
          for (let pxStep = 0; pxStep <= 4; pxStep++) {
            const wx = px + L.tw * 0.18 + pxStep * L.tw * 0.16 + drift;
            const yy = wy + Math.sin(pxStep * 1.7 + time / 500) * 1.6;
            if (pxStep === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
          }
          ctx.stroke();
        }
      } else if (ch === '#') {
        ctx.fillStyle = '#6e6a63';
        roundRect(ctx, px + L.tw * 0.08, py + L.th * 0.16, L.tw * 0.84, L.th * 0.72, 4);
        ctx.fill();
        ctx.fillStyle = '#7f7a71';
        roundRect(ctx, px + L.tw * 0.08, py + L.th * 0.16, L.tw * 0.84, L.th * 0.2, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,38,34,0.6)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px + L.tw * 0.1, py + L.th * 0.52); ctx.lineTo(px + L.tw * 0.9, py + L.th * 0.52);
        ctx.moveTo(px + L.tw * 0.42, py + L.th * 0.18); ctx.lineTo(px + L.tw * 0.42, py + L.th * 0.52);
        ctx.moveTo(px + L.tw * 0.68, py + L.th * 0.52); ctx.lineTo(px + L.tw * 0.68, py + L.th * 0.86);
        ctx.stroke();
        ctx.fillStyle = 'rgba(90,130,70,0.8)';
        ctx.beginPath();
        ctx.ellipse(px + L.tw * 0.24, py + L.th * 0.18, L.tw * 0.14, s * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (ch === 'S') {
        ctx.fillStyle = '#8a7a5c';
        ctx.beginPath();
        ctx.ellipse(cx, cy, L.tw * 0.42, s * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, L.tw * 0.36);
        grad.addColorStop(0, '#bdf3ff');
        grad.addColorStop(1, '#3fa7d6');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cx, cy, L.tw * 0.36, s * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        const tw2 = 0.5 + 0.5 * Math.sin(time / 320 + x);
        ctx.globalAlpha = 0.45 + tw2 * 0.55;
        for (const [ox, oy] of [[-0.14, -0.08], [0.12, 0.06], [0.02, -0.18]]) {
          const sx = cx + ox * L.tw, sy = cy + oy * L.th, r = s * 0.07;
          ctx.beginPath();
          ctx.moveTo(sx, sy - r); ctx.lineTo(sx + r * 0.35, sy - r * 0.35);
          ctx.lineTo(sx + r, sy); ctx.lineTo(sx + r * 0.35, sy + r * 0.35);
          ctx.lineTo(sx, sy + r); ctx.lineTo(sx - r * 0.35, sy + r * 0.35);
          ctx.lineTo(sx - r, sy); ctx.lineTo(sx - r * 0.35, sy - r * 0.35);
          ctx.closePath(); ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (ch === 'C') {
        ctx.strokeStyle = '#c9a86a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy + s * 0.08, L.tw * 0.36, s * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(201,168,106,0.5)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + s * 0.08, L.tw * 0.26, s * 0.19, 0, 0, Math.PI * 2);
        ctx.stroke();
        // the banner itself
        ctx.strokeStyle = '#5b4028';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.3); ctx.lineTo(cx, cy - s * 0.44); ctx.stroke();
        const wave = Math.sin(time / 420) * s * 0.03;
        ctx.fillStyle = '#b8323f';
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.44);
        ctx.quadraticCurveTo(cx + s * 0.2, cy - s * 0.4 + wave, cx + s * 0.34, cy - s * 0.32 + wave);
        ctx.quadraticCurveTo(cx + s * 0.18, cy - s * 0.26 + wave, cx, cy - s * 0.24);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath(); ctx.arc(cx + s * 0.13, cy - s * 0.34 + wave * 0.6, s * 0.045, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // grid
  ctx.strokeStyle = 'rgba(30,46,24,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= COLS; x++) {
    ctx.moveTo(L.ox + x * L.tw, L.oy);
    ctx.lineTo(L.ox + x * L.tw, L.oy + ROWS * L.th);
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.moveTo(L.ox, L.oy + y * L.th);
    ctx.lineTo(L.ox + COLS * L.tw, L.oy + y * L.th);
  }
  ctx.stroke();
  ctx.strokeStyle = state.level.palette.edge;
  ctx.lineWidth = 3;
  ctx.strokeRect(L.ox, L.oy, COLS * L.tw, ROWS * L.th);
}

function drawHighlights(ctx, view, L, time) {
  const paint = (tiles, fill, stroke) => {
    if (!tiles) return;
    for (const k of tiles) {
      const [x, y] = k.split(',').map(Number);
      const px = L.ox + x * L.tw, py = L.oy + y * L.th;
      ctx.fillStyle = fill;
      ctx.fillRect(px + 1, py + 1, L.tw - 2, L.th - 2);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2, py + 2, L.tw - 4, L.th - 4);
    }
  };
  paint(view.attackTiles, 'rgba(230,57,70,0.16)', 'rgba(230,57,70,0.4)');
  paint(view.skillTiles, 'rgba(155,93,229,0.22)', 'rgba(155,93,229,0.65)');
  paint(view.moveTiles, 'rgba(64,190,255,0.30)', 'rgba(140,225,255,0.85)');

  if (view.path?.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [x, y] of view.path) {
      const [cx, cy] = tileCenter(L, x, y);
      ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (view.cursor) {
    const { x, y } = view.cursor;
    const px = L.ox + x * L.tw, py = L.oy + y * L.th;
    const c = Math.min(L.tw, L.th) * 0.24;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 3;
    for (const [sx, sy, dx, dy] of [[px, py, 1, 1], [px + L.tw, py, -1, 1],
      [px, py + L.th, 1, -1], [px + L.tw, py + L.th, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(sx + dx * 3 + dx * c, sy + dy * 3);
      ctx.lineTo(sx + dx * 3, sy + dy * 3);
      ctx.lineTo(sx + dx * 3, sy + dy * 3 + dy * c);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
}

// One unit silhouette. Class reads from gear: tower shield, twin knives,
// bow, pointed hat + orb staff, hood + crook; foes are hunched and horned.
function drawUnit(ctx, unit, L, view, time) {
  const [cx0, cy0] = tileCenter(L, unit.vx, unit.vy);
  const s = Math.min(L.tw, L.th);
  const big = unit.boss || unit.kind === 'brute' ? 1.18 : unit.kind === 'skitter' ? 0.86 : 1;
  const bob = view.movingIds?.has(unit.id) ? Math.abs(Math.sin(time / 90)) * s * 0.05 : 0;
  const cx = cx0 + unit.lungeX * unit.lunge * s * 0.3;
  const cy = cy0 + unit.lungeY * unit.lunge * s * 0.3 - bob;
  const dir = unit.side === 'player' ? 1 : -1;
  const acted = unit.side === 'player' && unit.acted && view.phase === 'player';

  ctx.save();
  if (acted) ctx.globalAlpha = 0.55;
  // shadow + side ring
  ctx.fillStyle = 'rgba(20,30,16,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.36 * big, s * 0.3 * big, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? 'rgba(255,209,102,0.95)' : 'rgba(230,57,70,0.9)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + s * 0.36 * big, s * 0.32 * big, s * 0.12, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (view.selectedId === unit.id || view.activeId === unit.id) {
    const pulse = 1 + Math.sin(time / 220) * 0.06;
    ctx.strokeStyle = view.activeId === unit.id && unit.side === 'enemy' ? '#ff5964' : '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.36 * big, s * 0.4 * big * pulse, s * 0.16 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (view.targetIds?.has(unit.id)) {
    const pulse = 1 + Math.sin(time / 180) * 0.1;
    ctx.strokeStyle = '#ff2e4d';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.05, s * 0.42 * big * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ff2e4d';
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - s * 0.62 * big);
    ctx.lineTo(cx + 6, cy - s * 0.62 * big);
    ctx.lineTo(cx, cy - s * 0.5 * big);
    ctx.closePath(); ctx.fill();
  }

  const bodyW = s * 0.52 * big, bodyH = s * 0.58 * big;
  const topY = cy - bodyH * 0.42;
  // cloak / torso
  ctx.fillStyle = unit.color;
  ctx.beginPath();
  ctx.moveTo(cx - bodyW / 2, cy + bodyH * 0.58);
  ctx.quadraticCurveTo(cx - bodyW * 0.52, topY, cx, topY - s * 0.04);
  ctx.quadraticCurveTo(cx + bodyW * 0.52, topY, cx + bodyW / 2, cy + bodyH * 0.58);
  ctx.quadraticCurveTo(cx, cy + bodyH * 0.44, cx - bodyW / 2, cy + bodyH * 0.58);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = unit.dark;
  ctx.beginPath();
  ctx.moveTo(cx - bodyW / 2, cy + bodyH * 0.58);
  ctx.quadraticCurveTo(cx, cy + bodyH * 0.44, cx + bodyW / 2, cy + bodyH * 0.58);
  ctx.lineTo(cx + bodyW * 0.34, cy + bodyH * 0.58);
  ctx.quadraticCurveTo(cx, cy + bodyH * 0.5, cx - bodyW * 0.34, cy + bodyH * 0.58);
  ctx.closePath(); ctx.fill();
  // belt
  ctx.fillStyle = 'rgba(30,22,14,0.75)';
  ctx.fillRect(cx - bodyW * 0.4, cy + bodyH * 0.3, bodyW * 0.8, s * 0.055);

  // head
  const headR = s * 0.165 * big;
  const headY = topY - headR * 0.75;
  ctx.fillStyle = unit.side === 'player' ? '#f2c79b' : '#b8b2a4';
  ctx.beginPath(); ctx.arc(cx, headY, headR, 0, Math.PI * 2); ctx.fill();
  // eyes
  ctx.fillStyle = unit.side === 'player' ? '#2b2118' : '#ff5964';
  ctx.beginPath();
  ctx.arc(cx + dir * headR * 0.38, headY, Math.max(1.4, s * 0.028), 0, Math.PI * 2);
  ctx.arc(cx - dir * headR * 0.1, headY, Math.max(1.4, s * 0.028), 0, Math.PI * 2);
  ctx.fill();

  const gear = unit.kind;
  ctx.lineCap = 'round';
  if (gear === 'vanguard') {
    // helm crest + tower shield + sword
    ctx.fillStyle = '#c7ccd6';
    ctx.beginPath(); ctx.arc(cx, headY - headR * 0.25, headR * 1.02, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b8323f';
    ctx.fillRect(cx - s * 0.03, headY - headR * 1.75, s * 0.06, headR * 0.7);
    const sx = cx + dir * bodyW * 0.42, sy = cy + bodyH * 0.05;
    ctx.fillStyle = '#d9dee8';
    roundRect(ctx, sx - s * 0.13, sy - s * 0.3, s * 0.26, s * 0.62, s * 0.06); ctx.fill();
    ctx.strokeStyle = '#8a6420'; ctx.lineWidth = 2;
    roundRect(ctx, sx - s * 0.13, sy - s * 0.3, s * 0.26, s * 0.62, s * 0.06); ctx.stroke();
    ctx.fillStyle = '#b8323f';
    ctx.beginPath(); ctx.arc(sx, sy, s * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - dir * bodyW * 0.4, cy);
    ctx.lineTo(cx - dir * bodyW * 0.72, cy - s * 0.34);
    ctx.stroke();
  } else if (gear === 'duelist') {
    ctx.fillStyle = '#3a2a1e';
    ctx.beginPath(); ctx.arc(cx, headY - headR * 0.35, headR * 1.05, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 2.6;
    for (const sideSign of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(cx + sideSign * bodyW * 0.42, cy + bodyH * 0.18);
      ctx.lineTo(cx + sideSign * bodyW * 0.78, cy - s * 0.12);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - bodyW * 0.3, cy - bodyH * 0.28);
    ctx.lineTo(cx + bodyW * 0.3, cy + bodyH * 0.3);
    ctx.stroke();
  } else if (gear === 'sharpshooter' || gear === 'archer') {
    ctx.fillStyle = unit.dark;
    ctx.beginPath(); ctx.arc(cx, headY - headR * 0.3, headR * 1.08, Math.PI, Math.PI * 2); ctx.fill();
    const bx = cx + dir * bodyW * 0.55;
    ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bx, cy, s * 0.34, -Math.PI * 0.42 * dir - (dir < 0 ? Math.PI : 0), Math.PI * 0.42 * dir - (dir < 0 ? Math.PI : 0), dir < 0);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.2;
    const tipY = Math.sin(Math.PI * 0.42) * s * 0.34;
    const tipX = bx + dir * Math.cos(Math.PI * 0.42) * s * 0.34;
    ctx.beginPath(); ctx.moveTo(tipX, cy - tipY); ctx.lineTo(tipX, cy + tipY); ctx.stroke();
  } else if (gear === 'pyromancer' || gear === 'hexer') {
    // pointed hat + orb staff
    ctx.fillStyle = unit.dark;
    ctx.beginPath();
    ctx.moveTo(cx - headR * 1.5, headY - headR * 0.55);
    ctx.lineTo(cx + headR * 1.5, headY - headR * 0.55);
    ctx.lineTo(cx + dir * headR * 0.5, headY - headR * 2.5);
    ctx.closePath(); ctx.fill();
    const sx = cx + dir * bodyW * 0.58;
    ctx.strokeStyle = '#5b4028'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx, cy + bodyH * 0.55); ctx.lineTo(sx, cy - s * 0.42); ctx.stroke();
    const glow = 0.75 + Math.sin(time / 260 + unit.id) * 0.25;
    ctx.fillStyle = gear === 'pyromancer' ? `rgba(255,140,60,${glow})` : `rgba(170,120,255,${glow})`;
    ctx.beginPath(); ctx.arc(sx, cy - s * 0.5, s * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(sx, cy - s * 0.5, s * 0.045, 0, Math.PI * 2); ctx.fill();
  } else if (gear === 'mender') {
    ctx.fillStyle = unit.dark;
    ctx.beginPath(); ctx.arc(cx, headY, headR * 1.28, Math.PI * 0.85, Math.PI * 2.15); ctx.fill();
    ctx.fillStyle = unit.side === 'player' ? '#f2c79b' : '#b8b2a4';
    ctx.beginPath(); ctx.arc(cx, headY + headR * 0.12, headR * 0.82, 0, Math.PI * 2); ctx.fill();
    const sx = cx + dir * bodyW * 0.58;
    ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx, cy + bodyH * 0.55); ctx.lineTo(sx, cy - s * 0.4); ctx.stroke();
    ctx.strokeStyle = '#eafff8'; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(sx, cy - s * 0.52); ctx.lineTo(sx, cy - s * 0.3);
    ctx.moveTo(sx - s * 0.08, cy - s * 0.44); ctx.lineTo(sx + s * 0.08, cy - s * 0.44);
    ctx.stroke();
  } else {
    // Hollow foes: horns / crown spikes + crude weapon
    ctx.strokeStyle = '#d8d2c2'; ctx.lineWidth = 2.6;
    const spikes = unit.boss ? 5 : 2;
    for (let i = 0; i < spikes; i++) {
      const a = Math.PI + (i / Math.max(1, spikes - 1)) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * headR * 0.9, headY + Math.sin(a) * headR * 0.7);
      ctx.lineTo(cx + Math.cos(a) * headR * 1.55, headY + Math.sin(a) * headR * 1.5 - headR * 0.3);
      ctx.stroke();
    }
    if (gear === 'skitter') {
      ctx.strokeStyle = unit.dark; ctx.lineWidth = 3;
      for (const sideSign of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(cx + sideSign * bodyW * 0.4, cy + bodyH * 0.3);
        ctx.lineTo(cx + sideSign * bodyW * 0.85, cy + bodyH * 0.62);
        ctx.stroke();
      }
    } else {
      // axe / maul / glaive
      const wx = cx + dir * bodyW * 0.55;
      ctx.strokeStyle = '#5b4028'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(wx, cy + bodyH * 0.5); ctx.lineTo(wx + dir * s * 0.1, cy - s * 0.44); ctx.stroke();
      ctx.fillStyle = '#aeb6c2';
      if (gear === 'brute') {
        roundRect(ctx, wx + dir * s * 0.1 - s * 0.13, cy - s * 0.58, s * 0.26, s * 0.2, 3); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(wx + dir * s * 0.08, cy - s * 0.5);
        ctx.lineTo(wx + dir * s * 0.34, cy - s * 0.38);
        ctx.lineTo(wx + dir * s * 0.08, cy - s * 0.24);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  // hit flash
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx, cy, bodyW * 0.62, bodyH * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = acted ? 0.55 : 1;
  }
  ctx.restore();

  // HP bar + shield + glyph badge (never dimmed)
  const barW = s * 0.92 * big, barH = Math.max(5, s * 0.11);
  const barX = cx - barW / 2, barY = cy - s * 0.78 * big;
  ctx.fillStyle = 'rgba(16,20,14,0.78)';
  roundRect(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = unit.side === 'player'
    ? (frac > 0.45 ? '#57cc5e' : frac > 0.22 ? '#ffb703' : '#ef476f')
    : (frac > 0.45 ? '#e4572e' : '#ef476f');
  if (frac > 0) {
    roundRect(ctx, barX, barY, barW * frac, barH, 2); ctx.fill();
  }
  if (unit.shield > 0) {
    ctx.fillStyle = 'rgba(120,220,255,0.95)';
    const sw = Math.min(barW, (unit.shield / unit.maxHp) * barW);
    roundRect(ctx, barX, barY - barH - 2, sw, Math.max(3, barH - 2), 2); ctx.fill();
    ctx.fillStyle = '#dff6ff';
    ctx.font = `800 ${Math.max(9, s * 0.2)}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(`⛨${unit.shield}`, barX + sw + 3, barY - 2);
  }
  ctx.fillStyle = unit.dark;
  ctx.beginPath();
  ctx.arc(cx - s * 0.38 * big, cy + s * 0.34 * big, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(9, s * 0.19)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(unit.glyph, cx - s * 0.38 * big, cy + s * 0.35 * big);
  if (acted) {
    ctx.fillStyle = '#dff6d8';
    ctx.font = `900 ${Math.max(11, s * 0.26)}px system-ui, sans-serif`;
    ctx.fillText('✓', cx + s * 0.4 * big, cy + s * 0.3 * big);
  }
  ctx.textBaseline = 'alphabetic';
}

export function drawScene(ctx, view) {
  const { state, layout: L, time } = view;
  ctx.clearRect(0, 0, L.w, L.h);
  // surround: dark mossy vignette so the board sits in a scene
  const bg = ctx.createRadialGradient(L.w / 2, L.h / 2, 80, L.w / 2, L.h / 2, Math.max(L.w, L.h) * 0.72);
  bg.addColorStop(0, '#33482c');
  bg.addColorStop(1, '#17251a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, L.w, L.h);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(L.ox + 6, L.oy + 10, COLS * L.tw, ROWS * L.th);

  drawTerrain(ctx, state, L, time);
  drawHighlights(ctx, view, L, time);

  const sorted = state.units.filter((u) => u.alive).sort((a, b) => a.vy - b.vy);
  for (const unit of sorted) drawUnit(ctx, unit, L, view, time);

  // particles
  for (const p of view.particles ?? []) {
    const [cx, cy] = tileCenter(L, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(cx + p.ox * L.tw, cy + p.oy * L.th, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // floating combat text
  ctx.textAlign = 'center';
  for (const f of view.floaters ?? []) {
    const [cx, cy] = tileCenter(L, f.x, f.y);
    const rise = (1 - f.life) * L.th * 0.85;
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `900 ${f.big ? 30 : 21}px system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,16,8,0.85)';
    const y = cy - L.th * 0.98 - rise;
    ctx.strokeText(f.text, cx, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, y);
  }
  ctx.globalAlpha = 1;
}

export { key };
