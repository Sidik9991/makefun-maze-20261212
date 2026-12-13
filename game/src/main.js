// main.js — boot and the fixed-step loop. Parses ?seed= and ?shot= so a run
// (and its screenshots) reproduce exactly, then hands input to the world.
import { newRun, update, tryMove, sonarPing, nextDepth, PHASE } from './world.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { applyShot } from './shots.js';
import { ensureAudio, toggleMute } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261212) >>> 0;
let game = newRun(seed);
const shot = params.get('shot');
const staged = shot ? applyShot(game, shot) : false;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function confirm() {
  ensureAudio();
  if (game.phase === PHASE.TITLE) game.phase = PHASE.PLAY;
  else if (game.phase === PHASE.CLEAR) nextDepth(game);
  else if (game.phase === PHASE.OVER || game.phase === PHASE.WIN) restart();
}
function restart() {
  const fresh = newRun((seed + Math.floor(Math.random() * 100000)) >>> 0);
  fresh.phase = PHASE.PLAY;
  game = fresh;
}
attachInput(canvas, {
  move(dir) { ensureAudio(); if (game.phase === PHASE.TITLE) game.phase = PHASE.PLAY; tryMove(game, dir); },
  confirm,
  sonar() { ensureAudio(); if (game.phase === PHASE.TITLE) game.phase = PHASE.PLAY; else sonarPing(game); },
  pause() { if (game.phase === PHASE.PLAY) game.paused = !game.paused; },
  mute() { toggleMute(); },
  restart,
});

let last = performance.now(), acc = 0;
const STEP = 1 / 60;
function frame(now) {
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (staged) {
    // Screenshot staging holds the run mid-flight: animate water, bubbles and
    // jellyfish, but never let the tide or a sting end the staged moment.
    update(game, 0);
    game.tide = Math.max(game.tide, game.tideMax * 0.3);
    draw(ctx, game, dt);
  } else {
    acc += dt;
    while (acc >= STEP) { update(game, STEP); acc -= STEP; }
    draw(ctx, game, dt);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
