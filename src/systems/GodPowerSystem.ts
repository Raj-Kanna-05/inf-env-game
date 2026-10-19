// CHANGELOG
// v0.1 — Phase 4.1: GodPowerSystem — Handles god powers (Terraform, Lightning, Rain, Meteor, Blessing, Spawning).
//         Modifies chunk tile data and triggers visual particle FX / camera shake events.
// v0.2 — Fix: Removed 'as any' casts on EventBus.emit now that events are properly typed.
//         Fix: godpower:changed and npc:spawn_requested are now strongly typed.
// v0.3 — Sprint D: Replaced private `_terraformTile` with `chunkMgr.setTileAt()` public API.
//         Eliminates the `as any` architectural violation (Rule 2).

import { BiomeType } from '../world/Biome';
import { TILE_SIZE } from '../config/GameConfig';
import { worldToChunk } from '../utils/CoordUtils';
import { EventBus } from '../utils/EventBus';
import { Spatial } from './SpatialGrid';
import type { ChunkManager } from '../world/ChunkManager';

export type GodPowerType =
  | 'INSPECT'
  | 'TERRAFORM'
  | 'LIGHTNING'
  | 'RAIN'
  | 'METEOR'
  | 'BLESSING'
  | 'SPAWN_VILLAGER'
  | 'SPAWN_WANDERER'
  | 'SPAWN_ANIMAL';

export class GodPowerSystem {
  private activePower: GodPowerType = 'INSPECT';
  private selectedBiome: BiomeType = BiomeType.GRASSLAND;

  // ── Active Power Management ──────────────────────────────────────────────────

  setActivePower(power: GodPowerType, biome?: BiomeType): void {
    this.activePower = power;
    if (biome !== undefined) this.selectedBiome = biome;
    EventBus.emit('godpower:changed', { power });
  }

  getActivePower(): GodPowerType {
    return this.activePower;
  }

  getSelectedBiome(): BiomeType {
    return this.selectedBiome;
  }

  // ── Power Execution ─────────────────────────────────────────────────────────

  /**
   * Execute the currently active god power at world-pixel coordinates (worldX, worldY).
   */
  execute(
    scene: Phaser.Scene,
    chunkMgr: ChunkManager,
    worldX: number,
    worldY: number,
  ): void {
    switch (this.activePower) {
      case 'INSPECT':
        return; // Handled by NPCInfoPanel tap listener

      case 'TERRAFORM':
        this._terraformTile(chunkMgr, worldX, worldY, this.selectedBiome);
        break;

      case 'LIGHTNING':
        this._castLightning(scene, worldX, worldY);
        break;

      case 'RAIN':
        this._castRain(scene, worldX, worldY);
        break;

      case 'METEOR':
        this._castMeteor(scene, chunkMgr, worldX, worldY);
        break;

      case 'BLESSING':
        this._castBlessing(scene, worldX, worldY);
        break;

      case 'SPAWN_VILLAGER':
        EventBus.emit('npc:spawn_requested', { archetype: 'villager', worldX, worldY });
        break;

      case 'SPAWN_WANDERER':
        EventBus.emit('npc:spawn_requested', { archetype: 'wanderer', worldX, worldY });
        break;

      case 'SPAWN_ANIMAL':
        EventBus.emit('npc:spawn_requested', { archetype: 'animal', worldX, worldY });
        break;
    }
  }

  // ── Private Handlers ────────────────────────────────────────────────────────

  /** Paint a biome onto a specific tile using ChunkManager's public API. */
  private _terraformTile(
    chunkMgr: ChunkManager,
    worldX: number,
    worldY: number,
    targetBiome: BiomeType,
  ): void {
    // Use the new public setTileAt() — no more `as any` (Rule 2 compliant).
    chunkMgr.setTileAt(worldX, worldY, targetBiome);
  }

  /** Lightning Strike: Flash bolt + explosion. */
  private _castLightning(scene: Phaser.Scene, x: number, y: number): void {
    const g = scene.add.graphics().setDepth(3000);

    // Lightning Bolt Path
    g.lineStyle(4, 0xffffff, 1);
    g.beginPath();
    g.moveTo(x + (Math.random() * 40 - 20), y - 300);
    g.lineTo(x + (Math.random() * 20 - 10), y - 180);
    g.lineTo(x + (Math.random() * 20 - 10), y - 90);
    g.lineTo(x, y);
    g.stroke();

    // Flash glow
    const circle = scene.add.circle(x, y, 36, 0xffea00, 0.8).setDepth(2999);

    // Damage nearby NPCs
    const now = Date.now();
    const nearby = Spatial.getNearby(x, y, 64);
    for (const npc of nearby) {
      npc.health = Math.max(0, npc.health - 60);
      // Record the frightening event in NPC memory
      npc.memory.push({ type: 'lightning_strike', worldX: x, worldY: y, timestamp: now, importance: 0.9 });
      if (npc.memory.length > 20) npc.memory.shift();
    }

    // Flash tween & cleanup
    scene.tweens.add({
      targets: [g, circle],
      alpha: 0,
      duration: 250,
      ease: 'Quad.easeOut',
      onComplete: () => {
        g.destroy();
        circle.destroy();
      },
    });

    scene.cameras.main.shake(150, 0.008);
  }

  /** Rain Cloud: Restores health & energy in radius. */
  private _castRain(scene: Phaser.Scene, x: number, y: number): void {
    const cloud = scene.add.ellipse(x, y - 40, 80, 40, 0x475569, 0.85).setDepth(3000);

    // Rain particles
    const g = scene.add.graphics().setDepth(2999);
    g.lineStyle(1.5, 0x38bdf8, 0.7);
    for (let i = 0; i < 80; i++) {
      const rx = x - 50 + Math.random() * 100;
      const ry = y - 30 + Math.random() * 60;
      g.lineBetween(rx, ry, rx - 2, ry + 12);
    }

    // Heal nearby NPCs
    const nearby = Spatial.getNearby(x, y, 96);
    for (const npc of nearby) {
      npc.health = Math.min(npc.maxHealth, npc.health + 25);
      npc.hunger = Math.min(100, npc.hunger + 20);
    }

    scene.tweens.add({
      targets: [cloud, g],
      alpha: 0,
      y: '+=10',
      duration: 5000,
      onComplete: () => {
        cloud.destroy();
        g.destroy();
      },
    });
  }

  /** Meteor Strike: Explosion + camera shake. */
  private _castMeteor(scene: Phaser.Scene, chunkMgr: ChunkManager, x: number, y: number): void {
    const meteor = scene.add.circle(x - 120, y - 240, 16, 0xff4500).setDepth(4000);

    scene.tweens.add({
      targets: meteor,
      x: x,
      y: y,
      duration: 350,
      ease: 'Quad.easeIn',
      onComplete: () => {
        meteor.destroy();

        // Explosion impact
        const exp = scene.add.circle(x, y, 64, 0xff6600, 0.9).setDepth(3999);
        scene.tweens.add({
          targets: exp,
          scale: 1.8,
          alpha: 0,
          duration: 400,
          onComplete: () => exp.destroy(),
        });

        // Crater terraform to deep water / rock
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            this._terraformTile(chunkMgr, x + dx * TILE_SIZE, y + dy * TILE_SIZE, BiomeType.DEEP_WATER);
          }
        }

        // Damage NPCs
        const now2 = Date.now();
        const nearby = Spatial.getNearby(x, y, 100);
        for (const npc of nearby) {
          npc.health = Math.max(0, npc.health - 90);
          // Record catastrophic event in memory
          npc.memory.push({ type: 'meteor_impact', worldX: x, worldY: y, timestamp: now2, importance: 1.0 });
          if (npc.memory.length > 20) npc.memory.shift();
        }

        scene.cameras.main.shake(300, 0.02);
      },
    });
  }

  /** Blessing: Golden aura restoring 100% stats. */
  private _castBlessing(scene: Phaser.Scene, x: number, y: number): void {
    const aura = scene.add.circle(x, y, 48, 0xffd700, 0.6).setDepth(3000);

    const now3 = Date.now();
    const nearby = Spatial.getNearby(x, y, 128);
    for (const npc of nearby) {
      npc.health = npc.maxHealth;
      npc.energy = 100;
      npc.hunger = 100;
      npc.fatigue = 100;
      // Record divine blessing in memory
      npc.memory.push({ type: 'blessed', worldX: x, worldY: y, timestamp: now3, importance: 0.8 });
      if (npc.memory.length > 20) npc.memory.shift();
    }

    scene.tweens.add({
      targets: aura,
      scale: 1.5,
      alpha: 0,
      duration: 800,
      ease: 'Sine.easeOut',
      onComplete: () => aura.destroy(),
    });
  }
}

/** Global singleton export */
export const GodPowers = new GodPowerSystem();
