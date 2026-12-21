export function hashSeed(...parts: Array<string | number>): number {
  let hash = 0x811c9dc5;
  for (const part of parts) {
    const str = String(part);
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    hash ^= 0x7c;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function deriveSeed(rngSeed: number, week: number, scope: string): number {
  return hashSeed(rngSeed, week, scope);
}

/**
 * Deterministic Mulberry32 PRNG.
 * Pure given the seed; matches the starter pack algorithm.
 */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function rollLuckFactor(
  rng: () => number,
  luckRange: readonly [number, number] = [0.8, 1.25],
): number {
  const [min, max] = luckRange;
  return min + rng() * (max - min);
}
