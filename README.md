[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Sidik9991/makefun-maze-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Sidik9991/makefun-maze-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

# TIDELINE — The Reef Maze the Sea Rewrites

A sunlit reef maze game for the [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200)
"best maze game" bounty. Pip the turtle swims five procedural coral depths —
Sunlit Shallows, Kelp Cathedral, The Coral Vault, Pearl Grotto and The
Drowned Crown. In each depth the golden conch is hidden far from both the
start burrow and the chained shell gate: claim the conch to grind the gate
open, then swim out before the returning tide closes over the reef.

## How to play

- **WASD / arrows** — swim (queued turns, smooth cell-to-cell movement);
  swipe or tap around the maze on touch screens
- **Space** — sonar ping: charts the reef around Pip for 3s of tide
- **Enter** — dive / next depth · **P** pause · **M** mute · **R** new run
- **The sea rewrites the reef**: every surge slides coral walls open or
  shut (never sealing the conch or gate away), so a memorised route rots
- **Pearls** in open shells score +100 and favour dead ends, so exploring a
  wrong-looking turn pays; one **golden pearl** per depth hides in the
  farthest dead end for +300, and Pip's golden trail marks every cell swum
- **Currents** are fast lanes that carry you one extra cell with the flow,
  **whirlpools** swap you across the
  reef, **bubble vents** buy +12s of tide
- **Urchins** cost a heart and 8s; **jellyfish** hunt Pip by BFS shortest
  path and sting for a heart and 10s — wrong turns cost something
- The **chart** on the right fills cell by cell as you swim, the tide meter
  and rising water count the run down, and score / pearls / steps / run
  time / chart % are always on the HUD

Mazes are generated fresh per depth (recursive backtracker + braiding for
loops) from a seed shown on screen (`?seed=` reproduces a run). Each depth
is larger, looser-braided, guarded by more jellyfish and timed by a faster
tide, so the mazes get harder for a reason.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: plain static files under `game/`, Canvas 2D and
synthesised WebAudio (pearl chimes, conch fanfare, jelly sting — no audio
files). The four screenshots are deterministic mid-run stages of the game's
own code (`?shot=cover|hunt|gate|deep&seed=20261212`), all in-flight
gameplay with live score, tide and chart.

Source layout, one job per file: `game/src/maze.js` (generation + BFS),
`world.js` (run rules), `render.js` (reef, HUD, chart), `levels.js` (the
five depths), `input.js`, `audio.js`, `rng.js`, `shots.js`, `main.js`.
