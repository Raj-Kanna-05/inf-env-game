// CHANGELOG
// v0.1 — Initial: BiomeType enum + noise-based classifier

import {
  ELEVATION_FREQ,
  MOISTURE_FREQ,
  TEMPERATURE_FREQ,
  TILE_SIZE,
} from '../config/GameConfig';
import { SeededNoise } from './SeededNoise';

// ── Biome enum ────────────────────────────────────────────────────────────────
export const enum BiomeType {
  DEEP_WATER  = 0,
  WATER       = 1,
  SHORE       = 2,
  GRASSLAND   = 3,
  FOREST      = 4,
  DESERT      = 5,
  TUNDRA      = 6,
  SWAMP       = 7,
  MOUNTAIN    = 8,
  SNOW_PEAK   = 9,
}

export const BIOME_COUNT = 10;

// ── Classifier ────────────────────────────────────────────────────────────────
/**
 * Classify a single point (world-pixel) into a BiomeType.
 *
 * All three noise layers accept world-pixel coordinates; scaling to "tile units"
 * and the global frequency constants are applied internally.
 *
 * @param worldX  World-pixel x.
 * @param worldY  World-pixel y.
 * @param elev    Elevation noise instance.
 * @param moist   Moisture noise instance.
 * @param temp    Temperature noise instance.
 */
export function classifyBiome(
  worldX: number,
  worldY: number,
  elev:  SeededNoise,
  moist: SeededNoise,
  temp:  SeededNoise,
): BiomeType {
  // Convert world-px → tile units for stable frequency regardless of TILE_SIZE.
  const tx = worldX / TILE_SIZE;
  const ty = worldY / TILE_SIZE;

  const e = elev.unit(tx * ELEVATION_FREQ,   ty * ELEVATION_FREQ,   4, 0.50, 2.00);
  const m = moist.unit(tx * MOISTURE_FREQ,   ty * MOISTURE_FREQ,    3, 0.45, 2.20);
  const t = temp.unit( tx * TEMPERATURE_FREQ, ty * TEMPERATURE_FREQ, 2, 0.60, 1.80);

  // ── Water & coast ──
  if (e < 0.28) return BiomeType.DEEP_WATER;
  if (e < 0.38) return BiomeType.WATER;
  if (e < 0.43) return BiomeType.SHORE;

  // ── High elevation ──
  if (e > 0.82) return BiomeType.SNOW_PEAK;
  if (e > 0.70) return BiomeType.MOUNTAIN;

  // ── Land biomes (temperature × moisture grid) ──
  if (t < 0.22)                     return BiomeType.TUNDRA;
  if (t > 0.72 && m < 0.38)         return BiomeType.DESERT;
  if (m > 0.60 && t < 0.50)         return BiomeType.SWAMP;
  if (m > 0.52)                      return BiomeType.FOREST;
  if (m > 0.35)                      return BiomeType.GRASSLAND;
  if (t > 0.55)                      return BiomeType.DESERT;

  return BiomeType.GRASSLAND;
}
