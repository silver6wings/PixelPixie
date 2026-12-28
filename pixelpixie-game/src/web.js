import { mountGame } from './game.js';

const canvas = document.querySelector('#game');
const live = document.querySelector('#live');
const audio = new Map(
  ['eat', 'level'].map((name) => [name, new Audio(`./audio/${name}.wav`)]),
);
const game = mountGame(canvas, {
  createImage: () => new Image(),
  now: () => performance.now(),
  frame: (callback) => requestAnimationFrame(callback),
  size: () => ({ width: canvas.clientWidth, height: canvas.clientHeight, dpr: window.devicePixelRatio }),
  read: (key) => JSON.parse(localStorage.getItem(key) ?? 'null'),
  write: (key, data) => localStorage.setItem(key, JSON.stringify(data)),
  announce: (message, mode, score) => {
    live.textContent = message;
    canvas.dataset.mode = mode;
    canvas.dataset.score = String(score);
  },
  playSound: (name) => {
    const sound = audio.get(name);
    sound.currentTime = 0;
    void sound.play().catch(() => { /* An audio policy or unavailable device does not block play. */ });
  },
  stopSound: () => { for (const sound of audio.values()) sound.pause(); },
});

function localPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}
canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(event.pointerId);
  game.down(event.pointerId, localPoint(event));
});
canvas.addEventListener('pointermove', (event) => game.move(event.pointerId, localPoint(event)));
canvas.addEventListener('pointerup', (event) => game.up(event.pointerId, localPoint(event)));
canvas.addEventListener('pointercancel', (event) => game.abort(event.pointerId));
canvas.addEventListener('lostpointercapture', (event) => game.abort(event.pointerId));
canvas.addEventListener('keydown', (event) => {
  if (event.repeat && [' ', 'Enter', 'Escape', 's', 'S'].includes(event.key)) return;
  if (game.key(event.key)) event.preventDefault();
});
new ResizeObserver(() => game.resize()).observe(canvas);
window.addEventListener('resize', () => game.resize());
document.addEventListener('visibilitychange', () => game.visibility(!document.hidden));
