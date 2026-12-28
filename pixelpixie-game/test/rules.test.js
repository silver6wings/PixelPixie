import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COUNT, MAX_ACTIVE_MS, MAX_HITS, MAX_LEVEL, SIDE, START_MS, addTime, adjacent, canEat, cellsAlong, ensureMove, extendPath,
  formForLevel, legalTargets, movable, newBoard, resolvePath, stepClock,
} from '../src/rules.js';
import { ORIGIN, STEP, center, indexAt } from '../src/view.js';

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function exampleBoard() {
  const board = Array.from({ length: COUNT }, () => ({ element: 'water', level: 1 }));
  board[12] = { element: 'fire', level: 2 };
  return board;
}

test('rules use orthogonal adjacency and never wrap at the board edge', () => {
  assert.equal(SIDE, 6);
  assert.ok(adjacent(12, 13));
  assert.ok(adjacent(6, 12));
  for (const [a, b] of [[5, 6], [12, 19], [12, 12], [-1, 0], [35, 36], [2, 2.5]]) {
    assert.equal(adjacent(a, b), false);
  }
  assert.equal(indexAt(center(35)), 35);
  assert.equal(indexAt({ x: ORIGIN.x + STEP * SIDE + 0.0001, y: ORIGIN.y }), -1);
});

test('forms start at 1, 2, 4 and 8, and an actor can only eat a lower form of a different element', () => {
  const forms = [1, 2, 2, 3, 3, 3, 3, 4, 4];
  assert.equal(MAX_LEVEL, 9);
  for (const [i, start] of forms.entries()) {
    assert.equal(formForLevel(i + 1), start);
    for (const [j, target] of forms.entries()) {
      assert.equal(canEat({ element: 'fire', level: i + 1 }, { element: 'water', level: j + 1 }), start > target);
      assert.ok(!canEat({ element: 'fire', level: i + 1 }, { element: 'fire', level: j + 1 }));
    }
  }
});

test('path rejects same element, higher/equal forms and revisits; one step can be undone', () => {
  const b = exampleBoard();
  b[18].level = 2;
  b[13].element = 'fire';
  b[19].level = 3;
  assert.deepEqual(legalTargets(b, [12]), [6]);
  assert.deepEqual(extendPath(b, [12, 6], 12), [12]);
  assert.deepEqual(extendPath(b, [12, 6, 0], 6), [12, 6]);
  assert.equal(resolvePath(b, [12, 13], seeded(1)), null);
  assert.equal(resolvePath(b, [12, 18], seeded(1)), null);
  assert.equal(resolvePath(b, [12, 6, 12], seeded(1)), null);
  assert.equal(resolvePath(b, [12, 19], seeded(1)), null);
  assert.equal(resolvePath(b, [13, 12], seeded(1)), null);
});

test('a level-2 pixie grows to 3, then changes form at 4 whether the hits are together or separate', () => {
  const b = exampleBoard();
  const first = resolvePath(b, [12, 13], () => 0.99);
  assert.equal(first.level, 3);
  assert.equal(first.evolved, false);
  assert.equal(first.score, 1);
  const second = resolvePath(first.board, [13, 14], () => 0.99);
  assert.equal(second.level, 4);
  assert.equal(second.evolved, true);
  const both = resolvePath(b, [12, 13, 14], () => 0.99);
  assert.equal(both.level, 4);
  assert.equal(both.score, 3);
  // A move cannot unlock a same-tier target midway through a submitted path.
  const locked = exampleBoard();
  locked[12].level = 3;
  locked[14].level = 2;
  assert.equal(resolvePath(locked, [12, 13, 14], seeded(1)), null);
});

test('a three-hit chain scores 1 + 2 + 3 and grows using the original food levels', () => {
  const b = exampleBoard();
  const original = JSON.stringify(b);
  // Every refill is level 2 here: growth must still use the original level-1 targets.
  const result = resolvePath(b, [12, 13, 14, 15], () => 0.99);
  assert.equal(result.score, 6);
  assert.equal(result.eaten, 3);
  assert.equal(result.bonusMs, 3_000);
  assert.deepEqual(result.board[result.end], { element: 'fire', level: 5 });
  assert.equal(JSON.stringify(b), original);
});

test('higher food counts for its full level, while level 9 and bonuses stay capped', () => {
  const b = exampleBoard();
  b[12].level = 4;
  b[13].level = 2;
  const first = resolvePath(b, [12, 13], () => 0.99);
  assert.equal(first.level, 6);
  assert.equal(first.evolved, false);
  assert.equal(first.score, 1);
  const orange = resolvePath(first.board, [13, 14, 15], () => 0.99);
  assert.equal(orange.level, 8);
  assert.equal(orange.evolved, true);
  const nine = resolvePath(orange.board, [15, 16], () => 0.99);
  assert.equal(nine.level, MAX_LEVEL);
  assert.equal(nine.maxed, true);
  assert.equal(nine.evolved, false);
  const capped = resolvePath(nine.board, [16, 17], () => 0.99);
  assert.equal(capped.level, MAX_LEVEL);
  assert.equal(capped.maxed, false);
  assert.equal(capped.score, 1);

  const path = [12, 13, 14, 15, 16, 22, 21];
  const board = exampleBoard();
  board[12].level = 4;
  for (const index of path.slice(1)) board[index].level = 2;
  const result = resolvePath(board, path, seeded(9));
  assert.equal(result.level, MAX_LEVEL);
  assert.equal(result.score, 21);
  assert.equal(result.bonusMs, 4000);
});

test('a six-by-six route can legally eat all 35 other pixies', () => {
  const board = exampleBoard();
  board[12] = { element: 'water', level: 1 };
  board[0] = { element: 'fire', level: 2 };
  const path = Array.from({ length: COUNT }, (_, i) =>
    Math.floor(i / SIDE) % 2 === 0 ? i : i + SIDE - 1 - 2 * (i % SIDE));
  const result = resolvePath(board, path, seeded(6));
  assert.equal(result.eaten, MAX_HITS);
  assert.equal(result.score, 630);
  assert.equal(result.board.length, COUNT);
});

test('dead boards recover even when random choices cannot generate a legal pair', () => {
  const b = Array.from({ length: COUNT }, () => ({ element: 'water', level: 1 }));
  const result = ensureMove(b, () => 0);
  assert.ok(result.reshuffled);
  assert.ok(result.board.some((_, i) => movable(result.board, i)));
  assert.ok(b.every((p) => p.level === 1 && p.element === 'water'));
  const sameTier = b.map((_, i) => i % 2 ? { element: 'fire', level: 2 } : { element: 'water', level: 3 });
  assert.ok(!sameTier.some((_, i) => movable(sameTier, i)));
  const opened = ensureMove(sameTier, () => 0);
  assert.ok(opened.reshuffled && opened.board.some((_, i) => movable(opened.board, i)));
  for (let seed = 0; seed < 100; seed++) {
    const random = seeded(seed);
    let board = newBoard(random);
    for (let turn = 0; turn < 30; turn++) {
      const start = board.findIndex((_, i) => movable(board, i));
      assert.notEqual(start, -1);
      const path = [start];
      let next;
      while ((next = legalTargets(board, path)[0]) !== undefined) path.push(next);
      board = resolvePath(board, path, random).board;
      assert.equal(board.length, COUNT);
    }
  }
});

test('fast swipes cross each intervening cell; diagonal corners are not L-turns', () => {
  assert.deepEqual(cellsAlong(center(12), center(17), ORIGIN, STEP), [13, 14, 15, 16, 17]);
  assert.deepEqual(cellsAlong(center(17), center(12), ORIGIN, STEP), [16, 15, 14, 13, 12]);
  assert.deepEqual(cellsAlong(center(0), center(35), ORIGIN, STEP), [7, 14, 21, 28, 35]);
  assert.deepEqual(cellsAlong(center(12), center(12), ORIGIN, STEP), []);
  assert.deepEqual(cellsAlong({ x: ORIGIN.x - 100, y: center(12).y }, center(17), ORIGIN, STEP), [12, 13, 14, 15, 16, 17]);
});

test('time bonuses cannot exceed the remaining-time ceiling or extend the active match past 90 seconds', () => {
  const clock = stepClock({ active: 0, remaining: START_MS }, 1500);
  assert.deepEqual(clock, { active: 1500, remaining: 28500 });
  assert.equal(addTime(clock, 4000).remaining, START_MS);
  const nearEnd = { active: MAX_ACTIVE_MS - 1000, remaining: 1000 };
  assert.equal(addTime(nearEnd, 4000).remaining, 1000);
  assert.deepEqual(stepClock(nearEnd, 5000), { active: MAX_ACTIVE_MS, remaining: 0 });
});
