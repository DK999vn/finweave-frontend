import { randomInt, randomUUID } from 'node:crypto';

export interface Clock {
  nowMs(): number;
  nowDate(): Date;
}

export interface IdGen {
  nextId(prefix?: string): string;
}

export interface Random {
  nextFloat(): number;
  nextInt(minInclusive: number, maxExclusive: number): number;
}

export const systemClock: Clock = {
  nowMs: () => Date.now(),
  nowDate: () => new Date(),
};

export const cryptoIdGen: IdGen = {
  nextId: (prefix?: string) => (prefix ? `${prefix}_${randomUUID()}` : randomUUID()),
};

export const cryptoRandom: Random = {
  nextFloat: () => randomInt(0, 1_000_000_000) / 1_000_000_000,
  nextInt: (minInclusive: number, maxExclusive: number) => randomInt(minInclusive, maxExclusive),
};

export function fixedClock(startMs: number): Clock & { advance(ms: number): void; set(ms: number): void } {
  let current = startMs;
  return {
    nowMs: () => current,
    nowDate: () => new Date(current),
    advance: (ms: number) => {
      current += ms;
    },
    set: (ms: number) => {
      current = ms;
    },
  };
}

export function sequenceIdGen(prefix = 'id'): IdGen {
  let counter = 0;
  return {
    nextId: (overridePrefix?: string) => {
      counter += 1;
      const tag = overridePrefix ?? prefix;
      return `${tag}_${String(counter).padStart(6, '0')}`;
    },
  };
}

/** Deterministic Mulberry32 PRNG for reproducible tests and Monte Carlo runs. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  const nextUint32 = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
  return {
    nextFloat: () => nextUint32() / 4294967296,
    nextInt: (minInclusive: number, maxExclusive: number) => {
      if (maxExclusive <= minInclusive) {
        throw Error('RANDOM_RANGE_INVALID');
      }
      const span = maxExclusive - minInclusive;
      return minInclusive + Math.floor((nextUint32() / 4294967296) * span);
    },
  };
}
