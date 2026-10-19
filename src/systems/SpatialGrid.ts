// CHANGELOG
// v0.1 — Phase 3: Spatial Hash Grid for O(1) entity proximity queries.
//         Buckets world-pixel space into 128×128px cells.
//         Eliminates O(N²) loop overhead for perception, combat, and collision.

import { type NPCState } from '../entities/NPC';

// Cell size in world pixels (128×128px = 4 tiles × 4 tiles)
const CELL_SIZE = 128;

export class SpatialGrid {
  // Key format: "cellX,cellY" → Set of NPC ids/states
  private readonly grid = new Map<string, Set<NPCState>>();
  // Reverse lookup: NPC id → cell key (for fast movement updates)
  private readonly entityCells = new Map<string, string>();

  /** Helper to map world position to cell key. */
  private _key(worldX: number, worldY: number): string {
    const cx = Math.floor(worldX / CELL_SIZE);
    const cy = Math.floor(worldY / CELL_SIZE);
    return `${cx},${cy}`;
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /** Insert an NPC into the spatial grid. */
  insert(npc: NPCState): void {
    const key = this._key(npc.worldX, npc.worldY);
    let cell = this.grid.get(key);
    if (!cell) {
      cell = new Set();
      this.grid.set(key, cell);
    }
    cell.add(npc);
    this.entityCells.set(npc.id, key);
  }

  /** Update an NPC's position in the grid (call after movement). */
  update(npc: NPCState): void {
    const oldKey = this.entityCells.get(npc.id);
    const newKey = this._key(npc.worldX, npc.worldY);

    if (oldKey === newKey) return; // Still in same cell

    // Remove from old cell
    if (oldKey) {
      const oldCell = this.grid.get(oldKey);
      if (oldCell) {
        oldCell.delete(npc);
        if (oldCell.size === 0) this.grid.delete(oldKey);
      }
    }

    // Insert into new cell
    let newCell = this.grid.get(newKey);
    if (!newCell) {
      newCell = new Set();
      this.grid.set(newKey, newCell);
    }
    newCell.add(npc);
    this.entityCells.set(npc.id, newKey);
  }

  /** Remove an NPC from the grid (call on despawn/death). */
  remove(npc: NPCState): void {
    const key = this.entityCells.get(npc.id);
    if (key) {
      const cell = this.grid.get(key);
      if (cell) {
        cell.delete(npc);
        if (cell.size === 0) this.grid.delete(key);
      }
      this.entityCells.delete(npc.id);
    }
  }

  /**
   * Fast proximity query: returns all NPCs within radius pixels of (worldX, worldY).
   * O(1) cell lookup instead of scanning all NPCs in the world!
   */
  getNearby(worldX: number, worldY: number, radius: number): NPCState[] {
    const results: NPCState[] = [];
    const radiusSq = radius * radius;

    const minCellX = Math.floor((worldX - radius) / CELL_SIZE);
    const maxCellX = Math.floor((worldX + radius) / CELL_SIZE);
    const minCellY = Math.floor((worldY - radius) / CELL_SIZE);
    const maxCellY = Math.floor((worldY + radius) / CELL_SIZE);

    for (let cy = minCellY; cy <= maxCellY; cy++) {
      for (let cx = minCellX; cx <= maxCellX; cx++) {
        const cell = this.grid.get(`${cx},${cy}`);
        if (!cell) continue;

        for (const npc of cell) {
          const dx = npc.worldX - worldX;
          const dy = npc.worldY - worldY;
          if (dx * dx + dy * dy <= radiusSq) {
            results.push(npc);
          }
        }
      }
    }

    return results;
  }

  /** Total populated cells count (for debugging). */
  get activeCellCount(): number { return this.grid.size; }

  /** Clear all grid entries. */
  clear(): void {
    this.grid.clear();
    this.entityCells.clear();
  }
}

/** Global singleton export */
export const Spatial = new SpatialGrid();
