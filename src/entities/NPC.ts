// CHANGELOG
// v0.1 — Initial: NPC state container + sprite rendering. Behaviour is external (NPCBehaviors.ts).
// v0.2 — Sprint E: Add destroyVisuals() for sprite-only teardown (persistence save).
//         Add static restore() factory to recreate NPC visuals from a saved state snapshot.

import { NPC_PERCEPTION_RADIUS, NPC_SPEED_BASE } from '../config/GameConfig';
import { NPC_COLORS } from '../config/BiomeConfig';

// ── Types ──────────────────────────────────────────────────────────────────────
export type Archetype = 'villager' | 'wanderer' | 'animal';
export type ActionType = 'IDLE' | 'WANDER' | 'FLEE' | 'FOLLOW' | 'REST' | 'GATHER' | 'BUILD';

export interface MemoryEntry {
  type: string;
  worldX: number;
  worldY: number;
  /** game time (ms) when this entry was recorded */
  timestamp: number;
  /** 0..1 — decays over time */
  importance: number;
}

export interface Goal {
  type: string;
  priority: number;
  /** Arbitrary goal-specific data. Extended in Phase 3. */
  data?: unknown;
}

export interface Perception {
  radius: number;
  /** IDs of NPCs currently in range */
  nearbyNPCIds: string[];
}

// ── NPC State (plain data object — no game engine refs) ───────────────────────
export interface NPCState {
  readonly id: string;
  readonly archetype: Archetype;
  worldX: number;
  worldY: number;
  velocityX: number;
  velocityY: number;
  health: number;
  maxHealth: number;
  energy: number;
  hunger: number;    // 0-100 (Phase 3)
  fatigue: number;   // 0-100 (Phase 3)
  factionId?: string;   // Faction ID (Phase 3)
  factionName?: string; // Faction display name (Phase 3)
  speed: number;
  currentAction: ActionType;
  /** Time (ms) until next behaviour decision. */
  behaviorTimer: number;
  targetX: number;
  targetY: number;
  /** Home chunk coordinates — NPCs stay loosely tethered to their origin chunk. */
  homeChunkX: number;
  homeChunkY: number;
  perception: Perception;
  memory: MemoryEntry[];
  goals: Goal[];
  inventory: {
    wood: number;
    stone: number;
    food: number;
  };
  targetResource?: 'wood' | 'stone' | 'food';
}

// ── NPC class (holds state + sprite) ─────────────────────────────────────────
export class NPC {
  readonly state: NPCState;
  readonly sprite: Phaser.GameObjects.Arc;

  /** Direction indicator (small circle offset in movement direction). */
  private eyeIndicator: Phaser.GameObjects.Arc;

  constructor(
    scene: Phaser.Scene,
    id: string,
    archetype: Archetype,
    worldX: number,
    worldY: number,
    homeChunkX: number,
    homeChunkY: number,
  ) {
    // ── State ──────────────────────────────────────────────────────────────
    this.state = {
      id,
      archetype,
      worldX,
      worldY,
      velocityX: 0,
      velocityY: 0,
      health: 100,
      maxHealth: 100,
      energy: 100,
      hunger: 80 + Math.random() * 20,
      fatigue: 80 + Math.random() * 20,
      speed: NPC_SPEED_BASE * (0.8 + Math.random() * 0.4), // slight speed variation
      currentAction: 'IDLE',
      behaviorTimer: Math.random() * 2000,   // stagger initial decisions
      targetX: worldX,
      targetY: worldY,
      homeChunkX,
      homeChunkY,
      perception: { radius: NPC_PERCEPTION_RADIUS, nearbyNPCIds: [] },
      memory: [],
      goals: [],
      inventory: { wood: 0, stone: 0, food: 0 },
    };

    // ── Visuals ────────────────────────────────────────────────────────────
    const radius = archetype === 'animal' ? 9 : 12;
    const color  = NPC_COLORS[archetype] ?? 0xffffff;

    this.sprite = scene.add.arc(worldX, worldY, radius, 0, 360, false, color);
    this.sprite.setDepth(50); // Well above terrain (depth 0) and POIs (depth 15)
    this.sprite.setStrokeStyle(2, 0x000000, 0.9); // Sharp dark outline
    this.sprite.setInteractive({ useHandCursor: true });
    this.sprite.setData('npc', this);

    // Tiny "eye" dot shows intended movement direction.
    this.eyeIndicator = scene.add.arc(worldX, worldY, 3, 0, 360, false, 0x000000, 0.8);
    this.eyeIndicator.setDepth(51);

    this._updateEye();
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /** Sync the Phaser sprite position with the NPC state. Call after each move. */
  syncSprite(): void {
    this.sprite.setPosition(this.state.worldX, this.state.worldY);
    this._updateEye();
  }

  /** Tint the sprite to indicate state. */
  applyActionTint(): void {
    const tints: Partial<Record<ActionType, number>> = {
      IDLE:   0xffffff,
      WANDER: 0xffffff,
      FLEE:   0xff6060,
      FOLLOW: 0x60ff90,
      REST:   0xa0a0ff,
      GATHER: 0xffddaa,
      BUILD:  0xffcc00,
    };
    this.sprite.fillColor = (NPC_COLORS[this.state.archetype] ?? 0xffffff);
    if (this.state.currentAction === 'FLEE') {
      this.sprite.fillColor = 0xff5555;
    } else if (this.state.currentAction === 'REST') {
      this.sprite.fillColor = 0x9090cc;
    } else if (this.state.currentAction === 'GATHER') {
      this.sprite.fillColor = 0xddaa77;
    } else if (this.state.currentAction === 'BUILD') {
      this.sprite.fillColor = 0xeeaa22;
    }
  }

  /** Add a memory entry, keeping only the last 20. */
  remember(type: string, x: number, y: number, importance: number, now: number): void {
    this.state.memory.push({ type, worldX: x, worldY: y, timestamp: now, importance });
    if (this.state.memory.length > 20) this.state.memory.shift();
  }

  /**
   * Destroy ONLY the Phaser visual objects (sprite + eye indicator).
   * The state remains intact for NPCPersistenceRegistry to snapshot.
   * Use this instead of destroy() when saving an NPC across chunk boundaries.
   */
  destroyVisuals(): void {
    this.sprite.destroy();
    this.eyeIndicator.destroy();
  }

  /** Full destroy — visuals + state. Use on death / game reset. */
  destroy(): void {
    this.destroyVisuals();
  }

  /**
   * Recreate an NPC from a persisted state snapshot (Sprint E — chunk persistence).
   * The state object is used directly (already deep-cloned by NPCPersistenceRegistry).
   */
  static restore(scene: Phaser.Scene, savedState: NPCState): NPC {
    // Create a blank NPC shell and swap in the saved state
    const npc = new NPC(
      scene,
      savedState.id,
      savedState.archetype,
      savedState.worldX,
      savedState.worldY,
      savedState.homeChunkX,
      savedState.homeChunkY,
    );
    // Overwrite the freshly-initialised state with the full persisted snapshot
    Object.assign(npc.state, savedState);
    npc.syncSprite();
    npc.applyActionTint();
    return npc;
  }

  // ── Private ─────────────────────────────────────────────────────────────────
  private _updateEye(): void {
    // Offset the eye dot 7 px in the direction of velocity.
    const vx = this.state.velocityX;
    const vy = this.state.velocityY;
    const len = Math.sqrt(vx * vx + vy * vy) || 1;
    this.eyeIndicator.setPosition(
      this.state.worldX + (vx / len) * 7,
      this.state.worldY + (vy / len) * 7,
    );
  }
}
