// render.js — all drawing: sunlit reef maze, coral walls, Pip the turtle,
// jellyfish hunters, the filling chart (minimap), tide meter and HUD.
// The whole maze is always visible; explored sand brightens as you swim and
// the chart on the right fills cell by cell, so progress reads at a glance.
import { exploredPct, objective, PHASE } from './world.js';
import { idx } from './maze.js';
import { hash2 } from './rng.js';

export const VIEW = { W: 1280, H: 800, mazeX: 24, mazeY: 96, mazeW: 884, mazeH: 680, panelX: 932, panelW: 324 };
let clock = 0;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function cellGeom(g) {
  const s = Math.min(VIEW.mazeW / g.cfg.cols, VIEW.mazeH / g.cfg.rows);
  return { s, ox: VIEW.mazeX + (VIEW.mazeW - s * g.cfg.cols) / 2, oy: VIEW.mazeY + (VIEW.mazeH - s * g.cfg.rows) / 2 };
}
const cx = (geo, x) => geo.ox + (x + 0.5) * geo.s;
const cy = (geo, y) => geo.oy + (y + 0.5) * geo.s;

export function draw(ctx, g, dt) {
  clock += dt;
  const pal = g.cfg.palette;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.H);
  grad.addColorStop(0, pal.water); grad.addColorStop(1, pal.deep);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  drawLightRays(ctx); drawFish(ctx, pal); drawBubbles(ctx, g);
  ctx.save();
  if (g.shake > 0) ctx.translate((Math.random() - 0.5) * 10 * g.shake, (Math.random() - 0.5) * 10 * g.shake);
  const geo = cellGeom(g);
  drawMazeFloor(ctx, g, geo);
  drawTrail(ctx, g, geo);
  drawFeatures(ctx, g, geo);
  drawWalls(ctx, g, geo);
  drawShiftedWalls(ctx, g, geo);
  drawGateAndConch(ctx, g, geo);
  drawSonar(ctx, g, geo);
  for (const j of g.jellies) drawJelly(ctx, j, geo);
  drawTurtle(ctx, g, geo);
  drawParticles(ctx, g, geo);
  drawTideWater(ctx, g, geo);
  ctx.restore();
  drawHud(ctx, g);
  drawPanel(ctx, g);
  drawFloaters(ctx, g, geo);
  if (g.flash > 0) { ctx.fillStyle = `rgba(255,70,90,${0.16 * g.flash})`; ctx.fillRect(0, 0, VIEW.W, VIEW.H); }
  if (g.messageT > 0 && g.phase === PHASE.PLAY) drawToast(ctx, g);
  if (g.paused) overlay(ctx, 'PAUSED', 'Press P to keep swimming');
  else if (g.phase === PHASE.TITLE) drawTitle(ctx, g);
  else if (g.banner && g.phase !== PHASE.PLAY) overlay(ctx, g.banner.title, g.banner.sub);
}

function drawLightRays(ctx) {
  ctx.save(); ctx.globalAlpha = 0.10; ctx.fillStyle = '#fffbe8';
  for (let i = 0; i < 5; i++) {
    const x = 120 + i * 260 + Math.sin(clock * 0.24 + i) * 26;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 90, 0); ctx.lineTo(x + 210, 800); ctx.lineTo(x + 40, 800); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawFish(ctx, pal) {
  ctx.save(); ctx.fillStyle = 'rgba(4,40,56,0.35)';
  for (let i = 0; i < 7; i++) {
    const speed = 14 + i * 4, x = ((clock * speed + i * 211) % 1420) - 70;
    const y = 130 + i * 92 + Math.sin(clock * 1.4 + i * 2) * 7, s = 9 + (i % 3) * 4;
    ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x - s - s * 0.7, y - s * 0.5); ctx.lineTo(x - s - s * 0.7, y + s * 0.5); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawBubbles(ctx, g) {
  ctx.save(); ctx.strokeStyle = 'rgba(220,248,255,0.55)'; ctx.lineWidth = 1.4;
  for (const b of g.bubbles) {
    ctx.beginPath(); ctx.arc(b.x * VIEW.W + Math.sin(clock * 2 + b.w) * 5, b.y * VIEW.H, b.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawMazeFloor(ctx, g, geo) {
  const pal = g.cfg.palette, { s } = geo;
  ctx.save();
  rr(ctx, geo.ox - 12, geo.oy - 12, s * g.cfg.cols + 24, s * g.cfg.rows + 24, 18);
  ctx.fillStyle = 'rgba(3,34,48,0.45)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,176,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < g.cfg.rows; y++) for (let x = 0; x < g.cfg.cols; x++) {
    const explored = g.explored[idx(g.maze, x, y)];
    if (explored) {
      ctx.fillStyle = (x + y) % 2 ? pal.sand : pal.sand2;
      ctx.fillRect(geo.ox + x * s, geo.oy + y * s, s + 0.5, s + 0.5);
      // Caustic shimmer on charted sand.
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath();
      ctx.ellipse(geo.ox + (x + 0.5) * s + Math.sin(clock * 1.6 + x * 1.3 + y) * s * 0.12,
        geo.oy + (y + 0.5) * s, s * 0.34, s * 0.13, 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Uncharted reef sits under deep water: dark teal, faint grid, so the
      // bright charted route reads instantly even shrunk on a contact sheet.
      ctx.fillStyle = (x + y) % 2 ? '#14586e' : '#175f76';
      ctx.fillRect(geo.ox + x * s, geo.oy + y * s, s + 0.5, s + 0.5);
      ctx.strokeStyle = 'rgba(160,225,245,0.13)'; ctx.lineWidth = 1;
      ctx.strokeRect(geo.ox + x * s + 0.5, geo.oy + y * s + 0.5, s - 1, s - 1);
    }
    // Seeded decor: shells, starfish, pebbles, caustic sparkle.
    const h = hash2(x, y, g.maze.seed);
    const px = geo.ox + (x + 0.2 + h * 0.6) * s, py = geo.oy + (y + 0.25 + ((h * 7) % 1) * 0.5) * s;
    ctx.globalAlpha = explored ? 1 : 0.35;
    if (h > 0.86) drawStarfish(ctx, px, py, s * 0.16, '#ff9e5e');
    else if (h > 0.74) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(px, py, s * 0.11, s * 0.07, h * 3, 0, Math.PI * 2); ctx.fill(); }
    else if (h < 0.1) { ctx.fillStyle = 'rgba(120,90,60,0.35)'; ctx.beginPath(); ctx.arc(px, py, s * 0.06, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (explored && h > 0.45 && h < 0.55) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx(geo, x), cy(geo, y), s * 0.3, clock + h * 9, clock + h * 9 + 1.7); ctx.stroke();
    }
  }
  ctx.restore();
}
function drawStarfish(ctx, x, y, r, color) {
  ctx.save(); ctx.fillStyle = color; ctx.translate(x, y); ctx.rotate(clock * 0.05);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? r * 0.45 : r;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

// Pip's swum route: a golden dotted ribbon, so the chart filling and every
// wrong turn already paid for are visible in a single frame.
function drawTrail(ctx, g, geo) {
  if (!g.trail || g.trail.length < 2) return;
  const { s } = geo;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,150,20,0.95)'; ctx.lineWidth = Math.max(4, s * 0.17);
  ctx.setLineDash([0.1, s * 0.3]);
  ctx.beginPath();
  g.trail.forEach((c, i) => {
    const x = cx(geo, c.x), y = cy(geo, c.y);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.lineTo(cx(geo, g.player.px), cy(geo, g.player.py));
  ctx.stroke();
  ctx.restore();
}

// Sonar: expanding rings from Pip plus a bright wedge toward the objective.
function drawSonar(ctx, g, geo) {
  if (!g.sonarT || g.sonarT <= 0) return;
  const { s } = geo, x = cx(geo, g.player.px), y = cy(geo, g.player.py);
  const prog = 1 - g.sonarT / 1.25;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const r = Math.max(2, (prog * 4.4 - i * 0.85) * s);
    if (r <= 2) continue;
    ctx.strokeStyle = `rgba(139,233,253,${0.85 - i * 0.24})`;
    ctx.lineWidth = 3.5 - i * 0.8;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  const target = g.hasConch ? g.gate : g.conch;
  const ang = Math.atan2(target.y - g.player.py, target.x - g.player.px);
  ctx.fillStyle = 'rgba(255,209,102,0.42)';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.arc(x, y, s * 2.3, ang - 0.34, ang + 0.34); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// Walls the last surge moved glow teal (opened) or magenta (closed) with
// slide arrows, so "the sea rewrites the maze" is seen, not just claimed.
function drawShiftedWalls(ctx, g, geo) {
  if (!g.shifted || !g.shifted.length) return;
  const { s } = geo;
  ctx.save(); ctx.lineCap = 'round';
  for (const w of g.shifted) {
    const alpha = Math.min(1, w.t / 1.2) * (0.72 + Math.sin(clock * 7) * 0.28);
    const x0 = geo.ox + w.x * s, y0 = geo.oy + w.y * s;
    const horiz = w.dir.dy !== 0;
    const x1 = horiz ? x0 : x0 + s, y1 = horiz ? y0 + s : y0;
    const x2 = horiz ? x0 + s : x0 + s, y2 = horiz ? y0 + s : y0 + s;
    ctx.strokeStyle = w.opened ? `rgba(64,255,214,${alpha})` : `rgba(255,84,160,${alpha})`;
    ctx.lineWidth = Math.max(6, s * 0.26);
    ctx.shadowColor = w.opened ? '#40ffd6' : '#ff54a0'; ctx.shadowBlur = 12;
    ctx.setLineDash([s * 0.22, s * 0.13]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    ctx.fillStyle = w.opened ? '#40ffd6' : '#ff54a0';
    ctx.font = `900 ${Math.max(11, s * 0.34)}px system-ui`; ctx.textAlign = 'center';
    ctx.fillText(w.opened ? '⇤⇥' : '⇥⇤', mx, my - s * 0.14);
  }
  ctx.restore();
}

function drawWalls(ctx, g, geo) {
  const pal = g.cfg.palette, { s } = geo;
  ctx.save(); ctx.lineCap = 'round';
  const segs = [];
  for (let y = 0; y < g.cfg.rows; y++) for (let x = 0; x < g.cfg.cols; x++) {
    const w = g.maze.walls[idx(g.maze, x, y)], x0 = geo.ox + x * s, y0 = geo.oy + y * s;
    if (w & 1) segs.push([x0, y0, x0 + s, y0, x, y]);
    if (w & 8) segs.push([x0, y0, x0, y0 + s, x, y]);
    if (y === g.cfg.rows - 1 && (w & 4)) segs.push([x0, y0 + s, x0 + s, y0 + s, x, y]);
    if (x === g.cfg.cols - 1 && (w & 2)) segs.push([x0 + s, y0, x0 + s, y0 + s, x, y]);
  }
  // Drop shadow, dark base, bright body, sunlit crest: coral with depth.
  const passes = [
    ['rgba(6,40,56,0.38)', s * 0.36, s * 0.07],
    [pal.coral2, s * 0.34, 0],
    [pal.coral, s * 0.235, 0],
    ['rgba(255,255,255,0.38)', s * 0.085, -s * 0.055],
  ];
  for (const [color, width, off] of passes) {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segs) { ctx.moveTo(x1 + off, y1 + off); ctx.lineTo(x2 + off, y2 + off); }
    ctx.stroke();
  }
  // Coral knobs + kelp fronds along the walls so corridors read instantly.
  for (const [x1, y1, x2, y2, gx, gy] of segs) {
    const h = hash2(gx * 3 + Math.round(x1), gy * 5 + Math.round(y1), g.maze.seed);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    ctx.fillStyle = h > 0.5 ? pal.accent : '#ffffff';
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(mx, my, Math.max(2, s * 0.055), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if (h > 0.78) {
      ctx.strokeStyle = pal.kelp; ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath(); ctx.moveTo(mx, my);
      ctx.quadraticCurveTo(mx + Math.sin(clock * 2 + h * 20) * s * 0.16, my - s * 0.22, mx + Math.sin(clock * 2.4 + h * 20) * s * 0.24, my - s * 0.4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFeatures(ctx, g, geo) {
  const { s } = geo;
  // Currents: animated chevrons pointing the shove direction.
  for (const c of g.currents) {
    const x = cx(geo, c.x), y = cy(geo, c.y);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(c.dir.dy, c.dir.dx));
    ctx.fillStyle = 'rgba(20,140,190,0.30)';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0b6e99'; ctx.lineWidth = Math.max(2.5, s * 0.09); ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const off = -s * 0.18 + i * s * 0.24 + Math.sin(clock * 5) * s * 0.03;
      ctx.beginPath(); ctx.moveTo(off - s * 0.1, -s * 0.18); ctx.lineTo(off + s * 0.1, 0); ctx.lineTo(off - s * 0.1, s * 0.18); ctx.stroke();
    }
    ctx.restore();
  }
  // Whirlpools: spinning spirals.
  for (const w of g.whirlpools) {
    const x = cx(geo, w.x), y = cy(geo, w.y);
    ctx.save(); ctx.translate(x, y);
    for (let arm = 0; arm < 3; arm++) {
      ctx.strokeStyle = arm ? 'rgba(30,160,210,0.85)' : '#e8fbff';
      ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath();
      for (let t = 0; t <= 1.01; t += 0.1) {
        const a = clock * 3.2 + arm * 2.09 + t * 4.2, r = t * s * 0.42;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        t === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  // Bubble vents.
  for (const v of g.vents) {
    const x = cx(geo, v.x), y = cy(geo, v.y);
    ctx.save();
    ctx.fillStyle = v.used ? 'rgba(90,110,120,0.5)' : '#5a7d8a';
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.22, s * 0.3, s * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    if (!v.used) {
      ctx.strokeStyle = 'rgba(190,240,255,0.95)'; ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i++) {
        const t = (clock * 0.7 + i * 0.27 + v.x) % 1;
        ctx.beginPath(); ctx.arc(x + Math.sin(clock * 3 + i * 2) * s * 0.08, y + s * 0.18 - t * s * 0.55, s * (0.05 + t * 0.06), 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Urchins.
  for (const u of g.urchins) {
    const x = cx(geo, u.x), y = cy(geo, u.y);
    ctx.save(); ctx.translate(x, y);
    ctx.strokeStyle = u.hit ? '#6b5a7a' : '#2b2140'; ctx.lineWidth = Math.max(2, s * 0.06); ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.sin(clock * 2 + u.x) * 0.06;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * s * 0.34, Math.sin(a) * s * 0.34); ctx.stroke();
    }
    ctx.fillStyle = u.hit ? '#8a76a3' : '#453264';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff5d8f'; ctx.beginPath(); ctx.arc(0, 0, s * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Pearls in open shells.
  for (const p of g.pearls) {
    if (p.got) continue;
    const x = cx(geo, p.x), y = cy(geo, p.y) + Math.sin(clock * 2.6 + p.x * 1.7 + p.y) * s * 0.04;
    ctx.save(); ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, s * 0.42);
    glow.addColorStop(0, 'rgba(255,255,255,0.75)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f7c8d8';
    ctx.beginPath(); ctx.ellipse(0, s * 0.14, s * 0.3, s * 0.16, 0, 0, Math.PI); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, s * 0.12, s * 0.3, s * 0.2, 0, Math.PI, Math.PI * 2); ctx.fill();
    const pg = ctx.createRadialGradient(-s * 0.05, -s * 0.08, 1, 0, 0, s * 0.17);
    pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#cfd8ff');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawBeam(ctx, x, y, s, color) {
  const grad = ctx.createLinearGradient(0, y - s * 2.6, 0, y);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(1, color);
  ctx.save(); ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.1, y - s * 2.6); ctx.lineTo(x + s * 0.1, y - s * 2.6);
  ctx.lineTo(x + s * 0.42, y + s * 0.2); ctx.lineTo(x - s * 0.42, y + s * 0.2);
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function drawGateAndConch(ctx, g, geo) {
  const { s } = geo;
  // Golden pearl: bigger, gold, beamed — the +300 detour.
  if (g.golden && !g.golden.got) {
    const x = cx(geo, g.golden.x), y = cy(geo, g.golden.y) + Math.sin(clock * 3.2) * s * 0.05;
    drawBeam(ctx, x, y, s, 'rgba(255,196,64,0.4)');
    ctx.save(); ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.66);
    glow.addColorStop(0, 'rgba(255,196,64,0.85)'); glow.addColorStop(1, 'rgba(255,196,64,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, s * 0.66, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f7c8d8';
    ctx.beginPath(); ctx.ellipse(0, s * 0.2, s * 0.4, s * 0.2, 0, 0, Math.PI); ctx.fill();
    const pg = ctx.createRadialGradient(-s * 0.08, -s * 0.12, 1, 0, 0, s * 0.26);
    pg.addColorStop(0, '#fff8d6'); pg.addColorStop(0.55, '#ffd166'); pg.addColorStop(1, '#e08a00');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, s * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b97a06'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      const a = clock * 2.4 + i * 1.57;
      ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.4, Math.sin(a) * s * 0.3, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // Shell gate (the way out) — chained shut until the conch is claimed.
  const gx = cx(geo, g.gate.x), gy = cy(geo, g.gate.y);
  if (g.gateOpen) drawBeam(ctx, gx, gy, s, 'rgba(123,241,211,0.5)');
  ctx.save(); ctx.translate(gx, gy);
  const pulse = 1 + Math.sin(clock * 3.4) * 0.05;
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.75 * pulse);
  glow.addColorStop(0, g.gateOpen ? 'rgba(123,241,211,0.85)' : 'rgba(255,209,102,0.55)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, s * 0.75 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = g.gateOpen ? '#0e7d66' : '#7a5a21';
  ctx.beginPath(); ctx.arc(0, s * 0.1, s * 0.4, Math.PI, 0); ctx.lineTo(s * 0.4, s * 0.42); ctx.lineTo(-s * 0.4, s * 0.42); ctx.closePath(); ctx.fill();
  ctx.fillStyle = g.gateOpen ? '#b8ffe9' : '#ffe8a3';
  ctx.beginPath(); ctx.arc(0, s * 0.1, s * 0.29, Math.PI, 0); ctx.lineTo(s * 0.29, s * 0.42); ctx.lineTo(-s * 0.29, s * 0.42); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = g.gateOpen ? '#0e7d66' : '#7a5a21'; ctx.lineWidth = Math.max(2, s * 0.05);
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * s * 0.13, s * 0.42); ctx.lineTo(i * s * 0.2, -s * 0.22); ctx.stroke(); }
  if (!g.gateOpen) {
    ctx.strokeStyle = '#3d3d4d'; ctx.lineWidth = Math.max(3, s * 0.09);
    ctx.beginPath(); ctx.moveTo(-s * 0.38, -s * 0.05); ctx.lineTo(s * 0.38, s * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 0.38, -s * 0.05); ctx.lineTo(-s * 0.38, s * 0.3); ctx.stroke();
    ctx.fillStyle = '#ffd166'; rr(ctx, -s * 0.13, s * 0.02, s * 0.26, s * 0.24, s * 0.05); ctx.fill();
    ctx.fillStyle = '#3d3d4d'; ctx.beginPath(); ctx.arc(0, s * 0.13, s * 0.05, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.save(); ctx.font = `900 ${Math.max(10, s * 0.3)}px system-ui`; ctx.textAlign = 'center';
  const glabel = g.gateOpen ? 'EXIT — OPEN' : 'SHELL GATE';
  const gly = g.gate.y === 0 ? gy + s * 0.85 : gy - s * 0.55;
  const gw = ctx.measureText(glabel).width + 12;
  const glx = Math.max(geo.ox + gw / 2 + 4, Math.min(geo.ox + geo.s * g.cfg.cols - gw / 2 - 4, gx));
  ctx.fillStyle = g.gateOpen ? 'rgba(14,125,102,0.92)' : 'rgba(255,243,176,0.92)';
  rr(ctx, glx - gw / 2, gly - s * 0.3, gw, s * 0.42, 6); ctx.fill();
  ctx.fillStyle = g.gateOpen ? '#ffffff' : '#7a4d00';
  ctx.fillText(glabel, glx, gly); ctx.restore();
  // Golden conch.
  if (!g.hasConch) {
    const x = cx(geo, g.conch.x), y = cy(geo, g.conch.y) + Math.sin(clock * 3) * s * 0.05;
    drawBeam(ctx, x, y, s, 'rgba(255,183,3,0.45)');
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5 + Math.sin(clock * 2) * 0.08);
    const cg = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.62);
    cg.addColorStop(0, 'rgba(255,209,102,0.8)'); cg.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, s * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.moveTo(-s * 0.34, s * 0.2);
    ctx.quadraticCurveTo(-s * 0.4, -s * 0.34, s * 0.05, -s * 0.36);
    ctx.quadraticCurveTo(s * 0.44, -s * 0.3, s * 0.4, s * 0.05);
    ctx.quadraticCurveTo(s * 0.36, s * 0.34, s * 0.02, s * 0.3);
    ctx.quadraticCurveTo(-s * 0.2, s * 0.36, -s * 0.34, s * 0.2);
    ctx.fill();
    ctx.strokeStyle = '#b97a06'; ctx.lineWidth = Math.max(2, s * 0.055);
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(s * 0.05, 0, s * (0.1 + i * 0.1), 0.4, Math.PI * 1.7); ctx.stroke(); }
    ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.ellipse(s * 0.34, s * 0.08, s * 0.1, s * 0.16, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.fillStyle = '#7a4d00'; ctx.font = `900 ${Math.max(10, s * 0.3)}px system-ui`;
    ctx.textAlign = 'center';
    const ly = g.conch.y === 0 ? y + s * 0.78 : y - s * 0.52;
    ctx.fillStyle = 'rgba(255,243,176,0.9)';
    const tw = ctx.measureText('CONCH').width + 12;
    const lx = Math.max(geo.ox + tw / 2 + 4, Math.min(geo.ox + geo.s * g.cfg.cols - tw / 2 - 4, x));
    rr(ctx, lx - tw / 2, ly - s * 0.3, tw, s * 0.42, 6); ctx.fill();
    ctx.fillStyle = '#7a4d00'; ctx.fillText('CONCH', lx, ly); ctx.restore();
  }
  // Start burrow marker.
  const sx = cx(geo, g.start.x), sy = cy(geo, g.start.y);
  ctx.save(); ctx.strokeStyle = 'rgba(14,125,102,0.8)'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.arc(sx, sy, s * 0.36, clock * 0.6, clock * 0.6 + Math.PI * 2); ctx.stroke(); ctx.restore();
}

function drawJelly(ctx, j, geo) {
  const { s } = geo, x = cx(geo, j.px), y = cy(geo, j.py) + Math.sin(clock * 3.2 + j.home.x) * s * 0.05;
  ctx.save(); ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.55);
  glow.addColorStop(0, `hsla(${j.hue},90%,72%,0.55)`); glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `hsla(${j.hue},85%,62%,0.9)`; ctx.lineWidth = Math.max(2, s * 0.06); ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(i * s * 0.11, s * 0.08);
    ctx.quadraticCurveTo(i * s * 0.13 + Math.sin(clock * 5 + i * 1.4) * s * 0.09, s * 0.28, i * s * 0.1 + Math.sin(clock * 5 + i) * s * 0.13, s * 0.44);
    ctx.stroke();
  }
  const dome = ctx.createLinearGradient(0, -s * 0.36, 0, s * 0.14);
  dome.addColorStop(0, `hsla(${j.hue},95%,82%,0.95)`); dome.addColorStop(1, `hsla(${j.hue},85%,58%,0.9)`);
  ctx.fillStyle = dome;
  ctx.beginPath(); ctx.arc(0, s * 0.08, s * 0.32, Math.PI, 0);
  for (let i = 0; i <= 4; i++) ctx.arc(s * 0.32 - i * s * 0.16, s * 0.1, s * 0.08, 0, Math.PI);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b2140';
  ctx.beginPath(); ctx.arc(-s * 0.11, -s * 0.1, s * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.11, -s * 0.1, s * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2b2140'; ctx.lineWidth = Math.max(1.6, s * 0.04);
  ctx.beginPath(); ctx.arc(0, s * 0.0, s * 0.09, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.restore();
}

function drawTurtle(ctx, g, geo) {
  const p = g.player, { s } = geo;
  const x = cx(geo, p.px), y = cy(geo, p.py);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, s * (0.52 + Math.sin(clock * 4) * 0.04), 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(29,158,87,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, s * 0.6, clock * 1.8, clock * 1.8 + Math.PI * 1.4); ctx.stroke();
  ctx.restore();
  if (p.invuln > 0 && Math.floor(clock * 12) % 2) ctx.globalAlpha = 0.45;
  ctx.save(); ctx.translate(x, y);
  ctx.rotate(Math.atan2(p.dir.dy, p.dir.dx));
  const squash = 1 - p.squash * 0.18;
  ctx.scale(squash, 2 - squash > 1.18 ? 1.18 : 1 + p.squash * 0.12);
  const swim = p.moving ? Math.sin(clock * 18) : Math.sin(clock * 3) * 0.4;
  ctx.fillStyle = '#57b96e';
  for (const [fx, fy, ph] of [[0.18, -0.34, 0], [0.18, 0.34, Math.PI], [-0.24, -0.3, Math.PI], [-0.24, 0.3, 0]]) {
    ctx.save(); ctx.translate(fx * s, fy * s); ctx.rotate(Math.sin(clock * 10 + ph) * (p.moving ? 0.55 : 0.15));
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.17, s * 0.09, fy > 0 ? 0.6 : -0.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  ctx.fillStyle = '#7ed492';
  ctx.beginPath(); ctx.arc(s * 0.4, 0, s * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#17301f';
  ctx.beginPath(); ctx.arc(s * 0.47, -s * 0.06, s * 0.04, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.47, s * 0.06, s * 0.04, 0, Math.PI * 2); ctx.fill();
  const shell = ctx.createRadialGradient(-s * 0.08, -s * 0.1, 2, 0, 0, s * 0.42);
  shell.addColorStop(0, '#3fae6a'); shell.addColorStop(1, '#1d6e42');
  ctx.fillStyle = shell;
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.4, s * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#14532d'; ctx.lineWidth = Math.max(2, s * 0.05); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.17, s * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2e8b57';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath(); ctx.ellipse(Math.cos(a) * s * 0.26, Math.sin(a) * s * 0.21, s * 0.08, s * 0.065, a, 0, Math.PI * 2); ctx.fill();
  }
  if (g.hasConch) {
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.arc(-s * 0.3, -s * 0.3, s * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b97a06'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-s * 0.3, -s * 0.3, s * 0.07, 0, Math.PI * 1.6); ctx.stroke();
  }
  ctx.restore(); ctx.globalAlpha = 1;
  // Objective compass ring around Pip.
  const target = g.hasConch ? g.gate : g.conch;
  const ang = Math.atan2(target.y - p.py, target.x - p.px);
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.fillStyle = g.hasConch ? '#0e7d66' : '#ffb703';
  ctx.beginPath(); ctx.moveTo(s * 0.58, 0); ctx.lineTo(s * 0.42, -s * 0.11); ctx.lineTo(s * 0.42, s * 0.11); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, g, geo) {
  for (const pt of g.particles) {
    ctx.globalAlpha = 1 - pt.t / pt.life;
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(cx(geo, pt.x), cy(geo, pt.y), pt.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawTideWater(ctx, g, geo) {
  const frac = Math.max(0, Math.min(1, 1 - g.tide / g.tideMax));
  if (frac <= 0.02) return;
  const h = geo.s * g.cfg.rows * frac * 0.42;
  const y0 = geo.oy + geo.s * g.cfg.rows - h;
  ctx.save();
  ctx.fillStyle = 'rgba(16,110,170,0.20)';
  ctx.beginPath(); ctx.moveTo(geo.ox, geo.oy + geo.s * g.cfg.rows);
  for (let x = 0; x <= geo.s * g.cfg.cols; x += 18) {
    ctx.lineTo(geo.ox + x, y0 + Math.sin(clock * 2.6 + x * 0.045) * 5);
  }
  ctx.lineTo(geo.ox + geo.s * g.cfg.cols, geo.oy + geo.s * g.cfg.rows);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(190,240,255,0.8)'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= geo.s * g.cfg.cols; x += 18) {
    const yy = y0 + Math.sin(clock * 2.6 + x * 0.045) * 5;
    x === 0 ? ctx.moveTo(geo.ox + x, yy) : ctx.lineTo(geo.ox + x, yy);
  }
  ctx.stroke();
  ctx.fillStyle = '#e8fbff'; ctx.font = '900 13px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('▲ THE TIDE RETURNS', geo.ox + 10, y0 - 9);
  ctx.restore();
}

function chip(ctx, x, y, label, value, color = '#ffffff') {
  ctx.save();
  ctx.fillStyle = 'rgba(3,34,48,0.55)'; rr(ctx, x, y, 118, 52, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,176,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = 'rgba(210,240,255,0.85)'; ctx.font = '800 10px system-ui'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 10, y + 17);
  ctx.fillStyle = color; ctx.font = '900 21px system-ui';
  ctx.fillText(value, x + 10, y + 42);
  ctx.restore();
}
const fmtTime = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function drawHud(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,34,48,0.72)'; ctx.fillRect(0, 0, VIEW.W, 84);
  ctx.fillStyle = '#ffd166'; ctx.font = '900 34px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('TIDELINE', 24, 42);
  ctx.fillStyle = '#d9f4ff'; ctx.font = '700 14px system-ui';
  const sub = `The reef maze the sea rewrites · Depth ${g.depth + 1}/5 — ${g.cfg.name}`;
  ctx.fillText(sub, 24, 66);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < g.depth ? '#7bf1d3' : i === g.depth ? '#ffd166' : 'rgba(217,244,255,0.3)';
    ctx.beginPath(); ctx.arc(228 + i * 18, 34, i === g.depth ? 7 : 5.5, 0, Math.PI * 2); ctx.fill();
  }
  chip(ctx, 470, 14, 'SCORE', String(g.score), '#ffd166');
  chip(ctx, 598, 14, 'PEARLS', `${g.pearlsGot}/${g.pearls.length}`);
  chip(ctx, 726, 14, 'CONCH', g.hasConch ? 'HELD ✓' : 'FIND IT', g.hasConch ? '#7bf1d3' : '#ffb703');
  chip(ctx, 854, 14, 'RUN TIME', fmtTime(g.elapsed));
  chip(ctx, 982, 14, 'STEPS', String(g.steps));
  chip(ctx, 1110, 14, 'CHART', `${exploredPct(g)}%`, '#7bf1d3');
  ctx.restore();
}

function drawPanel(ctx, g) {
  const pal = g.cfg.palette, x = VIEW.panelX, w = VIEW.panelW;
  ctx.save();
  ctx.fillStyle = pal.panel; rr(ctx, x, 96, w, 680, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,176,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.font = '900 17px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('CHART — FILLS AS YOU SWIM', x + 18, 128);
  // Minimap
  const mw = w - 36, mh = 196;
  const cs = Math.min(mw / g.cfg.cols, mh / g.cfg.rows);
  const ox = x + 18 + (mw - cs * g.cfg.cols) / 2, oy = 142;
  ctx.fillStyle = '#04222f'; rr(ctx, x + 14, 138, w - 28, mh + 12, 10); ctx.fill();
  for (let yy = 0; yy < g.cfg.rows; yy++) for (let xx = 0; xx < g.cfg.cols; xx++) {
    const explored = g.explored[idx(g.maze, xx, yy)];
    ctx.fillStyle = explored ? pal.sand : 'rgba(70,130,160,0.35)';
    ctx.fillRect(ox + xx * cs + 0.5, oy + yy * cs + 0.5, cs - 1, cs - 1);
  }
  const dot = (cell, color, r, ring) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cell.x + 0.5) * cs, oy + (cell.y + 0.5) * cs, r, 0, Math.PI * 2); ctx.fill();
    if (ring) { ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ox + (cell.x + 0.5) * cs, oy + (cell.y + 0.5) * cs, r + 4 + Math.sin(clock * 4) * 1.5, 0, Math.PI * 2); ctx.stroke(); }
  };
  if (g.trail) for (const c of g.trail) {
    ctx.fillStyle = 'rgba(255,170,40,0.9)';
    ctx.beginPath(); ctx.arc(ox + (c.x + 0.5) * cs, oy + (c.y + 0.5) * cs, Math.max(1.6, cs * 0.16), 0, Math.PI * 2); ctx.fill();
  }
  if (g.explored[idx(g.maze, g.gate.x, g.gate.y)] || g.hasConch) dot(g.gate, '#7bf1d3', 5, true);
  if (g.golden && !g.golden.got && g.explored[idx(g.maze, g.golden.x, g.golden.y)]) dot(g.golden, '#ffd166', 4.5, true);
  if (!g.hasConch && g.explored[idx(g.maze, g.conch.x, g.conch.y)]) dot(g.conch, '#ffb703', 5, true);
  for (const j of g.jellies) if (g.explored[idx(g.maze, j.x, j.y)]) dot(j, '#ff8fab', 3.5, false);
  dot(g.player, '#1d9e57', 5.5, true);
  ctx.fillStyle = '#d9f4ff'; ctx.font = '700 12px system-ui';
  ctx.fillText(`● Pip   ● ${g.hasConch ? 'shell gate (open)' : 'conch'}   ● jellyfish`, x + 18, oy + mh + 32);
  // Objective
  let y = oy + mh + 52;
  ctx.fillStyle = 'rgba(255,209,102,0.16)'; rr(ctx, x + 14, y, w - 28, 58, 10); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.font = '900 12px system-ui'; ctx.fillText('OBJECTIVE', x + 26, y + 20);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 16px system-ui'; ctx.fillText(objective(g), x + 26, y + 44);
  y += 74;
  // Tide meter
  const tideFrac = Math.max(0, g.tide / g.tideMax);
  ctx.fillStyle = '#d9f4ff'; ctx.font = '900 13px system-ui';
  ctx.fillText(`TIDE RETURNS IN ${fmtTime(Math.max(0, g.tide))}`, x + 18, y + 14);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; rr(ctx, x + 18, y + 22, w - 36, 18, 9); ctx.fill();
  ctx.fillStyle = tideFrac < 0.25 ? '#ff5d6c' : tideFrac < 0.5 ? '#ffb703' : '#35c4e8';
  if (tideFrac > 0.01) { rr(ctx, x + 18, y + 22, (w - 36) * tideFrac, 18, 9); ctx.fill(); }
  y += 58;
  // Hearts + seed
  ctx.font = '900 20px system-ui';
  ctx.fillStyle = '#ff8fab';
  ctx.fillText('♥'.repeat(Math.max(0, g.hearts)) + '♡'.repeat(Math.max(0, 3 - g.hearts)), x + 18, y + 18);
  ctx.fillStyle = '#d9f4ff'; ctx.font = '700 13px system-ui';
  ctx.fillText(`seed ${g.seed}`, x + 110, y + 18);
  if (g.combo >= 2) {
    ctx.fillStyle = '#ffd166'; ctx.font = '900 14px system-ui'; ctx.textAlign = 'right';
    ctx.fillText(`COMBO ×${g.combo}`, x + w - 18, y + 18);
    ctx.textAlign = 'left';
  }
  y += 36;
  // Legend
  ctx.fillStyle = '#ffd166'; ctx.font = '900 13px system-ui'; ctx.fillText('REEF GUIDE', x + 18, y + 14);
  const legend = [
    ['#ffffff', 'pearl in a shell  +100'],
    ['#ffd166', 'golden pearl in a dead end  +300'],
    ['#ffb703', 'golden conch opens the gate'],
    ['#8be9fd', 'SPACE sonar charts around you  −3s'],
    ['#40ffd6', 'surge slides coral walls open/shut'],
    ['#35c4e8', 'whirlpool swaps · current boosts'],
    ['#a8ecff', 'bubble vent  +12s of tide'],
    ['#ff8fab', 'jellyfish + urchins cost hearts/time'],
  ];
  ctx.font = '700 13.5px system-ui';
  legend.forEach(([color, text], i) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + 27, y + 32 + i * 19, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eaf7ff'; ctx.fillText(text, x + 42, y + 37 + i * 19);
  });
  y += 30 + legend.length * 19 + 2;
  ctx.fillStyle = 'rgba(217,244,255,0.85)'; ctx.font = '700 12.5px system-ui';
  ctx.fillText('WASD / arrows swim · SPACE sonar · swipe', x + 18, y + 12);
  ctx.fillText('P pause · M mute · R new run', x + 18, y + 32);
  ctx.restore();
}

function drawFloaters(ctx, g, geo) {
  ctx.save(); ctx.textAlign = 'center';
  for (const f of g.floaters) {
    ctx.globalAlpha = 1 - f.t / 1.4;
    ctx.font = '900 17px system-ui';
    ctx.fillStyle = 'rgba(3,34,48,0.75)';
    const x = cx(geo, f.x), y = cy(geo, f.y) - f.t * 34;
    ctx.fillText(f.text, x + 1.5, y + 1.5);
    ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
  }
  ctx.restore();
}
function drawToast(ctx, g) {
  ctx.save(); ctx.globalAlpha = Math.min(1, g.messageT);
  ctx.font = '800 17px system-ui'; ctx.textAlign = 'center';
  const w = ctx.measureText(g.message).width + 44;
  ctx.fillStyle = 'rgba(3,34,48,0.82)'; rr(ctx, (VIEW.mazeW + 48 - w) / 2, VIEW.H - 52, w, 38, 19); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#fff3b0'; ctx.fillText(g.message, (VIEW.mazeW + 48) / 2, VIEW.H - 27);
  ctx.restore();
}
function overlay(ctx, title, sub) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,26,38,0.62)'; ctx.fillRect(0, 84, VIEW.W, VIEW.H - 84);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 46px Georgia, serif';
  ctx.fillText(title, VIEW.W / 2, 392);
  ctx.fillStyle = '#eaf7ff'; ctx.font = '700 19px system-ui';
  ctx.fillText(sub, VIEW.W / 2, 434);
  ctx.restore();
}
function drawTitle(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,26,38,0.55)'; ctx.fillRect(0, 84, VIEW.W, VIEW.H - 84);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 76px Georgia, serif';
  ctx.fillText('TIDELINE', VIEW.W / 2, 300);
  ctx.fillStyle = '#eaf7ff'; ctx.font = '700 22px system-ui';
  ctx.fillText('The reef maze the sea rewrites — 5 depths, one returning tide', VIEW.W / 2, 342);
  ctx.font = '700 18px system-ui'; ctx.fillStyle = '#bfe9ff';
  ctx.fillText('Swim Pip the turtle to the golden conch, open the shell gate,', VIEW.W / 2, 392);
  ctx.fillText('and chart every reef before the tide closes over it.', VIEW.W / 2, 420);
  const pulse = 0.75 + Math.sin(clock * 4) * 0.25;
  ctx.globalAlpha = pulse; ctx.fillStyle = '#7bf1d3'; ctx.font = '900 24px system-ui';
  ctx.fillText('PRESS ENTER OR TAP TO DIVE', VIEW.W / 2, 492);
  ctx.restore();
}
