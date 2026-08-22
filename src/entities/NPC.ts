// CHANGELOG
// v0.1 — Initial: NPC state container + sprite rendering. Behaviour is external (NPCBehaviors.ts).

import { NPC_PERCEPTION_RADIUS, NPC_SPEED_BASE } from '../config/GameConfig';
import { NPC_COLORS } from '../config/BiomeConfig';

// ── Types ──────────────────────────────────────────────────────────────────────
export type Archetype = 'villager' | 'wanderer' | 'animal';
export type ActionType = 'IDLE' | 'WANDER' | 'FLEE' | 'FOLLOW' | 'REST';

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
    };

    // ── Visuals ────────────────────────────────────────────────────────────
    const radius = archetype === 'animal' ? 7 : 8;
    const color  = NPC_COLORS[archetype] ?? 0xffffff;

    this.sprite = scene.add.arc(worldX, worldY, radius, 0, 360, false, color);
    this.sprite.setDepth(10);
    this.sprite.setStrokeStyle(1.5, 0x000000, 0.4);
    this.sprite.setInteractive({ useHandCursor: true });
    this.sprite.setData('npc', this);

    // Tiny "eye" dot shows intended movement direction.
    this.eyeIndicator = scene.add.arc(worldX, worldY, 2, 0, 360, false, 0x000000, 0.6);
    this.eyeIndicator.setDepth(11);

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
    };
    this.sprite.fillColor = (NPC_COLORS[this.state.archetype] ?? 0xffffff);
    if (this.state.currentAction === 'FLEE') {
      this.sprite.fillColor = 0xff5555;
    } else if (this.state.currentAction === 'REST') {
      this.sprite.fillColor = 0x9090cc;
    }
  }

  /** Add a memory entry, keeping only the last 20. */
  remember(type: string, x: number, y: number, importance: number, now: number): void {
    this.state.memory.push({ type, worldX: x, worldY: y, timestamp: now, importance });
    if (this.state.memory.length > 20) this.state.memory.shift();
  }

  destroy(): void {
    this.sprite.destroy();
    this.eyeIndicator.destroy();
  }

  // ── Private ─────────────────────────────────────────────────────────────────
  private _updateEye(): void {
    // Offset the eye dot 5 px in the direction of velocity.
    const vx = this.state.velocityX;
    const vy = this.state.velocityY;
    const len = Math.sqrt(vx * vx + vy * vy) || 1;
    this.eyeIndicator.setPosition(
      this.state.worldX + (vx / len) * 5,
      this.state.worldY + (vy / len) * 5,
    );
  }
}
