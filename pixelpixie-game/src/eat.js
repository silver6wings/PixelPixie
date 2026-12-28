export const EAT_STEP_MS = 150;
export const HIT_SHOW_MS = 260;
export const REFILL_MS = 240;
export const EVOLVE_MS = 450;
const EVOLVE_SWAP_MS = EVOLVE_MS * 2 / 5; // Swap on the third smoke frame.

export function eatTravelMs(effect) {
  return (effect.path.length - 1) * EAT_STEP_MS;
}

export function eatHits(effect) {
  return effect ? Math.floor(Math.min(effect.elapsed, eatTravelMs(effect)) / EAT_STEP_MS) : 0;
}

export function eatInProgress(effect) {
  return !!effect && effect.elapsed < eatTravelMs(effect);
}

export function eatFinishMs(effect) {
  return EAT_STEP_MS + (effect.evolved ? EVOLVE_MS : 0);
}

export function eatRevealMs(effect) {
  return eatTravelMs(effect) + EAT_STEP_MS + (effect.evolved ? EVOLVE_SWAP_MS : 0);
}

export function eatRefillAtMs(effect) {
  return eatTravelMs(effect) + (effect.reshuffled ? eatFinishMs(effect) : 0);
}

export function eatBusyMs(effect) {
  return Math.max(eatTravelMs(effect) + eatFinishMs(effect), eatRefillAtMs(effect) + REFILL_MS);
}

export function eatBusy(effect) {
  return !!effect && effect.elapsed < eatBusyMs(effect);
}
