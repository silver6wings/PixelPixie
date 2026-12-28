import { MAX_HITS } from './rules.js';

export const INTRO_FRAMES = 53;
export const TUTORIAL_FRAMES = 25;
export const FRAME_MS = 100;
export const TUTORIAL_HOLD_MS = 1000;
const TUTORIAL_CYCLE_MS = (TUTORIAL_FRAMES - 1) * FRAME_MS + TUTORIAL_HOLD_MS;
export const TUTORIAL_NO_MATCH = 'art/ui/tutorial-no-match.png';
export const introFrame = (i) => `art/intro/${i}.png`;
export const tutorialFrame = (i) => `art/tutorial/${i}.png`;
export const tutorialIndex = (elapsed) => Math.min(TUTORIAL_FRAMES - 1,
  Math.floor((elapsed % TUTORIAL_CYCLE_MS) / FRAME_MS));
const hitName = (n) => `hit_${String(n).padStart(2, '0')}.png`;
export const hitFrame = (n) => `art/hit/${hitName(n)}`;
export const EFFECT_FRAMES = { star: 3, smoke: 5 };
const effectName = (kind, frame) => `${kind}_${frame}.png`;
export const effectFrame = (kind, frame) => `art/effects/${effectName(kind, frame)}`;
export const landFrame = (mask) => `art/land/${[1, 2, 4, 8].map((bit) => mask & bit ? 1 : 0).join('')}.png`;
export const spriteFrame = (element, pose, level, frame) => `art/pixies/${element}-${pose}-${pose === 'ball' ? 0 : level}-${frame}.png`;
export const tileMasks = [0, 1, 2, 4, 8, 3, 5, 6, 9, 10, 12];
export const UI = {
  wall: 'art/ui/back_menu.png',
  up: 'art/ui/edge_00.png',
  down: 'art/ui/edge_01.png',
  small: 'art/ui/btn_03.png',
  wide: 'art/ui/btn_04.png',
  tray: 'art/ui/time_holder.png',
  meter: 'art/ui/time_line.png',
  timer: 'art/ui/time_icon.png',
  fontLatin: 'art/ui/mouse-atlas.png',
  fontHan: 'art/ui/han-atlas.png',
};

// Each pair is [packaged path, path inside the old Objc/Resource directory].
export const legacyAssets = [
  ...Array.from({ length: INTRO_FRAMES }, (_, i) => [introFrame(i), `loading/loading_${i}@2x.png`]),
  ...tileMasks.map((mask) => {
    const path = landFrame(mask);
    return [path, `land/land_${path.slice(-8, -4)}@2x.png`];
  }),
  ...Object.entries(UI).filter(([key]) => !key.startsWith('font')).map(([, path]) =>
    [path, `${path.slice(7, -4)}@2x.png`]),
  ...[['fire', 'fire'], ['water', 'water'], ['leaf', 'plant']].flatMap(([element, old]) =>
    Object.entries({ stop: [1, 2, 3, 4], fear: [1, 2, 3], eat: [2, 3, 4], ball: [0] }).flatMap(([pose, levels]) =>
      levels.flatMap((level) => Array.from({ length: 5 }, (_, i) => [
        spriteFrame(element, pose, level, i),
        `${old}/${old}_${pose}_${pose === 'ball' ? '' : `${level}_0_`}00${i}@2x.png`,
      ])))),
];

// Each pair is [packaged path, path inside the old Pictures directory].
export const tutorialAssets = Array.from({ length: TUTORIAL_FRAMES }, (_, i) =>
  [tutorialFrame(i), `tutorial@2x${String(i).padStart(2, '0')}.png`]);
export const hitAssets = Array.from({ length: MAX_HITS }, (_, i) => [hitFrame(i + 1), hitName(i + 1)]);
export const effectAssets = Object.entries(EFFECT_FRAMES).flatMap(([kind, count]) =>
  Array.from({ length: count }, (_, frame) => [effectFrame(kind, frame), effectName(kind, frame)]));

export function makeArt(createImage) {
  const images = new Map();
  function image(path) {
    if (!createImage) return null;
    if (!images.has(path)) {
      const state = { loaded: null };
      images.set(path, state);
      try {
        const img = createImage();
        img.onload = () => { state.loaded = img; };
        img.onerror = () => { state.loaded = null; };
        img.src = path;
      } catch {
        // A missing texture must not prevent the tutorial or the round from opening.
      }
    }
    return images.get(path).loaded;
  }
  function warmIntro(frame) {
    for (let i = frame; i <= Math.min(frame + 5, INTRO_FRAMES - 1); i++) image(introFrame(i));
    for (const key of images.keys()) {
      if (key.startsWith('art/intro/') && key !== introFrame(INTRO_FRAMES - 1) &&
          Number(key.slice(10, -4)) < frame - 3) images.delete(key);
    }
  }
  function pruneIntro() {
    for (const key of images.keys()) {
      if (key.startsWith('art/intro/') && key !== introFrame(INTRO_FRAMES - 1)) images.delete(key);
    }
  }
  function warmTutorial(frame) {
    // Keep a small moving window of decoded images on mobile, including across the loop boundary.
    const window = new Set(Array.from({ length: 6 }, (_, i) =>
      tutorialFrame((frame + i) % TUTORIAL_FRAMES)));
    window.forEach(image);
    for (const key of images.keys()) {
      if (key.startsWith('art/tutorial/') && !window.has(key)) images.delete(key);
    }
  }
  function pruneTutorial() {
    for (const key of images.keys()) {
      if (key.startsWith('art/tutorial/')) images.delete(key);
    }
  }
  function warmGame() {
    for (const [key, path] of Object.entries(UI)) if (key !== 'fontHan') image(path);
    tileMasks.forEach((mask) => image(landFrame(mask)));
    effectAssets.forEach(([path]) => image(path));
    for (const element of ['fire', 'water', 'leaf']) {
      for (const level of [1, 2, 3, 4]) image(spriteFrame(element, 'stop', level, 0));
    }
    for (let n = 1; n <= 6; n++) image(hitFrame(n));
  }
  return { image, warmIntro, pruneIntro, warmTutorial, pruneTutorial, warmGame };
}
