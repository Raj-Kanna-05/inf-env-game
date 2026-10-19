// CHANGELOG
// v0.1 — Phase 2: Tile-level collision system.
//         Solid tiles block NPC movement; slow tiles apply speed multiplier.
//         Registered per-chunk so data is only kept for loaded chunks.

import { BiomeType } from '../world/Biome';
import { TILE_SIZE, CHUNK_TILES, CHUNK_PX } from '../config/GameConfig';

// ── Tile flags ────────────────────────────────────────────────────────────────
const enum TileFlag {
  PASSABLE = 0,
  SOLID    = 1,   // NPCs cannot enter
  SLOW     = 2,   // NPCs move at 50% speed
}

// ── CollisionSystem ───────────────────────────────────────────────────────────
/**
 * Maintains a flat lookup table of tile flags for all loaded chunks.
 * NPCBehaviors queries this before committing a movement step.
 *
 * Key format: `"${worldTileX},${worldTileY}"`
 */
export class CollisionSystem {
  private readonly tileFlags = new Map<string, TileFlag>();

  // ── Per-chunk registration ─────────────────────────────────────────────────

  /** Call when a chunk is loaded. Registers solid/slow tile flags. */
  registerChunk(cx: number, cy: number, tiles: Uint8Array): void {
    const baseTX = cx * CHUNK_TILES;
    const baseTY = cy * CHUNK_TILES;

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const biome = tiles[ty * CHUNK_TILES + tx] as BiomeType;
        const flag  = _biomeFlag(biome);
        if (flag !== TileFlag.PASSABLE) {
          this.tileFlags.set(`${baseTX + tx},${baseTY + ty}`, flag);
        }
      }
    }
  }

  /** Call when a chunk is unloaded. Cleans up its tile flags. */
  unregisterChunk(cx: number, cy: number): void {
    const baseTX = cx * CHUNK_TILES;
    const baseTY = cy * CHUNK_TILES;

    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        this.tileFlags.delete(`${baseTX + tx},${baseTY + ty}`);
      }
    }
  }

  // ── Query API (called by NPCBehaviors) ──────────────────────────────────────

  /**
   * Returns true if the given world-pixel position is inside a solid tile.
   * NPCs must NOT enter solid tiles.
   */
  isSolid(worldX: number, worldY: number): boolean {
    return this.tileFlags.get(_worldToTileKey(worldX, worldY)) === TileFlag.SOLID;
  }

  /**
   * Returns a speed multiplier for the given world-pixel position.
   * 1.0 = normal, 0.5 = slow (water tiles).
   */
  getSpeedMultiplier(worldX: number, worldY: number): number {
    const flag = this.tileFlags.get(_worldToTileKey(worldX, worldY));
    return flag === TileFlag.SLOW ? 0.5 : 1.0;
  }

  /** Total number of registered flagged tiles (for debugging). */
  get flaggedTileCount(): number { return this.tileFlags.size; }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function _biomeFlag(biome: BiomeType): TileFlag {
  switch (biome) {
    case BiomeType.DEEP_WATER:
    case BiomeType.MOUNTAIN:
    case BiomeType.SNOW_PEAK:
      return TileFlag.SOLID;

    case BiomeType.WATER:
    case BiomeType.SWAMP:
      return TileFlag.SLOW;

    default:
      return TileFlag.PASSABLE;
  }
}

function _worldToTileKey(worldX: number, worldY: number): string {
  const tx = Math.floor(worldX / TILE_SIZE);
  const ty = Math.floor(worldY / TILE_SIZE);
  return `${tx},${ty}`;
}

// ── Singleton export ──────────────────────────────────────────────────────────
/** Global singleton — import this anywhere that needs collision queries. */
export const Collision = new CollisionSystem();
