// CHANGELOG
// v0.1 — Phase 4: EconomySystem — Manages faction resources and resource nodes.
//         Uses Biome data to find gatherable tiles (Forest = Wood, Mountain = Stone).
//         Tracks depleted tiles so NPCs must move to new areas.

import { BiomeType } from '../world/Biome';

export type ResourceType = 'wood' | 'stone' | 'food';

export interface FactionInventory {
  wood: number;
  stone: number;
  food: number;
}

export class EconomySystem {
  // Faction ID -> Inventory
  private inventories = new Map<string, FactionInventory>();

  // "tileX,tileY" -> timestamp when it regenerates
  private depletedTiles = new Map<string, number>();

  private readonly RESPAWN_TIME_MS = 60_000; // 60 seconds for a tile to regrow

  // ── Public API ──────────────────────────────────────────────────────────────

  /** Call every frame to clean up expired depleted tiles. */
  update(now: number): void {
    for (const [key, timestamp] of this.depletedTiles.entries()) {
      if (now > timestamp) {
        this.depletedTiles.delete(key);
      }
    }
  }

  getInventory(factionId: string): FactionInventory {
    let inv = this.inventories.get(factionId);
    if (!inv) {
      inv = { wood: 0, stone: 0, food: 0 };
      this.inventories.set(factionId, inv);
    }
    return inv;
  }

  addResource(factionId: string, type: ResourceType, amount: number): void {
    const inv = this.getInventory(factionId);
    inv[type] += amount;
  }

  hasResources(factionId: string, cost: Partial<FactionInventory>): boolean {
    const inv = this.getInventory(factionId);
    if (cost.wood  && inv.wood  < cost.wood)  return false;
    if (cost.stone && inv.stone < cost.stone) return false;
    if (cost.food  && inv.food  < cost.food)  return false;
    return true;
  }

  spendResources(factionId: string, cost: Partial<FactionInventory>): void {
    if (!this.hasResources(factionId, cost)) return;
    const inv = this.getInventory(factionId);
    if (cost.wood)  inv.wood  -= cost.wood;
    if (cost.stone) inv.stone -= cost.stone;
    if (cost.food)  inv.food  -= cost.food;
  }

  /**
   * Deplete a tile after an NPC finishes gathering from it.
   */
  depleteTile(worldTileX: number, worldTileY: number): void {
    const key = `${worldTileX},${worldTileY}`;
    this.depletedTiles.set(key, Date.now() + this.RESPAWN_TIME_MS);
  }

  /**
   * Search outward from (startX, startY) in tile coordinates for a tile
   * that provides the requested resource and is not currently depleted.
   * @param getBiomeCallback A function to sample the biome at a given tile.
   */
  findGatherTarget(
    startTileX: number,
    startTileY: number,
    resource: ResourceType,
    getBiomeCallback: (tx: number, ty: number) => BiomeType,
    maxRadius = 30
  ): { tx: number; ty: number } | null {
    // Spiral search pattern
    let x = 0;
    let y = 0;
    let dx = 0;
    let dy = -1;

    for (let i = 0; i < Math.pow(maxRadius * 2, 2); i++) {
      if (-maxRadius / 2 < x && x <= maxRadius / 2 && -maxRadius / 2 < y && y <= maxRadius / 2) {
        const tx = startTileX + x;
        const ty = startTileY + y;
        
        if (this._providesResource(getBiomeCallback(tx, ty), resource)) {
          if (!this.depletedTiles.has(`${tx},${ty}`)) {
            return { tx, ty };
          }
        }
      }

      if (x === y || (x < 0 && x === -y) || (x > 0 && x === 1 - y)) {
        const temp = dx;
        dx = -dy;
        dy = temp;
      }
      x += dx;
      y += dy;
    }

    return null; // Nothing found nearby
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _providesResource(biome: BiomeType, res: ResourceType): boolean {
    switch (res) {
      case 'wood':
        return biome === BiomeType.FOREST || biome === BiomeType.SWAMP;
      case 'stone':
        return biome === BiomeType.MOUNTAIN || biome === BiomeType.SNOW_PEAK;
      case 'food':
        return biome === BiomeType.GRASSLAND || biome === BiomeType.SHORE;
      default:
        return false;
    }
  }
}

export const Economy = new EconomySystem();
