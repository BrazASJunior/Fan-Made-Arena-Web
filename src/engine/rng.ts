// Seeded Mulberry32 PRNG for deterministic lockstep multiplayer & reproducible tests

export interface SeededRng {
  state: number;
  next: () => number;
  rangeInt: (minInclusive: number, maxInclusive: number) => number;
  rangeFloat: (minInclusive: number, maxInclusive: number) => number;
}

export function createRng(seed: number): SeededRng {
  let state = (seed >>> 0) || 0x6d2b79f5;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const rangeInt = (minInclusive: number, maxInclusive: number): number => {
    if (maxInclusive <= minInclusive) return minInclusive;
    return Math.floor(next() * (maxInclusive - minInclusive + 1)) + minInclusive;
  };

  const rangeFloat = (minInclusive: number, maxInclusive: number): number => {
    return next() * (maxInclusive - minInclusive) + minInclusive;
  };

  return {
    get state() {
      return state;
    },
    next,
    rangeInt,
    rangeFloat,
  };
}
