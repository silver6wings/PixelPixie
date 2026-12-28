import { mountGame } from './game.js';

const canvas = wx.createCanvas();
const sounds = new Map();
const clock = typeof performance !== 'undefined' && typeof performance.now === 'function'
  ? () => performance.now() : () => Date.now();

function windowMetrics() {
  const info = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync();
  const { windowWidth: width, windowHeight: height, pixelRatio: dpr, safeArea } = info;
  const menu = typeof wx.getMenuButtonBoundingClientRect === 'function' ? wx.getMenuButtonBoundingClientRect() : null;
  const capsule = menu?.width > 0 && menu.bottom < height / 3 ? menu.bottom + 5 : 0;
  return {
    width, height, dpr,
    safe: {
      left: Math.max(0, safeArea?.left ?? 0),
      right: Math.max(0, width - (safeArea?.right ?? width)),
      top: Math.max(safeArea?.top ?? 0, capsule),
      bottom: Math.max(0, height - (safeArea?.bottom ?? height)),
    },
  };
}

function playSound(name) {
  if (typeof wx.createInnerAudioContext !== 'function') return;
  try {
    if (!sounds.has(name)) {
      const sound = wx.createInnerAudioContext();
      sound.obeyMuteSwitch = true;
      sound.src = `audio/${name}.wav`;
      sound.onError(() => { /* Keep playing without audio if the device rejects it. */ });
      sounds.set(name, sound);
    }
    const sound = sounds.get(name);
    sound.stop();
    sound.play();
  } catch { /* Audio availability is not required for gameplay. */ }
}

const game = mountGame(canvas, {
  createImage: typeof wx.createImage === 'function' ? () => wx.createImage() : undefined,
  now: clock,
  frame: (callback) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(callback);
    else setTimeout(callback, 33);
  },
  size: windowMetrics,
  read: (key) => wx.getStorageSync(key),
  write: (key, data) => wx.setStorageSync(key, data),
  playSound,
  stopSound: () => { for (const sound of sounds.values()) sound.stop(); },
});

function touchHandler(handler) {
  return ({ changedTouches }) => {
    for (const touch of changedTouches ?? []) {
      const point = { x: touch.clientX ?? touch.x, y: touch.clientY ?? touch.y };
      if (Number.isFinite(point.x) && Number.isFinite(point.y)) handler(touch.identifier ?? 0, point);
    }
  };
}
wx.onTouchStart(touchHandler(game.down));
wx.onTouchMove(touchHandler(game.move));
wx.onTouchEnd(touchHandler(game.up));
wx.onTouchCancel(({ changedTouches }) => {
  for (const touch of changedTouches ?? []) game.abort(touch.identifier ?? 0);
});
wx.onHide(() => game.visibility(false));
wx.onShow(() => { game.visibility(true); });
if (typeof wx.onWindowResize === 'function') wx.onWindowResize(game.resize);
