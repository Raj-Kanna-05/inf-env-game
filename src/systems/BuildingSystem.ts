// CHANGELOG
// v0.1 — Phase 4: BuildingSystem — Factions construct buildings automatically
//         when resource thresholds are met. Places them in a spiral around capital.
// v0.2 — Bug Fix: Replaced Math.random() structure IDs with sequential counter (Rule 3).
//         Feature: Emit 'building:constructed' EventBus event for future ChroniclePanel.

import Phaser from 'phaser';
import { Structure, StructureType } from '../entities/Structure';
import { Factions, type Faction } from './FactionManager';
import { Economy } from './EconomySystem';
import { EventBus } from '../utils/EventBus';

export class BuildingSystem {
  private readonly scene: Phaser.Scene;
  private structures: Structure[] = [];

  /** Sequential counter — avoids Math.random() (Rule 3: Deterministic Everything). */
  private nextStructId = 0;

  private updateTimer = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  update(deltaMs: number): void {
    this.updateTimer += deltaMs;
    // Only check every 2 seconds to save performance
    if (this.updateTimer < 2000) return;
    this.updateTimer = 0;

    for (const faction of Factions.allFactions) {
       this._evaluateFactionBuilds(faction);
    }
  }

  destroy(): void {
    for (const s of this.structures) {
      s.destroy();
    }
    this.structures = [];
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _evaluateFactionBuilds(faction: Faction): void {
     // Count current structures for this faction
     let campfires = 0, huts = 0, farms = 0, walls = 0;
     for (const s of this.structures) {
       if (s.state.factionId === faction.id) {
         if (s.state.type === 'campfire') campfires++;
         else if (s.state.type === 'hut') huts++;
         else if (s.state.type === 'farm') farms++;
         else if (s.state.type === 'wall') walls++;
       }
     }
     
     // 1. Need a campfire first (Center of village)
     if (campfires === 0) {
       if (Economy.hasResources(faction.id, { wood: 50 })) {
         Economy.spendResources(faction.id, { wood: 50 });
         this._build(faction, 'campfire', faction.capitalX, faction.capitalY);
       }
       return; // Only build one thing per tick
     }
     
     // 2. Build huts (up to 5)
     if (huts < 5) {
       if (Economy.hasResources(faction.id, { wood: 40 })) {
         Economy.spendResources(faction.id, { wood: 40 });
         const offset = this._getPlacementOffset(huts + 1);
         this._build(faction, 'hut', faction.capitalX + offset.x, faction.capitalY + offset.y);
       }
       return;
     }
     
     // 3. Build farms (up to 3)
     if (farms < 3) {
       if (Economy.hasResources(faction.id, { wood: 20, food: 30 })) {
         Economy.spendResources(faction.id, { wood: 20, food: 30 });
         const offset = this._getPlacementOffset(huts + farms + 2);
         this._build(faction, 'farm', faction.capitalX + offset.x, faction.capitalY + offset.y);
       }
       return;
     }
  }
  
  private _build(faction: Faction, type: StructureType, x: number, y: number): void {
    const id = `struct_${++this.nextStructId}`;
    const s = new Structure(this.scene, id, type, faction.id, faction.color, x, y);
    this.structures.push(s);
    // Notify other systems (ChroniclePanel will listen to this in Phase 4)
    EventBus.emit('building:constructed', { type, factionId: faction.id, factionName: faction.name, worldX: x, worldY: y });
  }
  
  private _getPlacementOffset(index: number): { x: number, y: number } {
     // Spiral offset around the capital
     const angle = index * Math.PI * 0.7; // golden angle-ish spread
     const dist = 32 + index * 12; // spread outwards
     return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist };
  }
}
