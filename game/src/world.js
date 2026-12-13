// world.js — TIDELINE run state and rules. Pip the reef turtle must find the
// golden conch, open the shell gate and slip out before the tide returns.
// Tools change the route: currents shove you a cell, whirlpools swap you
// across the reef, bubble vents buy tide-time, and a sonar ping charts the
// reef around you for 3s of tide. The sea rewrites the maze: every surge
// slides coral walls open or shut (never sealing the conch or gate away),
// so a memorised route rots. Urchins and jellyfish make a wrong turn cost
// hearts and seconds; Pip's golden trail marks every cell already swum.
import { LEVELS, SCORE } from './levels.js';
import { generateMaze, bfsDistances, bfsPath, deadEnds, open, idx, DIRS } from './maze.js';
import { makeRng, shuffle } from './rng.js';
import { sfx } from './audio.js';

export const PHASE = { TITLE: 'title', PLAY: 'play', CLEAR: 'clear', OVER: 'over', WIN: 'win' };

export function newRun(seed) {
  const g = {
    seed, depth: 0, phase: PHASE.TITLE, paused: false,
    score: 0, pearlsTotal: 0, stepsTotal: 0, timeTotal: 0, hearts: 3,
    banner: null, shake: 0, flash: 0, message: '', messageT: 0,
    particles: [], floaters: [], bubbles: [],
  };
  loadDepth(g, 0);
  return g;
}

export function loadDepth(g, depth) {
  const cfg = LEVELS[depth];
  const seed = (g.seed * 7919 + depth * 104729 + 17) >>> 0;
  const maze = generateMaze(cfg.cols, cfg.rows, cfg.braid, seed);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const start = { x: 0, y: cfg.rows - 1 };
  const dist = bfsDistances(maze, start.x, start.y);
  const cells = [];
  for (let y = 0; y < cfg.rows; y++) for (let x = 0; x < cfg.cols; x++) {
    cells.push({ x, y, d: dist[idx(maze, x, y)] });
  }
  const far = cells.filter(c => c.d > 6).sort((a, b) => b.d - a.d);
  const gate = { ...far[0] };
  const distGate = bfsDistances(maze, gate.x, gate.y);
  // Conch: far from start AND far from the gate, so the route bends.
  const conch = cells
    .filter(c => c.d > 8 && distGate[idx(maze, c.x, c.y)] > 8)
    .sort((a, b) => (b.d + distGate[idx(maze, b.x, b.y)]) - (a.d + distGate[idx(maze, a.x, a.y)]))[0]
    || far[Math.floor(far.length / 2)];
  const taken = new Set([idx(maze, start.x, start.y), idx(maze, gate.x, gate.y), idx(maze, conch.x, conch.y)]);
  const free = shuffle(rng, cells.filter(c => c.d >= 3 && !taken.has(idx(maze, c.x, c.y))));
  const take = n => { const out = []; while (out.length < n && free.length) { const c = free.pop(); if (!taken.has(idx(maze, c.x, c.y))) { taken.add(idx(maze, c.x, c.y)); out.push({ x: c.x, y: c.y }); } } return out; };
  // Pearls favour dead ends: the reward for exploring a wrong-looking turn.
  const ends = shuffle(rng, deadEnds(maze).filter(c => !taken.has(idx(maze, c.x, c.y)) && dist[idx(maze, c.x, c.y)] >= 3));
  const pearls = [];
  for (const c of ends) { if (pearls.length >= Math.ceil(cfg.pearls * 0.6)) break; taken.add(idx(maze, c.x, c.y)); pearls.push({ x: c.x, y: c.y, got: false }); }
  for (const c of take(cfg.pearls - pearls.length)) pearls.push({ x: c.x, y: c.y, got: false });
  // One golden pearl per depth, hidden in the farthest dead end: +300 for
  // the detour a cautious swimmer would skip.
  const goldenCell = deadEnds(maze)
    .filter(c => !taken.has(idx(maze, c.x, c.y)))
    .sort((a, b) => dist[idx(maze, b.x, b.y)] - dist[idx(maze, a.x, a.y)])[0]
    || take(1)[0];
  if (goldenCell) taken.add(idx(maze, goldenCell.x, goldenCell.y));
  const golden = goldenCell ? { ...goldenCell, got: false } : null;
  const urchins = take(cfg.urchins).map(c => ({ ...c, hit: false }));
  const vents = take(cfg.vents).map(c => ({ ...c, used: false }));
  // Currents and whirlpools sit only on junctions (3+ open sides) so they are
  // always a choice, never a chokepoint that can cut the reef in two.
  const takeJunction = n => {
    const out = [];
    for (let i = free.length - 1; i >= 0 && out.length < n; i--) {
      const c = free[i];
      const degree = DIRS.filter(d => open(maze, c.x, c.y, d)).length;
      if (degree >= 3 && !taken.has(idx(maze, c.x, c.y))) {
        taken.add(idx(maze, c.x, c.y)); out.push({ x: c.x, y: c.y }); free.splice(i, 1);
      }
    }
    return out.concat(take(n - out.length));
  };
  const currents = takeJunction(cfg.currents).map(c => {
    const dirs = DIRS.filter(d => open(maze, c.x, c.y, d));
    return { ...c, dir: dirs[Math.floor(rng() * dirs.length)] || DIRS[1] };
  });
  // Whirlpools additionally must not be articulation points: with the cell
  // blocked, start must still reach both conch and gate, so the teleport is
  // always an optional shortcut and never the only way through.
  const reachableAvoiding = blocked => {
    const seen = new Set([idx(maze, start.x, start.y)]);
    const queue = [[start.x, start.y]];
    for (let h = 0; h < queue.length; h++) {
      const [x, y] = queue[h];
      for (const d of DIRS) {
        if (!open(maze, x, y, d)) continue;
        const nx = x + d.dx, ny = y + d.dy, k = idx(maze, nx, ny);
        if (seen.has(k) || blocked.has(k)) continue;
        seen.add(k); queue.push([nx, ny]);
      }
    }
    return seen.has(idx(maze, conch.x, conch.y)) && seen.has(idx(maze, gate.x, gate.y));
  };
  const whirl = [];
  for (let i = free.length - 1; i >= 0 && whirl.length < 2; i--) {
    const c = free[i];
    if (taken.has(idx(maze, c.x, c.y))) continue;
    const blocked = new Set([...whirl.map(w => idx(maze, w.x, w.y)), idx(maze, c.x, c.y)]);
    if (reachableAvoiding(blocked)) {
      taken.add(idx(maze, c.x, c.y)); whirl.push({ x: c.x, y: c.y }); free.splice(i, 1);
    }
  }
  const jellies = take(cfg.jellies).map((c, i) => ({
    x: c.x, y: c.y, px: c.x, py: c.y, home: { ...c }, path: [], t: rng() * 0.4,
    speed: 0.62 + depth * 0.05 + i * 0.04, hue: [330, 275, 200, 15][i % 4], stun: 0,
  }));
  Object.assign(g, {
    depth, cfg, maze, start, gate, conch, pearls, golden, urchins, vents, currents,
    whirlpools: whirl, jellies, hasConch: false, gateOpen: false,
    player: { x: start.x, y: start.y, px: start.x, py: start.y, dir: DIRS[1], moving: null, invuln: 0, squash: 0 },
    explored: new Uint8Array(cfg.cols * cfg.rows),
    tide: cfg.tide, tideMax: cfg.tide, elapsed: 0, steps: 0, pearlsGot: 0,
    whirlCooldown: 0, combo: 0,
    trail: [{ ...start }], sonarT: 0, sonarCd: 0,
    surgeIn: 24 - depth * 2, shifted: [], surges: 0,
  });
  markExplored(g, start.x, start.y);
  g.message = `Depth ${depth + 1}: ${cfg.name} — find the golden conch`;
  g.messageT = 4;
}

function markExplored(g, x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < g.cfg.cols && ny < g.cfg.rows) g.explored[idx(g.maze, nx, ny)] = 1;
  }
}
export function exploredPct(g) {
  let n = 0; for (const v of g.explored) n += v;
  return Math.round((n / g.explored.length) * 100);
}
export function objective(g) {
  return g.hasConch ? 'The shell gate is open — swim out!' : 'Find the golden conch';
}
function floater(g, x, y, text, color = '#fff3b0') {
  g.floaters.push({ x, y, text, color, t: 0 });
}
function burst(g, x, y, color, n = 14, speed = 1.6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (0.4 + Math.random()) * speed;
    g.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.4, t: 0, life: 0.6 + Math.random() * 0.5, color, r: 2 + Math.random() * 3 });
  }
}

// Sonar ping: chart every cell within reach and ring the reef, for 3s of
// tide. A route-planning tool with a price, not a free reveal.
export function sonarPing(g) {
  if (g.phase !== PHASE.PLAY || g.paused || g.sonarCd > 0) return;
  g.sonarCd = 6; g.sonarT = 1.25;
  g.tide = Math.max(1, g.tide - 3);
  const p = g.player;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    if (Math.hypot(dx, dy) > 4.2) continue;
    const nx = p.x + dx, ny = p.y + dy;
    if (nx >= 0 && ny >= 0 && nx < g.cfg.cols && ny < g.cfg.rows) g.explored[idx(g.maze, nx, ny)] = 1;
  }
  floater(g, p.x, p.y - 0.9, 'sonar −3s', '#8be9fd');
  sfx.sonar();
}

// The sea rewrites the reef: a surge slides a few coral walls open or shut.
// A wall only closes if Pip can still reach both conch and gate afterwards,
// so the maze stays solvable — but the route home may not exist any more.
function surge(g) {
  const rng = makeRng((g.seed ^ (g.surges * 2654435761) ^ (g.depth * 97)) >>> 0);
  g.surges++;
  const p = g.player;
  const busy = new Set([idx(g.maze, p.x, p.y), idx(g.maze, g.conch.x, g.conch.y), idx(g.maze, g.gate.x, g.gate.y),
    ...g.jellies.map(j => idx(g.maze, j.x, j.y))]);
  const candidates = [];
  for (let y = 0; y < g.cfg.rows; y++) for (let x = 0; x < g.cfg.cols; x++) {
    for (const d of [DIRS[1], DIRS[2]]) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx >= g.cfg.cols || ny >= g.cfg.rows) continue;
      if (busy.has(idx(g.maze, x, y)) || busy.has(idx(g.maze, nx, ny))) continue;
      candidates.push([x, y, d]);
    }
  }
  let moved = 0;
  for (const [x, y, d] of shuffle(rng, candidates)) {
    if (moved >= 3) break;
    const closed = (g.maze.walls[idx(g.maze, x, y)] & d.bit) !== 0;
    if (closed) {
      g.maze.walls[idx(g.maze, x, y)] &= ~d.bit;
      g.maze.walls[idx(g.maze, x + d.dx, y + d.dy)] &= ~d.opp;
      g.shifted.push({ x, y, dir: d, opened: true, t: 3 });
      moved++;
    } else {
      g.maze.walls[idx(g.maze, x, y)] |= d.bit;
      g.maze.walls[idx(g.maze, x + d.dx, y + d.dy)] |= d.opp;
      const reach = bfsDistances(g.maze, p.x, p.y);
      if (reach[idx(g.maze, g.conch.x, g.conch.y)] >= 0 && reach[idx(g.maze, g.gate.x, g.gate.y)] >= 0) {
        g.shifted.push({ x, y, dir: d, opened: false, t: 3 });
        moved++;
      } else {
        g.maze.walls[idx(g.maze, x, y)] &= ~d.bit;
        g.maze.walls[idx(g.maze, x + d.dx, y + d.dy)] &= ~d.opp;
      }
    }
  }
  if (moved) {
    g.message = 'THE REEF SHIFTED — coral walls slid in the surge';
    g.messageT = 3;
    g.shake = Math.max(g.shake, 0.55);
    sfx.surge();
  }
}

export function tryMove(g, dir) {
  if (g.phase !== PHASE.PLAY || g.paused) return;
  const p = g.player;
  if (p.moving) { p.queued = dir; return; }
  p.dir = dir;
  if (!open(g.maze, p.x, p.y, dir)) {
    p.squash = 1; sfx.bump();
    floater(g, p.x, p.y - 0.6, 'coral wall', '#ffd9d2');
    return;
  }
  p.moving = { fx: p.x, fy: p.y, tx: p.x + dir.dx, ty: p.y + dir.dy, t: 0, dur: 0.16 };
}

function arrive(g) {
  const p = g.player;
  p.x = p.moving.tx; p.y = p.moving.ty; p.px = p.x; p.py = p.y; p.moving = null;
  g.steps++; g.stepsTotal++;
  g.trail.push({ x: p.x, y: p.y });
  if (g.trail.length > 220) g.trail.splice(0, g.trail.length - 220);
  markExplored(g, p.x, p.y);
  sfx.step();
  // Pearls
  for (const pearl of g.pearls) {
    if (!pearl.got && pearl.x === p.x && pearl.y === p.y) {
      pearl.got = true; g.pearlsGot++; g.pearlsTotal++; g.combo++;
      g.score += SCORE.pearl;
      floater(g, p.x, p.y - 0.7, `+${SCORE.pearl} pearl`);
      burst(g, p.x, p.y, '#ffffff', 12, 1.2);
      sfx.pearl(g.combo);
    }
  }
  // Golden pearl: the far dead end pays triple.
  if (g.golden && !g.golden.got && g.golden.x === p.x && g.golden.y === p.y) {
    g.golden.got = true; g.combo++;
    g.score += SCORE.golden;
    floater(g, p.x, p.y - 0.8, `+${SCORE.golden} GOLDEN PEARL`, '#ffd166');
    burst(g, p.x, p.y, '#ffd166', 34, 2.4);
    sfx.golden();
  }
  // Conch
  if (!g.hasConch && g.conch.x === p.x && g.conch.y === p.y) {
    g.hasConch = true; g.gateOpen = true; g.score += SCORE.conch;
    g.message = 'Conch claimed — the shell gate grinds open!'; g.messageT = 4;
    floater(g, p.x, p.y - 0.8, `+${SCORE.conch} CONCH`, '#ffd166');
    burst(g, p.x, p.y, '#ffd166', 30, 2.2);
    burst(g, g.gate.x, g.gate.y, '#7bf1d3', 30, 2.2);
    sfx.conch(); setTimeout(() => sfx.gate(), 350);
  }
  // Bubble vent: buy tide-time
  for (const v of g.vents) {
    if (!v.used && v.x === p.x && v.y === p.y) {
      v.used = true; g.tide = Math.min(g.tideMax + 20, g.tide + 12); g.score += SCORE.vent;
      floater(g, p.x, p.y - 0.7, '+12s air', '#a8ecff');
      burst(g, p.x, p.y, '#a8ecff', 18, 1.4); sfx.vent();
    }
  }
  // Urchin: a wrong turn costs time and skin
  for (const u of g.urchins) {
    if (u.x === p.x && u.y === p.y && p.invuln <= 0) {
      u.hit = true; hurt(g, 'Urchin! −8s', 8);
    }
  }
  // Whirlpool pair
  if (g.whirlCooldown <= 0) {
    const i = g.whirlpools.findIndex(w => w.x === p.x && w.y === p.y);
    if (i >= 0 && g.whirlpools.length === 2) {
      const other = g.whirlpools[1 - i];
      burst(g, p.x, p.y, '#8be9fd', 24, 2);
      p.x = other.x; p.y = other.y; p.px = p.x; p.py = p.y;
      g.whirlCooldown = 2.5; markExplored(g, p.x, p.y);
      floater(g, p.x, p.y - 0.7, 'whirlpool!', '#8be9fd');
      burst(g, p.x, p.y, '#8be9fd', 24, 2); sfx.whirl();
      g.message = 'The whirlpool swaps you across the reef'; g.messageT = 2.5;
    }
  }
  // Current: a fast lane. Swim with it and it carries you one extra cell;
  // swim against it and you just push through — it can never wall you off.
  const cur = g.currents.find(c => c.x === p.x && c.y === p.y);
  if (cur && cur.dir === p.dir && open(g.maze, p.x, p.y, cur.dir)) {
    floater(g, p.x, p.y - 0.7, 'current boost!', '#b8f7ff');
    sfx.current();
    p.moving = { fx: p.x, fy: p.y, tx: p.x + cur.dir.dx, ty: p.y + cur.dir.dy, t: 0, dur: 0.13, current: true };
    return;
  }
  if (cur && cur.dir.dx === -p.dir.dx && cur.dir.dy === -p.dir.dy) {
    floater(g, p.x, p.y - 0.7, 'against the current', '#b8f7ff');
  }
  // Gate
  if (g.gateOpen && g.gate.x === p.x && g.gate.y === p.y) { clearDepth(g); return; }
  if (p.queued) { const q = p.queued; p.queued = null; tryMove(g, q); }
}

function hurt(g, label, seconds) {
  const p = g.player;
  if (p.invuln > 0) return;
  p.invuln = 1.6; g.hearts--; g.combo = 0;
  g.tide = Math.max(0, g.tide - seconds);
  g.shake = 1; g.flash = 1;
  floater(g, p.x, p.y - 0.8, label, '#ff8fa3');
  burst(g, p.x, p.y, '#ff8fa3', 16, 1.8);
  sfx.sting();
  if (g.hearts <= 0) gameOver(g, 'Pip is too stung to swim on.');
}

function clearDepth(g) {
  const bonus = Math.round(g.tide) * SCORE.tideBonus;
  g.score += SCORE.depth + bonus;
  burst(g, g.gate.x, g.gate.y, '#ffd166', 46, 2.8);
  if (g.depth >= LEVELS.length - 1) {
    g.phase = PHASE.WIN; sfx.win();
    g.banner = { title: 'THE DROWNED CROWN IS YOURS', sub: `All 5 depths charted · score ${g.score}` };
  } else {
    g.phase = PHASE.CLEAR; sfx.depth();
    g.banner = { title: `${g.cfg.name.toUpperCase()} CHARTED`, sub: `+${SCORE.depth} depth · +${bonus} tide bonus — press Enter to dive deeper` };
  }
}
function gameOver(g, why) {
  g.phase = PHASE.OVER; sfx.over();
  g.banner = { title: 'THE TIDE TAKES THE REEF', sub: `${why} Score ${g.score} · press R to swim again` };
}
export function nextDepth(g) {
  if (g.phase === PHASE.CLEAR) { loadDepth(g, g.depth + 1); g.phase = PHASE.PLAY; }
}

export function update(g, dt) {
  g.shake = Math.max(0, g.shake - dt * 2.4);
  g.flash = Math.max(0, g.flash - dt * 2);
  if (g.messageT > 0) g.messageT -= dt;
  for (const pt of g.particles) { pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy -= dt * 0.7; }
  g.particles = g.particles.filter(pt => pt.t < pt.life);
  for (const f of g.floaters) f.t += dt;
  g.floaters = g.floaters.filter(f => f.t < 1.4);
  if (Math.random() < dt * 6) g.bubbles.push({ x: Math.random(), y: 1.05, r: 2 + Math.random() * 5, s: 0.03 + Math.random() * 0.05, w: Math.random() * 9 });
  for (const b of g.bubbles) b.y -= b.s * dt;
  g.bubbles = g.bubbles.filter(b => b.y > -0.05);
  if (g.phase !== PHASE.PLAY || g.paused) return;
  g.elapsed += dt; g.timeTotal += dt;
  g.tide -= dt;
  g.whirlCooldown = Math.max(0, g.whirlCooldown - dt);
  g.sonarCd = Math.max(0, g.sonarCd - dt);
  g.sonarT = Math.max(0, g.sonarT - dt);
  for (const s of g.shifted) s.t -= dt;
  g.shifted = g.shifted.filter(s => s.t > 0);
  g.surgeIn -= dt;
  if (g.surgeIn <= 0) { g.surgeIn = 24 - g.depth * 2; surge(g); }
  const p = g.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.squash = Math.max(0, p.squash - dt * 6);
  if (g.tide <= 0) { g.tide = 0; gameOver(g, 'The returning tide closed over the maze.'); return; }
  if (p.moving) {
    p.moving.t += dt / p.moving.dur;
    const t = Math.min(1, p.moving.t);
    const e = t * t * (3 - 2 * t);
    p.px = p.moving.fx + (p.moving.tx - p.moving.fx) * e;
    p.py = p.moving.fy + (p.moving.ty - p.moving.fy) * e;
    if (t >= 1) arrive(g);
  }
  // Jellyfish: BFS hunters that repath to Pip, slower than Pip but relentless.
  for (const j of g.jellies) {
    j.stun = Math.max(0, j.stun - dt);
    j.t += dt * j.speed;
    if (j.t >= 1 && j.stun <= 0) {
      j.t = 0;
      const path = bfsPath(g.maze, j.x, j.y, p.x, p.y);
      // Hunt when close, drift home when far: patrols stay learnable.
      const next = (path.length && path.length <= 9) ? path[0]
        : bfsPath(g.maze, j.x, j.y, j.home.x, j.home.y)[0];
      if (next) { j.fx = j.x; j.fy = j.y; j.x = next.x; j.y = next.y; }
    }
    const t = Math.min(1, j.t), e = t * t * (3 - 2 * t);
    j.px = (j.fx ?? j.x) + (j.x - (j.fx ?? j.x)) * e;
    j.py = (j.fy ?? j.y) + (j.y - (j.fy ?? j.y)) * e;
    if (j.x === p.x && j.y === p.y && p.invuln <= 0) {
      hurt(g, 'Jelly sting! −10s', 10);
      j.stun = 2.2; j.x = j.home.x; j.y = j.home.y; j.px = j.x; j.py = j.y; j.fx = j.x; j.fy = j.y;
    }
  }
}
