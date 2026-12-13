// audio.js — synthesised WebAudio: pearl chimes, conch fanfare, jelly sting,
// bubble vents and a soft underwater pad. No audio files, nothing fetched.
let ctx = null, muted = false;
export function ensureAudio() {
  if (!ctx && typeof window !== 'undefined' && window.AudioContext) {
    ctx = new window.AudioContext();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensureAudio()) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}
export const sfx = {
  step() { tone(220 + Math.random() * 60, 0.05, 'triangle', 0.025); },
  bump() { tone(110, 0.09, 'square', 0.05, 70); },
  pearl(n) { tone(880 + n * 60, 0.16, 'sine', 0.11); tone(1320 + n * 60, 0.2, 'sine', 0.06, null, 0.05); },
  conch() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.13, null, i * 0.09)); },
  gate() { tone(196, 0.7, 'sawtooth', 0.05, 392); tone(784, 0.5, 'sine', 0.1, null, 0.25); },
  sting() { tone(620, 0.3, 'sawtooth', 0.12, 140); },
  urchin() { tone(340, 0.18, 'square', 0.08, 180); },
  vent() { tone(500, 0.35, 'sine', 0.09, 1200); },
  whirl() { tone(300, 0.45, 'sine', 0.1, 900); tone(900, 0.4, 'sine', 0.07, 300, 0.3); },
  current() { tone(240, 0.25, 'triangle', 0.07, 420); },
  sonar() { tone(1560, 0.5, 'sine', 0.1, 1180); tone(2340, 0.4, 'sine', 0.05, 1760, 0.08); },
  surge() { tone(98, 0.8, 'sawtooth', 0.07, 196); tone(392, 0.5, 'triangle', 0.06, 587, 0.2); },
  golden() { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.3, 'sine', 0.11, null, i * 0.07)); },
  depth() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, null, i * 0.11)); },
  over() { [440, 349, 294, 220].forEach((f, i) => tone(f, 0.45, 'triangle', 0.12, null, i * 0.16)); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.42, 'triangle', 0.13, null, i * 0.13)); },
};
