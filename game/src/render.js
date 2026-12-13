// render.js — every pixel of TIDELINE: the reef floor with its bright
// charted sand against deep uncharted water, coral walls, Pip's golden
// swum trail, sonar rings, surge-shifted walls, the filling chart, the
// tide meter and the HUD. The whole maze is always on screen; what
// changes is how much of it reads as known.
import { exploredPct, objective, PHASE } from './world.js';
import { idx } from './maze.js';
import { hash2 } from './rng.js';

export const VIEW = {
  W: 1280,
  H: 800,
  mazeX: 24,
  mazeY: 96,
  mazeW: 884,
  mazeH: 680,
  panelX: 932,
  panelW: 324,
};

let clock = 0;
const TAU = Math.PI * 2;

// Rounded-rectangle path; the caller decides fill versus stroke.
function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Cell size and origin that centre the maze inside its allotted box.
function geometry(g) {
  const s = Math.min(VIEW.mazeW / g.cfg.cols, VIEW.mazeH / g.cfg.rows);
  return {
    s,
    ox: VIEW.mazeX + (VIEW.mazeW - s * g.cfg.cols) / 2,
    oy: VIEW.mazeY + (VIEW.mazeH - s * g.cfg.rows) / 2,
  };
}

const centreX = (geo, x) => geo.ox + (x + 0.5) * geo.s;
const centreY = (geo, y) => geo.oy + (y + 0.5) * geo.s;

function disc(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function halo(ctx, x, y, r, inner) {
  const glow = ctx.createRadialGradient(x, y, 2, x, y, r);
  glow.addColorStop(0, inner);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  disc(ctx, x, y, r);
}

// ---------------------------------------------------------------- frame

export function draw(ctx, g, dt) {
  clock += dt;
  const pal = g.cfg.palette;

  const sea = ctx.createLinearGradient(0, 0, 0, VIEW.H);
  sea.addColorStop(0, pal.water);
  sea.addColorStop(1, pal.deep);
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);

  lightRays(ctx);
  fishSilhouettes(ctx);
  risingBubbles(ctx, g);

  ctx.save();
  if (g.shake > 0) {
    ctx.translate((Math.random() - 0.5) * 10 * g.shake, (Math.random() - 0.5) * 10 * g.shake);
  }
  const geo = geometry(g);
  mazeFloor(ctx, g, geo);
  swumTrail(ctx, g, geo);
  reefFeatures(ctx, g, geo);
  coralWalls(ctx, g, geo);
  shiftedWalls(ctx, g, geo);
  gateConchGolden(ctx, g, geo);
  sonarRings(ctx, g, geo);
  for (const jelly of g.jellies) jellyfish(ctx, jelly, geo);
  turtle(ctx, g, geo);
  particles(ctx, g, geo);
  returningTide(ctx, g, geo);
  ctx.restore();

  hud(ctx, g);
  sidePanel(ctx, g);
  floaters(ctx, g, geo);

  if (g.flash > 0) {
    ctx.fillStyle = `rgba(255,70,90,${0.16 * g.flash})`;
    ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  }
  if (g.messageT > 0 && g.phase === PHASE.PLAY) toast(ctx, g);
  if (g.paused) bannerOverlay(ctx, 'PAUSED', 'Press P to keep swimming');
  else if (g.phase === PHASE.TITLE) titleScreen(ctx);
  else if (g.banner && g.phase !== PHASE.PLAY) bannerOverlay(ctx, g.banner.title, g.banner.sub);
}

// ---------------------------------------------------------------- backdrop

function lightRays(ctx) {
  ctx.save();
  ctx.globalAlpha = 0.10;
  ctx.fillStyle = '#fffbe8';
  for (let i = 0; i < 5; i += 1) {
    const x = 120 + i * 260 + Math.sin(clock * 0.24 + i) * 26;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 90, 0);
    ctx.lineTo(x + 210, 800);
    ctx.lineTo(x + 40, 800);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function fishSilhouettes(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,40,56,0.35)';
  for (let i = 0; i < 7; i += 1) {
    const speed = 14 + i * 4;
    const x = ((clock * speed + i * 211) % 1420) - 70;
    const y = 130 + i * 92 + Math.sin(clock * 1.4 + i * 2) * 7;
    const s = 9 + (i % 3) * 4;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.42, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - s, y);
    ctx.lineTo(x - s - s * 0.7, y - s * 0.5);
    ctx.lineTo(x - s - s * 0.7, y + s * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function risingBubbles(ctx, g) {
  ctx.save();
  ctx.strokeStyle = 'rgba(220,248,255,0.55)';
  ctx.lineWidth = 1.4;
  for (const bubble of g.bubbles) {
    ctx.beginPath();
    ctx.arc(bubble.x * VIEW.W + Math.sin(clock * 2 + bubble.w) * 5, bubble.y * VIEW.H, bubble.r, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- floor

function starfish(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.translate(x, y);
  ctx.rotate(clock * 0.05);
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * TAU - Math.PI / 2;
    const radius = i % 2 ? r * 0.45 : r;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Seeded floor dressing: starfish, shells and pebbles in fixed spots.
function floorDecor(ctx, g, geo, x, y, explored) {
  const { s } = geo;
  const h = hash2(x, y, g.maze.seed);
  const px = geo.ox + (x + 0.2 + h * 0.6) * s;
  const py = geo.oy + (y + 0.25 + ((h * 7) % 1) * 0.5) * s;
  ctx.globalAlpha = explored ? 1 : 0.35;
  if (h > 0.86) {
    starfish(ctx, px, py, s * 0.16, '#ff9e5e');
  } else if (h > 0.74) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(px, py, s * 0.11, s * 0.07, h * 3, 0, TAU);
    ctx.fill();
  } else if (h < 0.1) {
    ctx.fillStyle = 'rgba(120,90,60,0.35)';
    disc(ctx, px, py, s * 0.06);
  }
  ctx.globalAlpha = 1;
  if (explored && h > 0.45 && h < 0.55) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(centreX(geo, x), centreY(geo, y), s * 0.3, clock + h * 9, clock + h * 9 + 1.7);
    ctx.stroke();
  }
}

function mazeFloor(ctx, g, geo) {
  const pal = g.cfg.palette;
  const { s } = geo;
  ctx.save();
  rounded(ctx, geo.ox - 12, geo.oy - 12, s * g.cfg.cols + 24, s * g.cfg.rows + 24, 18);
  ctx.fillStyle = 'rgba(3,34,48,0.45)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,176,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < g.cfg.rows; y += 1) {
    for (let x = 0; x < g.cfg.cols; x += 1) {
      const explored = g.explored[idx(g.maze, x, y)];
      const left = geo.ox + x * s;
      const top = geo.oy + y * s;
      if (explored) {
        // Charted sand is bright, with a caustic shimmer drifting over it.
        ctx.fillStyle = (x + y) % 2 ? pal.sand : pal.sand2;
        ctx.fillRect(left, top, s + 0.5, s + 0.5);
        ctx.fillStyle = 'rgba(255,255,255,0.20)';
        ctx.beginPath();
        ctx.ellipse(
          geo.ox + (x + 0.5) * s + Math.sin(clock * 1.6 + x * 1.3 + y) * s * 0.12,
          geo.oy + (y + 0.5) * s,
          s * 0.34,
          s * 0.13,
          0.5,
          0,
          TAU,
        );
        ctx.fill();
      } else {
        // Uncharted reef stays under deep water so the charted route
        // reads instantly, even shrunk onto a contact sheet.
        ctx.fillStyle = (x + y) % 2 ? '#14586e' : '#175f76';
        ctx.fillRect(left, top, s + 0.5, s + 0.5);
        ctx.strokeStyle = 'rgba(160,225,245,0.13)';
        ctx.lineWidth = 1;
        ctx.strokeRect(left + 0.5, top + 0.5, s - 1, s - 1);
      }
      floorDecor(ctx, g, geo, x, y, explored);
    }
  }
  ctx.restore();
}

// Pip's route as a golden dotted ribbon: progress and every paid-for
// wrong turn are visible in a single frame.
function swumTrail(ctx, g, geo) {
  if (!g.trail || g.trail.length < 2) return;
  const { s } = geo;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,150,20,0.95)';
  ctx.lineWidth = Math.max(4, s * 0.17);
  ctx.setLineDash([0.1, s * 0.3]);
  ctx.beginPath();
  g.trail.forEach((cell, i) => {
    const x = centreX(geo, cell.x);
    const y = centreY(geo, cell.y);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.lineTo(centreX(geo, g.player.px), centreY(geo, g.player.py));
  ctx.stroke();
  ctx.restore();
}

// Expanding sonar rings plus a wedge pointing at the current objective.
function sonarRings(ctx, g, geo) {
  if (!g.sonarT || g.sonarT <= 0) return;
  const { s } = geo;
  const x = centreX(geo, g.player.px);
  const y = centreY(geo, g.player.py);
  const progress = 1 - g.sonarT / 1.25;
  ctx.save();
  for (let i = 0; i < 3; i += 1) {
    const r = Math.max(2, (progress * 4.4 - i * 0.85) * s);
    if (r <= 2) continue;
    ctx.strokeStyle = `rgba(139,233,253,${0.85 - i * 0.24})`;
    ctx.lineWidth = 3.5 - i * 0.8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
  }
  const target = g.hasConch ? g.gate : g.conch;
  const angle = Math.atan2(target.y - g.player.py, target.x - g.player.px);
  ctx.fillStyle = 'rgba(255,209,102,0.42)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, s * 2.3, angle - 0.34, angle + 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Walls a surge just moved glow teal when opened, magenta when closed,
// with slide arrows — the sea rewriting the maze, made visible.
function shiftedWalls(ctx, g, geo) {
  if (!g.shifted || g.shifted.length === 0) return;
  const { s } = geo;
  ctx.save();
  ctx.lineCap = 'round';
  for (const wall of g.shifted) {
    const alpha = Math.min(1, wall.t / 1.2) * (0.72 + Math.sin(clock * 7) * 0.28);
    const x0 = geo.ox + wall.x * s;
    const y0 = geo.oy + wall.y * s;
    const horizontal = wall.dir.dy !== 0;
    const x1 = horizontal ? x0 : x0 + s;
    const y1 = horizontal ? y0 + s : y0;
    const x2 = x0 + s;
    const y2 = y0 + s;
    ctx.strokeStyle = wall.opened ? `rgba(64,255,214,${alpha})` : `rgba(255,84,160,${alpha})`;
    ctx.lineWidth = Math.max(6, s * 0.26);
    ctx.shadowColor = wall.opened ? '#40ffd6' : '#ff54a0';
    ctx.shadowBlur = 12;
    ctx.setLineDash([s * 0.22, s * 0.13]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.fillStyle = wall.opened ? '#40ffd6' : '#ff54a0';
    ctx.font = `900 ${Math.max(11, s * 0.34)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillText(wall.opened ? '⇤⇥' : '⇥⇤', (x1 + x2) / 2, (y1 + y2) / 2 - s * 0.14);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- walls

function wallSegments(g, geo) {
  const { s } = geo;
  const segments = [];
  for (let y = 0; y < g.cfg.rows; y += 1) {
    for (let x = 0; x < g.cfg.cols; x += 1) {
      const walls = g.maze.walls[idx(g.maze, x, y)];
      const x0 = geo.ox + x * s;
      const y0 = geo.oy + y * s;
      if (walls & 1) segments.push([x0, y0, x0 + s, y0, x, y]);
      if (walls & 8) segments.push([x0, y0, x0, y0 + s, x, y]);
      if (y === g.cfg.rows - 1 && (walls & 4)) segments.push([x0, y0 + s, x0 + s, y0 + s, x, y]);
      if (x === g.cfg.cols - 1 && (walls & 2)) segments.push([x0 + s, y0, x0 + s, y0 + s, x, y]);
    }
  }
  return segments;
}

function coralWalls(ctx, g, geo) {
  const pal = g.cfg.palette;
  const { s } = geo;
  const segments = wallSegments(g, geo);
  ctx.save();
  ctx.lineCap = 'round';
  // Four passes give the coral depth: shadow, dark base, body, crest.
  const passes = [
    ['rgba(6,40,56,0.38)', s * 0.36, s * 0.07],
    [pal.coral2, s * 0.34, 0],
    [pal.coral, s * 0.235, 0],
    ['rgba(255,255,255,0.38)', s * 0.085, -s * 0.055],
  ];
  for (const [color, width, offset] of passes) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) {
      ctx.moveTo(x1 + offset, y1 + offset);
      ctx.lineTo(x2 + offset, y2 + offset);
    }
    ctx.stroke();
  }
  // Knobs and kelp fronds along the walls so corridors read instantly.
  for (const [x1, y1, x2, y2, gx, gy] of segments) {
    const h = hash2(gx * 3 + Math.round(x1), gy * 5 + Math.round(y1), g.maze.seed);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    ctx.fillStyle = h > 0.5 ? pal.accent : '#ffffff';
    ctx.globalAlpha = 0.85;
    disc(ctx, mx, my, Math.max(2, s * 0.055));
    ctx.globalAlpha = 1;
    if (h > 0.78) {
      ctx.strokeStyle = pal.kelp;
      ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.quadraticCurveTo(
        mx + Math.sin(clock * 2 + h * 20) * s * 0.16,
        my - s * 0.22,
        mx + Math.sin(clock * 2.4 + h * 20) * s * 0.24,
        my - s * 0.4,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- features

function currentChevron(ctx, current, geo) {
  const { s } = geo;
  ctx.save();
  ctx.translate(centreX(geo, current.x), centreY(geo, current.y));
  ctx.rotate(Math.atan2(current.dir.dy, current.dir.dx));
  ctx.fillStyle = 'rgba(20,140,190,0.30)';
  disc(ctx, 0, 0, s * 0.42);
  ctx.strokeStyle = '#0b6e99';
  ctx.lineWidth = Math.max(2.5, s * 0.09);
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i += 1) {
    const off = -s * 0.18 + i * s * 0.24 + Math.sin(clock * 5) * s * 0.03;
    ctx.beginPath();
    ctx.moveTo(off - s * 0.1, -s * 0.18);
    ctx.lineTo(off + s * 0.1, 0);
    ctx.lineTo(off - s * 0.1, s * 0.18);
    ctx.stroke();
  }
  ctx.restore();
}

function whirlpoolSpiral(ctx, pool, geo) {
  const { s } = geo;
  ctx.save();
  ctx.translate(centreX(geo, pool.x), centreY(geo, pool.y));
  for (let arm = 0; arm < 3; arm += 1) {
    ctx.strokeStyle = arm ? 'rgba(30,160,210,0.85)' : '#e8fbff';
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.beginPath();
    for (let t = 0; t <= 1.01; t += 0.1) {
      const angle = clock * 3.2 + arm * 2.09 + t * 4.2;
      const radius = t * s * 0.42;
      const px = Math.cos(angle) * radius;
      const py = Math.sin(angle) * radius;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function bubbleVent(ctx, vent, geo) {
  const { s } = geo;
  const x = centreX(geo, vent.x);
  const y = centreY(geo, vent.y);
  ctx.save();
  ctx.fillStyle = vent.used ? 'rgba(90,110,120,0.5)' : '#5a7d8a';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.22, s * 0.3, s * 0.16, 0, 0, TAU);
  ctx.fill();
  if (!vent.used) {
    ctx.strokeStyle = 'rgba(190,240,255,0.95)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 4; i += 1) {
      const t = (clock * 0.7 + i * 0.27 + vent.x) % 1;
      ctx.beginPath();
      ctx.arc(
        x + Math.sin(clock * 3 + i * 2) * s * 0.08,
        y + s * 0.18 - t * s * 0.55,
        s * (0.05 + t * 0.06),
        0,
        TAU,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
}

function urchinSpikes(ctx, urchin, geo) {
  const { s } = geo;
  ctx.save();
  ctx.translate(centreX(geo, urchin.x), centreY(geo, urchin.y));
  ctx.strokeStyle = urchin.hit ? '#6b5a7a' : '#2b2140';
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * TAU + Math.sin(clock * 2 + urchin.x) * 0.06;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(angle) * s * 0.34, Math.sin(angle) * s * 0.34);
    ctx.stroke();
  }
  ctx.fillStyle = urchin.hit ? '#8a76a3' : '#453264';
  disc(ctx, 0, 0, s * 0.17);
  ctx.fillStyle = '#ff5d8f';
  disc(ctx, 0, 0, s * 0.055);
  ctx.restore();
}

function pearlInShell(ctx, pearl, geo) {
  const { s } = geo;
  const x = centreX(geo, pearl.x);
  const y = centreY(geo, pearl.y) + Math.sin(clock * 2.6 + pearl.x * 1.7 + pearl.y) * s * 0.04;
  ctx.save();
  ctx.translate(x, y);
  halo(ctx, 0, 0, s * 0.42, 'rgba(255,255,255,0.75)');
  ctx.fillStyle = '#f7c8d8';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.14, s * 0.3, s * 0.16, 0, 0, Math.PI);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, s * 0.12, s * 0.3, s * 0.2, 0, Math.PI, TAU);
  ctx.fill();
  const sheen = ctx.createRadialGradient(-s * 0.05, -s * 0.08, 1, 0, 0, s * 0.17);
  sheen.addColorStop(0, '#ffffff');
  sheen.addColorStop(1, '#cfd8ff');
  ctx.fillStyle = sheen;
  disc(ctx, 0, 0, s * 0.16);
  ctx.restore();
}

function reefFeatures(ctx, g, geo) {
  for (const current of g.currents) currentChevron(ctx, current, geo);
  for (const pool of g.whirlpools) whirlpoolSpiral(ctx, pool, geo);
  for (const vent of g.vents) bubbleVent(ctx, vent, geo);
  for (const urchin of g.urchins) urchinSpikes(ctx, urchin, geo);
  for (const pearl of g.pearls) {
    if (!pearl.got) pearlInShell(ctx, pearl, geo);
  }
}

// A shaft of light over whatever the swimmer most needs to notice.
function lightBeam(ctx, x, y, s, color) {
  const beam = ctx.createLinearGradient(0, y - s * 2.6, 0, y);
  beam.addColorStop(0, 'rgba(255,255,255,0)');
  beam.addColorStop(1, color);
  ctx.save();
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.1, y - s * 2.6);
  ctx.lineTo(x + s * 0.1, y - s * 2.6);
  ctx.lineTo(x + s * 0.42, y + s * 0.2);
  ctx.lineTo(x - s * 0.42, y + s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Small pill label that stays inside the maze box.
function cellLabel(ctx, g, geo, centre, labelY, text, bg, fg) {
  const { s } = geo;
  ctx.save();
  ctx.font = `900 ${Math.max(10, s * 0.3)}px system-ui`;
  ctx.textAlign = 'center';
  const width = ctx.measureText(text).width + 12;
  const half = width / 2;
  const clamped = Math.max(geo.ox + half + 4, Math.min(geo.ox + s * g.cfg.cols - half - 4, centre));
  ctx.fillStyle = bg;
  rounded(ctx, clamped - half, labelY - s * 0.3, width, s * 0.42, 6);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.fillText(text, clamped, labelY);
  ctx.restore();
}

function goldenPearl(ctx, g, geo) {
  if (!g.golden || g.golden.got) return;
  const { s } = geo;
  const x = centreX(geo, g.golden.x);
  const y = centreY(geo, g.golden.y) + Math.sin(clock * 3.2) * s * 0.05;
  lightBeam(ctx, x, y, s, 'rgba(255,196,64,0.4)');
  ctx.save();
  ctx.translate(x, y);
  halo(ctx, 0, 0, s * 0.66, 'rgba(255,196,64,0.85)');
  ctx.fillStyle = '#f7c8d8';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.2, s * 0.4, s * 0.2, 0, 0, Math.PI);
  ctx.fill();
  const gold = ctx.createRadialGradient(-s * 0.08, -s * 0.12, 1, 0, 0, s * 0.26);
  gold.addColorStop(0, '#fff8d6');
  gold.addColorStop(0.55, '#ffd166');
  gold.addColorStop(1, '#e08a00');
  ctx.fillStyle = gold;
  disc(ctx, 0, 0, s * 0.25);
  ctx.strokeStyle = '#b97a06';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.25, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i += 1) {
    const angle = clock * 2.4 + i * 1.57;
    disc(ctx, Math.cos(angle) * s * 0.4, Math.sin(angle) * s * 0.3, 2.4);
  }
  ctx.restore();
}

function shellGate(ctx, g, geo) {
  const { s } = geo;
  const gx = centreX(geo, g.gate.x);
  const gy = centreY(geo, g.gate.y);
  if (g.gateOpen) lightBeam(ctx, gx, gy, s, 'rgba(123,241,211,0.5)');
  const pulse = 1 + Math.sin(clock * 3.4) * 0.05;
  ctx.save();
  ctx.translate(gx, gy);
  halo(ctx, 0, 0, s * 0.75 * pulse, g.gateOpen ? 'rgba(123,241,211,0.85)' : 'rgba(255,209,102,0.55)');
  ctx.fillStyle = g.gateOpen ? '#0e7d66' : '#7a5a21';
  ctx.beginPath();
  ctx.arc(0, s * 0.1, s * 0.4, Math.PI, 0);
  ctx.lineTo(s * 0.4, s * 0.42);
  ctx.lineTo(-s * 0.4, s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = g.gateOpen ? '#b8ffe9' : '#ffe8a3';
  ctx.beginPath();
  ctx.arc(0, s * 0.1, s * 0.29, Math.PI, 0);
  ctx.lineTo(s * 0.29, s * 0.42);
  ctx.lineTo(-s * 0.29, s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = g.gateOpen ? '#0e7d66' : '#7a5a21';
  ctx.lineWidth = Math.max(2, s * 0.05);
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * s * 0.13, s * 0.42);
    ctx.lineTo(i * s * 0.2, -s * 0.22);
    ctx.stroke();
  }
  if (!g.gateOpen) {
    ctx.strokeStyle = '#3d3d4d';
    ctx.lineWidth = Math.max(3, s * 0.09);
    ctx.beginPath();
    ctx.moveTo(-s * 0.38, -s * 0.05);
    ctx.lineTo(s * 0.38, s * 0.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 0.38, -s * 0.05);
    ctx.lineTo(-s * 0.38, s * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    rounded(ctx, -s * 0.13, s * 0.02, s * 0.26, s * 0.24, s * 0.05);
    ctx.fill();
    ctx.fillStyle = '#3d3d4d';
    disc(ctx, 0, s * 0.13, s * 0.05);
  }
  ctx.restore();
  const labelY = g.gate.y === 0 ? gy + s * 0.85 : gy - s * 0.55;
  cellLabel(
    ctx,
    g,
    geo,
    gx,
    labelY,
    g.gateOpen ? 'EXIT — OPEN' : 'SHELL GATE',
    g.gateOpen ? 'rgba(14,125,102,0.92)' : 'rgba(255,243,176,0.92)',
    g.gateOpen ? '#ffffff' : '#7a4d00',
  );
}

function goldenConch(ctx, g, geo) {
  if (g.hasConch) return;
  const { s } = geo;
  const x = centreX(geo, g.conch.x);
  const y = centreY(geo, g.conch.y) + Math.sin(clock * 3) * s * 0.05;
  lightBeam(ctx, x, y, s, 'rgba(255,183,3,0.45)');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5 + Math.sin(clock * 2) * 0.08);
  halo(ctx, 0, 0, s * 0.62, 'rgba(255,209,102,0.8)');
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.moveTo(-s * 0.34, s * 0.2);
  ctx.quadraticCurveTo(-s * 0.4, -s * 0.34, s * 0.05, -s * 0.36);
  ctx.quadraticCurveTo(s * 0.44, -s * 0.3, s * 0.4, s * 0.05);
  ctx.quadraticCurveTo(s * 0.36, s * 0.34, s * 0.02, s * 0.3);
  ctx.quadraticCurveTo(-s * 0.2, s * 0.36, -s * 0.34, s * 0.2);
  ctx.fill();
  ctx.strokeStyle = '#b97a06';
  ctx.lineWidth = Math.max(2, s * 0.055);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(s * 0.05, 0, s * (0.1 + i * 0.1), 0.4, Math.PI * 1.7);
    ctx.stroke();
  }
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.ellipse(s * 0.34, s * 0.08, s * 0.1, s * 0.16, 0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
  const labelY = g.conch.y === 0 ? y + s * 0.78 : y - s * 0.52;
  cellLabel(ctx, g, geo, x, labelY, 'CONCH', 'rgba(255,243,176,0.9)', '#7a4d00');
}

function gateConchGolden(ctx, g, geo) {
  const { s } = geo;
  goldenPearl(ctx, g, geo);
  shellGate(ctx, g, geo);
  goldenConch(ctx, g, geo);
  // Dashed ring over the start burrow.
  ctx.save();
  ctx.strokeStyle = 'rgba(14,125,102,0.8)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(centreX(geo, g.start.x), centreY(geo, g.start.y), s * 0.36, clock * 0.6, clock * 0.6 + TAU);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- creatures

function jellyfish(ctx, jelly, geo) {
  const { s } = geo;
  const x = centreX(geo, jelly.px);
  const y = centreY(geo, jelly.py) + Math.sin(clock * 3.2 + jelly.home.x) * s * 0.05;
  ctx.save();
  ctx.translate(x, y);
  halo(ctx, 0, 0, s * 0.55, `hsla(${jelly.hue},90%,72%,0.55)`);
  ctx.strokeStyle = `hsla(${jelly.hue},85%,62%,0.9)`;
  ctx.lineWidth = Math.max(2, s * 0.06);
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * s * 0.11, s * 0.08);
    ctx.quadraticCurveTo(
      i * s * 0.13 + Math.sin(clock * 5 + i * 1.4) * s * 0.09,
      s * 0.28,
      i * s * 0.1 + Math.sin(clock * 5 + i) * s * 0.13,
      s * 0.44,
    );
    ctx.stroke();
  }
  const dome = ctx.createLinearGradient(0, -s * 0.36, 0, s * 0.14);
  dome.addColorStop(0, `hsla(${jelly.hue},95%,82%,0.95)`);
  dome.addColorStop(1, `hsla(${jelly.hue},85%,58%,0.9)`);
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.arc(0, s * 0.08, s * 0.32, Math.PI, 0);
  for (let i = 0; i <= 4; i += 1) {
    ctx.arc(s * 0.32 - i * s * 0.16, s * 0.1, s * 0.08, 0, Math.PI);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b2140';
  disc(ctx, -s * 0.11, -s * 0.1, s * 0.045);
  disc(ctx, s * 0.11, -s * 0.1, s * 0.045);
  ctx.strokeStyle = '#2b2140';
  ctx.lineWidth = Math.max(1.6, s * 0.04);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.09, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
}

function turtleFlippers(ctx, g, s) {
  const p = g.player;
  ctx.fillStyle = '#57b96e';
  const flippers = [
    [0.18, -0.34, 0],
    [0.18, 0.34, Math.PI],
    [-0.24, -0.3, Math.PI],
    [-0.24, 0.3, 0],
  ];
  for (const [fx, fy, phase] of flippers) {
    ctx.save();
    ctx.translate(fx * s, fy * s);
    ctx.rotate(Math.sin(clock * 10 + phase) * (p.moving ? 0.55 : 0.15));
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.17, s * 0.09, fy > 0 ? 0.6 : -0.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function turtle(ctx, g, geo) {
  const p = g.player;
  const { s } = geo;
  const x = centreX(geo, p.px);
  const y = centreY(geo, p.py);

  // Finder rings so Pip is unmissable at any size.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, s * (0.52 + Math.sin(clock * 4) * 0.04), 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(29,158,87,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, s * 0.6, clock * 1.8, clock * 1.8 + Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();

  if (p.invuln > 0 && Math.floor(clock * 12) % 2) ctx.globalAlpha = 0.45;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(p.dir.dy, p.dir.dx));
  const squashX = 1 - p.squash * 0.18;
  ctx.scale(squashX, Math.min(1.18, 1 + p.squash * 0.12));
  turtleFlippers(ctx, g, s);
  ctx.fillStyle = '#7ed492';
  disc(ctx, s * 0.4, 0, s * 0.17);
  ctx.fillStyle = '#17301f';
  disc(ctx, s * 0.47, -s * 0.06, s * 0.04);
  disc(ctx, s * 0.47, s * 0.06, s * 0.04);
  const shell = ctx.createRadialGradient(-s * 0.08, -s * 0.1, 2, 0, 0, s * 0.42);
  shell.addColorStop(0, '#3fae6a');
  shell.addColorStop(1, '#1d6e42');
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.4, s * 0.34, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = Math.max(2, s * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.17, s * 0.14, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2e8b57';
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * TAU;
    ctx.beginPath();
    ctx.ellipse(Math.cos(angle) * s * 0.26, Math.sin(angle) * s * 0.21, s * 0.08, s * 0.065, angle, 0, TAU);
    ctx.fill();
  }
  if (g.hasConch) {
    ctx.fillStyle = '#ffb703';
    disc(ctx, -s * 0.3, -s * 0.3, s * 0.13);
    ctx.strokeStyle = '#b97a06';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-s * 0.3, -s * 0.3, s * 0.07, 0, Math.PI * 1.6);
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // Compass needle on the ring, aimed at conch or gate.
  const target = g.hasConch ? g.gate : g.conch;
  const angle = Math.atan2(target.y - p.py, target.x - p.px);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = g.hasConch ? '#0e7d66' : '#ffb703';
  ctx.beginPath();
  ctx.moveTo(s * 0.58, 0);
  ctx.lineTo(s * 0.42, -s * 0.11);
  ctx.lineTo(s * 0.42, s * 0.11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function particles(ctx, g, geo) {
  for (const particle of g.particles) {
    ctx.globalAlpha = 1 - particle.t / particle.life;
    ctx.fillStyle = particle.color;
    disc(ctx, centreX(geo, particle.x), centreY(geo, particle.y), particle.r);
  }
  ctx.globalAlpha = 1;
}

// Water creeping up the maze as the tide timer drains.
function returningTide(ctx, g, geo) {
  const drained = Math.max(0, Math.min(1, 1 - g.tide / g.tideMax));
  if (drained <= 0.02) return;
  const mazeW = geo.s * g.cfg.cols;
  const mazeH = geo.s * g.cfg.rows;
  const surfaceY = geo.oy + mazeH - mazeH * drained * 0.42;
  const waveY = (offset) => surfaceY + Math.sin(clock * 2.6 + offset * 0.045) * 5;
  ctx.save();
  ctx.fillStyle = 'rgba(16,110,170,0.20)';
  ctx.beginPath();
  ctx.moveTo(geo.ox, geo.oy + mazeH);
  for (let offset = 0; offset <= mazeW; offset += 18) {
    ctx.lineTo(geo.ox + offset, waveY(offset));
  }
  ctx.lineTo(geo.ox + mazeW, geo.oy + mazeH);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,240,255,0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let offset = 0; offset <= mazeW; offset += 18) {
    if (offset === 0) ctx.moveTo(geo.ox + offset, waveY(offset));
    else ctx.lineTo(geo.ox + offset, waveY(offset));
  }
  ctx.stroke();
  ctx.fillStyle = '#e8fbff';
  ctx.font = '900 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('▲ THE TIDE RETURNS', geo.ox + 10, surfaceY - 9);
  ctx.restore();
}

// ---------------------------------------------------------------- HUD

function statChip(ctx, x, y, label, value, color = '#ffffff') {
  ctx.save();
  ctx.fillStyle = 'rgba(3,34,48,0.55)';
  rounded(ctx, x, y, 118, 52, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,176,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(210,240,255,0.85)';
  ctx.font = '800 10px system-ui';
  ctx.fillText(label, x + 10, y + 17);
  ctx.fillStyle = color;
  ctx.font = '900 21px system-ui';
  ctx.fillText(value, x + 10, y + 42);
  ctx.restore();
}

function clockText(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(whole / 60)).padStart(2, '0');
  const ss = String(whole % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function hud(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,34,48,0.72)';
  ctx.fillRect(0, 0, VIEW.W, 84);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText('TIDELINE', 24, 42);
  ctx.fillStyle = '#d9f4ff';
  ctx.font = '700 14px system-ui';
  ctx.fillText(`The reef maze the sea rewrites · Depth ${g.depth + 1}/5 — ${g.cfg.name}`, 24, 66);
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = i < g.depth ? '#7bf1d3' : i === g.depth ? '#ffd166' : 'rgba(217,244,255,0.3)';
    disc(ctx, 228 + i * 18, 34, i === g.depth ? 7 : 5.5);
  }
  statChip(ctx, 470, 14, 'SCORE', String(g.score), '#ffd166');
  statChip(ctx, 598, 14, 'PEARLS', `${g.pearlsGot}/${g.pearls.length}`);
  statChip(ctx, 726, 14, 'CONCH', g.hasConch ? 'HELD ✓' : 'FIND IT', g.hasConch ? '#7bf1d3' : '#ffb703');
  statChip(ctx, 854, 14, 'RUN TIME', clockText(g.elapsed));
  statChip(ctx, 982, 14, 'STEPS', String(g.steps));
  statChip(ctx, 1110, 14, 'CHART', `${exploredPct(g)}%`, '#7bf1d3');
  ctx.restore();
}

// ---------------------------------------------------------------- panel

function minimap(ctx, g, x, w) {
  const pal = g.cfg.palette;
  const mapW = w - 36;
  const mapH = 196;
  const cs = Math.min(mapW / g.cfg.cols, mapH / g.cfg.rows);
  const ox = x + 18 + (mapW - cs * g.cfg.cols) / 2;
  const oy = 142;
  ctx.fillStyle = '#04222f';
  rounded(ctx, x + 14, 138, w - 28, mapH + 12, 10);
  ctx.fill();
  for (let yy = 0; yy < g.cfg.rows; yy += 1) {
    for (let xx = 0; xx < g.cfg.cols; xx += 1) {
      const explored = g.explored[idx(g.maze, xx, yy)];
      ctx.fillStyle = explored ? pal.sand : 'rgba(70,130,160,0.35)';
      ctx.fillRect(ox + xx * cs + 0.5, oy + yy * cs + 0.5, cs - 1, cs - 1);
    }
  }
  const dot = (cell, color, r, ring) => {
    const px = ox + (cell.x + 0.5) * cs;
    const py = oy + (cell.y + 0.5) * cs;
    ctx.fillStyle = color;
    disc(ctx, px, py, r);
    if (ring) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, r + 4 + Math.sin(clock * 4) * 1.5, 0, TAU);
      ctx.stroke();
    }
  };
  if (g.trail) {
    ctx.fillStyle = 'rgba(255,170,40,0.9)';
    for (const cell of g.trail) {
      disc(ctx, ox + (cell.x + 0.5) * cs, oy + (cell.y + 0.5) * cs, Math.max(1.6, cs * 0.16));
    }
  }
  const charted = (cell) => g.explored[idx(g.maze, cell.x, cell.y)];
  if (charted(g.gate) || g.hasConch) dot(g.gate, '#7bf1d3', 5, true);
  if (g.golden && !g.golden.got && charted(g.golden)) dot(g.golden, '#ffd166', 4.5, true);
  if (!g.hasConch && charted(g.conch)) dot(g.conch, '#ffb703', 5, true);
  for (const jelly of g.jellies) {
    if (charted(jelly)) dot(jelly, '#ff8fab', 3.5, false);
  }
  dot(g.player, '#1d9e57', 5.5, true);
  ctx.fillStyle = '#d9f4ff';
  ctx.font = '700 12px system-ui';
  ctx.fillText(`● Pip   ● ${g.hasConch ? 'shell gate (open)' : 'conch'}   ● jellyfish`, x + 18, oy + mapH + 32);
  return oy + mapH;
}

const LEGEND = [
  ['#ffffff', 'pearl in a shell  +100'],
  ['#ffd166', 'golden pearl in a dead end  +300'],
  ['#ffb703', 'golden conch opens the gate'],
  ['#8be9fd', 'SPACE sonar charts around you  −3s'],
  ['#40ffd6', 'surge slides coral walls open/shut'],
  ['#35c4e8', 'whirlpool swaps · current boosts'],
  ['#a8ecff', 'bubble vent  +12s of tide'],
  ['#ff8fab', 'jellyfish + urchins cost hearts/time'],
];

function sidePanel(ctx, g) {
  const pal = g.cfg.palette;
  const x = VIEW.panelX;
  const w = VIEW.panelW;
  ctx.save();
  ctx.fillStyle = pal.panel;
  rounded(ctx, x, 96, w, 680, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,176,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 17px system-ui';
  ctx.fillText('CHART — FILLS AS YOU SWIM', x + 18, 128);

  let y = minimap(ctx, g, x, w) + 52;

  ctx.fillStyle = 'rgba(255,209,102,0.16)';
  rounded(ctx, x + 14, y, w - 28, 58, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 12px system-ui';
  ctx.fillText('OBJECTIVE', x + 26, y + 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 16px system-ui';
  ctx.fillText(objective(g), x + 26, y + 44);
  y += 74;

  const tideFrac = Math.max(0, g.tide / g.tideMax);
  ctx.fillStyle = '#d9f4ff';
  ctx.font = '900 13px system-ui';
  ctx.fillText(`TIDE RETURNS IN ${clockText(g.tide)}`, x + 18, y + 14);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rounded(ctx, x + 18, y + 22, w - 36, 18, 9);
  ctx.fill();
  ctx.fillStyle = tideFrac < 0.25 ? '#ff5d6c' : tideFrac < 0.5 ? '#ffb703' : '#35c4e8';
  if (tideFrac > 0.01) {
    rounded(ctx, x + 18, y + 22, (w - 36) * tideFrac, 18, 9);
    ctx.fill();
  }
  y += 58;

  ctx.font = '900 20px system-ui';
  ctx.fillStyle = '#ff8fab';
  ctx.fillText('♥'.repeat(Math.max(0, g.hearts)) + '♡'.repeat(Math.max(0, 3 - g.hearts)), x + 18, y + 18);
  ctx.fillStyle = '#d9f4ff';
  ctx.font = '700 13px system-ui';
  ctx.fillText(`seed ${g.seed}`, x + 110, y + 18);
  if (g.combo >= 2) {
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 14px system-ui';
    ctx.textAlign = 'right';
    ctx.fillText(`COMBO ×${g.combo}`, x + w - 18, y + 18);
    ctx.textAlign = 'left';
  }
  y += 36;

  ctx.fillStyle = '#ffd166';
  ctx.font = '900 13px system-ui';
  ctx.fillText('REEF GUIDE', x + 18, y + 14);
  ctx.font = '700 13.5px system-ui';
  LEGEND.forEach(([color, text], i) => {
    ctx.fillStyle = color;
    disc(ctx, x + 27, y + 32 + i * 19, 6);
    ctx.fillStyle = '#eaf7ff';
    ctx.fillText(text, x + 42, y + 37 + i * 19);
  });
  y += 30 + LEGEND.length * 19 + 2;

  ctx.fillStyle = 'rgba(217,244,255,0.85)';
  ctx.font = '700 12.5px system-ui';
  ctx.fillText('WASD / arrows swim · SPACE sonar · swipe', x + 18, y + 12);
  ctx.fillText('P pause · M mute · R new run', x + 18, y + 32);
  ctx.restore();
}

// ---------------------------------------------------------------- overlays

function floaters(ctx, g, geo) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 17px system-ui';
  for (const item of g.floaters) {
    ctx.globalAlpha = 1 - item.t / 1.4;
    const x = centreX(geo, item.x);
    const y = centreY(geo, item.y) - item.t * 34;
    ctx.fillStyle = 'rgba(3,34,48,0.75)';
    ctx.fillText(item.text, x + 1.5, y + 1.5);
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, x, y);
  }
  ctx.restore();
}

function toast(ctx, g) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, g.messageT);
  ctx.font = '800 17px system-ui';
  ctx.textAlign = 'center';
  const width = ctx.measureText(g.message).width + 44;
  const centre = (VIEW.mazeW + 48) / 2;
  ctx.fillStyle = 'rgba(3,34,48,0.82)';
  rounded(ctx, centre - width / 2, VIEW.H - 52, width, 38, 19);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.7)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fff3b0';
  ctx.fillText(g.message, centre, VIEW.H - 27);
  ctx.restore();
}

function bannerOverlay(ctx, title, sub) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,26,38,0.62)';
  ctx.fillRect(0, 84, VIEW.W, VIEW.H - 84);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 46px Georgia, serif';
  ctx.fillText(title, VIEW.W / 2, 392);
  ctx.fillStyle = '#eaf7ff';
  ctx.font = '700 19px system-ui';
  ctx.fillText(sub, VIEW.W / 2, 434);
  ctx.restore();
}

function titleScreen(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,26,38,0.55)';
  ctx.fillRect(0, 84, VIEW.W, VIEW.H - 84);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 76px Georgia, serif';
  ctx.fillText('TIDELINE', VIEW.W / 2, 300);
  ctx.fillStyle = '#eaf7ff';
  ctx.font = '700 22px system-ui';
  ctx.fillText('The reef maze the sea rewrites — 5 depths, one returning tide', VIEW.W / 2, 342);
  ctx.font = '700 18px system-ui';
  ctx.fillStyle = '#bfe9ff';
  ctx.fillText('Swim Pip the turtle to the golden conch, open the shell gate,', VIEW.W / 2, 392);
  ctx.fillText('and chart every reef before the tide closes over it.', VIEW.W / 2, 420);
  ctx.globalAlpha = 0.75 + Math.sin(clock * 4) * 0.25;
  ctx.fillStyle = '#7bf1d3';
  ctx.font = '900 24px system-ui';
  ctx.fillText('PRESS ENTER OR TAP TO DIVE', VIEW.W / 2, 492);
  ctx.restore();
}
