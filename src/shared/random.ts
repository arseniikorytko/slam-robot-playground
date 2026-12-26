/** Returns the next random number, from 0 up to (not including) 1. */
export type Random = () => number;

/**
 * Random numbers that repeat: the same seed always gives the same sequence,
 * so every run can be replayed exactly. (The algorithm is called mulberry32.)
 */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A random error: usually small, rarely large (a bell curve around zero). */
export function randomError(random: Random, typicalSize: number): number {
  const radius = Math.sqrt(-2 * Math.log(1 - random()));
  return typicalSize * radius * Math.cos(2 * Math.PI * random());
}
