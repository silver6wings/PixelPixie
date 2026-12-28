import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { EAT_STEP_MS, EVOLVE_MS, REFILL_MS } from '../src/eat.js';
import { ACTION, HOME, MAX_LEVEL_COLOR, OVERLAY_HOME, OVERLAY_MAIN, RESTART, SOUND, START_GAME, TIER_COLORS, center } from '../src/view.js';

const dist = new URL('../dist/wechat/', import.meta.url);
const read = (file) => readFile(new URL(file, dist), 'utf8');

test('WeChat package has native game config, local assets and plenty of main-package headroom', async () => {
  const project = JSON.parse(await read('project.config.json'));
  const game = JSON.parse(await read('game.json'));
  assert.equal(project.compileType, 'game');
  assert.match(project.appid, /^(touristappid|wx[0-9a-f]{16})$/i);
  assert.equal(game.deviceOrientation, 'portrait');
  let bytes = 0;
  for (const file of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (file.isFile()) bytes += (await stat(`${file.path}/${file.name}`)).size;
  }
  assert.ok(bytes > 10_000 && bytes < 4_000_000, `${bytes} bytes`);
  for (const name of ['eat', 'level']) {
    const data = await readFile(new URL(`audio/${name}.wav`, dist));
    assert.equal(data.toString('ascii', 0, 4), 'RIFF');
    assert.equal(data.toString('ascii', 8, 12), 'WAVE');
    assert.equal(data.readUInt32LE(40), data.length - 44);
  }
});

test('bundled game gates the timer on acknowledgment, scores a match and returns home on wx', async () => {
  const callbacks = {};
  const key = 'pixelpixie.save.v1';
  const save = new Map([[key, { best: 0, trained: true, sound: true }]]);
  const frames = [];
  const drawn = new Set();
  const pixels = new Set();
  const labels = new Map();
  const badgeText = [];
  const badgeColors = new Set();
  let badges = 0;
  let badgeBorders = 0;
  let badgePath = false;
  let hints = 0;
  const sounds = [];
  let time = 0;
  let scoreText;
  let calls = 0;
  let randomCalls = 0;
  const math = Object.create(Math);
  math.random = () => {
    const roll = randomCalls++;
    return roll === 0 ? 0.01 : roll === 1 ? 0.9 : roll % 2 ? 0.1 : 0.34;
  };
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    fillText(text, x, y) {
      drawn.add(text);
      labels.set(text, { x, y });
      if (this.font === '700 12px sans-serif') badgeText.push({ text, color: this.fillStyle });
      if (this.font === '700 25px sans-serif' && x === 32) scoreText = text;
    },
    beginPath() { badgePath = false; },
    fill() {
      if (TIER_COLORS.includes(this.fillStyle) || this.fillStyle === MAX_LEVEL_COLOR) {
        badgePath = true;
        badges++;
        badgeColors.add(this.fillStyle);
      }
    },
    stroke() { if (badgePath) badgeBorders++; },
    fillRect(x, y, w, h) {
      if (w === 2 && h === 2) pixels.add(`${x},${y}`);
      if (w === 4 && h === 4 && this.fillStyle === '#ffefaa') hints++;
    },
  }, {
    get(target, key) { return key in target ? target[key] : () => {}; },
  });
  const canvas = { getContext: (kind) => kind === '2d' ? ctx : null };
  const wx = {
    createCanvas: () => { calls++; return canvas; },
    getWindowInfo: () => ({ windowWidth: 400, windowHeight: 700, pixelRatio: 2 }),
    getMenuButtonBoundingClientRect: () => ({ width: 0 }),
    getStorageSync: (key) => save.get(key),
    setStorageSync: (key, value) => save.set(key, JSON.parse(JSON.stringify(value))),
    createInnerAudioContext: () => ({
      src: '', stop() {}, onError() {}, play() { sounds.push(this.src); },
    }),
  };
  for (const name of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Hide', 'Show', 'WindowResize']) {
    wx[`on${name}`] = (fn) => { callbacks[name] = fn; };
  }
  runInNewContext(await read('game.js'), {
    wx, Math: math, performance: { now: () => time }, requestAnimationFrame: (fn) => frames.push(fn),
  });
  const render = () => {
    drawn.clear();
    labels.clear();
    pixels.clear();
    badgeText.length = 0;
    badgeColors.clear();
    badges = hints = badgeBorders = 0;
    assert.equal(frames.length, 1, 'render loop should not be duplicated');
    frames.shift()();
    assert.ok([...drawn].every((label) => /^[ -~]*$/.test(label)), 'English UI must use Mouse-compatible ASCII');
    assert.ok(pixels.has('358,32'), 'house icon appears above every screen');
  };
  const touch = (type, x, y, identifier = 0) => {
    callbacks[`Touch${type}`]({ changedTouches: [{ clientX: x, clientY: y, identifier }] });
  };
  const tap = (x, y) => { touch('Start', x, y); touch('End', x, y); };
  const press = ({ x, y, w, h }) => tap(x + w / 2, y + h / 2);
  const a = center(0);
  const b = center(1);
  const c = center(2);
  const d = center(3);
  const chain = () => {
    touch('Start', a.x, a.y);
    touch('Move', b.x, b.y, 1); // Secondary finger must not alter the path.
    touch('End', b.x, b.y, 1);
    touch('Move', c.x, c.y);
    touch('End', d.x, d.y);
  };

  render();
  assert.equal(calls, 1);
  assert.equal(canvas.width, 800);
  assert.ok(drawn.has('START GAME') && drawn.has('RESTART') && !drawn.has('PIXELPIXIE'));
  assert.ok(!drawn.has('Clears your best score'));
  assert.ok(START_GAME.y + START_GAME.h < RESTART.y);
  assert.equal(START_GAME.w, RESTART.w);
  assert.equal(START_GAME.h, RESTART.h);
  assert.ok(pixels.has('317,34') && !pixels.has('313,38'));
  press(START_GAME);
  time += 60_000; // Even a previously trained player can watch indefinitely.
  chain();
  render();
  assert.ok(drawn.has('Acknowledged') && !drawn.has('TIME LEFT'));
  assert.deepEqual(labels.get('HOW TO PLAY'), { x: 29, y: 42 });
  assert.ok(!drawn.has('MONSTER KEEPER'));
  assert.ok(drawn.has('Eat lower tiers of a different element.'));
  assert.ok(drawn.has('2-3') && drawn.has('4-7') && drawn.has('9 MAX'));
  assert.deepEqual([...badgeColors], [...TIER_COLORS, MAX_LEVEL_COLOR]);
  assert.deepEqual(
    badgeText.filter(({ color }) => color === '#2c3327').map(({ text }) => text),
    ['2-3', '8', '9 MAX'],
  );
  assert.equal(badgeBorders, 0);
  assert.ok(![...drawn].some((text) => text.startsWith('The 30-second timer')));
  assert.equal(randomCalls, 0);
  assert.deepEqual(sounds, []);
  press(HOME);
  render();
  assert.ok(drawn.has('START GAME'));
  press(START_GAME);
  press(SOUND);
  assert.deepEqual(save.get(key), { best: 0, sound: false });
  render();
  assert.ok(!pixels.has('317,34') && pixels.has('313,38'));
  press(ACTION);
  render();
  assert.ok(drawn.has('30s'));
  assert.ok(!drawn.has('Eat lower tiers of a different element.'));
  assert.ok(hints > 0);
  assert.equal(badges, 36);
  assert.equal(badgeText.length, 36);
  assert.ok(badgeText.every(({ text, color }) => color === (text === '2' ? '#2c3327' : '#f2f6ec')));
  assert.deepEqual([...badgeColors].sort(), TIER_COLORS.slice(0, 2).sort());
  tap(a.x, a.y); // An unsuccessful drag must not use up the first-move hint.
  render();
  assert.ok(hints > 0);

  time += 4000;
  chain();
  render();
  assert.ok(drawn.has('29s'));
  assert.equal(scoreText, '0', 'releasing a chain does not score before the first hit');
  assert.equal(hints, 0);
  assert.deepEqual(sounds, []);
  time += EAT_STEP_MS;
  render();
  assert.equal(scoreText, '1');
  assert.ok(drawn.has('HIT 1'));
  press(SOUND);
  assert.equal(save.get(key).sound, true);

  callbacks.Hide();
  time += 45_000;
  callbacks.Show();
  render();
  assert.ok(drawn.has('PAUSED'));
  assert.ok(drawn.has('29s'));
  assert.equal(scoreText, '1', 'background pause does not consume any hits');
  press(OVERLAY_MAIN);
  time += EAT_STEP_MS;
  render();
  assert.equal(scoreText, '3');
  assert.ok(drawn.has('HIT 2'));
  time += EAT_STEP_MS;
  render();
  assert.equal(scoreText, '6');
  assert.ok(drawn.has('29s') && drawn.has('HIT 3') && !drawn.has('Level 5 / +6 pts'));
  assert.ok(!badgeText.some(({ text }) => text === '5') && !badgeColors.has(TIER_COLORS[2]));
  assert.equal(hints, 0);
  assert.equal(badges, 33);
  touch('Start', d.x, d.y);
  touch('End', c.x, c.y);
  time += REFILL_MS;
  render();
  assert.equal(scoreText, '6', 'a gesture cannot interrupt the refill');
  assert.ok(drawn.has('29s'));
  assert.equal(badges, 36);
  assert.ok(!badgeText.some(({ text }) => text === '5'), 'the old form remains under the opening smoke');
  touch('Start', d.x, d.y);
  touch('End', c.x, c.y);
  time += EAT_STEP_MS + EVOLVE_MS * 2 / 5 - REFILL_MS;
  render();
  assert.equal(scoreText, '6', 'a gesture cannot interrupt the transformation after refill');
  assert.ok(drawn.has('Level 5 / +6 pts') && !drawn.has('HIT 3'));
  assert.ok(badgeText.some(({ text }) => text === '5') && badgeColors.has(TIER_COLORS[2]));
  assert.deepEqual(sounds, ['audio/level.wav']);
  time += 30_000;
  render();
  assert.ok(drawn.has('NEW RECORD'));
  assert.ok(drawn.has('6 pts') && drawn.has('Longest: 3 / Best: 6'));
  assert.equal(save.get(key).best, 6);
  assert.equal(OVERLAY_HOME.h, OVERLAY_MAIN.h);
  assert.equal(OVERLAY_HOME.w, OVERLAY_MAIN.w);
  press(OVERLAY_MAIN);
  time += 35_000;
  render();
  assert.ok(drawn.has('Acknowledged') && !drawn.has('TIME LEFT'));
  press(ACTION);
  render();
  assert.ok(drawn.has('30s'));
  assert.ok(drawn.has('0'));
  assert.ok(hints > 0, 'each new round gets one opening hint');
  press(HOME);
  render();
  assert.ok(drawn.has('START GAME') && !drawn.has('TIME LEFT'));
  press(SOUND);
  press(RESTART);
  assert.deepEqual(save.get(key), { best: 0, sound: false });
});
