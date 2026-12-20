// Deterministic Mulberry32 PRNG and seed hashing utilities

export function generateRunSeed() {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] >>> 0;
  }
  return ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
}

export function formatSeed(seed) {
  return "#" + (seed >>> 0).toString(16).toUpperCase().padStart(8, "0").slice(0, 6);
}

/**
 * Mulberry32: fast, high-quality 32-bit seeded PRNG returning floats in [0, 1).
 */
export function createMulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Derive an independent 32-bit sub-seed from a run seed and integer/string tags.
 */
export function deriveSeed(baseSeed, ...parts) {
  let h = (baseSeed ^ 0x9e3779b9) >>> 0;
  for (const part of parts) {
    if (typeof part === "number") {
      h = Math.imul(h ^ (part | 0), 0x85ebca6b) >>> 0;
    } else {
      const s = String(part);
      for (let i = 0; i < s.length; i++) {
        h = Math.imul(h ^ s.charCodeAt(i), 0x85ebca6b) >>> 0;
      }
    }
    h = ((h ^ (h >>> 13)) * 0xc2b2ae35) >>> 0;
  }
  return (h ^ (h >>> 16)) >>> 0;
}

export function shuffleWithRng(array, rng = Math.random) {
  const copy = array.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
