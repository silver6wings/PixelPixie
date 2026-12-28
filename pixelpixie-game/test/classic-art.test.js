import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import font from '../assets/pixel-font-map.js';
import { INTRO_FRAMES, TUTORIAL_FRAMES, TUTORIAL_NO_MATCH, UI, effectAssets, effectFrame, hitAssets, hitFrame, introFrame, landFrame, legacyAssets, spriteFrame, tutorialAssets, tutorialFrame } from '../src/art.js';
import { EAT_STEP_MS, EVOLVE_MS, REFILL_MS } from '../src/eat.js';
import { COUNT, MAX_HITS, SIDE } from '../src/rules.js';
import { ACTION, MENU_REVEAL_MS, RESTART, START_GAME, STEP, center, pathMask } from '../src/view.js';

const source = new URL('../../PixelPixie-master/Objc/Resource/', import.meta.url);
const pictures = new URL('../../PixelPixie-master/Pictures/', import.meta.url);
const outlined = new URL('../assets/hit-outlined/', import.meta.url);
const web = new URL('../dist/web/', import.meta.url);
const wechat = new URL('../dist/wechat/', import.meta.url);

test('both releases include the real legacy PNGs and separate bitmap fonts', async () => {
  assert.equal(legacyAssets.filter(([path]) => path.startsWith('art/intro/')).length, INTRO_FRAMES);
  assert.equal(tutorialAssets.length, TUTORIAL_FRAMES);
  assert.equal(hitAssets.length, 35);
  assert.equal(effectAssets.length, 8);
  for (const [path, original] of [...legacyAssets, ...tutorialAssets, ...effectAssets, ...hitAssets]) {
    const root = path.startsWith('art/hit/') ? outlined : /^art\/(tutorial|effects)\//.test(path) ? pictures : source;
    const [old, browserImage, wechatImage] = await Promise.all([
      readFile(new URL(original, root)),
      readFile(new URL(path, web)), readFile(new URL(path, wechat)),
    ]);
    assert.ok(old.equals(browserImage) && old.equals(wechatImage), path);
    if (path.startsWith('art/hit/')) {
      assert.ok(!old.equals(await readFile(new URL(original, pictures))), `uses the outlined version of ${path}`);
    }
  }
  for (const dir of [web, wechat]) {
    for (const path of [UI.fontLatin, UI.fontHan]) {
      const png = await readFile(new URL(path, dir));
      assert.equal(png.toString('ascii', 1, 4), 'PNG');
    }
    assert.match(await readFile(new URL('art/UNIFONT-LICENSE.txt', dir), 'utf8'), /SIL OPEN FONT LICENSE/);
    const example = await readFile(new URL(TUTORIAL_NO_MATCH, dir));
    assert.ok(example.equals(await readFile(new URL('../assets/tutorial-no-match.png', import.meta.url))));
  }
  assert.ok(['A', 'S', '0', '9'].every((char) => font.latin.glyphs[char]));
  assert.ok(['像', '素', '练', '习'].every((char) => font.han.glyphs[char]));
});

test('corner and endpoints select original path tiles with the SpriteKit mask order', () => {
  const path = [7, 8, 14];
  assert.equal(landFrame(pathMask(path, 7)), 'art/land/0100.png');
  assert.equal(landFrame(pathMask(path, 8)), 'art/land/0011.png');
  assert.equal(landFrame(pathMask(path, 14)), 'art/land/1000.png');
  assert.equal(landFrame(pathMask(path, 11)), 'art/land/0000.png');
});

test('WeChat renders and loops original tutorial frames before restoring the classic board', async () => {
  const bundle = await readFile(new URL('game.js', wechat), 'utf8');

  function scenario(random = (roll) => [0.01, 0.9, 0.34, 0.1][roll % 4]) {
    const calls = new Set();
    const actors = [];
    const sprites = [];
    const effects = [];
    const slides = [];
    const introY = [];
    const alphaStack = [];
    const scheduled = [];
    const events = {};
    let ms = 0;
    let rolls = 0;
    const math = Object.create(Math);
    math.random = () => random(rolls++);
    const ctx = new Proxy({
      globalAlpha: 1,
      save() { alphaStack.push(this.globalAlpha); },
      restore() { this.globalAlpha = alphaStack.pop(); },
      translate(x, y) { slides.push({ x, y, alpha: this.globalAlpha }); },
      drawImage(image, ...args) {
        calls.add(`${image.src}:${args.length}`);
        if (image.src.startsWith('art/pixies/fire-eat-')) actors.push(args[0] + STEP / 2);
        if (image.src.startsWith('art/intro/')) introY.push(args[1]);
        if (image.src.includes('-stop-') || image.src.includes('-fear-')) {
          sprites.push({ path: image.src, x: args[0] + STEP / 2, y: args[1] + STEP / 2, alpha: this.globalAlpha });
        }
        if (image.src.startsWith('art/effects/')) {
          effects.push({ path: image.src, x: args[0] + args[2] / 2, y: args[1] + args[3] / 2 + 4 });
        }
      },
      createLinearGradient: () => ({ addColorStop() {} }),
    }, { get(target, key) { return key in target ? target[key] : () => {}; } });
    const wx = {
      createCanvas: () => ({ getContext: () => ctx }),
      createImage: () => ({
        width: 640, height: 1136,
        set src(path) { this.path = path; this.onload(); },
        get src() { return this.path; },
      }),
      getWindowInfo: () => ({ windowWidth: 400, windowHeight: 700, pixelRatio: 1 }),
      getStorageSync: () => undefined,
      setStorageSync() {},
    };
    for (const type of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Show', 'Hide']) {
      wx[`on${type}`] = (fn) => { events[type] = fn; };
    }
    runInNewContext(bundle, { wx, Math: math, performance: { now: () => ms }, requestAnimationFrame: (fn) => scheduled.push(fn) });
    const render = (time) => {
      ms = time;
      calls.clear();
      actors.length = 0;
      sprites.length = effects.length = slides.length = introY.length = 0;
      assert.equal(scheduled.length, 1);
      scheduled.shift()();
      return [...calls];
    };
    const touch = (type, x, y) => events[`Touch${type}`]({ changedTouches: [{ x, y, identifier: 0 }] });
    const tap = (x, y) => { touch('Start', x, y); touch('End', x, y); };
    const press = ({ x, y, w, h }) => tap(x + w / 2, y + h / 2);
    return { render, tap, press, touch, actors, sprites, effects, slides, introY, events };
  }

  const natural = scenario();
  assert.ok(natural.render(0).includes(`${introFrame(0)}:4`));
  natural.press(START_GAME); // Input cannot skip the opening.
  assert.ok(natural.render(300).includes(`${introFrame(3)}:4`));
  assert.ok(natural.render(5200).includes(`${introFrame(52)}:4`));
  const revealStart = natural.render(5300);
  assert.ok(revealStart.includes(`${introFrame(52)}:4`) && !revealStart.includes(`${UI.wide}:4`));
  natural.press(START_GAME);
  const midReveal = natural.render(5570);
  assert.ok(midReveal.includes(`${UI.wide}:4`) && !midReveal.includes(`${UI.wall}:4`));
  assert.ok(natural.introY[0] < -1 && natural.introY[0] > -76);
  assert.ok(natural.slides.some(({ x, alpha }) => x > 0 && alpha > 0 && alpha < 1));
  assert.ok(natural.slides.some(({ x, alpha }) => x < 0 && alpha > 0 && alpha < 1));
  assert.equal(natural.slides.filter(({ y, alpha }) => y > 0 && alpha > 0 && alpha < 1).length, 2);
  natural.events.Hide();
  natural.render(65_570); // The scene must not spend any reveal time out of view.
  natural.events.Show();
  natural.render(65_570);
  assert.ok(natural.slides.length > 0);
  natural.render(65_300 + MENU_REVEAL_MS);
  assert.ok(natural.introY[0] <= -76);
  assert.equal(natural.slides.length, 0);
  natural.press(START_GAME);
  assert.ok(natural.render(66_100).includes(`${UI.wall}:4`));

  const watched = scenario();
  watched.render(0);
  watched.tap(200, 669);
  watched.render(5300);
  watched.render(5300 + MENU_REVEAL_MS);
  watched.press(START_GAME);
  const lessonAt = 6100;
  const tutorial = watched.render(lessonAt);
  assert.ok(tutorial.includes(`${tutorialFrame(0)}:8`));
  assert.ok(tutorial.includes(`${TUTORIAL_NO_MATCH}:4`));
  assert.ok(!tutorial.some((path) => path.startsWith('art/land/')));
  assert.ok(watched.render(lessonAt + 2399).includes(`${tutorialFrame(23)}:8`));
  assert.ok(watched.render(lessonAt + 2400).includes(`${tutorialFrame(24)}:8`));
  assert.ok(watched.render(lessonAt + 3399).includes(`${tutorialFrame(24)}:8`));
  assert.ok(watched.render(lessonAt + 3400).includes(`${tutorialFrame(0)}:8`));
  assert.ok(watched.render(lessonAt + 38_000).includes(`${tutorialFrame(6)}:8`));
  watched.tap(359, 42);
  watched.press(START_GAME);
  assert.ok(watched.render(44_300).includes(`${tutorialFrame(0)}:8`));
  watched.press(ACTION);
  const board = watched.render(44_320);
  assert.ok(board.includes(`${UI.wall}:4`));
  assert.ok(board.includes(`${landFrame(0)}:4`));
  assert.ok(board.includes(`${UI.fontLatin}:8`) && !board.includes(`${UI.fontHan}:8`));
  assert.ok(!board.some((path) => path.startsWith('art/tutorial/')));
  assert.ok(!board.includes(`${TUTORIAL_NO_MATCH}:4`));
  assert.ok(board.some((path) => path.startsWith('art/pixies/fire-stop-2-')));
  const a = center(0);
  const b = center(1);
  const firstPixieFrame = () => watched.sprites.find(({ x, y }) => x === a.x && y === a.y)?.path;
  const idleFrame = spriteFrame('fire', 'stop', 2, 2);
  watched.render(44_400);
  assert.equal(firstPixieFrame(), idleFrame);
  watched.render(44_599);
  assert.equal(firstPixieFrame(), idleFrame);
  watched.render(44_600); // One complete 200 ms frame at 5 fps.
  assert.equal(firstPixieFrame(), spriteFrame('fire', 'stop', 2, 3));
  watched.touch('Start', a.x, a.y);
  watched.touch('Move', b.x, b.y);
  const commitAt = 44_623;
  assert.ok(watched.render(commitAt).some((path) => path.startsWith('art/pixies/water-fear-1-')));
  watched.touch('End', b.x, b.y);
  const swallow = watched.render(commitAt + 17);
  assert.ok(swallow.some((path) => path.startsWith(spriteFrame('fire', 'eat', 2, 0).slice(0, -5))));
  const isBall = (path) => path.startsWith('art/pixies/water-ball-');
  assert.ok(!swallow.some(isBall));
  const frightened = ({ path }) => path.includes('-fear-');
  assert.deepEqual(watched.sprites.filter(frightened).map(({ x, y }) => ({ x, y })), [b]);
  assert.deepEqual(watched.effects, []);
  const shortHalfway = a.x + STEP / 2;
  assert.ok(watched.render(commitAt + EAT_STEP_MS / 2).some((path) => path.startsWith('art/pixies/fire-eat-')));
  assert.ok(Math.abs(watched.actors[0] - shortHalfway) < 0.001);
  const refillAt = commitAt + EAT_STEP_MS;
  assert.ok(watched.render(refillAt).includes(`${hitFrame(1)}:8`));
  assert.ok(!watched.sprites.some(frightened), 'the target changes from frightened to ball when reached');
  assert.ok(!watched.sprites.some(({ x, y }) => x === a.x && y === a.y));
  for (let frame = 0; frame < 3; frame++) {
    assert.ok(watched.render(refillAt + frame * 50).some(isBall));
    assert.deepEqual(watched.effects.map(({ path }) => path), [effectFrame('star', frame)]);
  }
  watched.render(refillAt + REFILL_MS / 2);
  assert.ok(watched.sprites.some(({ x, y, alpha }) => x === a.x && y < a.y && y > a.y - 28 && alpha === 0.5));
  assert.ok(watched.sprites.some(({ x, y, alpha }) => x === b.x && y === b.y && alpha === 1));
  assert.ok(!watched.render(refillAt + EAT_STEP_MS).some(isBall));
  assert.deepEqual(watched.effects, []);
  const levelThree = watched.render(refillAt + REFILL_MS);
  assert.deepEqual(watched.effects, []);
  assert.ok(watched.sprites.some(({ x, y, alpha }) => x === a.x && y === a.y && alpha === 1));
  assert.ok(levelThree.some((path) => path.startsWith('art/pixies/fire-stop-2-')));
  assert.ok(!levelThree.some((path) => path.startsWith('art/pixies/fire-stop-3-')));

  const full = scenario((roll) => roll === 0 ? 0.01 : roll === 1 ? 0.9 : roll % 2 ? 0.1 : 0.34);
  full.render(0);
  full.render(5300);
  full.render(5300 + MENU_REVEAL_MS);
  full.press(START_GAME);
  full.press(ACTION);
  const fullAt = 6100;
  full.render(fullAt);
  full.touch('Start', a.x, a.y);
  const snakeCell = (i) => center(Math.floor(i / SIDE) % 2 === 0 ? i : i + SIDE - 1 - 2 * (i % SIDE));
  for (let i = 1; i < COUNT; i++) {
    const cell = snakeCell(i);
    full.touch(i === COUNT - 1 ? 'End' : 'Move', cell.x, cell.y);
  }
  assert.ok(!full.render(fullAt + EAT_STEP_MS / 2).some((path) => path.startsWith('art/hit/')));
  assert.ok(Math.abs(full.actors[0] - shortHalfway) < 0.001, 'short and long chains use the same pace');
  assert.equal(full.sprites.filter(frightened).length, MAX_HITS);
  for (let n = 1; n <= MAX_HITS; n++) {
    const calls = full.render(fullAt + EAT_STEP_MS * n);
    const hits = calls.filter((path) => path.startsWith('art/hit/'));
    assert.deepEqual(hits, [`${hitFrame(n)}:8`]);
    const cell = snakeCell(n);
    assert.ok(full.effects.every(({ x, y }) => Math.abs(x - cell.x) < 0.001 && Math.abs(y - cell.y) < 0.001));
    assert.deepEqual(full.effects.map(({ path }) => path), [effectFrame('star', 0)]);
    assert.equal(calls.filter(isBall).length, 1, 'only the target currently being eaten has turned into a ball');
    assert.equal(full.sprites.filter(frightened).length, MAX_HITS - n, 'all remaining targets stay frightened');
  }
  const finalHitAt = fullAt + EAT_STEP_MS * MAX_HITS;
  const endpoint = snakeCell(MAX_HITS);
  const endForm = (form) => full.sprites.some(({ path, x, y }) =>
    x === endpoint.x && y === endpoint.y && path.startsWith(`art/pixies/fire-stop-${form}-`));
  for (let frame = 0; frame < 3; frame++) {
    assert.ok(full.render(finalHitAt + frame * 50).some(isBall));
    assert.deepEqual(full.effects.map(({ path }) => path), [effectFrame('star', frame)]);
    assert.ok(endForm(2) && !endForm(4), 'arrival still uses the original form');
  }
  const smokeAt = finalHitAt + EAT_STEP_MS;
  for (let frame = 0; frame < 5; frame++) {
    const calls = full.render(smokeAt + frame * 90);
    assert.ok(!calls.some(isBall));
    assert.deepEqual(full.effects.map(({ path }) => path), [effectFrame('smoke', frame)]);
    const [smoke] = full.effects;
    assert.ok(Math.abs(smoke.x - endpoint.x) < 0.001 && Math.abs(smoke.y + 15 - endpoint.y) < 0.001);
    assert.equal(endForm(2), frame < 2);
    assert.equal(endForm(4), frame >= 2, 'the new form appears under the third smoke frame');
  }
  full.render(smokeAt + EVOLVE_MS);
  assert.deepEqual(full.effects, []);
  assert.ok(endForm(4));
  full.tap(RESTART.x + 10, RESTART.y + 10); // Restart is only active at home.
  assert.ok(!full.render(12_000).some((path) => path.startsWith('art/intro/')));
  full.tap(359, 42);
  full.tap(RESTART.x + 10, RESTART.y + 10);
  assert.ok(full.render(12_010).includes(`${introFrame(0)}:4`));
  assert.ok(full.render(12_310).includes(`${introFrame(3)}:4`));
});
