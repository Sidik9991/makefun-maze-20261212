// world.js — run state and reef rules for TIDELINE.
//
// Pip the turtle has one job per depth: reach the golden conch, which
// unchains the shell gate, then swim out before the tide timer runs dry.
// The reef fights back in four ways: currents shove Pip an extra cell,
// a whirlpool pair swaps Pip across the map, jellyfish hunt by shortest
// path, and every surge physically slides coral walls open or shut —
// always leaving conch and gate reachable, never leaving the memorised
// route intact. A sonar ping charts the neighbourhood at the cost of
// three seconds of tide, and the golden trail records every cell swum.
import { LEVELS, SCORE } from './levels.js';
import { generateMaze, bfsDistances, bfsPath, deadEnds, open, idx, DIRS } from './maze.js';
import { makeRng, shuffle } from './rng.js';
import { sfx } from './audio.js';

export const PHASE = {
  TITLE: 'title',
  PLAY: 'play',
  CLEAR: 'clear',
  OVER: 'over',
  WIN: 'win',
};

const TRAIL_CAP = 220;
const SONAR_REACH = 4.2;
const SONAR_TIDE_COST = 3;
const SONAR_COOLDOWN = 6;
const SURGE_WALLS = 3;

// A fresh run always starts parked on the title phase with depth 0 loaded
// underneath, so the title screen already shows a living reef.
export function newRun(seed) {
  const game = {
    seed,
    depth: 0,
    phase: PHASE.TITLE,
    paused: false,
    score: 0,
    pearlsTotal: 0,
    stepsTotal: 0,
    timeTotal: 0,
    hearts: 3,
    banner: null,
    shake: 0,
    flash: 0,
    message: '',
    messageT: 0,
    particles: [],
    floaters: [],
    bubbles: [],
  };
  loadDepth(game, 0);
  return game;
}

// ---------------------------------------------------------------- placement

// Every cell of the depth annotated with its BFS distance from the start
// burrow; placement decisions below are all expressed in that distance.
function surveyCells(maze, cfg, distFromStart) {
  const cells = [];
  for (let y = 0; y < cfg.rows; y += 1) {
    for (let x = 0; x < cfg.cols; x += 1) {
      cells.push({ x, y, d: distFromStart[idx(maze, x, y)] });
    }
  }
  return cells;
}

// A tiny allocator over the shuffled pool of still-free cells. Anything
// handed out is marked taken so features never stack on one another.
function makeAllocator(maze, pool, taken) {
  return {
    take(count) {
      const handed = [];
      while (handed.length < count && pool.length > 0) {
        const cell = pool.pop();
        const key = idx(maze, cell.x, cell.y);
        if (taken.has(key)) continue;
        taken.add(key);
        handed.push({ x: cell.x, y: cell.y });
      }
      return handed;
    },
    claim(cell) {
      taken.add(idx(maze, cell.x, cell.y));
    },
    isFree(cell) {
      return !taken.has(idx(maze, cell.x, cell.y));
    },
  };
}

function openDegree(maze, cell) {
  let degree = 0;
  for (const dir of DIRS) if (open(maze, cell.x, cell.y, dir)) degree += 1;
  return degree;
}

// Currents belong on junctions: a three-way crossing makes the shove a
// choice the swimmer can route around, never a forced corridor tax.
function takeJunctions(maze, pool, alloc, count) {
  const picked = [];
  for (let i = pool.length - 1; i >= 0 && picked.length < count; i -= 1) {
    const cell = pool[i];
    if (!alloc.isFree(cell)) continue;
    if (openDegree(maze, cell) < 3) continue;
    alloc.claim(cell);
    picked.push({ x: cell.x, y: cell.y });
    pool.splice(i, 1);
  }
  if (picked.length < count) picked.push(...alloc.take(count - picked.length));
  return picked;
}

// Flood fill that treats `blocked` cells as solid; used to prove a
// whirlpool cell is not an articulation point of the reef.
function stillConnected(maze, start, targets, blocked) {
  const seen = new Set([idx(maze, start.x, start.y)]);
  const frontier = [[start.x, start.y]];
  for (let head = 0; head < frontier.length; head += 1) {
    const [x, y] = frontier[head];
    for (const dir of DIRS) {
      if (!open(maze, x, y, dir)) continue;
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      const key = idx(maze, nx, ny);
      if (seen.has(key) || blocked.has(key)) continue;
      seen.add(key);
      frontier.push([nx, ny]);
    }
  }
  return targets.every((t) => seen.has(idx(maze, t.x, t.y)));
}

// The whirlpool pair is a shortcut, so each mouth must be removable
// without disconnecting start from conch or gate.
function placeWhirlpools(maze, pool, alloc, start, conch, gate) {
  const mouths = [];
  for (let i = pool.length - 1; i >= 0 && mouths.length < 2; i -= 1) {
    const cell = pool[i];
    if (!alloc.isFree(cell)) continue;
    const blocked = new Set(mouths.map((w) => idx(maze, w.x, w.y)));
    blocked.add(idx(maze, cell.x, cell.y));
    if (!stillConnected(maze, start, [conch, gate], blocked)) continue;
    alloc.claim(cell);
    mouths.push({ x: cell.x, y: cell.y });
    pool.splice(i, 1);
  }
  return mouths;
}

export function loadDepth(g, depth) {
  const cfg = LEVELS[depth];
  const seed = (g.seed * 7919 + depth * 104729 + 17) >>> 0;
  const maze = generateMaze(cfg.cols, cfg.rows, cfg.braid, seed);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const start = { x: 0, y: cfg.rows - 1 };

  const distStart = bfsDistances(maze, start.x, start.y);
  const cells = surveyCells(maze, cfg, distStart);
  const byFar = cells.filter((c) => c.d > 6).sort((a, b) => b.d - a.d);

  // Gate sits at the far end of the reef; the conch is then chosen to be
  // far from both ends, which forces the route to bend back on itself.
  const gate = { x: byFar[0].x, y: byFar[0].y };
  const distGate = bfsDistances(maze, gate.x, gate.y);
  const conchPool = cells
    .filter((c) => c.d > 8 && distGate[idx(maze, c.x, c.y)] > 8)
    .sort((a, b) => {
      const scoreA = a.d + distGate[idx(maze, a.x, a.y)];
      const scoreB = b.d + distGate[idx(maze, b.x, b.y)];
      return scoreB - scoreA;
    });
  const conchPick = conchPool[0] || byFar[Math.floor(byFar.length / 2)];
  const conch = { x: conchPick.x, y: conchPick.y };

  const taken = new Set([
    idx(maze, start.x, start.y),
    idx(maze, gate.x, gate.y),
    idx(maze, conch.x, conch.y),
  ]);
  const pool = shuffle(rng, cells.filter((c) => c.d >= 3 && !taken.has(idx(maze, c.x, c.y))));
  const alloc = makeAllocator(maze, pool, taken);

  // Most pearls hide in dead ends: exploring a wrong-looking turn pays.
  const ends = shuffle(
    rng,
    deadEnds(maze).filter((c) => alloc.isFree(c) && distStart[idx(maze, c.x, c.y)] >= 3),
  );
  const pearls = [];
  const deadEndQuota = Math.ceil(cfg.pearls * 0.6);
  for (const cell of ends) {
    if (pearls.length >= deadEndQuota) break;
    alloc.claim(cell);
    pearls.push({ x: cell.x, y: cell.y, got: false });
  }
  for (const cell of alloc.take(cfg.pearls - pearls.length)) {
    pearls.push({ x: cell.x, y: cell.y, got: false });
  }

  // One golden pearl per depth in the farthest remaining dead end.
  const goldenPick = deadEnds(maze)
    .filter((c) => alloc.isFree(c))
    .sort((a, b) => distStart[idx(maze, b.x, b.y)] - distStart[idx(maze, a.x, a.y)])[0]
    || alloc.take(1)[0];
  let golden = null;
  if (goldenPick) {
    alloc.claim(goldenPick);
    golden = { x: goldenPick.x, y: goldenPick.y, got: false };
  }

  const urchins = alloc.take(cfg.urchins).map((c) => ({ ...c, hit: false }));
  const vents = alloc.take(cfg.vents).map((c) => ({ ...c, used: false }));

  const currents = takeJunctions(maze, pool, alloc, cfg.currents).map((cell) => {
    const exits = DIRS.filter((d) => open(maze, cell.x, cell.y, d));
    const dir = exits[Math.floor(rng() * exits.length)] || DIRS[1];
    return { x: cell.x, y: cell.y, dir };
  });

  const whirlpools = placeWhirlpools(maze, pool, alloc, start, conch, gate);

  const jellyHues = [330, 275, 200, 15];
  const jellies = alloc.take(cfg.jellies).map((cell, i) => ({
    x: cell.x,
    y: cell.y,
    px: cell.x,
    py: cell.y,
    home: { x: cell.x, y: cell.y },
    path: [],
    t: rng() * 0.4,
    speed: 0.62 + depth * 0.05 + i * 0.04,
    hue: jellyHues[i % jellyHues.length],
    stun: 0,
  }));

  Object.assign(g, {
    depth,
    cfg,
    maze,
    start,
    gate,
    conch,
    pearls,
    golden,
    urchins,
    vents,
    currents,
    whirlpools,
    jellies,
    hasConch: false,
    gateOpen: false,
    player: {
      x: start.x,
      y: start.y,
      px: start.x,
      py: start.y,
      dir: DIRS[1],
      moving: null,
      invuln: 0,
      squash: 0,
    },
    explored: new Uint8Array(cfg.cols * cfg.rows),
    tide: cfg.tide,
    tideMax: cfg.tide,
    elapsed: 0,
    steps: 0,
    pearlsGot: 0,
    whirlCooldown: 0,
    combo: 0,
    trail: [{ x: start.x, y: start.y }],
    sonarT: 0,
    sonarCd: 0,
    surgeIn: 24 - depth * 2,
    shifted: [],
    surges: 0,
  });

  chartAround(g, start.x, start.y);
  g.message = `Depth ${depth + 1}: ${cfg.name} — find the golden conch`;
  g.messageT = 4;
}

// ---------------------------------------------------------------- charting

// Swimming charts the 3x3 neighbourhood; the minimap fills as Pip moves.
function chartAround(g, x, y) {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= g.cfg.cols || ny >= g.cfg.rows) continue;
      g.explored[idx(g.maze, nx, ny)] = 1;
    }
  }
}

export function exploredPct(g) {
  let charted = 0;
  for (const cell of g.explored) charted += cell;
  return Math.round((charted / g.explored.length) * 100);
}

export function objective(g) {
  return g.hasConch ? 'The shell gate is open — swim out!' : 'Find the golden conch';
}

// ---------------------------------------------------------------- effects

function floater(g, x, y, text, color = '#fff3b0') {
  g.floaters.push({ x, y, text, color, t: 0 });
}

function burst(g, x, y, color, count = 14, speed = 1.6) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = (0.4 + Math.random()) * speed;
    g.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.4,
      t: 0,
      life: 0.6 + Math.random() * 0.5,
      color,
      r: 2 + Math.random() * 3,
    });
  }
}

function announce(g, text, seconds) {
  g.message = text;
  g.messageT = seconds;
}

// ---------------------------------------------------------------- sonar

// Pinging charts a disc around Pip and rings the reef, but the tide
// keeps three of its seconds. Route knowledge has a price.
export function sonarPing(g) {
  if (g.phase !== PHASE.PLAY || g.paused || g.sonarCd > 0) return;
  g.sonarCd = SONAR_COOLDOWN;
  g.sonarT = 1.25;
  g.tide = Math.max(1, g.tide - SONAR_TIDE_COST);
  const p = g.player;
  const reach = Math.ceil(SONAR_REACH);
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) {
      if (Math.hypot(dx, dy) > SONAR_REACH) continue;
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (nx < 0 || ny < 0 || nx >= g.cfg.cols || ny >= g.cfg.rows) continue;
      g.explored[idx(g.maze, nx, ny)] = 1;
    }
  }
  floater(g, p.x, p.y - 0.9, 'sonar −3s', '#8be9fd');
  sfx.sonar();
}

// ---------------------------------------------------------------- surge

function setWall(maze, x, y, dir, closed) {
  const here = idx(maze, x, y);
  const there = idx(maze, x + dir.dx, y + dir.dy);
  if (closed) {
    maze.walls[here] |= dir.bit;
    maze.walls[there] |= dir.opp;
  } else {
    maze.walls[here] &= ~dir.bit;
    maze.walls[there] &= ~dir.opp;
  }
}

function wallIsClosed(maze, x, y, dir) {
  return (maze.walls[idx(maze, x, y)] & dir.bit) !== 0;
}

// The sea rewrites the reef. A surge slides up to three coral walls;
// opening one is always safe, closing one is only kept when Pip can
// still reach both conch and gate afterwards.
function surge(g) {
  const rng = makeRng((g.seed ^ (g.surges * 2654435761) ^ (g.depth * 97)) >>> 0);
  g.surges += 1;
  const p = g.player;
  const busy = new Set([
    idx(g.maze, p.x, p.y),
    idx(g.maze, g.conch.x, g.conch.y),
    idx(g.maze, g.gate.x, g.gate.y),
    ...g.jellies.map((j) => idx(g.maze, j.x, j.y)),
  ]);

  const candidates = [];
  for (let y = 0; y < g.cfg.rows; y += 1) {
    for (let x = 0; x < g.cfg.cols; x += 1) {
      for (const dir of [DIRS[1], DIRS[2]]) {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        if (nx >= g.cfg.cols || ny >= g.cfg.rows) continue;
        if (busy.has(idx(g.maze, x, y)) || busy.has(idx(g.maze, nx, ny))) continue;
        candidates.push([x, y, dir]);
      }
    }
  }

  let moved = 0;
  for (const [x, y, dir] of shuffle(rng, candidates)) {
    if (moved >= SURGE_WALLS) break;
    if (wallIsClosed(g.maze, x, y, dir)) {
      setWall(g.maze, x, y, dir, false);
      g.shifted.push({ x, y, dir, opened: true, t: 3 });
      moved += 1;
      continue;
    }
    setWall(g.maze, x, y, dir, true);
    const reach = bfsDistances(g.maze, p.x, p.y);
    const solvable = reach[idx(g.maze, g.conch.x, g.conch.y)] >= 0
      && reach[idx(g.maze, g.gate.x, g.gate.y)] >= 0;
    if (solvable) {
      g.shifted.push({ x, y, dir, opened: false, t: 3 });
      moved += 1;
    } else {
      setWall(g.maze, x, y, dir, false);
    }
  }

  if (moved > 0) {
    announce(g, 'THE REEF SHIFTED — coral walls slid in the surge', 3);
    g.shake = Math.max(g.shake, 0.55);
    sfx.surge();
  }
}

// ---------------------------------------------------------------- movement

export function tryMove(g, dir) {
  if (g.phase !== PHASE.PLAY || g.paused) return;
  const p = g.player;
  if (p.moving) {
    p.queued = dir;
    return;
  }
  p.dir = dir;
  if (!open(g.maze, p.x, p.y, dir)) {
    p.squash = 1;
    sfx.bump();
    floater(g, p.x, p.y - 0.6, 'coral wall', '#ffd9d2');
    return;
  }
  p.moving = {
    fx: p.x,
    fy: p.y,
    tx: p.x + dir.dx,
    ty: p.y + dir.dy,
    t: 0,
    dur: 0.16,
  };
}

function collectPearls(g) {
  const p = g.player;
  for (const pearl of g.pearls) {
    if (pearl.got || pearl.x !== p.x || pearl.y !== p.y) continue;
    pearl.got = true;
    g.pearlsGot += 1;
    g.pearlsTotal += 1;
    g.combo += 1;
    g.score += SCORE.pearl;
    floater(g, p.x, p.y - 0.7, `+${SCORE.pearl} pearl`);
    burst(g, p.x, p.y, '#ffffff', 12, 1.2);
    sfx.pearl(g.combo);
  }
  if (g.golden && !g.golden.got && g.golden.x === p.x && g.golden.y === p.y) {
    g.golden.got = true;
    g.combo += 1;
    g.score += SCORE.golden;
    floater(g, p.x, p.y - 0.8, `+${SCORE.golden} GOLDEN PEARL`, '#ffd166');
    burst(g, p.x, p.y, '#ffd166', 34, 2.4);
    sfx.golden();
  }
}

function claimConch(g) {
  const p = g.player;
  if (g.hasConch || g.conch.x !== p.x || g.conch.y !== p.y) return;
  g.hasConch = true;
  g.gateOpen = true;
  g.score += SCORE.conch;
  announce(g, 'Conch claimed — the shell gate grinds open!', 4);
  floater(g, p.x, p.y - 0.8, `+${SCORE.conch} CONCH`, '#ffd166');
  burst(g, p.x, p.y, '#ffd166', 30, 2.2);
  burst(g, g.gate.x, g.gate.y, '#7bf1d3', 30, 2.2);
  sfx.conch();
  setTimeout(() => sfx.gate(), 350);
}

function useVents(g) {
  const p = g.player;
  for (const vent of g.vents) {
    if (vent.used || vent.x !== p.x || vent.y !== p.y) continue;
    vent.used = true;
    g.tide = Math.min(g.tideMax + 20, g.tide + 12);
    g.score += SCORE.vent;
    floater(g, p.x, p.y - 0.7, '+12s air', '#a8ecff');
    burst(g, p.x, p.y, '#a8ecff', 18, 1.4);
    sfx.vent();
  }
}

function touchUrchins(g) {
  const p = g.player;
  for (const urchin of g.urchins) {
    if (urchin.x !== p.x || urchin.y !== p.y || p.invuln > 0) continue;
    urchin.hit = true;
    hurt(g, 'Urchin! −8s', 8);
  }
}

function rideWhirlpool(g) {
  const p = g.player;
  if (g.whirlCooldown > 0 || g.whirlpools.length !== 2) return;
  const mouth = g.whirlpools.findIndex((w) => w.x === p.x && w.y === p.y);
  if (mouth < 0) return;
  const exit = g.whirlpools[1 - mouth];
  burst(g, p.x, p.y, '#8be9fd', 24, 2);
  p.x = exit.x;
  p.y = exit.y;
  p.px = p.x;
  p.py = p.y;
  g.whirlCooldown = 2.5;
  chartAround(g, p.x, p.y);
  floater(g, p.x, p.y - 0.7, 'whirlpool!', '#8be9fd');
  burst(g, p.x, p.y, '#8be9fd', 24, 2);
  sfx.whirl();
  announce(g, 'The whirlpool swaps you across the reef', 2.5);
}

// Returns true when a current is carrying Pip into one more cell, in
// which case arrival handling resumes when that extra swim finishes.
function rideCurrent(g) {
  const p = g.player;
  const current = g.currents.find((c) => c.x === p.x && c.y === p.y);
  if (!current) return false;
  if (current.dir === p.dir && open(g.maze, p.x, p.y, current.dir)) {
    floater(g, p.x, p.y - 0.7, 'current boost!', '#b8f7ff');
    sfx.current();
    p.moving = {
      fx: p.x,
      fy: p.y,
      tx: p.x + current.dir.dx,
      ty: p.y + current.dir.dy,
      t: 0,
      dur: 0.13,
      current: true,
    };
    return true;
  }
  const against = current.dir.dx === -p.dir.dx && current.dir.dy === -p.dir.dy;
  if (against) floater(g, p.x, p.y - 0.7, 'against the current', '#b8f7ff');
  return false;
}

function arrive(g) {
  const p = g.player;
  p.x = p.moving.tx;
  p.y = p.moving.ty;
  p.px = p.x;
  p.py = p.y;
  p.moving = null;
  g.steps += 1;
  g.stepsTotal += 1;
  g.trail.push({ x: p.x, y: p.y });
  if (g.trail.length > TRAIL_CAP) g.trail.splice(0, g.trail.length - TRAIL_CAP);
  chartAround(g, p.x, p.y);
  sfx.step();

  collectPearls(g);
  claimConch(g);
  useVents(g);
  touchUrchins(g);
  rideWhirlpool(g);
  if (rideCurrent(g)) return;

  if (g.gateOpen && g.gate.x === p.x && g.gate.y === p.y) {
    clearDepth(g);
    return;
  }
  if (p.queued) {
    const queued = p.queued;
    p.queued = null;
    tryMove(g, queued);
  }
}

// ---------------------------------------------------------------- damage

function hurt(g, label, seconds) {
  const p = g.player;
  if (p.invuln > 0) return;
  p.invuln = 1.6;
  g.hearts -= 1;
  g.combo = 0;
  g.tide = Math.max(0, g.tide - seconds);
  g.shake = 1;
  g.flash = 1;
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
    g.phase = PHASE.WIN;
    sfx.win();
    g.banner = {
      title: 'THE DROWNED CROWN IS YOURS',
      sub: `All 5 depths charted · score ${g.score}`,
    };
    return;
  }
  g.phase = PHASE.CLEAR;
  sfx.depth();
  g.banner = {
    title: `${g.cfg.name.toUpperCase()} CHARTED`,
    sub: `+${SCORE.depth} depth · +${bonus} tide bonus — press Enter to dive deeper`,
  };
}

function gameOver(g, why) {
  g.phase = PHASE.OVER;
  sfx.over();
  g.banner = {
    title: 'THE TIDE TAKES THE REEF',
    sub: `${why} Score ${g.score} · press R to swim again`,
  };
}

export function nextDepth(g) {
  if (g.phase !== PHASE.CLEAR) return;
  loadDepth(g, g.depth + 1);
  g.phase = PHASE.PLAY;
}

// ---------------------------------------------------------------- update

function ageEffects(g, dt) {
  g.shake = Math.max(0, g.shake - dt * 2.4);
  g.flash = Math.max(0, g.flash - dt * 2);
  if (g.messageT > 0) g.messageT -= dt;

  for (const particle of g.particles) {
    particle.t += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy -= dt * 0.7;
  }
  g.particles = g.particles.filter((particle) => particle.t < particle.life);

  for (const item of g.floaters) item.t += dt;
  g.floaters = g.floaters.filter((item) => item.t < 1.4);

  if (Math.random() < dt * 6) {
    g.bubbles.push({
      x: Math.random(),
      y: 1.05,
      r: 2 + Math.random() * 5,
      s: 0.03 + Math.random() * 0.05,
      w: Math.random() * 9,
    });
  }
  for (const bubble of g.bubbles) bubble.y -= bubble.s * dt;
  g.bubbles = g.bubbles.filter((bubble) => bubble.y > -0.05);
}

function tickTimers(g, dt) {
  g.elapsed += dt;
  g.timeTotal += dt;
  g.tide -= dt;
  g.whirlCooldown = Math.max(0, g.whirlCooldown - dt);
  g.sonarCd = Math.max(0, g.sonarCd - dt);
  g.sonarT = Math.max(0, g.sonarT - dt);
  for (const wall of g.shifted) wall.t -= dt;
  g.shifted = g.shifted.filter((wall) => wall.t > 0);
  g.surgeIn -= dt;
  if (g.surgeIn <= 0) {
    g.surgeIn = 24 - g.depth * 2;
    surge(g);
  }
}

function smooth(t) {
  const clamped = Math.min(1, t);
  return clamped * clamped * (3 - 2 * clamped);
}

function swimPlayer(g, dt) {
  const p = g.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.squash = Math.max(0, p.squash - dt * 6);
  if (!p.moving) return;
  p.moving.t += dt / p.moving.dur;
  const eased = smooth(p.moving.t);
  p.px = p.moving.fx + (p.moving.tx - p.moving.fx) * eased;
  p.py = p.moving.fy + (p.moving.ty - p.moving.fy) * eased;
  if (p.moving.t >= 1) arrive(g);
}

// Jellyfish repath by BFS each step: they hunt inside nine cells and
// drift home beyond that, so patrols stay learnable rather than random.
function swimJellies(g, dt) {
  const p = g.player;
  for (const jelly of g.jellies) {
    jelly.stun = Math.max(0, jelly.stun - dt);
    jelly.t += dt * jelly.speed;
    if (jelly.t >= 1 && jelly.stun <= 0) {
      jelly.t = 0;
      const hunt = bfsPath(g.maze, jelly.x, jelly.y, p.x, p.y);
      const next = hunt.length > 0 && hunt.length <= 9
        ? hunt[0]
        : bfsPath(g.maze, jelly.x, jelly.y, jelly.home.x, jelly.home.y)[0];
      if (next) {
        jelly.fx = jelly.x;
        jelly.fy = jelly.y;
        jelly.x = next.x;
        jelly.y = next.y;
      }
    }
    const eased = smooth(jelly.t);
    const fromX = jelly.fx ?? jelly.x;
    const fromY = jelly.fy ?? jelly.y;
    jelly.px = fromX + (jelly.x - fromX) * eased;
    jelly.py = fromY + (jelly.y - fromY) * eased;

    if (jelly.x === p.x && jelly.y === p.y && p.invuln <= 0) {
      hurt(g, 'Jelly sting! −10s', 10);
      jelly.stun = 2.2;
      jelly.x = jelly.home.x;
      jelly.y = jelly.home.y;
      jelly.px = jelly.x;
      jelly.py = jelly.y;
      jelly.fx = jelly.x;
      jelly.fy = jelly.y;
    }
  }
}

export function update(g, dt) {
  ageEffects(g, dt);
  if (g.phase !== PHASE.PLAY || g.paused) return;
  tickTimers(g, dt);
  if (g.tide <= 0) {
    g.tide = 0;
    gameOver(g, 'The returning tide closed over the maze.');
    return;
  }
  swimPlayer(g, dt);
  swimJellies(g, dt);
}
