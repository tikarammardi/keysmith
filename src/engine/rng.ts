import type { Rng } from './types';

/**
 * LCG matching the original (5518 @72462):
 * t = (imul(t, 1664525) + 0x3c6ef35f) >>> 0; next = t / 2^32
 */
export function createRng(seed: number): Rng {
  let t = seed >>> 0;
  return {
    next() {
      t = (Math.imul(t, 1664525) + 0x3c6ef35f) >>> 0;
      return t / 0x100000000;
    },
    get state() {
      return t;
    },
  };
}

export function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng.next() * arr.length) % arr.length];
}

export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng.next() * (max - min + 1));
}

export function shuffle<T>(rng: Rng, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// commit-10: feat(engine): deterministic PRNG (xorshift128+) fo

// commit-10: feat(engine): deterministic PRNG (xorshift128+) fo

// commit-10: feat(engine): deterministic PRNG (xorshift128+) fo

// commit-10: feat(engine): deterministic PRNG (xorshift128+) fo

// c9: feat(engine): deterministic PRNG (xorshift128+) fo
