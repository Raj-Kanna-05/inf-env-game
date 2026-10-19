// CHANGELOG
// v0.1 — Phase 3 Sprint E: NPCPersistenceRegistry — Saves NPC state snapshots when their
//         home chunk unloads. Restores them when the chunk reloads.
//         Fixes the "NPCs disappear when you pan away" bug that affects Phase 3 completion.
//         Uses structuredClone() for deep state snapshots so mutations don't corrupt saved data.

import type { NPCState } from '../entities/NPC';

// ── NPCPersistenceRegistry ────────────────────────────────────────────────────
class NPCPersistenceRegistryClass {
  /** chunkKey ("cx,cy") → array of saved NPC states from that home chunk. */
  private readonly store = new Map<string, NPCState[]>();

  /**
   * Snapshot and save an NPC's state for later restoration.
   * Call this instead of npc.destroy() when unloading a chunk.
   */
  save(state: NPCState): void {
    const key = `${state.homeChunkX},${state.homeChunkY}`;
    if (!this.store.has(key)) this.store.set(key, []);
    // Deep clone — mutations to the live state after saving must not corrupt the snapshot
    this.store.get(key)!.push(structuredClone(state));
  }

  /**
   * Retrieve all saved NPC states for a given chunk.
   * Returns empty array if no NPCs were saved for this chunk.
   */
  getForChunk(cx: number, cy: number): NPCState[] {
    return this.store.get(`${cx},${cy}`) ?? [];
  }

  /** Remove all saved states for a chunk after restoration is complete. */
  clearChunk(cx: number, cy: number): void {
    this.store.delete(`${cx},${cy}`);
  }

  /** Total number of NPCs currently sitting in cold storage. */
  get size(): number {
    let total = 0;
    for (const arr of this.store.values()) total += arr.length;
    return total;
  }

  /** Full reset — use on scene shutdown alongside EventBus.reset(). */
  reset(): void {
    this.store.clear();
  }
}

/** Global singleton export — one registry for the entire game session. */
export const NPCRegistry = new NPCPersistenceRegistryClass();
