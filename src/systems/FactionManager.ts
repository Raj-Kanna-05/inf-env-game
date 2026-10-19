// CHANGELOG
// v0.1 — Phase 3: FactionManager — Faction & Tribe identity system.
//         Auto-groups NPCs into local tribes based on home chunk.
//         Tracks faction names, colors, territory chunks, and diplomacy relations.
//         Serves as the foundation for Phase 6 Civilization Campaign integration.

import { chunkToWorld } from '../utils/CoordUtils';

export type DiplomacyRelation = 'NEUTRAL' | 'ALLIED' | 'HOSTILE';

export interface Faction {
  readonly id:       string;
  readonly name:     string;
  readonly color:    number;        // Hex color for banners & UI
  readonly civ_id?:  string;        // Nullable hook for Phase 6 Historical Civs
  capitalX:          number;        // World-pixel center
  capitalY:          number;
  territory:         Set<string>;   // Set of chunk keys ("cx,cy") owned
  members:           Set<string>;   // Set of NPC IDs belonging to this faction
  relations:         Map<string, DiplomacyRelation>; // targetFactionId -> relation
}

// Pre-generated cool faction name prefixes & suffixes
const FACTION_PREFIXES = ['Solari', 'Iron', 'Verdant', 'Shadow', 'Frost', 'Storm', 'Ember', 'Golden'];
const FACTION_SUFFIXES = ['Tribe', 'Clan', 'Kingdom', 'Dominion', 'Alliance', 'Covenant'];

// Pre-generated distinct faction banner colors
const FACTION_COLORS = [
  0xe74c3c, // Ruby Crimson
  0x3498db, // Sapphire Blue
  0x2ecc71, // Emerald Green
  0xf1c40f, // Amber Gold
  0x9b59b6, // Amethyst Purple
  0xe67e22, // Topaz Orange
  0x1abc9c, // Turquoise
];

export class FactionManager {
  private readonly factions = new Map<string, Faction>();
  private readonly npcFactionMap = new Map<string, string>(); // npcId -> factionId
  private readonly chunkFactionMap = new Map<string, string>(); // chunkKey -> factionId

  private colorIndex = 0;

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Assign an NPC to a faction based on home chunk coordinates.
   * Creates a new Faction if one does not exist for that home chunk yet.
   */
  assignNPCToFaction(npcId: string, homeCX: number, homeCY: number): Faction {
    const chunkKey = `${homeCX},${homeCY}`;
    let factionId = this.chunkFactionMap.get(chunkKey);

    if (!factionId) {
      // Create new faction for this territory
      factionId = `faction_${homeCX}_${homeCY}`;
      const prefix = FACTION_PREFIXES[Math.abs(homeCX * 7 + homeCY * 13) % FACTION_PREFIXES.length];
      const suffix = FACTION_SUFFIXES[Math.abs(homeCX * 3 + homeCY * 17) % FACTION_SUFFIXES.length];
      const name = `${prefix} ${suffix}`;
      const color = FACTION_COLORS[this.colorIndex % FACTION_COLORS.length];
      this.colorIndex++;

      const origin = chunkToWorld(homeCX, homeCY);

      const newFaction: Faction = {
        id: factionId,
        name,
        color,
        capitalX: origin.x + 256,
        capitalY: origin.y + 256,
        territory: new Set([chunkKey]),
        members: new Set([npcId]),
        relations: new Map(),
      };

      this.factions.set(factionId, newFaction);
      this.chunkFactionMap.set(chunkKey, factionId);
    }

    const faction = this.factions.get(factionId)!;
    faction.members.add(npcId);
    this.npcFactionMap.set(npcId, factionId);

    return faction;
  }

  /** Get faction for an NPC by ID. */
  getFactionByNPCId(npcId: string): Faction | undefined {
    const factionId = this.npcFactionMap.get(npcId);
    return factionId ? this.factions.get(factionId) : undefined;
  }

  /** Get faction by faction ID. */
  getFaction(factionId: string): Faction | undefined {
    return this.factions.get(factionId);
  }

  /** Remove an NPC from their faction (on death/despawn). */
  removeNPC(npcId: string): void {
    const factionId = this.npcFactionMap.get(npcId);
    if (factionId) {
      const faction = this.factions.get(factionId);
      if (faction) {
        faction.members.delete(npcId);
        // If faction has no members left, clean up
        if (faction.members.size === 0) {
          for (const cKey of faction.territory) {
            this.chunkFactionMap.delete(cKey);
          }
          this.factions.delete(factionId);
        }
      }
      this.npcFactionMap.delete(npcId);
    }
  }

  /** Total number of active factions. */
  get count(): number { return this.factions.size; }

  /** All active factions iterator. */
  get allFactions(): IterableIterator<Faction> { return this.factions.values(); }
}

/** Global singleton export */
export const Factions = new FactionManager();
