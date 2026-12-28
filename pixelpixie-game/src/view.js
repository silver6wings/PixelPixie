import { MAX_LEVEL, SIDE, START_MS, formForLevel, legalTargets, movable } from './rules.js';
import { EFFECT_FRAMES, INTRO_FRAMES, TUTORIAL_NO_MATCH, UI, effectFrame, hitFrame, introFrame, landFrame, spriteFrame } from './art.js';
import { EAT_STEP_MS, EVOLVE_MS, HIT_SHOW_MS, REFILL_MS, eatBusy, eatFinishMs, eatHits, eatInProgress, eatRefillAtMs, eatRevealMs, eatTravelMs } from './eat.js';
import font from '../assets/pixel-font-map.js';

export const WIDTH = 400;
export const HEIGHT = 700;
export const MENU_REVEAL_MS = 760;
const MENU_LIFT = 76;
const unit = (value) => Math.max(0, Math.min(1, value));
const easeOut = (value) => 1 - (1 - value) ** 3;
const BOARD_SIZE = 352;
const PIXIE_FRAME_MS = 200;
export const STEP = BOARD_SIZE / SIDE;
const HUD_Y = 99;
export const ORIGIN = { x: 24, y: HUD_Y + 87 };
export const ACTION = { x: 20, y: 612, w: 360, h: 51 };
export const START_GAME = { ...ACTION, y: 549 };
export const RESTART = { ...ACTION };
export const SOUND = { x: 288, y: 25, w: 44, h: 35 };
export const HOME = { x: 338, y: 25, w: 42, h: 35 };
const OVERLAY_TOP = 199;
export const OVERLAY_MAIN = { x: 55, y: OVERLAY_TOP + 182, w: 290, h: 50 };
export const OVERLAY_HOME = { ...OVERLAY_MAIN, y: OVERLAY_MAIN.y + 61 };
const INK = '#f2f6ec';
const MINT = '#d4fa83';
const ROSE = '#ffb39e';
const PAPER_INK = '#2c3327';
export const TIER_COLORS = ['#255a91', '#91dc42', '#643b96', '#ff8c35'];
export const MAX_LEVEL_COLOR = '#ffd54b';
const SPEAKER = [
  '.....#.......', '....##....#..', '...#.#.....#.', '###..#...#..#',
  '#....#....#.#', '#....#....#.#', '#....#....#.#', '###..#...#..#',
  '...#.#.....#.', '....##....#..', '.....#.......',
];
const MUTED = [
  '.....#.......', '....##.......', '...#.#.......', '###..#..#...#',
  '#....#...#.#.', '#....#....#..', '#....#...#.#.', '###..#..#...#',
  '...#.#.......', '....##.......', '.....#.......',
];
const HOUSE = [
  '......#......', '.....###.....', '....#####....', '...#######...',
  '..#########..', '.###########.', '###.......###', '..#..###..#..',
  '..#..#.#..#..', '..#..#.#..#..', '..####.####..',
];
const PALETTE = {
  fire: ['#ff9977', '#ffcc8f', '#622f40', '#362633'],
  water: ['#75dbe9', '#b6f3f5', '#245166', '#20313f'],
  leaf: ['#b2e681', '#e3fba3', '#3a634e', '#243b36'],
};
const PIXELS = {
  fire: [
    '....o.....', '...oao....', '...oaa.o..', '..oabaoao.', '..oaaaabo.',
    '.oaaaaaaao', '.oa.a.aao.', '.oaaaaaao.', '..oooooo..', '...o..o...',
  ],
  water: [
    '....oo....', '...oabo...', '..oabbao..', '..oabbao..', '.oaabbbbo.',
    'oaaaaaaaao', 'oa.a.a.aao', '.oaaaaaao.', '..oooooo..', '...o..o...',
  ],
  leaf: [
    '.oo....oo.', '.oao..oao.', '..oboobo..', '..oabbo...', '.oaabbaao.',
    'oaaaaaaaao', 'oa.a.a.aao', '.oaaaaaao.', '..oooooo..', '...o..o...',
  ],
};

function box(ctx, x, y, w, h, r, fill, line) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (line) { ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.stroke(); }
}

function text(ctx, value, x, y, size, color = INK, weight = 500, align = 'left') {
  ctx.font = `${weight} ${size}px sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(String(value), x, y);
}

function bitmapText(ctx, art, value, x, y, size, align = 'left', dark = true) {
  const string = String(value);
  const latin = art.image(UI.fontLatin);
  const glyphs = Array.from(string, (char) => font.latin.glyphs[char]);
  if (!latin || glyphs.some((glyph) => !glyph)) {
    text(ctx, string, x, y, size, dark ? PAPER_INK : INK, 700, align);
    return;
  }
  const scale = size / 16;
  const width = glyphs.reduce((sum, [, w]) => sum + w, 0) * scale;
  let dx = x - (align === 'center' ? width / 2 : align === 'right' ? width : 0);
  const dy = y - size / 2;
  for (const [index, w] of glyphs) {
    const sx = index % 16 * 16;
    const sy = Math.floor(index / 16) * 16 + (dark ? 0 : font.latin.plane);
    ctx.drawImage(latin, sx, sy, w, 16, dx, dy, w * scale, size);
    dx += w * scale;
  }
}

function picture(ctx, art, path, x, y, width, height) {
  const image = art.image(path);
  if (!image) return false;
  ctx.drawImage(image, x, y, width, height);
  return true;
}

function drawEffect(ctx, art, kind, x, y, size, age, duration) {
  if (age < 0 || age >= duration) return;
  const frame = Math.floor(age * EFFECT_FRAMES[kind] / duration);
  picture(ctx, art, effectFrame(kind, frame), x - size / 2, y - size / 2, size, size);
}

function levelBadge(ctx, art, level, x, y, w = 14, h = 14, label = level) {
  const form = formForLevel(level);
  const fill = level === MAX_LEVEL ? MAX_LEVEL_COLOR : TIER_COLORS[form - 1];
  box(ctx, x, y, w, h, 2, fill);
  bitmapText(ctx, art, label, x + w / 2, y + h / 2, 12, 'center', form === 2 || form === 4);
}

function paintSprite(ctx, art, item, x, y, pose, tick, alpha = 1) {
  const form = formForLevel(item.level);
  const image = art.image(spriteFrame(item.element, pose, form, tick)) ??
    art.image(spriteFrame(item.element, 'stop', form, 0));
  if (!image) {
    pixie(ctx, item, x, y, item.level >= 2 ? 4 : 3, alpha);
    return;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(image, x - STEP / 2, y - STEP / 2, STEP, STEP);
  ctx.restore();
}

export function center(index) {
  return {
    x: ORIGIN.x + (index % SIDE + 0.5) * STEP,
    y: ORIGIN.y + (Math.floor(index / SIDE) + 0.5) * STEP,
  };
}

export function indexAt(p) {
  const c = Math.floor((p.x - ORIGIN.x) / STEP);
  const r = Math.floor((p.y - ORIGIN.y) / STEP);
  return c >= 0 && c < SIDE && r >= 0 && r < SIDE ? r * SIDE + c : -1;
}

function pixie(ctx, pix, cx, cy, grain, alpha = 1) {
  const [main, hi, edge] = PALETTE[pix.element];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#080f1c';
  ctx.fillRect(Math.round(cx - 4.5 * grain), Math.round(cy + 3.9 * grain), 9 * grain, 1.15 * grain);
  const shape = PIXELS[pix.element];
  const x = Math.round(cx - 5 * grain);
  const y = Math.round(cy - 5 * grain);
  const colors = { a: main, b: hi, o: edge, '.': '#14202c' };
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      const shade = shape[r][c];
      const eye = shade === '.' && r === 6 && shape[r][c - 1] === 'a' && shape[r][c + 1] === 'a';
      if (shade === '.' && !eye) continue;
      ctx.fillStyle = colors[shade];
      ctx.fillRect(x + c * grain, y + r * grain, grain, grain);
    }
  }
  ctx.restore();
}

function buttonSurface(ctx, art, rect, prominent) {
  const { x, y, w, h } = rect;
  if (!picture(ctx, art, prominent ? UI.wide : UI.small, x, y, w, h)) {
    box(ctx, x, y, w, h, 4, '#e9dfcf', '#514439');
  }
}

function button(ctx, art, rect, caption, prominent = true) {
  buttonSurface(ctx, art, rect, prominent);
  const { x, y, w, h } = rect;
  bitmapText(ctx, art, caption, x + w / 2, y + h / 2, prominent ? 22 : 16, 'center');
}

function drawControls(ctx, art, sound) {
  for (const [rect, pixels] of [[SOUND, sound ? SPEAKER : MUTED], [HOME, HOUSE]]) {
    buttonSurface(ctx, art, rect, false);
    const x = Math.round(rect.x + (rect.w - 26) / 2);
    const y = Math.round(rect.y + (rect.h - 22) / 2);
    ctx.fillStyle = PAPER_INK;
    for (const [row, line] of pixels.entries()) {
      for (let col = 0; col < line.length; col++) {
        if (line[col] === '#') ctx.fillRect(x + 2 * col, y + 2 * row, 2, 2);
      }
    }
  }
}

function trace(ctx, path, color, width) {
  if (path.length < 2) return;
  ctx.beginPath();
  for (const [i, id] of path.entries()) {
    const p = center(id);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function backdrop(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 120, HEIGHT);
  sky.addColorStop(0, '#162d39');
  sky.addColorStop(0.48, '#10202d');
  sky.addColorStop(1, '#101925');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  for (let i = 0; i < 38; i++) {
    const x = 5 + ((i * 149 + 19) % 391);
    const y = 16 + ((i * 109 + 29) % 666);
    ctx.fillStyle = i % 4 === 0 ? '#3d5455' : '#243c46';
    ctx.fillRect(x, y, i % 5 === 0 ? 3 : 1, i % 5 === 0 ? 3 : 1);
  }
}

function drawHud(ctx, art, s) {
  const y = HUD_Y;
  for (const [x, w] of [[20, 111], [140, 120], [269, 111]]) {
    if (!picture(ctx, art, UI.small, x, y, w, 62)) box(ctx, x, y, w, 62, 4, '#e9dfcf', '#514439');
  }
  bitmapText(ctx, art, 'SCORE', 32, y + 16, 13);
  bitmapText(ctx, art, 'TIME LEFT', 152, y + 16, 13);
  bitmapText(ctx, art, 'BEST', 281, y + 16, 13);
  const seconds = Math.ceil(s.clock.remaining / 1000);
  bitmapText(ctx, art, s.score, 32, y + 40, 25);
  bitmapText(ctx, art, `${seconds}s`, 152, y + 36, 20);
  bitmapText(ctx, art, s.best, 281, y + 40, 25);
  if (!picture(ctx, art, UI.tray, 152, y + 48, 95, 6)) box(ctx, 152, y + 48, 95, 6, 2, '#39505a');
  const ratio = s.clock.remaining / START_MS;
  const meter = art.image(UI.meter);
  if (ratio > 0) {
    if (meter) ctx.drawImage(meter, 0, 0, meter.width * ratio, meter.height, 152, y + 48, 95 * ratio, 6);
    else box(ctx, 152, y + 49, 95 * ratio, 4, 1, seconds <= 8 ? ROSE : MINT);
  }
  picture(ctx, art, UI.timer, 229, y + 26, 20, 20);
}

export function pathMask(path, index) {
  const at = path.indexOf(index);
  if (at < 0) return 0;
  const bit = (target) => {
    if (target === index - SIDE) return 1;
    if (target === index + 1) return 2;
    if (target === index + SIDE) return 4;
    if (target === index - 1) return 8;
    return 0;
  };
  return bit(path[at - 1]) | bit(path[at + 1]);
}

function drawBoard(ctx, art, s, now) {
  const { x: left, y: top } = ORIGIN;
  const half = STEP / 2;
  box(ctx, left - 6, top - 19, BOARD_SIZE + 12, BOARD_SIZE + 42, 2, '#544835', '#35291f');
  picture(ctx, art, UI.up, left, top - 19, BOARD_SIZE, 19);
  picture(ctx, art, UI.down, left, top + BOARD_SIZE, BOARD_SIZE, 23);
  const effect = s.effect;
  const travelling = eatInProgress(effect);
  const landingAge = effect ? effect.elapsed - eatTravelMs(effect) : -1;
  const finishing = landingAge >= 0 && landingAge < eatFinishMs(effect);
  const refillAge = effect ? effect.elapsed - eatRefillAtMs(effect) : REFILL_MS;
  const refilling = refillAge >= 0 && refillAge < REFILL_MS;
  const refillProgress = refilling ? refillAge / REFILL_MS : 1;
  const steps = eatHits(effect);
  const holdBoard = travelling || (finishing && effect.reshuffled);
  const board = holdBoard ? effect.before : s.board;
  const landing = finishing ? effect.path[steps] : -1;
  const route = travelling ? effect.path : s.path;
  const targets = legalTargets(s.board, s.path);
  const showHints = s.longest === 0 && s.mode === 'playing';
  const starters = showHints && !s.path.length
    ? new Set(s.board.flatMap((_, i) => movable(s.board, i) ? [i] : []))
    : new Set();
  let missingRoute = false;
  for (let i = 0; i < board.length; i++) {
    const { x, y } = center(i);
    const selected = s.path.includes(i);
    const hinted = showHints && (starters.has(i) || targets.includes(i));
    const mask = pathMask(route, i);
    if (!picture(ctx, art, landFrame(mask), x - STEP / 2, y - STEP / 2, STEP + 0.3, STEP + 0.3)) {
      if (mask) missingRoute = true;
      if (!picture(ctx, art, landFrame(0), x - STEP / 2, y - STEP / 2, STEP + 0.3, STEP + 0.3)) {
        box(ctx, x - STEP / 2, y - STEP / 2, STEP, STEP, 0, '#b8cc55');
      }
    }
    if (hinted || selected) {
      box(ctx, x - half + 2, y - half + 2, STEP - 4, STEP - 4, 2, null, selected ? '#fff1aa' : '#647632');
      if (hinted) {
        ctx.fillStyle = '#475329';
        ctx.fillRect(x - half + 7, y - half + 7, 6, 6);
        ctx.fillStyle = '#ffefaa';
        ctx.fillRect(x - half + 8, y - half + 8, 4, 4);
      }
    }
  }
  if (missingRoute) trace(ctx, route, '#e9ba48', 7);
  const tick = Math.floor(now / PIXIE_FRAME_MS) % 5;
  if (refilling) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, BOARD_SIZE, BOARD_SIZE);
    ctx.clip();
  }
  for (let i = 0; i < board.length; i++) {
    let item = board[i];
    const { x, y } = center(i);
    const selected = s.path.includes(i);
    const effectIndex = holdBoard ? effect.path.indexOf(i) : -1;
    if (i === landing) {
      item = effect.elapsed < eatRevealMs(effect) ? effect.before[effect.path[0]] : effect.grown;
    } else if (effectIndex >= 0 && effectIndex <= steps) continue;
    const arriving = refilling && effect.refilled.has(i);
    if (arriving && refillProgress === 0) continue;
    const spriteY = arriving ? y - 28 * (1 - refillProgress ** 2) : y;
    const alpha = arriving ? refillProgress : showHints && s.path.length && !targets.includes(i) && !selected ? 0.59 : 1;
    const frightened = effectIndex > steps || (selected && i !== s.path[0]);
    paintSprite(ctx, art, item, x, spriteY, frightened ? 'fear' : 'stop', (tick + i) % 5, alpha);
    const badge = half - 16;
    if (arriving) { ctx.save(); ctx.globalAlpha = alpha; }
    levelBadge(ctx, art, item.level, x + badge, spriteY + badge);
    if (arriving) ctx.restore();
    if (!eatBusy(effect) && s.keyboard && i === s.cursor && s.mode === 'playing') {
      box(ctx, x - half + 3, y - half + 3, STEP - 6, STEP - 6, 2, null, '#ffffff');
    }
  }
  if (refilling) ctx.restore();
  if (travelling) {
    const fraction = (effect.elapsed % EAT_STEP_MS) / EAT_STEP_MS;
    const from = center(effect.path[steps]);
    const to = center(effect.path[steps + 1]);
    paintSprite(ctx, art, board[effect.path[0]], from.x + (to.x - from.x) * fraction,
      from.y + (to.y - from.y) * fraction, 'eat', tick);
  }
  if (steps > 0) {
    const target = effect.path[steps];
    const { x, y } = center(target);
    const age = effect.elapsed - steps * EAT_STEP_MS;
    if (age < EAT_STEP_MS) {
      paintSprite(ctx, art, effect.before[target], x, y, 'ball', tick);
      drawEffect(ctx, art, 'star', x, y - 4, 76, age, EAT_STEP_MS);
    } else if (finishing && effect.evolved) {
      drawEffect(ctx, art, 'smoke', x, y - 19, 100, age - EAT_STEP_MS, EVOLVE_MS);
    }
    if (age >= HIT_SHOW_MS) return;
    const dx = Math.min(WIDTH - 50, Math.max(50, x));
    const dy = y - 24 - 12 * age / HIT_SHOW_MS;
    const sprite = art.image(hitFrame(steps));
    ctx.save();
    ctx.globalAlpha = Math.min(1, (HIT_SHOW_MS - age) / 85);
    if (sprite) ctx.drawImage(sprite, 52, 88, 104, 28, dx - 46.8, dy - 12.6, 93.6, 25.2);
    else bitmapText(ctx, art, `HIT ${steps}`, dx, dy, 18, 'center', false);
    ctx.restore();
  }
}

function overlay(ctx, art, s) {
  ctx.fillStyle = 'rgba(29, 32, 19, 0.72)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  box(ctx, 38, OVERLAY_TOP, 324, 302, 4, '#e8d9bf', '#514439');
  box(ctx, 43, OVERLAY_TOP + 5, 314, 292, 3, null, '#976a56');
  const ended = s.mode === 'ended';
  bitmapText(ctx, art, ended ? 'ROUND COMPLETE' : 'PIXELPIXIE', 200, OVERLAY_TOP + 29, 16, 'center');
  bitmapText(ctx, art, ended ? (s.record ? 'NEW RECORD' : 'TIME UP') : 'PAUSED', 200, OVERLAY_TOP + 69, 30, 'center');
  if (ended) {
    bitmapText(ctx, art, `${s.score} pts`, 200, OVERLAY_TOP + 117, 28, 'center');
    bitmapText(ctx, art, `Longest: ${s.longest} / Best: ${s.best}`, 200, OVERLAY_TOP + 152, 15, 'center');
  } else {
    bitmapText(ctx, art, 'The timer is stopped.', 200, OVERLAY_TOP + 125, 16, 'center');
  }
  button(ctx, art, OVERLAY_MAIN, ended ? 'PLAY AGAIN' : 'RESUME');
  button(ctx, art, OVERLAY_HOME, 'HOME');
}

function revealLayer(ctx, progress, dx, dy, paint) {
  if (progress === 0) return;
  if (progress === 1) { paint(); return; }
  ctx.save();
  ctx.globalAlpha = progress;
  const remaining = 1 - easeOut(progress);
  ctx.translate(dx * remaining, dy * remaining);
  paint();
  ctx.restore();
}

function drawOpening(ctx, art, s, now) {
  const playingIntro = s.mode === 'intro';
  const revealing = s.mode === 'reveal';
  const elapsed = revealing ? now - s.menuRevealAt : MENU_REVEAL_MS;
  const lift = playingIntro ? 0 : easeOut(unit(elapsed / MENU_REVEAL_MS)) * MENU_LIFT;
  const image = playingIntro ? s.intro : art.image(introFrame(INTRO_FRAMES - 1)) ?? s.intro;
  if (!playingIntro) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, WIDTH, HEIGHT);
    ctx.clip();
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (image) {
    const w = HEIGHT * 640 / 1136;
    ctx.drawImage(image, (WIDTH - w) / 2, -lift, w, HEIGHT);
  } else {
    bitmapText(ctx, art, 'MONSTER KEEPER', 200, 357 - lift, 32, 'center');
  }
  if (playingIntro) return;
  revealLayer(ctx, unit((elapsed - 70) / 565), -38, 0,
    () => bitmapText(ctx, art, 'PIXELPIXIE / ORIGINAL ART', 20, 42, 16));
  revealLayer(ctx, unit((elapsed - 70) / 565), 52, 0, () => drawControls(ctx, art, s.sound));
  revealLayer(ctx, unit((elapsed - 90) / 535), 0, 14, () => button(ctx, art, START_GAME, 'START GAME'));
  revealLayer(ctx, unit((elapsed - 150) / 535), 0, 14, () => button(ctx, art, RESTART, 'RESTART'));
  ctx.restore();
}

function drawTutorial(ctx, art, s) {
  box(ctx, 17, 66, 366, 112, 3, '#e8d9bf', '#62503f');
  bitmapText(ctx, art, 'Drag up, down, left or right.', 30, 86, 15);
  bitmapText(ctx, art, 'Eat lower tiers of a different element.', 30, 108, 15);
  bitmapText(ctx, art, 'Add the eaten levels to grow.', 30, 130, 15);
  bitmapText(ctx, art, 'TIERS', 30, 157, 14);
  for (const [level, label, x, w] of [[1, '1', 86, 27], [2, '2-3', 121, 37],
    [4, '4-7', 166, 37], [8, '8', 211, 27], [MAX_LEVEL, '9 MAX', 246, 53]]) {
    levelBadge(ctx, art, level, x, 148, w, 18, label);
  }
  box(ctx, 19, 191, 362, 395, 3, '#ffffff', '#62503f');
  ctx.fillStyle = '#e8e1d3';
  ctx.fillRect(199, 205, 2, 367);
  bitmapText(ctx, art, 'VALID CHAIN', 109, 223, 16, 'center');
  bitmapText(ctx, art, 'SAME COLOR', 291, 223, 16, 'center');

  if (s.tutorial) {
    // Center the union of the original motion in the left column without recropping between frames.
    ctx.drawImage(s.tutorial, 232, 318, 196, 456, 43, 254, 132, 307.1);
  } else {
    bitmapText(ctx, art, 'Different colors', 109, 395, 15, 'center');
    bitmapText(ctx, art, 'can link.', 109, 419, 15, 'center');
  }
  if (!picture(ctx, art, TUTORIAL_NO_MATCH, 219, 268, 144, 280)) {
    bitmapText(ctx, art, 'Two blue pixies', 291, 395, 15, 'center');
    bitmapText(ctx, art, 'cannot link.', 291, 419, 15, 'center');
  }
  button(ctx, art, ACTION, 'Acknowledged');
}

export function draw(ctx, s, now, art) {
  if (s.mode === 'intro' || s.mode === 'reveal' || s.mode === 'menu') {
    drawOpening(ctx, art, s, now);
    return;
  }
  if (!picture(ctx, art, UI.wall, 0, 0, WIDTH, HEIGHT)) backdrop(ctx);
  box(ctx, 17, 26, 236, 32, 2, '#3c392c');
  bitmapText(ctx, art, s.mode === 'tutorial' ? 'HOW TO PLAY' : 'MONSTER KEEPER', 29, 42, 18, 'left', false);
  if (s.mode === 'tutorial') {
    drawTutorial(ctx, art, s);
    drawControls(ctx, art, s.sound);
    return;
  }
  drawHud(ctx, art, s);
  drawBoard(ctx, art, s, now);
  const title = s.path.length > 0 ?
    (s.path.length > 1 ? `Release to eat ${s.path.length - 1}` : '') :
    (eatInProgress(s.effect) ? '' : s.clock.active < s.messageUntil ? s.message : s.longest === 0 ? 'Start with a highlighted pixie' : '');
  if (title && s.mode === 'playing') {
    const y = ORIGIN.y + BOARD_SIZE + 37;
    box(ctx, 20, y, 360, 38, 3, '#e8d9bf', '#62503f');
    bitmapText(ctx, art, title, 200, y + 19, 17, 'center');
  }
  if (s.mode === 'paused' || s.mode === 'ended') overlay(ctx, art, s);
  drawControls(ctx, art, s.sound);
}
