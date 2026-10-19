// CHANGELOG
// v0.1 — Initial: Per-chunk tile data generation + canvas texture rendering (flat color)
// v0.2 — Phase 2: Switched to TileRenderer for rich per-biome tile art.
//         Added biome edge blending pass.
//         Noise calls preserved internally (TerrainProvider added alongside).
// v0.3 — Phase 2 PERF: Decorations baked into chunk texture via DecorationGenerator.

import Phaser from 'phaser';
import { CHUNK_TILES, CHUNK_PX, TILE_SIZE, WORLD_SEED, DETAIL_FREQ } from '../config/GameConfig';
import { BIOME_VISUALS } from '../config/BiomeConfig';
import { BiomeType, classifyBiome } from './Biome';
import { SeededNoise } from './SeededNoise';
import { tileHash, clamp, chunkToWorld } from '../utils/CoordUtils';
import { drawTile } from './TileRenderer';
import { DecorationGenerator } from './DecorationGenerator';

// ── ChunkData ─────────────────────────────────────────────────────────────────
export interface ChunkData {
  /** Flat array of BiomeType, length = CHUNK_TILES². Row-major (ty * CHUNK_TILES + tx). */
  tiles: Uint8Array;
  /** The biome with the most tiles in this chunk (used for NPC spawning heuristic). */
  dominantBiome: BiomeType;
}

// ── ChunkGenerator ────────────────────────────────────────────────────────────
export class ChunkGenerator {
  private elevNoise: SeededNoise;
  private moistNoise: SeededNoise;
  private tempNoise: SeededNoise;
  private detailNoise: SeededNoise;
  private decoGen: DecorationGenerator;

  constructor(seed = WORLD_SEED) {
    // Each layer gets a unique salt so they are uncorrelated despite sharing the seed.
    this.elevNoise = new SeededNoise(seed, 0);
    this.moistNoise = new SeededNoise(seed, 1);
    this.tempNoise = new SeededNoise(seed, 2);
    this.detailNoise = new SeededNoise(seed, 3);
    this.decoGen = new DecorationGenerator(seed);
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
   * Phase 2: uses TileRenderer for rich biome art + edge blending pass.
   * The caller owns the texture and is responsible for removing it when unloading.
   */
  renderToTexture(
    scene: Phaser.Scene,
    textureKey: string,
    cx: number,
    cy: number,
    tiles: Uint8Array,
  ): Phaser.Textures.CanvasTexture {
    let canvas: Phaser.Textures.CanvasTexture;
    if (scene.textures.exists(textureKey)) {
      canvas = scene.textures.get(textureKey) as Phaser.Textures.CanvasTexture;
      canvas.clear();
    } else {
      canvas = scene.textures.createCanvas(textureKey, CHUNK_PX, CHUNK_PX) as Phaser.Textures.CanvasTexture;
    }
    const ctx = canvas.getContext() as CanvasRenderingContext2D;

    // ── Pass 1: Draw rich biome tiles ────────────────────────────────────────
    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const biome = tiles[ty * CHUNK_TILES + tx] as BiomeType;
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;

        // Draw detailed tile texture (replaces flat fillRect from v0.1)
        drawTile(ctx, biome, px, py, cx, cy, tx, ty);

        // ── Detail noise layer: rare lighter/darker spots ─────────────────
        const detail = this.detailNoise.raw(
          (cx * CHUNK_TILES + tx) * DETAIL_FREQ,
          (cy * CHUNK_TILES + ty) * DETAIL_FREQ,
        );
        const visual = BIOME_VISUALS[biome];
        if (detail > 0.78) {
          ctx.fillStyle = this._colorToCSS(visual.base, visual.variation + 10);
          ctx.fillRect(px + 8, py + 8, TILE_SIZE - 16, TILE_SIZE - 16);
        } else if (detail < -0.78) {
          ctx.fillStyle = this._colorToCSS(visual.base, -(visual.variation + 10));
          ctx.fillRect(px + 10, py + 10, TILE_SIZE - 20, TILE_SIZE - 20);
        }
      }
    }

    // ── Pass 2: Biome edge blending ──────────────────────────────────────────
    // At biome boundaries, draw a 4px semi-transparent strip of the neighbor color
    // to soften the hard pixel edge.
    const BLEND_W = 4;
    const BLEND_ALPHA = 0.38;

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const biome = tiles[ty * CHUNK_TILES + tx] as BiomeType;
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;

        // Right neighbor
        if (tx + 1 < CHUNK_TILES) {
          const rBiome = tiles[ty * CHUNK_TILES + (tx + 1)] as BiomeType;
          if (rBiome !== biome) {
            const rColor = BIOME_VISUALS[rBiome].base;
            ctx.fillStyle = this._colorToCSS(rColor, 0, BLEND_ALPHA);
            ctx.fillRect(px + TILE_SIZE - BLEND_W, py, BLEND_W, TILE_SIZE);
          }
        }

        // Bottom neighbor
        if (ty + 1 < CHUNK_TILES) {
          const bBiome = tiles[(ty + 1) * CHUNK_TILES + tx] as BiomeType;
          if (bBiome !== biome) {
            const bColor = BIOME_VISUALS[bBiome].base;
            ctx.fillStyle = this._colorToCSS(bColor, 0, BLEND_ALPHA);
            ctx.fillRect(px, py + TILE_SIZE - BLEND_W, TILE_SIZE, BLEND_W);
          }
        }
      }
    }

    // ── Pass 3: Bake decorations onto the texture ────────────────────────────
    // Drawn directly onto the canvas — ZERO extra Phaser GameObjects created.
    this.decoGen.drawOntoCanvas(ctx, cx, cy, tiles);

    canvas.refresh();
    return canvas;
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  /** Convert a packed hex colour (0xRRGGBB) to a CSS rgb/rgba string, with brightness delta. */
  private _colorToCSS(hex: number, delta: number, alpha = 1): string {
    const r = clamp(((hex >> 16) & 0xff) + delta, 0, 255);
    const g = clamp(((hex >> 8) & 0xff) + delta, 0, 255);
    const b = clamp((hex & 0xff) + delta, 0, 255);
    return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
  }
}
