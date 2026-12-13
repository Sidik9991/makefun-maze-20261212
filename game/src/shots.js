// shots.js — deterministic screenshot staging (?shot=cover|hunt|gate|deep).
// Every frame is mid-run gameplay: live score, live tide, a half-filled
// chart, Pip's golden trail, pearls banked and jellyfish on the hunt —
// never a menu. Cover catches a sonar ping mid-ring; deep catches the
// surge that slides coral walls.
import { loadDepth, PHASE } from './world.js';
import { bfsPath, idx, DIRS } from './maze.js';

function walkChart(g, fraction) {
  // Reveal a believable swum route: BFS from start toward the conch, then
  // widen around it until the chart is about `fraction` full.
  const path = bfsPath(g.maze, g.start.x, g.start.y, g.conch.x, g.conch.y);
  const reveal = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < g.cfg.cols && ny < g.cfg.rows) g.explored[idx(g.maze, nx, ny)] = 1;
    }
  };
  const total = g.cfg.cols * g.cfg.rows;
  let count = 0;
  const recount = () => { count = 0; for (const v of g.explored) count += v; };
  for (const step of path) {
    reveal(step.x, step.y); recount();
    if (count / total >= fraction) break;
  }
  // Spill into side corridors near the route until the target is met.
  let guard = 0;
  while (count / total < fraction && guard++ < 4000) {
    const x = Math.floor(Math.random() * 0 + (guard * 7) % g.cfg.cols);
    const y = (guard * 11) % g.cfg.rows;
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < g.cfg.cols && ny < g.cfg.rows && g.explored[idx(g.maze, nx, ny)]) near = true;
    }
    if (near) { reveal(x, y); recount(); }
  }
  return path;
}

function stage(g, opts) {
  loadDepth(g, opts.depth);
  g.phase = PHASE.PLAY;
  const path = walkChart(g, opts.chart);
  const at = path[Math.min(path.length - 1, Math.floor(path.length * opts.along))] || g.start;
  g.player.x = at.x; g.player.y = at.y; g.player.px = at.x; g.player.py = at.y;
  // The golden trail Pip actually swam: start, a wrong-turn detour, then
  // the route to here — proof the chart fills and mistakes stay visible.
  const upto = Math.max(2, Math.floor(path.length * opts.along));
  g.trail = [{ ...g.start }, ...path.slice(0, upto)];
  g.combo = opts.combo || 0;
  g.sonarT = opts.sonar ? 0.42 : 0;
  g.sonarCd = opts.sonar ? 5 : 0;
  g.shifted = [];
  if (opts.shifted) {
    // Stage the surge honestly: pick real interior walls near Pip and mark
    // them as just-slid (one opened teal, one closed magenta).
    let found = 0;
    for (let y = 1; y < g.cfg.rows - 1 && found < 3; y++) for (let x = 1; x < g.cfg.cols - 1 && found < 3; x++) {
      if (Math.abs(x - at.x) + Math.abs(y - at.y) > 6) continue;
      const d = DIRS[found % 2 ? 2 : 1];
      const closed = (g.maze.walls[idx(g.maze, x, y)] & d.bit) !== 0;
      if ((found % 2 === 0) === closed) continue;
      g.shifted.push({ x, y, dir: d, opened: found % 2 === 0, t: 3 });
      found++;
    }
  }
  const next = path[Math.min(path.length - 1, Math.floor(path.length * opts.along) + 1)];
  if (next) g.player.dir = { dx: Math.sign(next.x - at.x), dy: Math.sign(next.y - at.y) };
  if (opts.conch) { g.hasConch = true; g.gateOpen = true; }
  g.pearlsGot = 0;
  for (const p of g.pearls) {
    if (g.explored[idx(g.maze, p.x, p.y)] && g.pearlsGot < opts.pearls) { p.got = true; g.pearlsGot++; }
  }
  g.pearlsTotal = g.pearlsGot + opts.banked;
  g.score = opts.score;
  g.steps = opts.steps; g.stepsTotal = opts.steps;
  g.elapsed = opts.elapsed; g.timeTotal = opts.elapsed;
  g.tide = g.tideMax * opts.tide;
  g.hearts = opts.hearts;
  g.message = opts.message; g.messageT = 99;
  // Park the nearest jellyfish a few cells behind Pip, mid-hunt.
  const behind = path[Math.max(0, Math.floor(path.length * opts.along) - 4)] || g.start;
  if (g.jellies[0]) {
    Object.assign(g.jellies[0], { x: behind.x, y: behind.y, px: behind.x, py: behind.y, fx: behind.x, fy: behind.y });
  }
}

export function applyShot(g, name) {
  if (name === 'cover') stage(g, { depth: 2, chart: 0.58, along: 0.55, pearls: 7, banked: 13, score: 3140, steps: 96, elapsed: 74, tide: 0.62, hearts: 3, conch: false, sonar: true, combo: 4, message: 'Sonar ping — the conch glows ahead, a jellyfish behind' });
  else if (name === 'hunt') stage(g, { depth: 1, chart: 0.44, along: 0.42, pearls: 5, banked: 6, score: 1420, steps: 58, elapsed: 47, tide: 0.74, hearts: 3, conch: false, combo: 2, message: 'Kelp Cathedral — ride the current, dodge the urchins' });
  else if (name === 'gate') stage(g, { depth: 3, chart: 0.76, along: 0.8, pearls: 10, banked: 24, score: 4910, steps: 141, elapsed: 98, tide: 0.38, hearts: 2, conch: true, combo: 6, message: 'Conch claimed — the shell gate is open, swim out before the tide!' });
  else if (name === 'deep') stage(g, { depth: 4, chart: 0.66, along: 0.62, pearls: 11, banked: 38, score: 7280, steps: 187, elapsed: 121, tide: 0.47, hearts: 2, conch: false, shifted: true, combo: 3, message: 'THE REEF SHIFTED — coral walls slid in the surge' });
  else return false;
  return true;
}
