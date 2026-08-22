// CHANGELOG
// v0.1 — Initial: Biome type enum, per-biome colour palette, spawn weights

import { BiomeType } from '../world/Biome';

// ── Colour palette ─────────────────────────────────────────────────────────────
// Each biome has a base colour and a ±variation applied per-tile via a hash.
export interface BiomeVisual {
  /** Hex integer colour, e.g. 0x2d7ab5 */
  base: number;
  /** Max ±brightness variation per tile (0–30 feels natural). */
  variation: number;
  /** Human-readable label shown in the debug overlay. */
  label: string;
}

export const BIOME_VISUALS: Record<BiomeType, BiomeVisual> = {
  [BiomeType.DEEP_WATER]:  { base: 0x1a3d6b, variation: 4,  label: 'Deep Ocean'  },
  [BiomeType.WATER]:       { base: 0x2d6fa8, variation: 8,  label: 'Ocean'        },
  [BiomeType.SHORE]:       { base: 0xd4b96a, variation: 12, label: 'Shore'        },
  [BiomeType.GRASSLAND]:   { base: 0x5c9e42, variation: 14, label: 'Grassland'    },
  [BiomeType.FOREST]:      { base: 0x2e6b2e, variation: 10, label: 'Forest'       },
  [BiomeType.DESERT]:      { base: 0xc9a334, variation: 14, label: 'Desert'       },
  [BiomeType.TUNDRA]:      { base: 0x9ab8c8, variation: 8,  label: 'Tundra'       },
  [BiomeType.SWAMP]:       { base: 0x3d5e3a, variation: 8,  label: 'Swamp'        },
  [BiomeType.MOUNTAIN]:    { base: 0x7a6f6a, variation: 12, label: 'Mountain'     },
  [BiomeType.SNOW_PEAK]:   { base: 0xdde8f2, variation: 6,  label: 'Snow Peak'    },
};

// ── NPC spawn weights by biome ─────────────────────────────────────────────────
// Probability (0–1) of spawning at least one NPC group when a chunk loads.
export interface SpawnConfig {
  probability: number;
  minCount: number;
  maxCount: number;
  /** Which NPC archetype dominates this biome (Phase 1 arche types). */
  archetype: 'villager' | 'wanderer' | 'animal' | 'none';
}

export const BIOME_SPAWN: Record<BiomeType, SpawnConfig> = {
  [BiomeType.DEEP_WATER]:  { probability: 0.00, minCount: 0, maxCount: 0, archetype: 'none'     },
  [BiomeType.WATER]:       { probability: 0.00, minCount: 0, maxCount: 0, archetype: 'none'     },
  [BiomeType.SHORE]:       { probability: 0.25, minCount: 1, maxCount: 2, archetype: 'animal'   },
  [BiomeType.GRASSLAND]:   { probability: 0.70, minCount: 1, maxCount: 3, archetype: 'villager' },
  [BiomeType.FOREST]:      { probability: 0.45, minCount: 1, maxCount: 2, archetype: 'wanderer' },
  [BiomeType.DESERT]:      { probability: 0.25, minCount: 1, maxCount: 1, archetype: 'wanderer' },
  [BiomeType.TUNDRA]:      { probability: 0.20, minCount: 1, maxCount: 1, archetype: 'wanderer' },
  [BiomeType.SWAMP]:       { probability: 0.30, minCount: 1, maxCount: 2, archetype: 'animal'   },
  [BiomeType.MOUNTAIN]:    { probability: 0.12, minCount: 1, maxCount: 1, archetype: 'wanderer' },
  [BiomeType.SNOW_PEAK]:   { probability: 0.05, minCount: 1, maxCount: 1, archetype: 'wanderer' },
};

// ── NPC visual colours ─────────────────────────────────────────────────────────
export const NPC_COLORS: Record<string, number> = {
  villager: 0xf0c040,  // warm golden-yellow
  wanderer: 0x4a9ff5,  // clear sky-blue
  animal:   0xc07830,  // earthy brown
};
