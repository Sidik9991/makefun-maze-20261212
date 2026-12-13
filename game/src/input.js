// input.js — keyboard (WASD/arrows), swipe and an on-canvas tap D-pad, so the
// reef swims the same on desktop Chrome and a touch screen.
import { DIRS } from './maze.js';

const KEYMAP = {
  ArrowUp: DIRS[0], KeyW: DIRS[0], ArrowRight: DIRS[1], KeyD: DIRS[1],
  ArrowDown: DIRS[2], KeyS: DIRS[2], ArrowLeft: DIRS[3], KeyA: DIRS[3],
};
export function attachInput(canvas, handlers) {
  window.addEventListener('keydown', e => {
    if (KEYMAP[e.code]) { e.preventDefault(); handlers.move(KEYMAP[e.code]); }
    else if (e.code === 'Space') { e.preventDefault(); handlers.sonar(); }
    else if (e.code === 'Enter') { e.preventDefault(); handlers.confirm(); }
    else if (e.code === 'KeyP' || e.code === 'Escape') handlers.pause();
    else if (e.code === 'KeyM') handlers.mute();
    else if (e.code === 'KeyR') handlers.restart();
  });
  let touchStart = null;
  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    touchStart = { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height), t: performance.now() };
  });
  canvas.addEventListener('pointerup', e => {
    if (!touchStart) return;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width);
    const y = (e.clientY - r.top) * (canvas.height / r.height);
    const dx = x - touchStart.x, dy = y - touchStart.y;
    if (Math.hypot(dx, dy) > 28) {
      handlers.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIRS[1] : DIRS[3]) : (dy > 0 ? DIRS[2] : DIRS[0]));
    } else {
      // Tap D-pad zones around the maze centre steer Pip; a plain tap confirms.
      const cxm = 466, cym = 436, ox = x - cxm, oy = y - cym;
      if (Math.hypot(ox, oy) > 150) {
        handlers.move(Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? DIRS[1] : DIRS[3]) : (oy > 0 ? DIRS[2] : DIRS[0]));
      } else handlers.confirm();
    }
    touchStart = null;
  });
}
