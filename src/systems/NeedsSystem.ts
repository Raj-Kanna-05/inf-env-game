// CHANGELOG
// v0.1 — Phase 3: NeedsSystem — Drives NPC decision making via needs (Hunger, Fatigue, Safety).
//         Utility AI scoring evaluates need urgency to select optimal action.
// v0.2 — Bug Fix: Removed Math.random() from evaluateBestAction — decisions are now deterministic
//         based on NPC state. This preserves AI reproducibility and avoids frame-rate sensitivity.
// v0.3 — Phase 4: Integrated Economy tasks. NPCs drop off resources at their capital and
//         gather new resources when their faction needs them.
// v0.4 — Bug Fix: Replaced instant hunger restore hack with real GATHER food behavior.
//         NPCs now pathfind to GRASSLAND/SHORE food tiles when hunger < 30.

import { type NPCState, type ActionType } from '../entities/NPC';
import { Factions } from './FactionManager';
import { Economy, ResourceType } from './EconomySystem';
import { distSq, chunkToWorld } from '../utils/CoordUtils';
import { CHUNK_PX } from '../config/GameConfig';

// ── Needs System Constants ────────────────────────────────────────────────────
const HUNGER_DRAIN_PER_SEC = 1.2;  // Hunger drops from 100 to 0 in ~80 seconds
const FATIGUE_DRAIN_PER_SEC = 1.0; // Fatigue drops while active
const REST_RECOVERY_PER_SEC = 15.0; // Rest restores energy/fatigue quickly

export class NeedsSystem {

  /**
   * Update dynamic needs for an NPC state over deltaSec.
   * Call once per NPC tick.
   */
  updateNeeds(npc: NPCState, deltaSec: number): void {
    // 1. Drain hunger
    npc.hunger = Math.max(0, npc.hunger - HUNGER_DRAIN_PER_SEC * deltaSec);

    // Starvation damages health when hunger hits 0
    if (npc.hunger <= 0) {
      npc.health = Math.max(0, npc.health - 2.5 * deltaSec);
    }

    // 2. Action-dependent energy / fatigue adjustments
    if (npc.currentAction === 'REST') {
      npc.energy = Math.min(100, npc.energy + REST_RECOVERY_PER_SEC * deltaSec);
      npc.fatigue = Math.min(100, npc.fatigue + REST_RECOVERY_PER_SEC * deltaSec);
    } else if (npc.currentAction === 'WANDER' || npc.currentAction === 'FLEE') {
      const multiplier = npc.currentAction === 'FLEE' ? 2.0 : 1.0;
      npc.energy = Math.max(0, npc.energy - FATIGUE_DRAIN_PER_SEC * multiplier * deltaSec);
      npc.fatigue = Math.max(0, npc.fatigue - FATIGUE_DRAIN_PER_SEC * multiplier * deltaSec);
    }
  }

  /**
   * Utility AI Decision Scoring:
   * Returns the most urgent ActionType based on NPC needs and Faction economy goals.
   */
  evaluateBestAction(npc: NPCState, getBiomeCallback?: (tx: number, ty: number) => number): ActionType {
    // Emergency 1: Low health / fleeing threat
    if (npc.currentAction === 'FLEE') return 'FLEE';

    // Need 1: Rest if energy/fatigue is critical (< 15)
    if (npc.energy < 15 || npc.fatigue < 15) {
      return 'REST';
    }

    // Need 2: Continue resting until energy recovers to 80+
    if (npc.currentAction === 'REST' && npc.energy < 80) {
      return 'REST';
    }

    // Need 3: Hunger critical — find a food source and GATHER it.
    // This replaces the old instant-restore hack with a real pathfinding task.
    if (npc.hunger < 30 && npc.currentAction !== 'GATHER' && getBiomeCallback) {
      const startTX = Math.floor(npc.worldX / 32);
      const startTY = Math.floor(npc.worldY / 32);
      const foodNode = Economy.findGatherTarget(startTX, startTY, 'food', getBiomeCallback, 20);
      if (foodNode) {
        npc.targetX = foodNode.tx * 32 + 16;
        npc.targetY = foodNode.ty * 32 + 16;
        npc.targetResource = 'food';
        npc.behaviorTimer = 2000; // 2 second eat time when arrived
        Economy.depleteTile(foodNode.tx, foodNode.ty);
        return 'GATHER';
      } else {
        // No food nearby — fallback: small flat restore so NPC doesn't immediately starve
        npc.hunger = Math.min(100, npc.hunger + 15);
        return 'WANDER';
      }
    }

    // Phase 4: Economy — Inventory Drop-off
    if (npc.factionId && (npc.inventory.wood > 0 || npc.inventory.stone > 0 || npc.inventory.food > 0)) {
      const faction = Factions.getFaction(npc.factionId);
      if (faction) {
        if (distSq(npc.worldX, npc.worldY, faction.capitalX, faction.capitalY) < 40 * 40) {
          // Arrived at capital — drop off resources
          if (npc.inventory.wood > 0)  Economy.addResource(faction.id, 'wood', npc.inventory.wood);
          if (npc.inventory.stone > 0) Economy.addResource(faction.id, 'stone', npc.inventory.stone);
          if (npc.inventory.food > 0)  Economy.addResource(faction.id, 'food', npc.inventory.food);
          npc.inventory.wood = 0;
          npc.inventory.stone = 0;
          npc.inventory.food = 0;
          npc.behaviorTimer = 2000;
          return 'IDLE';
        } else {
          // Move to capital
          npc.targetX = faction.capitalX;
          npc.targetY = faction.capitalY;
          return 'WANDER'; // Use WANDER as a generic 'Walk' state
        }
      }
    }

    // Phase 4: Economy — Task Assignment (Gathering)
    if (npc.factionId && npc.energy > 60 && npc.currentAction !== 'GATHER' && npc.currentAction !== 'BUILD' && getBiomeCallback) {
       const faction = Factions.getFaction(npc.factionId);
       if (faction) {
         const inv = Economy.getInventory(faction.id);
         let neededResource: ResourceType | null = null;
         
         // Simple prioritization logic
         if (inv.wood < 50) neededResource = 'wood';
         else if (inv.stone < 50) neededResource = 'stone';
         else if (inv.food < 100) neededResource = 'food';

         if (neededResource) {
           const startTX = Math.floor(npc.worldX / 32);
           const startTY = Math.floor(npc.worldY / 32);
           const targetNode = Economy.findGatherTarget(startTX, startTY, neededResource, getBiomeCallback, 15);
           
           if (targetNode) {
             npc.targetX = targetNode.tx * 32 + 16;
             npc.targetY = targetNode.ty * 32 + 16;
             npc.targetResource = neededResource;
             npc.behaviorTimer = 3000; // 3 second gather time when arrived
             Economy.depleteTile(targetNode.tx, targetNode.ty);
             return 'GATHER';
           }
         }
       }
    }

    // Default: Prefer WANDER; switch to IDLE deterministically based on energy level.
    // High energy = prefer wandering; low-ish energy = more resting/idling.
    // Uses a stepped threshold instead of Math.random() for reproducibility.
    return npc.energy > 40 ? 'WANDER' : 'IDLE';
  }
}

/** Global singleton export */
export const Needs = new NeedsSystem();
