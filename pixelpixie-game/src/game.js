import { SIDE, START_MS, addTime, cellsAlong, comboPoints, extendPath, movable, newBoard, resolvePath, stepClock } from './rules.js';
import { ACTION, HEIGHT, HOME, MENU_REVEAL_MS, ORIGIN, OVERLAY_HOME, OVERLAY_MAIN, RESTART, SOUND, START_GAME, STEP, WIDTH, draw, indexAt } from './view.js';
import { FRAME_MS, INTRO_FRAMES, TUTORIAL_NO_MATCH, hitFrame, introFrame, makeArt, tutorialFrame, tutorialIndex } from './art.js';
import { HIT_SHOW_MS, eatBusy, eatBusyMs, eatHits, eatRevealMs, eatTravelMs } from './eat.js';

const SAVE_KEY = 'pixelpixie.save.v1';
const hit = (r, p) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
const freshClock = () => ({ active: 0, remaining: START_MS });

export function mountGame(canvas, platform) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PixelPixie requires Canvas 2D support');
  const art = makeArt(platform.createImage);
  const random = platform.random ?? Math.random;
  let saved;
  try { saved = platform.read(SAVE_KEY); } catch { /* Storage can be blocked or unavailable. */ }
  const s = {
    mode: platform.createImage ? 'intro' : 'menu', board: [], path: [], clock: freshClock(),
    score: 0, longest: 0, record: false,
    best: Number.isSafeInteger(saved?.best) && saved.best >= 0 ? saved.best : 0,
    sound: saved?.sound !== false,
    keyboard: false, cursor: 0, message: '', messageUntil: 0,
    effect: null, intro: null, menuRevealAt: null, tutorial: null,
  };
  let metrics;
  let pointer = null;
  let hidden = false;
  let hiddenAt = 0;
  let scheduled = false;
  let accountedAt = platform.now();
  let introEnteredAt = accountedAt;
  let introAt = null;
  let tutorialEnteredAt = 0;
  let tutorialAt = null;
  let sceneWarmed = false;

  function persist() {
    try { platform.write(SAVE_KEY, { best: s.best, sound: s.sound }); }
    catch { /* A failed save must not interrupt the game. */ }
  }
  function notify(message) { platform.announce?.(message, s.mode, s.score); }
  function setMode(mode, message) {
    s.mode = mode;
    notify(message);
  }
  function cancel() {
    s.path = [];
    pointer = null;
  }
  function prepareIntro() {
    introEnteredAt = platform.now();
    introAt = null;
    art.warmIntro(0);
    art.image(introFrame(INTRO_FRAMES - 1));
  }
  function reset(mode) {
    if (s.mode === 'tutorial') art.pruneTutorial();
    if (mode !== 'playing') platform.stopSound?.();
    cancel();
    s.board = mode === 'playing' ? newBoard(random) : [];
    s.clock = freshClock();
    s.score = 0;
    s.longest = 0;
    s.record = false;
    s.cursor = 0;
    s.message = '';
    s.messageUntil = 0;
    s.effect = null;
    if (mode !== 'menu') s.intro = null;
    s.menuRevealAt = null;
    s.tutorial = null;
    if (mode === 'intro') prepareIntro();
    if (mode === 'tutorial') {
      tutorialEnteredAt = platform.now();
      tutorialAt = null;
      art.image(TUTORIAL_NO_MATCH);
      art.warmTutorial(0);
    }
    accountedAt = platform.now();
    setMode(mode, {
      intro: 'Best score cleared. Replaying the opening.',
      menu: 'PixelPixie home. Select Start Game, or Restart to clear your best score.',
      tutorial: 'How to play. Drag up, down, left or right. Eat only pixies of a lower tier and a different element. Add the levels you eat to grow. Level 9 is max. Select Acknowledged when ready.',
      playing: 'Round started. 30 seconds remaining.',
    }[mode]);
  }

  function syncClock(now) {
    const elapsed = Math.max(0, now - accountedAt);
    accountedAt = Math.max(accountedAt, now);
    if (s.mode !== 'playing') return;
    let active = elapsed;
    if (s.effect) {
      const duration = eatTravelMs(s.effect);
      const busyUntil = eatBusyMs(s.effect);
      // Only count playable time after the chain, transformation and refill settle.
      active -= Math.min(elapsed, Math.max(0, busyUntil - s.effect.elapsed));
      const before = s.effect.elapsed;
      const previousHits = eatHits(s.effect);
      s.effect.elapsed += elapsed;
      const hits = eatHits(s.effect);
      const revealAt = eatRevealMs(s.effect);
      const revealed = before < revealAt && s.effect.elapsed >= revealAt;
      if (hits > previousHits) {
        const points = comboPoints(hits) - comboPoints(previousHits);
        s.score += points;
        if (!revealed) notify(`Hit ${hits}. +${points} points.`);
      }
      if (revealed) {
        s.messageUntil = s.clock.active + 1900;
        if (s.sound && s.effect.growthSound) platform.playSound?.('level');
        notify(s.message);
      }
      if (s.effect.elapsed >= Math.max(busyUntil, duration + HIT_SHOW_MS)) s.effect = null;
    }
    s.clock = stepClock(s.clock, active);
    if (s.clock.remaining > 0) return;
    cancel();
    s.record = s.score > s.best;
    if (s.record) { s.best = s.score; persist(); }
    setMode('ended', `Round complete. Score: ${s.score}. Longest: ${s.longest}.`);
  }

  function resize() {
    const { width, height, dpr = 1, safe = {} } = platform.size();
    const density = Math.min(2, Math.max(1, dpr));
    const left = safe.left ?? 0;
    const right = safe.right ?? 0;
    const top = safe.top ?? 0;
    const bottom = safe.bottom ?? 0;
    const w = Math.max(1, width - left - right);
    const h = Math.max(1, height - top - bottom);
    const scale = Math.min(w / WIDTH, h / HEIGHT);
    metrics = { density, scale, x: left + (w - WIDTH * scale) / 2, y: top + (h - HEIGHT * scale) / 2 };
    const cw = Math.max(1, Math.round(width * density));
    const ch = Math.max(1, Math.round(height * density));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    cancel();
    queue();
  }
  function frame() {
    scheduled = false;
    if (hidden) return;
    const now = platform.now();
    if (s.mode === 'intro') {
      if (introAt === null && (art.image(introFrame(0)) || now - introEnteredAt >= 800)) introAt = now;
      const index = introAt === null ? 0 : Math.floor((now - introAt) / FRAME_MS);
      if (index >= INTRO_FRAMES) {
        art.pruneIntro();
        if (!sceneWarmed) {
          sceneWarmed = true;
          art.warmGame();
        }
        s.menuRevealAt = now;
        s.intro = art.image(introFrame(INTRO_FRAMES - 1)) ?? s.intro;
        setMode('reveal', 'Opening complete. The menu is appearing.');
      } else {
        art.warmIntro(index);
        if (index >= 9 && !sceneWarmed) {
          sceneWarmed = true;
          art.warmGame();
        }
        const image = art.image(introFrame(index));
        if (image) s.intro = image;
      }
    }
    if (s.mode === 'reveal' && now - s.menuRevealAt >= MENU_REVEAL_MS) reset('menu');
    if (s.mode === 'tutorial') {
      if (tutorialAt === null && (art.image(tutorialFrame(0)) || now - tutorialEnteredAt >= 800)) tutorialAt = now;
      const index = tutorialAt === null ? 0 : tutorialIndex(now - tutorialAt);
      art.warmTutorial(index);
      s.tutorial = art.image(tutorialFrame(index)) ?? s.tutorial;
    }
    syncClock(now);
    const { density, scale, x, y } = metrics;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#262820';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(density * scale, 0, 0, density * scale, x * density, y * density);
    ctx.imageSmoothingEnabled = false;
    draw(ctx, s, now, art);
    queue();
  }
  function queue() {
    if (hidden || scheduled) return;
    scheduled = true;
    platform.frame(frame);
  }

  function toGame(point) {
    return { x: (point.x - metrics.x) / metrics.scale, y: (point.y - metrics.y) / metrics.scale };
  }
  function controlAt(point) {
    if (s.mode === 'intro' || s.mode === 'reveal') return null;
    if (hit(SOUND, point)) return 'sound';
    if (hit(HOME, point)) return 'home';
    if (s.mode === 'paused' || s.mode === 'ended') {
      if (hit(OVERLAY_MAIN, point)) return 'main';
      if (hit(OVERLAY_HOME, point)) return 'home';
      return null;
    }
    if (s.mode === 'tutorial' && hit(ACTION, point)) return 'acknowledge';
    if (s.mode === 'menu') {
      if (hit(RESTART, point)) return 'restart';
      if (hit(START_GAME, point)) return 'main';
    }
    return null;
  }
  function activate(action) {
    if (action === 'sound') {
      s.sound = !s.sound;
      if (!s.sound) platform.stopSound?.();
      persist();
      notify(s.sound ? 'Sound on.' : 'Sound off.');
      return;
    }
    if (action === 'home') {
      if (s.mode !== 'menu') reset('menu');
      return;
    }
    if (action === 'restart' && s.mode === 'menu') {
      s.best = 0;
      persist();
      reset(platform.createImage ? 'intro' : 'menu');
      return;
    }
    if (action === 'acknowledge' && s.mode === 'tutorial') { reset('playing'); return; }
    if (action === 'pause' && s.mode === 'playing') {
      cancel();
      setMode('paused', 'Game paused. Select Resume to continue.');
      return;
    }
    if (action !== 'main') return;
    if (s.mode === 'menu' || s.mode === 'ended') reset('tutorial');
    else if (s.mode === 'paused') {
      accountedAt = platform.now();
      setMode('playing', 'Game resumed.');
    }
  }

  function startPath(index) {
    if (index >= 0 && movable(s.board, index)) {
      s.path = [index];
      s.message = '';
      return true;
    }
    return false;
  }
  function collect(index) {
    s.path = extendPath(s.board, s.path, index);
  }
  function commit() {
    const path = s.path;
    s.path = [];
    const result = resolvePath(s.board, path, random);
    if (!result) return;
    const refilled = new Set(result.reshuffled ? result.board.keys() : path.slice(0, -1));
    s.effect = {
      path, before: s.board, elapsed: 0, refilled,
      grown: { ...s.board[path[0]], level: result.level },
      evolved: result.evolved, reshuffled: result.reshuffled, growthSound: result.evolved || result.maxed,
    };
    for (let n = 1; n <= result.eaten; n++) art.image(hitFrame(n));
    s.board = result.board;
    s.longest = Math.max(s.longest, result.eaten);
    if (s.sound) platform.playSound?.('eat');
    const previous = s.clock.remaining;
    s.clock = addTime(s.clock, result.bonusMs);
    const added = Math.max(0, (s.clock.remaining - previous) / 1000);
    s.message = result.maxed ? `MAX LEVEL / +${result.score} pts` :
      result.reshuffled ? `+${result.score} pts / Board shuffled` :
      result.levelsGained ? `Level ${result.level} / +${result.score} pts` :
      `+${result.score} pts${added >= 0.1 ? ` / +${Number(added.toFixed(1))}s` : ''}`;
  }

  function down(id, point) {
    if (hidden || pointer) return;
    syncClock(platform.now());
    s.keyboard = false;
    const p = toGame(point);
    const control = controlAt(p);
    if (control) {
      s.path = [];
      pointer = { id, control };
      return;
    }
    if (s.mode !== 'playing' || eatBusy(s.effect)) return;
    s.path = [];
    if (startPath(indexAt(p))) pointer = { id, last: p };
  }
  function move(id, point) {
    if (hidden || pointer?.id !== id || !pointer.last) return;
    syncClock(platform.now());
    if (!pointer?.last) return; // Time can expire during the gesture.
    const p = toGame(point);
    for (const index of cellsAlong(pointer.last, p, ORIGIN, STEP)) collect(index);
    pointer.last = p;
  }
  function up(id, point) {
    if (hidden || pointer?.id !== id) return;
    syncClock(platform.now());
    if (pointer?.id !== id) return;
    const p = toGame(point);
    if (pointer.control) {
      const { control } = pointer;
      pointer = null;
      if (controlAt(p) === control) activate(control);
      return;
    }
    if (indexAt(p) >= 0) move(id, point);
    if (pointer?.id !== id) return;
    pointer = null;
    if (indexAt(p) < 0) s.path = [];
    else commit();
  }
  function abort(id) { if (pointer?.id === id) cancel(); }
  function visibility(visible) {
    const now = platform.now();
    if (!visible && !hidden) {
      hiddenAt = now;
      syncClock(now);
      if (s.mode === 'playing') activate('pause');
      cancel();
      platform.stopSound?.();
    }
    if (visible && hidden) {
      const away = now - hiddenAt;
      if (s.mode === 'intro') {
        introEnteredAt += away;
        if (introAt !== null) introAt += away;
      } else if (s.mode === 'reveal') {
        s.menuRevealAt += away;
      } else if (s.mode === 'tutorial') {
        tutorialEnteredAt += away;
        if (tutorialAt !== null) tutorialAt += away;
      }
    }
    hidden = !visible;
    if (visible) { accountedAt = now; queue(); }
  }
  function key(keyName) {
    if (hidden || pointer || s.mode === 'intro' || s.mode === 'reveal') return false;
    syncClock(platform.now());
    if (keyName.toLowerCase() === 's') { activate('sound'); return true; }
    if (keyName.toLowerCase() === 'r' && s.mode === 'menu') { activate('restart'); return true; }
    if (keyName === 'Home') { activate('home'); return true; }
    if (keyName === 'Escape') {
      if (s.path.length) cancel();
      else if (s.mode === 'playing') activate('pause');
      else if (s.mode === 'paused') activate('main');
      else activate('home');
      return true;
    }
    if (s.mode !== 'playing') {
      if (keyName !== 'Enter' && keyName !== ' ') return false;
      activate(s.mode === 'tutorial' ? 'acknowledge' : 'main');
      return true;
    }
    if (eatBusy(s.effect)) return [' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(keyName);
    s.keyboard = true;
    if (keyName === ' ' || keyName === 'Enter') {
      if (!s.path.length) startPath(s.cursor);
      else commit();
      return true;
    }
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SIDE, ArrowDown: SIDE };
    if (!Object.prototype.hasOwnProperty.call(offsets, keyName)) return false;
    const col = s.cursor % SIDE;
    const next = s.cursor + offsets[keyName];
    if (next < 0 || next >= SIDE ** 2 || (keyName === 'ArrowLeft' && col === 0) ||
      (keyName === 'ArrowRight' && col === SIDE - 1)) return true;
    if (s.path.length) {
      collect(next);
      if (s.path[s.path.length - 1] !== next) return true;
    }
    s.cursor = next;
    return true;
  }

  if (s.mode === 'intro') {
    prepareIntro();
    notify('Playing the original opening animation.');
  }
  resize();
  return { down, move, up, abort, visibility, resize, key };
}
