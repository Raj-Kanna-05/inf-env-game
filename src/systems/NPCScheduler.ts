// CHANGELOG
// v0.1 — Initial: Staggered NPC tick queue, chunk-based spawn/despawn via EventBus

import { NPC, type Archetype } from '../entities/NPC';
import { CHUNK_PX, NPC_MAX, NPC_TICK_BATCH } from '../config/GameConfig';
import { BIOME_SPAWN } from '../config/BiomeConfig';
import { type BiomeType } from '../world/Biome';
import { EventBus } from '../utils/EventBus';
import {
  behaviorWander,
  behaviorIdle,
  behaviorRest,
  behaviorFlee,
} from './NPCBehaviors';

// ── NPCScheduler ──────────────────────────────────────────────────────────────
export class NPCScheduler {
  private readonly scene: Phaser.Scene;
  private readonly npcs = new Map<string, NPC>();

  /** Ring-buffer pointer for staggered updates. */
  private tickPointer = 0;
  private idCounter   = 0;

  /** Active chunk keys — used to despawn NPCs when their home chunk unloads. */
  private readonly activeChunks = new Set<string>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this._bindEvents();
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  update(time: number, deltaMs: number): void {
    if (this.npcs.size === 0) return;

    const deltaSec = deltaMs / 1000;
    const npcArray = Array.from(this.npcs.values());

    // Only update NPC_TICK_BATCH NPCs per frame (staggered scheduling).
    const total = npcArray.length;
    for (let i = 0; i < Math.min(NPC_TICK_BATCH, total); i++) {
      const npc = npcArray[(this.tickPointer + i) % total];
      this._tick(npc, time, deltaMs, deltaSec);
      npc.syncSprite();
      npc.applyActionTint();
    }
    this.tickPointer = (this.tickPointer + NPC_TICK_BATCH) % Math.max(1, total);
  }

  get count(): number { return this.npcs.size; }

  /** Read-only view of all live NPCs (used for tap hit-testing). */
  get allNPCs(): IterableIterator<import('../entities/NPC').NPC> { return this.npcs.values(); }

  destroy(): void {
    for (const npc of this.npcs.values()) npc.destroy();
    this.npcs.clear();
    EventBus.reset();
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _tick(npc: NPC, _time: number, deltaMs: number, deltaSec: number): void {
    const s = npc.state;
    let next = s.currentAction;

    switch (s.currentAction) {
      case 'WANDER': next = behaviorWander(s, deltaSec);              break;
      case 'IDLE':   next = behaviorIdle(s, deltaMs);                 break;
      case 'REST':   next = behaviorRest(s, deltaSec, deltaMs);       break;
      case 'FLEE':   next = behaviorFlee(s, deltaSec, s.targetX, s.targetY); break;
      default:       next = 'IDLE';
    }

    s.currentAction = next;
  }

  private _bindEvents(): void {
    EventBus.on<{ cx: number; cy: number; dominantBiome: number }>(
      'chunk:loaded',
      ({ cx, cy, dominantBiome }) => {
        this.activeChunks.add(`${cx},${cy}`);
        this._trySpawn(cx, cy, dominantBiome as BiomeType);
      },
    );

    EventBus.on<{ cx: number; cy: number }>(
      'chunk:unloaded',
      ({ cx, cy }) => {
        this.activeChunks.delete(`${cx},${cy}`);
        this._despawnChunk(cx, cy);
      },
    );
  }

  private _trySpawn(cx: number, cy: number, biome: BiomeType): void {
    const cfg = BIOME_SPAWN[biome];
    if (!cfg || cfg.archetype === 'none') return;
    if (this.npcs.size >= NPC_MAX) return;
    if (Math.random() > cfg.probability) return;

    const count = cfg.minCount + Math.floor(Math.random() * (cfg.maxCount - cfg.minCount + 1));
    for (let i = 0; i < count; i++) {
      if (this.npcs.size >= NPC_MAX) break;
      this._spawnNPC(cx, cy, cfg.archetype as Archetype);
    }
  }

  private _spawnNPC(cx: number, cy: number, archetype: Archetype): void {
    const id = `npc_${this.idCounter++}`;
    // Random position within the chunk with some padding.
    const pad  = 32;
    const worldX = cx * CHUNK_PX + pad + Math.random() * (CHUNK_PX - pad * 2);
    const worldY = cy * CHUNK_PX + pad + Math.random() * (CHUNK_PX - pad * 2);

    const npc = new NPC(this.scene, id, archetype, worldX, worldY, cx, cy);
    this.npcs.set(id, npc);

    EventBus.emit('npc:spawned', { id, archetype });
  }

  private _despawnChunk(cx: number, cy: number): void {
    for (const [id, npc] of this.npcs) {
      if (npc.state.homeChunkX === cx && npc.state.homeChunkY === cy) {
        npc.destroy();
        this.npcs.delete(id);
        EventBus.emit('npc:died', { id });
      }
    }
  }
}
