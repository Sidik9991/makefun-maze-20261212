// maze.js — procedural reef generation: recursive-backtracker carving, then
// braiding (knocking extra walls through so loops exist and a wrong turn is
// a choice, not a dead stop), plus BFS distances used to place the conch,
// the shell gate, pearls and the jellyfish patrols fairly.
import { makeRng, shuffle } from './rng.js';

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'up' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'right' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'down' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'left' },
];
export const idx = (m, x, y) => y * m.cols + x;
export const inBounds = (m, x, y) => x >= 0 && y >= 0 && x < m.cols && y < m.rows;
export function open(m, x, y, d) {
  return inBounds(m, x + d.dx, y + d.dy) && !(m.walls[idx(m, x, y)] & d.bit);
}

export function generateMaze(cols, rows, braid, seed) {
  const rng = makeRng(seed);
  const m = { cols, rows, walls: new Uint8Array(cols * rows).fill(15), seed };
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, rows - 1]];
  seen[idx(m, 0, rows - 1)] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS.filter(d => inBounds(m, x + d.dx, y + d.dy) && !seen[idx(m, x + d.dx, y + d.dy)]);
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    m.walls[idx(m, x, y)] &= ~d.bit;
    m.walls[idx(m, x + d.dx, y + d.dy)] &= ~d.opp;
    seen[idx(m, x + d.dx, y + d.dy)] = 1;
    stack.push([x + d.dx, y + d.dy]);
  }
  // Braid: remove a share of remaining interior walls to create loops.
  const candidates = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    for (const d of [DIRS[1], DIRS[2]]) {
      if (inBounds(m, x + d.dx, y + d.dy) && (m.walls[idx(m, x, y)] & d.bit)) candidates.push([x, y, d]);
    }
  }
  const knock = Math.floor(candidates.length * braid);
  for (const [x, y, d] of shuffle(rng, candidates).slice(0, knock)) {
    m.walls[idx(m, x, y)] &= ~d.bit;
    m.walls[idx(m, x + d.dx, y + d.dy)] &= ~d.opp;
  }
  return m;
}

export function bfsDistances(m, sx, sy) {
  const dist = new Int32Array(m.cols * m.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[idx(m, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const d of DIRS) {
      if (!open(m, x, y, d)) continue;
      const nx = x + d.dx, ny = y + d.dy;
      if (dist[idx(m, nx, ny)] >= 0) continue;
      dist[idx(m, nx, ny)] = dist[idx(m, x, y)] + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

export function bfsPath(m, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Int32Array(m.cols * m.rows).fill(-2);
  const queue = [[sx, sy]];
  prev[idx(m, sx, sy)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const d of DIRS) {
      if (!open(m, x, y, d)) continue;
      const nx = x + d.dx, ny = y + d.dy;
      if (prev[idx(m, nx, ny)] !== -2) continue;
      prev[idx(m, nx, ny)] = idx(m, x, y);
      queue.push([nx, ny]);
    }
  }
  if (prev[idx(m, tx, ty)] === -2) return [];
  const path = [];
  let cur = idx(m, tx, ty);
  while (cur >= 0 && cur !== idx(m, sx, sy)) {
    path.push({ x: cur % m.cols, y: Math.floor(cur / m.cols) });
    cur = prev[cur];
  }
  return path.reverse();
}

export function deadEnds(m) {
  const out = [];
  for (let y = 0; y < m.rows; y++) for (let x = 0; x < m.cols; x++) {
    const openCount = DIRS.filter(d => open(m, x, y, d)).length;
    if (openCount === 1) out.push({ x, y });
  }
  return out;
}
