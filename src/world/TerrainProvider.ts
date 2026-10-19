// CHANGELOG
// v0.1 — Phase 2: TerrainProvider interface + ProceduralTerrainProvider implementation.
//         Allows ChunkGenerator to be decoupled from noise calls.
//         RealWorldTerrainProvider stub added for Phase 6 (Campaign mode).

import { WORLD_SEED, ELEVATION_FREQ, MOISTURE_FREQ, TEMPERATURE_FREQ } from '../config/GameConfig';
import { BiomeType, classifyBiome } from './Biome';
import { SeededNoise } from './SeededNoise';

// ── TerrainProvider Interface ──────────────────────────────────────────────────
/**
 * Abstract terrain data source.
 * ChunkGenerator consumes this interface so it works identically in
 * PROCEDURAL mode (noise) and CAMPAIGN mode (real-world sampled data).
 */
export interface TerrainProvider {
  /** Returns the biome type at a given world-tile position. */
  getBiome(worldTileX: number, worldTileY: number): BiomeType;

  /** Returns elevation [0,1] at a given world-tile position. */
  getElevation(worldTileX: number, worldTileY: number): number;

  /** Returns moisture [0,1] at a given world-tile position. */
  getMoisture(worldTileX: number, worldTileY: number): number;

  /** Returns temperature [0,1] at a given world-tile position. */
  getTemperature(worldTileX: number, worldTileY: number): number;
}

// ── ProceduralTerrainProvider ─────────────────────────────────────────────────
/**
 * Implements TerrainProvider using multi-octave simplex noise.
 * This is the only implementation active in Phase 1–5.
 * Phase 6 will add RealWorldTerrainProvider alongside this.
 */
export class ProceduralTerrainProvider implements TerrainProvider {
  private elevNoise:  SeededNoise;
  private moistNoise: SeededNoise;
  private tempNoise:  SeededNoise;

  constructor(seed: number = WORLD_SEED) {
    // Each noise layer uses a unique salt offset so they are uncorrelated
    // despite sharing the same master seed.
    this.elevNoise  = new SeededNoise(seed, 0);
    this.moistNoise = new SeededNoise(seed, 1);
    this.tempNoise  = new SeededNoise(seed, 2);
  }

  /** Sample elevation noise. worldTileX/Y are in tile units (not pixels). */
  getElevation(worldTileX: number, worldTileY: number): number {
    return this.elevNoise.unit(worldTileX * ELEVATION_FREQ, worldTileY * ELEVATION_FREQ);
  }

  getMoisture(worldTileX: number, worldTileY: number): number {
    return this.moistNoise.unit(worldTileX * MOISTURE_FREQ, worldTileY * MOISTURE_FREQ);
  }

  getTemperature(worldTileX: number, worldTileY: number): number {
    return this.tempNoise.unit(worldTileX * TEMPERATURE_FREQ, worldTileY * TEMPERATURE_FREQ);
  }

  getBiome(worldTileX: number, worldTileY: number): BiomeType {
    // classifyBiome takes world-pixel coords, so convert tile → pixel
    // (tile centre = tileX * 32 + 16, tileY * 32 + 16)
    return classifyBiome(
      worldTileX,
      worldTileY,
      this.elevNoise,
      this.moistNoise,
      this.tempNoise,
    );
  }
}

// ── RealWorldTerrainProvider (Phase 6 Stub) ───────────────────────────────────
/**
 * STUB — to be fully implemented in Phase 6 (Campaign mode).
 *
 * Will load a pre-baked real-world tileset (Natural Earth data processed
 * to JSON). Each tile stores: biome, elevation, moisture, temperature.
 *
 * Coordinate mapping (for reference):
 *   worldTileX = (longitude + 180) / 360 * WORLD_TILE_WIDTH
 *   worldTileY = (90 - latitude)   / 180 * WORLD_TILE_HEIGHT
 *
 * The historical civilization starting positions defined in docs/MASTER_PLAN.md
 * will use these tile coordinates to place civ capitals.
 */
export class RealWorldTerrainProvider implements TerrainProvider {
  // Phase 6: load from public/data/real_world_tiles.json
  private tileData: null = null; // TODO: typed tileset in Phase 6

  getBiome(_worldTileX: number, _worldTileY: number): BiomeType {
    // Fallback to Grassland until real data is loaded
    return BiomeType.GRASSLAND;
  }

  getElevation(_worldTileX: number, _worldTileY: number): number {
    return 0.5;
  }

  getMoisture(_worldTileX: number, _worldTileY: number): number {
    return 0.5;
  }

  getTemperature(_worldTileX: number, _worldTileY: number): number {
    return 0.5;
  }
}
