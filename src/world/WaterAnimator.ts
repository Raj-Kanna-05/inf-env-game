// CHANGELOG
// v0.1 — Phase 2: Water tile shimmer animation.
//         Tracks loaded water chunk images and applies a gentle sine-wave
//         alpha/tint oscillation to make the ocean feel alive.
//         Subtle enough not to distract; noticeable enough to add life.

import Phaser from 'phaser';
import { BiomeType } from './Biome';

// ── Types ─────────────────────────────────────────────────────────────────────
interface WaterChunk {
  image:     Phaser.GameObjects.Image;
  dominantBiome: BiomeType;
  phase:     number;   // individual phase offset so chunks don't all pulse in sync
}

// ── WaterAnimator ─────────────────────────────────────────────────────────────
export class WaterAnimator {
  private readonly waterChunks = new Map<string, WaterChunk>();
  private elapsed = 0;

  // ── Chunk registration ─────────────────────────────────────────────────────

  /** Register a chunk image if it is a water-dominant chunk. */
  registerChunk(
    key:           string,
    image:         Phaser.GameObjects.Image,
    dominantBiome: BiomeType,
    phaseOffset:   number,
  ): void {
    if (dominantBiome === BiomeType.WATER || dominantBiome === BiomeType.DEEP_WATER) {
      this.waterChunks.set(key, { image, dominantBiome, phase: phaseOffset });
    }
  }

  /** Remove a chunk from animation tracking when it is unloaded. */
  unregisterChunk(key: string): void {
    this.waterChunks.delete(key);
  }

  // Throttle timer
  private timer = 0;

  // ── Per-frame update ───────────────────────────────────────────────────────

  /**
   * Call every frame from WorldScene.update().
   * @param deltaMs  Frame delta in milliseconds.
   */
  update(deltaMs: number): void {
    this.elapsed += deltaMs;
    this.timer += deltaMs;
    // Throttle update to ~10 fps for water shimmer (100ms)
    if (this.timer < 100) return;
    this.timer = 0;

    for (const [, wc] of this.waterChunks) {
      if (!wc.image.active) continue;

      // Gentle alpha shimmer: oscillates between 0.90 and 1.0
      const t = (this.elapsed * 0.001 + wc.phase) % (Math.PI * 2);
      const alpha = 0.93 + Math.sin(t * 0.7) * 0.07;
      wc.image.setAlpha(alpha);
    }
  }

  /** Number of water chunks currently being animated. */
  get count(): number { return this.waterChunks.size; }
}
