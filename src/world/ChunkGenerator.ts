// CHANGELOG
// v0.1 — Initial: Per-chunk tile data generation + canvas texture rendering

import { CHUNK_TILES, CHUNK_PX, TILE_SIZE, WORLD_SEED, DETAIL_FREQ } from '../config/GameConfig';
import { BIOME_VISUALS } from '../config/BiomeConfig';
import { BiomeType, classifyBiome } from './Biome';
import { SeededNoise } from './SeededNoise';
import { tileHash, clamp, chunkToWorld } from '../utils/CoordUtils';

// ── ChunkData ─────────────────────────────────────────────────────────────────
export interface ChunkData {
  /** Flat array of BiomeType, length = CHUNK_TILES². Row-major (ty * CHUNK_TILES + tx). */
  tiles: Uint8Array;
  /** The biome with the most tiles in this chunk (used for NPC spawning heuristic). */
  dominantBiome: BiomeType;
}

// ── ChunkGenerator ────────────────────────────────────────────────────────────
export class ChunkGenerator {
  private elevNoise:  SeededNoise;
  private moistNoise: SeededNoise;
  private tempNoise:  SeededNoise;
  private detailNoise: SeededNoise;

  constructor(seed = WORLD_SEED) {
    // Each layer gets a unique salt so they are uncorrelated despite sharing the seed.
    this.elevNoise   = new SeededNoise(seed, 0);
    this.moistNoise  = new SeededNoise(seed, 1);
    this.tempNoise   = new SeededNoise(seed, 2);
    this.detailNoise = new SeededNoise(seed, 3);
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /** Generate tile data for chunk at (cx, cy). Pure function — no side effects. */
  generate(cx: number, cy: number): ChunkData {
    const tiles = new Uint8Array(CHUNK_TILES * CHUNK_TILES);
    const origin = chunkToWorld(cx, cy);
    const biomeCounts = new Uint32Array(10);

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const worldX = origin.x + tx * TILE_SIZE + TILE_SIZE / 2;
        const worldY = origin.y + ty * TILE_SIZE + TILE_SIZE / 2;
        const biome = classifyBiome(worldX, worldY, this.elevNoise, this.moistNoise, this.tempNoise);
        tiles[ty * CHUNK_TILES + tx] = biome;
        biomeCounts[biome]++;
      }
    }

    // Find the dominant biome in this chunk.
    let dominantBiome: BiomeType = BiomeType.GRASSLAND;
    let maxCount = 0;
    for (let b = 0; b < biomeCounts.length; b++) {
      if (biomeCounts[b] > maxCount) { maxCount = biomeCounts[b]; dominantBiome = b as BiomeType; }
    }

    return { tiles, dominantBiome };
  }

  /**
   * Get the biome at an arbitrary world-pixel position.
   * Used by the debug overlay and NPC spawner.
   */
  getBiomeAt(worldX: number, worldY: number): BiomeType {
    return classifyBiome(worldX, worldY, this.elevNoise, this.moistNoise, this.tempNoise);
  }

  /**
   * Render chunk tile data to a Phaser CanvasTexture.
   * The caller owns the texture and is responsible for removing it when unloading.
   */
  renderToTexture(
    scene: Phaser.Scene,
    textureKey: string,
    cx: number,
    cy: number,
    tiles: Uint8Array,
  ): Phaser.Textures.CanvasTexture {
    const canvas = scene.textures.createCanvas(textureKey, CHUNK_PX, CHUNK_PX) as Phaser.Textures.CanvasTexture;
    const ctx = canvas.getContext() as CanvasRenderingContext2D;

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const biome  = tiles[ty * CHUNK_TILES + tx] as BiomeType;
        const visual = BIOME_VISUALS[biome];

        // Deterministic per-tile brightness variation using integer hash.
        const hash   = tileHash(cx, cy, tx, ty);
        const delta  = Math.floor(hash * visual.variation * 2) - visual.variation;

        ctx.fillStyle = this._colorToCSS(visual.base, delta);
        ctx.fillRect(tx * TILE_SIZE, ty * TILE_SIZE, TILE_SIZE, TILE_SIZE);

        // ── Detail layer: rare lighter/darker spots ──────────────────────────
        const detail = this.detailNoise.raw(
          (cx * CHUNK_TILES + tx) * DETAIL_FREQ,
          (cy * CHUNK_TILES + ty) * DETAIL_FREQ,
        );
        if (detail > 0.72) {
          // Bright highlight spot
          ctx.fillStyle = this._colorToCSS(visual.base, visual.variation + 8);
          ctx.fillRect(
            tx * TILE_SIZE + 6, ty * TILE_SIZE + 6,
            TILE_SIZE - 12, TILE_SIZE - 12,
          );
        } else if (detail < -0.72) {
          // Shadow pocket
          ctx.fillStyle = this._colorToCSS(visual.base, -(visual.variation + 8));
          ctx.fillRect(
            tx * TILE_SIZE + 8, ty * TILE_SIZE + 8,
            TILE_SIZE - 16, TILE_SIZE - 16,
          );
        }
      }
    }

    canvas.refresh();
    return canvas;
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  /** Convert a packed hex colour (0xRRGGBB) to a CSS rgb() string, with brightness delta. */
  private _colorToCSS(hex: number, delta: number): string {
    const r = clamp(((hex >> 16) & 0xff) + delta, 0, 255);
    const g = clamp(((hex >>  8) & 0xff) + delta, 0, 255);
    const b = clamp(( hex        & 0xff) + delta, 0, 255);
    return `rgb(${r},${g},${b})`;
  }
}
