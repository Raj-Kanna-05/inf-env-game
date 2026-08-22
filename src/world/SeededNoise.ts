// CHANGELOG
// v0.1 — Initial: Seeded multi-octave simplex noise wrapper

import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';

// ── Seeded PRNG (Mulberry32) ───────────────────────────────────────────────────
/**
 * Creates a fast, seeded pseudo-random number generator.
 * Returns values uniformly in [0, 1).
 */
function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return function (): number {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── SeededNoise class ─────────────────────────────────────────────────────────
export class SeededNoise {
  private fn: NoiseFunction2D;

  /**
   * @param seed Integer seed — different seeds produce entirely different worlds.
   * @param saltOffset Added to the seed so that multiple instances with the
   *   same master seed (e.g. elevation vs moisture) still diverge.
   */
  constructor(seed: number, saltOffset = 0) {
    const prng = mulberry32(seed + saltOffset * 1000003);
    this.fn = createNoise2D(prng);
  }

  /**
   * Multi-octave (fractal) noise at (x, y).
   *
   * @param x         World-space x (in tile units or world-px — keep consistent).
   * @param y         World-space y.
   * @param octaves   Layers of noise stacked together.
   * @param persistence Amplitude multiplier per octave (0.5 = each octave half as loud).
   * @param lacunarity  Frequency multiplier per octave (2.0 = doubles each time).
   * @returns Value in [-1, 1].
   */
  octave(
    x: number,
    y: number,
    octaves = 4,
    persistence = 0.5,
    lacunarity = 2.0,
  ): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;

    for (let i = 0; i < octaves; i++) {
      value    += this.fn(x * frequency, y * frequency) * amplitude;
      maxAmp   += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    return value / maxAmp; // normalise → [-1, 1]
  }

  /**
   * Raw (single-octave) simplex noise at (x, y).
   * Returns value in [-1, 1].
   */
  raw(x: number, y: number): number {
    return this.fn(x, y);
  }

  /**
   * Convenience: octave noise normalised to [0, 1].
   */
  unit(x: number, y: number, octaves = 4, persistence = 0.5, lacunarity = 2.0): number {
    return (this.octave(x, y, octaves, persistence, lacunarity) + 1) / 2;
  }
}
