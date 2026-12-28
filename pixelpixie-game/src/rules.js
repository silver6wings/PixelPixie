export const SIDE = 6;
export const ELEMENTS = ['fire', 'water', 'leaf'];
export const START_MS = 30_000;
export const MAX_ACTIVE_MS = 90_000;
export const MAX_LEVEL = 9;
export const TIER_STARTS = [1, 2, 4, 8];
export const COUNT = SIDE ** 2;
export const MAX_HITS = COUNT - 1;

export function comboPoints(hits) {
  return hits * (hits + 1) / 2;
}

// Original sprite sheets use form numbers 1 through 4, not the displayed level.
export function formForLevel(level) {
  for (let i = TIER_STARTS.length - 1; i > 0; i--) {
    if (level >= TIER_STARTS[i]) return i + 1;
  }
  return 1;
}

export function randomPixie(random) {
  return {
    element: ELEMENTS[Math.floor(random() * ELEMENTS.length)],
    level: random() < 0.5 ? 1 : 2,
  };
}

export function adjacent(a, b) {
  return Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 &&
    a < COUNT && b < COUNT &&
    Math.abs(a % SIDE - b % SIDE) + Math.abs(Math.floor(a / SIDE) - Math.floor(b / SIDE)) === 1;
}

export function canEat(start, target) {
  return !!start && !!target && start.element !== target.element &&
    formForLevel(target.level) < formForLevel(start.level);
}

export function legalTargets(board, path) {
  if (!path.length) return [];
  return board.flatMap((target, i) => adjacent(path[path.length - 1], i) && !path.includes(i) &&
    canEat(board[path[0]], target) ? [i] : []);
}

export function movable(board, index) {
  return legalTargets(board, [index]).length !== 0;
}

export function extendPath(board, path, next) {
  if (path.length > 1 && next === path[path.length - 2]) return path.slice(0, -1);
  return legalTargets(board, path).includes(next) ? [...path, next] : path;
}

export function ensureMove(board, random) {
  if (board.some((_, i) => movable(board, i))) return { board, reshuffled: false };
  const shuffled = [...board];
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = COUNT - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.some((_, i) => movable(shuffled, i))) return { board: shuffled, reshuffled: true };
  }
  // Keep the strongest pixie if repeated shuffles cannot produce a move.
  const start = shuffled.reduce((best, pixie, i) => pixie.level > shuffled[best].level ? i : best, 0);
  if (shuffled[start].level < 2) shuffled[start] = { ...shuffled[start], level: 2 };
  const neighbour = start % SIDE === SIDE - 1 ? start - 1 : start + 1;
  const food = shuffled.findIndex((pixie) => canEat(shuffled[start], pixie));
  if (food >= 0) {
    [shuffled[food], shuffled[neighbour]] = [shuffled[neighbour], shuffled[food]];
  } else {
    shuffled[neighbour] = {
      element: ELEMENTS[(ELEMENTS.indexOf(shuffled[start].element) + 1) % ELEMENTS.length],
      level: 1,
    };
  }
  return { board: shuffled, reshuffled: true };
}

export function newBoard(random) {
  return ensureMove(Array.from({ length: COUNT }, () => randomPixie(random)), random).board;
}

export function resolvePath(board, path, random) {
  if (path.length < 2 || !board[path[0]]) return null;
  const start = board[path[0]];
  const visited = new Set([path[0]]);
  const eaten = path.length - 1;
  let foodLevels = 0;
  for (let i = 1; i < path.length; i++) {
    const index = path[i];
    if (visited.has(index) || !adjacent(path[i - 1], index) || !canEat(start, board[index])) return null;
    foodLevels += board[index].level;
    visited.add(index);
  }
  const level = Math.min(MAX_LEVEL, start.level + foodLevels);
  const end = path[path.length - 1];
  const next = [...board];
  for (const index of path.slice(0, -1)) next[index] = randomPixie(random);
  next[end] = { ...start, level };
  const { board: playable, reshuffled } = ensureMove(next, random);
  return {
    board: playable, reshuffled, score: comboPoints(eaten), end, level, levelsGained: level - start.level,
    evolved: formForLevel(level) > formForLevel(start.level),
    maxed: level === MAX_LEVEL && start.level < MAX_LEVEL,
    eaten, bonusMs: Math.min(4, eaten) * 1_000,
  };
}

export function stepClock(clock, elapsedMs) {
  const dt = Math.max(0, elapsedMs);
  return {
    active: Math.min(MAX_ACTIVE_MS, clock.active + dt),
    remaining: Math.max(0, Math.min(clock.remaining - dt, MAX_ACTIVE_MS - clock.active - dt)),
  };
}

export function addTime(clock, bonusMs) {
  return { ...clock, remaining: Math.min(START_MS, clock.remaining + bonusMs, MAX_ACTIVE_MS - clock.active) };
}

// Traverse the grid boundaries in order so a fast swipe cannot skip a cell.
// Simultaneous X/Y crossings enter only the diagonal cell, never fake an L-turn.
export function cellsAlong(from, to, origin, step) {
  const x = (from.x - origin.x) / step;
  const y = (from.y - origin.y) / step;
  const dx = (to.x - from.x) / step;
  const dy = (to.y - from.y) / step;
  let col = Math.floor(x);
  let row = Math.floor(y);
  const endCol = Math.floor((to.x - origin.x) / step);
  const endRow = Math.floor((to.y - origin.y) / step);
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  let tx = sx ? (col + (sx > 0 ? 1 : 0) - x) / dx : Infinity;
  let ty = sy ? (row + (sy > 0 ? 1 : 0) - y) / dy : Infinity;
  const out = [];
  for (let i = 0; i < SIDE * 4; i++) {
    if (i > 0 && row >= 0 && row < SIDE && col >= 0 && col < SIDE) out.push(row * SIDE + col);
    if (col === endCol && row === endRow) break;
    const nextX = col === endCol ? Infinity : tx;
    const nextY = row === endRow ? Infinity : ty;
    if (nextX <= nextY + 1e-9) { col += sx; tx += 1 / Math.abs(dx); }
    if (nextY <= nextX + 1e-9) { row += sy; ty += 1 / Math.abs(dy); }
  }
  return out;
}
