// CHANGELOG
// v0.1 — Initial: Staggered NPC tick queue, chunk-based spawn/despawn via EventBus
// v0.2 — Phase 3: SpatialGrid indexing, Faction assignment, Needs & Utility AI integration.
// v0.3 — Bug Fix: Wire npc:spawn_requested (god-toolbar spawner now works).
//         Bug Fix: Remove double behaviorTimer subtraction (timer was decrementing 2× per frame).
//         Bug Fix: Add memory importance decay & auto-prune on every NPC tick.
// v0.4 — Phase 4.3: NPC sleep cycle — night forces REST, dawn wakes all NPCs.
// v0.5 — Bug Fix: Remove EventBus.reset() from destroy() — WorldScene.shutdown() owns the global bus reset.
// v0.6 — Sprint E: NPC cross-chunk persistence — NPCs survive chunk unload via NPCPersistenceRegistry.
//         _despawnChunk now saves state instead of destroying. chunk:loaded restores persisted NPCs first.

import Phaser from 'phaser';
import { NPC, type Archetype } from '../entities/NPC';
import { CHUNK_PX, NPC_MAX, NPC_TICK_BATCH } from '../config/GameConfig';
import { BIOME_SPAWN } from '../config/BiomeConfig';
import { type BiomeType } from '../world/Biome';
import { EventBus } from '../utils/EventBus';
import { Spatial } from './SpatialGrid';
import { Factions } from './FactionManager';
import { Needs } from './NeedsSystem';
import { NPCRegistry } from './NPCPersistenceRegistry';
import { Relationships } from './RelationshipSystem';
import { distSq } from '../utils/CoordUtils';
import type { ChunkGenerator } from '../world/ChunkGenerator';
import {
  behaviorWander,
  behaviorIdle,
  behaviorRest,
  behaviorFlee,
  behaviorGather,
  behaviorBuild,
  pickWanderDestination,
} from './NPCBehaviors';

// ── NPCScheduler ──────────────────────────────────────────────────────────────
export class NPCScheduler {
  private readonly scene: Phaser.Scene;
  private readonly generator?: ChunkGenerator;
  private npcs: NPC[] = [];

  /** Ring-buffer pointer for staggered updates. */
  private tickPointer = 0;
  private nextId = 0;

  /** Active chunk keys — used to despawn NPCs when their home chunk unloads. */
  private readonly activeChunks = new Set<string>();

  /** True during the night phase — NPCs are forced to REST. */
  private isNight = false;

  constructor(scene: Phaser.Scene, generator?: ChunkGenerator) {
    this.scene = scene;
    this.generator = generator;
    this._bindEvents();
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  update(time: number, deltaMs: number): void {
    if (this.npcs.length === 0) return;

    const deltaSec = deltaMs / 1000;
    const batchSize = Math.min(NPC_TICK_BATCH, this.npcs.length);

    for (let i = 0; i < batchSize; i++) {
      const npcIndex = (this.tickPointer + i) % this.npcs.length;
      const npc = this.npcs[npcIndex];

      // Update needs (hunger, fatigue) using true deltaSec
      Needs.updateNeeds(npc.state, deltaSec);

      // Decay NPC memories — importance fades over time, prune stale entries
      this._decayMemory(npc, deltaSec);

      // Decay relationship scores toward neutral over time
      Relationships.decay(npc.state.id, deltaSec);

      // Check perception: nearby NPCs via SpatialGrid
      const nearby = Spatial.getNearby(npc.state.worldX, npc.state.worldY, npc.state.perception.radius);
      npc.state.perception.nearbyNPCIds = nearby.map(n => n.id);

      // Build trust with calm same-faction neighbours
      for (const neighbour of nearby) {
        if (
          neighbour.id !== npc.state.id &&
          neighbour.factionId === npc.state.factionId &&
          npc.state.currentAction !== 'FLEE' &&
          neighbour.currentAction !== 'FLEE'
        ) {
          Relationships.buildTrust(npc.state.id, neighbour.id, deltaSec);
        }
      }

      // Relationship override: if a specific nearby NPC is feared, FLEE from them
      if (npc.state.currentAction !== 'FLEE') {
        const feared = Relationships.getMostFeared(npc.state.id, nearby);
        if (feared) {
          npc.state.currentAction = 'FLEE';
          npc.state.targetX = feared.worldX;
          npc.state.targetY = feared.worldY;
        }
      }

      // FIX: Only subtract behaviorTimer here — do NOT subtract again inside behaviorIdle.
      npc.state.behaviorTimer -= deltaMs;

      let nextAction = npc.state.currentAction;

      // Night sleep override: non-fleeing NPCs are forced to rest
      if (this.isNight && npc.state.currentAction !== 'FLEE') {
        npc.state.velocityX = 0;
        npc.state.velocityY = 0;
        npc.state.currentAction = 'REST';
        npc.applyActionTint();
        npc.syncSprite();
        Spatial.update(npc.state);
        continue;
      }

      // When timer expires, evaluate utility AI decision
      if (npc.state.behaviorTimer <= 0) {
        const getBiome = this.generator
          ? (tx: number, ty: number) => this.generator!.getBiomeAt(tx * 32 + 16, ty * 32 + 16)
          : undefined;
        nextAction = Needs.evaluateBestAction(npc.state, getBiome);

        if (nextAction === 'WANDER' && distSq(npc.state.worldX, npc.state.worldY, npc.state.targetX, npc.state.targetY) < 400) {
          pickWanderDestination(npc.state);
        }

        switch (nextAction) {
          case 'IDLE':   nextAction = behaviorIdle(npc.state); break;
          case 'WANDER': nextAction = behaviorWander(npc.state, deltaSec); break;
          case 'FLEE':   nextAction = behaviorFlee(npc.state, deltaSec, npc.state.targetX, npc.state.targetY); break;
          case 'REST':   nextAction = behaviorRest(npc.state, deltaSec); break;
          case 'GATHER': nextAction = behaviorGather(npc.state, deltaSec); break;
          case 'BUILD':  nextAction = behaviorBuild(npc.state, deltaSec); break;
        }
      } else {
        // Continue executing current action step with true frame deltaSec
        switch (npc.state.currentAction) {
          case 'WANDER': nextAction = behaviorWander(npc.state, deltaSec); break;
          case 'FLEE':   nextAction = behaviorFlee(npc.state, deltaSec, npc.state.targetX, npc.state.targetY); break;
          case 'REST':   nextAction = behaviorRest(npc.state, deltaSec); break;
          case 'GATHER': nextAction = behaviorGather(npc.state, deltaSec); break;
          case 'BUILD':  nextAction = behaviorBuild(npc.state, deltaSec); break;
          default:       nextAction = behaviorIdle(npc.state); break;
        }
      }

      npc.state.currentAction = nextAction;
      npc.applyActionTint();
      npc.syncSprite();

      // Update position in SpatialGrid
      Spatial.update(npc.state);

      // Despawn NPC if health reaches 0 (starvation / combat)
      if (npc.state.health <= 0) {
        this.npcs.splice(npcIndex, 1);
        Spatial.remove(npc.state);
        Factions.removeNPC(npc.state.id);
        npc.destroy();
        EventBus.emit('npc:died', { id: npc.state.id });
      }
    }

    this.tickPointer = (this.tickPointer + batchSize) % Math.max(1, this.npcs.length);
  }

  get count(): number { return this.npcs.length; }

  /** Read-only view of all live NPCs (used for tap hit-testing). */
  get allNPCs(): IterableIterator<NPC> { return this.npcs.values(); }

  /** Number of NPCs currently saved in the persistence registry. */
  get persistedCount(): number { return NPCRegistry.size; }

  destroy(): void {
    for (const npc of this.npcs) npc.destroy();
    this.npcs = [];
    NPCRegistry.reset();
    // NOTE: Do NOT call EventBus.reset() here. WorldScene.shutdown() owns the global
    // bus reset. Calling it here risks clearing other systems' listeners if destroy
    // order ever changes.
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _bindEvents(): void {
    EventBus.on<{ cx: number; cy: number; dominantBiome: number }>(
      'chunk:loaded',
      ({ cx, cy, dominantBiome }) => {
        this.activeChunks.add(`${cx},${cy}`);
        // Sprint E: Restore persisted NPCs FIRST, then try fresh spawn
        this._restorePersistedNPCs(cx, cy);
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

    // FIX: Handle god-toolbar spawn requests (SPAWN_VILLAGER / SPAWN_ANIMAL / SPAWN_WANDERER)
    EventBus.on<{ archetype: string; worldX: number; worldY: number }>(
      'npc:spawn_requested',
      ({ archetype, worldX, worldY }) => {
        if (this.npcs.length >= NPC_MAX) return;
        // Determine which chunk this spawn is in
        const cx = Math.floor(worldX / CHUNK_PX);
        const cy = Math.floor(worldY / CHUNK_PX);
        this._spawnNPC(archetype as Archetype, worldX, worldY, cx, cy);
      },
    );

    // Phase 4.3: NPC Sleep Cycle — respond to day/night phase transitions
    EventBus.on<{ phase: string }>(
      'time:phase_changed',
      ({ phase }) => {
        if (phase === 'night') {
          this._putAllToSleep();
        } else if (phase === 'dawn') {
          this._wakeAll();
        }
      },
    );
  }

  /**
   * Sprint E: Restore NPCs from the persistence registry for a reloaded chunk.
   * Runs BEFORE _trySpawn so we don't over-populate with fresh spawns.
   */
  private _restorePersistedNPCs(cx: number, cy: number): void {
    const saved = NPCRegistry.getForChunk(cx, cy);
    if (saved.length === 0) return;

    for (const savedState of saved) {
      if (this.npcs.length >= NPC_MAX) break;
      // Recreate the NPC visuals from the saved state
      const npc = NPC.restore(this.scene, savedState);
      // Re-register with faction (may create a new one if old faction dissolved)
      const faction = Factions.assignNPCToFaction(npc.state.id, cx, cy);
      npc.state.factionId   = faction.id;
      npc.state.factionName = faction.name;
      // Re-insert into spatial grid
      Spatial.insert(npc.state);
      this.npcs.push(npc);
    }

    // Clear registry for this chunk — NPCs are live again
    NPCRegistry.clearChunk(cx, cy);
  }

  private _trySpawn(cx: number, cy: number, biome: BiomeType): void {
    const cfg = BIOME_SPAWN[biome];
    if (!cfg || cfg.archetype === 'none') return;
    if (this.npcs.length >= NPC_MAX) return;
    if (Math.random() > cfg.probability) return;

    const count = cfg.minCount + Math.floor(Math.random() * (cfg.maxCount - cfg.minCount + 1));
    for (let i = 0; i < count; i++) {
      if (this.npcs.length >= NPC_MAX) break;
      const pad = 32;
      const worldX = cx * CHUNK_PX + pad + Math.random() * (CHUNK_PX - pad * 2);
      const worldY = cy * CHUNK_PX + pad + Math.random() * (CHUNK_PX - pad * 2);
      this._spawnNPC(cfg.archetype as Archetype, worldX, worldY, cx, cy);
    }
  }

  private _spawnNPC(archetype: Archetype, worldX: number, worldY: number, cx: number, cy: number): void {
    const id = `npc_${++this.nextId}`;
    const npc = new NPC(this.scene, id, archetype, worldX, worldY, cx, cy);

    // Assign to Faction
    const faction = Factions.assignNPCToFaction(id, cx, cy);
    npc.state.factionId = faction.id;
    npc.state.factionName = faction.name;

    // Insert into SpatialGrid
    Spatial.insert(npc.state);

    this.npcs.push(npc);
    EventBus.emit('npc:spawned', { id, archetype });
  }

  /**
   * Sprint E: When a chunk unloads, SAVE NPC state to registry instead of destroying.
   * NPCs get their sprite stripped but their full state (health, memory, inventory, etc.) survives.
   */
  private _despawnChunk(cx: number, cy: number): void {
    const remaining: NPC[] = [];
    for (const npc of this.npcs) {
      if (npc.state.homeChunkX === cx && npc.state.homeChunkY === cy) {
        Spatial.remove(npc.state);
        Factions.removeNPC(npc.state.id);
        // Save to registry (deep clone happens inside save())
        NPCRegistry.save(npc.state);
        // Destroy ONLY the Phaser visuals — state lives on in registry
        npc.destroyVisuals();
        // NOTE: no 'npc:died' event — this NPC is hibernating, not dead
      } else {
        remaining.push(npc);
      }
    }
    this.npcs = remaining;
  }

  /**
   * Decay NPC memory importance over time and prune forgotten entries.
   * Memories are short-term — they fade at 0.02 importance/second.
   * Anything below 0.02 importance is considered forgotten and removed.
   */
  private _decayMemory(npc: NPC, deltaSec: number): void {
    if (npc.state.memory.length === 0) return;
    const DECAY_RATE = 0.02;
    const FORGET_THRESHOLD = 0.02;

    for (let i = npc.state.memory.length - 1; i >= 0; i--) {
      npc.state.memory[i].importance -= DECAY_RATE * deltaSec;
      if (npc.state.memory[i].importance < FORGET_THRESHOLD) {
        npc.state.memory.splice(i, 1);
      }
    }
  }

  /**
   * Force all active NPCs into a deep REST (sleep) state when night falls.
   * NPCs that are currently fleeing are excluded — danger overrides sleep.
   */
  private _putAllToSleep(): void {
    this.isNight = true;
    const now = Date.now();
    for (const npc of this.npcs) {
      if (npc.state.currentAction === 'FLEE') continue;
      npc.state.currentAction = 'REST';
      npc.state.velocityX = 0;
      npc.state.velocityY = 0;
      // Very long timer — NPC stays asleep until dawn wakes them
      npc.state.behaviorTimer = 99_999;
      // Record the sleep event in memory
      npc.state.memory.push({ type: 'sleep', worldX: npc.state.worldX, worldY: npc.state.worldY, timestamp: now, importance: 0.3 });
      if (npc.state.memory.length > 20) npc.state.memory.shift();
      npc.applyActionTint();
    }
  }

  /**
   * Wake all sleeping NPCs at dawn — reset to IDLE with a short staggered timer.
   * Stagger offsets prevent all NPCs from deciding simultaneously on the same frame.
   */
  private _wakeAll(): void {
    this.isNight = false;
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      if (npc.state.currentAction !== 'REST') continue;
      npc.state.currentAction = 'IDLE';
      // Stagger wake-up: spread over 3000ms so NPCs don't all tick at once
      npc.state.behaviorTimer = i * 10 + Math.floor(i * 30);
      npc.applyActionTint();
    }
  }
}
