// CHANGELOG
// v0.1 - Phase 4 Sprint D: CombatSystem - Faction-vs-faction skirmish system.
//         Runs every COMBAT_TICK_MS. Auto-marks factions as HOSTILE when their
//         NPCs are physically close. Attacker deals damage, defender may flee.
//         Emits 'combat:skirmish' for ChroniclePanel. Dead NPCs cleaned up by
//         NPCScheduler's existing health === 0 despawn check.
// v0.2 - Sprint E: Record attacks in RelationshipSystem so defenders build personal
//         fear of their attacker, driving individual FLEE behavior.

import { Spatial } from './SpatialGrid';
import { Factions, type DiplomacyRelation } from './FactionManager';
import { EventBus } from '../utils/EventBus';
import { Relationships } from './RelationshipSystem';
import type { NPCState } from '../entities/NPC';

// -- Constants -----------------------------------------------------------------
/** How often (ms) the combat system evaluates faction pairs. */
const COMBAT_TICK_MS = 3000;

/** World-px radius within which NPCs of different factions can engage. */
const COMBAT_RADIUS = 160;

/** World-px radius used to count whether two factions are competing over the same zone. */
const HOSTILITY_RADIUS = 600;

/** Minimum enemy NPCs in HOSTILITY_RADIUS before a HOSTILE relation is auto-set. */
const HOSTILITY_THRESHOLD = 2;

/** Damage dealt per successful hit. */
const ATTACK_DAMAGE = 25;

// -- CombatSystem --------------------------------------------------------------
export class CombatSystem {
  private timer = 0;

  /** Call once per frame. */
  update(deltaMs: number): void {
    this.timer += deltaMs;
    if (this.timer < COMBAT_TICK_MS) return;
    this.timer = 0;
    this._evaluateCombat();
  }

  // -- Private -----------------------------------------------------------------

  private _evaluateCombat(): void {
    const factionList = [...Factions.allFactions];
    if (factionList.length < 2) return;

    for (let i = 0; i < factionList.length; i++) {
      for (let j = i + 1; j < factionList.length; j++) {
        const fA = factionList[i];
        const fB = factionList[j];

        const npcsA = this._getFactionNPCsNear(fA.id, fA.capitalX, fA.capitalY);
        const npcsB = this._getFactionNPCsNear(fB.id, fB.capitalX, fB.capitalY);

        if (npcsA.length === 0 || npcsB.length === 0) continue;

        // Auto-assign HOSTILE if competing for the same zone
        const relAB = fA.relations.get(fB.id) ?? 'NEUTRAL';
        if (relAB === 'NEUTRAL') {
          const bNearA = this._countNPCsNear(npcsB, fA.capitalX, fA.capitalY, HOSTILITY_RADIUS);
          const aNearB = this._countNPCsNear(npcsA, fB.capitalX, fB.capitalY, HOSTILITY_RADIUS);
          if (bNearA >= HOSTILITY_THRESHOLD || aNearB >= HOSTILITY_THRESHOLD) {
            this._setRelation(fA.id, fB.id, 'HOSTILE');
            this._setRelation(fB.id, fA.id, 'HOSTILE');
          }
        }

        if ((fA.relations.get(fB.id) ?? 'NEUTRAL') === 'HOSTILE') {
          this._runSkirmish(fA.id, fA.name, npcsA, fB.id, fB.name, npcsB);
        }
      }
    }
  }

  private _getFactionNPCsNear(factionId: string, cx: number, cy: number): NPCState[] {
    const nearby = Spatial.getNearby(cx, cy, HOSTILITY_RADIUS * 1.5);
    return nearby.filter(n => n.factionId === factionId);
  }

  private _countNPCsNear(npcs: NPCState[], cx: number, cy: number, radius: number): number {
    const r2 = radius * radius;
    return npcs.filter(n => {
      const dx = n.worldX - cx;
      const dy = n.worldY - cy;
      return dx * dx + dy * dy < r2;
    }).length;
  }

  private _runSkirmish(
    fAId: string, fAName: string, npcsA: NPCState[],
    fBId: string, fBName: string, npcsB: NPCState[],
  ): void {
    void fAId; void fBId;
    this._attackNearest(npcsA, npcsB, fAName, fBName);
    this._attackNearest(npcsB, npcsA, fBName, fAName);
  }

  private _attackNearest(
    attackers: NPCState[],
    defenders: NPCState[],
    attackerFactionName: string,
    defenderFactionName: string,
  ): void {
    const alreadyHit = new Set<string>();

    for (const attacker of attackers) {
      if (attacker.currentAction === 'FLEE' || attacker.health <= 0) continue;

      let nearest: NPCState | null = null;
      let nearestDist2 = COMBAT_RADIUS * COMBAT_RADIUS;

      for (const defender of defenders) {
        if (defender.health <= 0 || alreadyHit.has(defender.id)) continue;
        const dx = defender.worldX - attacker.worldX;
        const dy = defender.worldY - attacker.worldY;
        const d2 = dx * dx + dy * dy;
        if (d2 < nearestDist2) {
          nearest = defender;
          nearestDist2 = d2;
        }
      }

      if (!nearest) continue;

      nearest.health = Math.max(0, nearest.health - ATTACK_DAMAGE);
      alreadyHit.add(nearest.id);

      // Record personal fear: defender fears this specific attacker going forward
      Relationships.recordAttack(attacker.id, nearest.id);

      if (nearest.health > 0) {
        nearest.currentAction = 'FLEE';
        nearest.targetX = attacker.worldX;
        nearest.targetY = attacker.worldY;
        nearest.memory.push({
          type: 'attacked_by_enemy',
          worldX: attacker.worldX,
          worldY: attacker.worldY,
          timestamp: Date.now(),
          importance: 0.85,
        });
        if (nearest.memory.length > 20) nearest.memory.shift();
      }

      EventBus.emit('combat:skirmish', {
        attackerFactionName,
        defenderFactionName,
        damage: ATTACK_DAMAGE,
        worldX: nearest.worldX,
        worldY: nearest.worldY,
        defenderDied: nearest.health <= 0,
      });
    }
  }

  private _setRelation(fromId: string, toId: string, rel: DiplomacyRelation): void {
    const faction = Factions.getFaction(fromId);
    if (faction) faction.relations.set(toId, rel);
  }
}

/** Global singleton export */
export const Combat = new CombatSystem();
