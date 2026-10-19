// CHANGELOG
// v0.1 — Phase 3 Sprint E: RelationshipSystem — Per-NPC-pair trust/fear scores.
//         Same-faction proximity slowly builds trust. Being attacked installs fear.
//         High fear of a specific NPC makes the victim flee from them specifically.
//         Integrates with NeedsSystem: feared NPC nearby → override to FLEE.
//         Trust score: -1.0 (max fear) to +1.0 (max trust). Default: 0 (neutral).

import type { NPCState } from '../entities/NPC';

// ── Constants ─────────────────────────────────────────────────────────────────
/** Score below this → the NPC actively flees from the feared entity. */
const FEAR_FLEE_THRESHOLD = -0.4;

/** Trust gain per second when two same-faction NPCs are nearby and calm. */
const TRUST_GAIN_PER_SEC = 0.005;

/** Fear penalty applied immediately when an NPC is attacked. */
const ATTACK_FEAR_PENALTY = -0.55;

/** Passive decay toward neutral per second (relationships fade without reinforcement). */
const DECAY_RATE = 0.001;

// ── RelationshipSystem ────────────────────────────────────────────────────────
class RelationshipSystemClass {
  /**
   * npcId → Map<otherNpcId, score>
   * Scores are stored lazily — only created when a relationship is formed.
   */
  private readonly scores = new Map<string, Map<string, number>>();

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Get the relationship score between two NPCs.
   * Returns 0 (neutral) if no relationship has been recorded yet.
   */
  get(fromId: string, toId: string): number {
    return this.scores.get(fromId)?.get(toId) ?? 0;
  }

  /**
   * Set (or update) the relationship score between two NPCs.
   * Clamped to [-1, 1].
   */
  set(fromId: string, toId: string, score: number): void {
    if (!this.scores.has(fromId)) this.scores.set(fromId, new Map());
    this.scores.get(fromId)!.set(toId, Math.max(-1, Math.min(1, score)));
  }

  /** Adjust score by a delta. Clamped to [-1, 1]. */
  adjust(fromId: string, toId: string, delta: number): void {
    this.set(fromId, toId, this.get(fromId, toId) + delta);
  }

  /**
   * Record that `victimId` was attacked by `attackerId`.
   * Victim develops fear of attacker. Attacker loses trust in victim (they fought back).
   */
  recordAttack(attackerId: string, victimId: string): void {
    this.adjust(victimId, attackerId, ATTACK_FEAR_PENALTY);
    // Mild reciprocal — attacker also views victim as a threat
    this.adjust(attackerId, victimId, ATTACK_FEAR_PENALTY * 0.3);
  }

  /**
   * Build trust between two NPCs of the same faction who are nearby and calm.
   * Call once per NPC tick for close same-faction pairs.
   */
  buildTrust(npcAId: string, npcBId: string, deltaSec: number): void {
    const gain = TRUST_GAIN_PER_SEC * deltaSec;
    this.adjust(npcAId, npcBId, gain);
    this.adjust(npcBId, npcAId, gain);
  }

  /**
   * Check if `npcId` is afraid of `otherId` enough to flee.
   */
  isFearful(npcId: string, otherId: string): boolean {
    return this.get(npcId, otherId) <= FEAR_FLEE_THRESHOLD;
  }

  /**
   * Returns the ID of the most-feared NPC within a candidate list,
   * or null if none cross the flee threshold.
   */
  getMostFeared(npcId: string, candidates: NPCState[]): NPCState | null {
    let worstScore = FEAR_FLEE_THRESHOLD;
    let mostFeared: NPCState | null = null;
    for (const c of candidates) {
      const score = this.get(npcId, c.id);
      if (score <= worstScore) {
        worstScore = score;
        mostFeared = c;
      }
    }
    return mostFeared;
  }

  /**
   * Passive decay tick — run once per NPC update.
   * Scores drift toward 0 over time if not reinforced.
   */
  decay(npcId: string, deltaSec: number): void {
    const map = this.scores.get(npcId);
    if (!map) return;
    for (const [otherId, score] of map) {
      if (Math.abs(score) < 0.005) {
        map.delete(otherId); // Remove near-neutral scores
      } else {
        map.set(otherId, score > 0
          ? score - DECAY_RATE * deltaSec
          : score + DECAY_RATE * deltaSec,
        );
      }
    }
    if (map.size === 0) this.scores.delete(npcId);
  }

  /** Clean up all relationships for a despawned NPC. */
  removeNPC(npcId: string): void {
    this.scores.delete(npcId);
    // Remove this NPC from others' maps too
    for (const map of this.scores.values()) {
      map.delete(npcId);
    }
  }

  /** Full reset. */
  reset(): void {
    this.scores.clear();
  }
}

/** Global singleton export */
export const Relationships = new RelationshipSystemClass();
