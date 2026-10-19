# MASTER PLAN — Infinite World God Sandbox
> **AI Handoff Document** — Written so any AI or developer can pick up exactly where we left off.  
> Last updated: 2026-08-26 | Phase 1 complete, Phase 2 starting.

---

## 🔖 HOW TO READ THIS DOCUMENT

If you are a new AI or developer taking over this project:
1. Read **Section 1** — understand what is already built.
2. Read **Section 2** — understand the full long-term vision.
3. Read **Section 3** — understand architectural decisions that must never be violated.
4. Read **Section 4** — find the current phase and start there.
5. Check **Section 5** for the civilization campaign plan (most ambitious feature).

---

## 1. CURRENT STATE (Phase 1 — COMPLETE ✅)

### Tech Stack
- **Phaser 3** (^3.80.1) — game engine / renderer
- **TypeScript** (^5.3.3) — language
- **Vite** (^5.1.4) — dev server / bundler
- **simplex-noise** (^4.0.1) — terrain noise

### What Is Built and Working
| Feature | File | Status |
|---|---|---|
| Infinite chunk streaming | `src/world/ChunkManager.ts` | ✅ Done |
| Procedural terrain (3-layer noise) | `src/world/ChunkGenerator.ts`, `src/world/Biome.ts` | ✅ Done |
| 10 biome types | `src/config/BiomeConfig.ts` | ✅ Done |
| God-mode camera (pan + zoom) | `src/systems/CameraSystem.ts` | ✅ Done |
| Keyboard input (WASD + Shift sprint) | `src/systems/InputSystem.ts` | ✅ Done |
| NPC spawning + lifecycle | `src/systems/NPCScheduler.ts`, `src/entities/NPC.ts` | ✅ Done |
| 5 NPC behaviors | `src/systems/NPCBehaviors.ts` | ✅ Done |
| F3 debug overlay (glassmorphism UI) | `src/ui/DebugOverlay.ts` | ✅ Done |
| EventBus decoupling | `src/utils/EventBus.ts` | ✅ Done |
| Coordinate math utilities | `src/utils/CoordUtils.ts` | ✅ Done |
| Seeded noise (Mulberry32 PRNG) | `src/world/SeededNoise.ts` | ✅ Done |

### Key Constants (src/config/GameConfig.ts)
```
TILE_SIZE = 32px
CHUNK_TILES = 16
CHUNK_PX = 512px
RENDER_DIST = 3 (7x7 = 49 chunks)
UNLOAD_DIST = 5
WORLD_SEED = 42069
CAMERA_SPEED = 600 px/s
NPC_MAX = 300
NPC_TICK_BATCH = 8
```

### NPC Archetypes
- `villager` — golden yellow, spawns in Grassland
- `wanderer` — sky blue, spawns in Forest/Desert/Tundra
- `animal` — brown, spawns in Shore/Swamp

### NPC Behavior States
`IDLE -> WANDER -> REST` (energy cycle). `FLEE` on threat. `FOLLOW` for groups.

---

## 2. FULL VISION (All Phases)

### Phase 1 — Foundation (COMPLETE)
_(See above)_

### Phase 2 — World Detail (IN PROGRESS)
- Pixel-art tile sprites per biome (replacing flat color rectangles)
- Decoration layer: trees, rocks, flowers, cacti placed via deterministic hash
- Water tile shimmer animation
- Collision for solid tiles (Mountain, Snow Peak, deep water)
- Biome edge blending / transition tiles
- Mini-map (corner HUD showing surrounding area)
- Points of interest: ruins, caves, shrines (rare, seeded placements)
- **Bitmask Auto-Tiling (Marching Squares)**: Smooth organic coastlines and cliff edges instead of square tile staircases.
- **Atmospheric Day/Night Cycle & Shadows**: Dynamic sun angle with soft drop shadows (`setShadow()`), warm dusk color filters, and nighttime torch/campfire light radial overlays.
- **Ambient Particle FX**: Floating forest pollen, sandstorms in Deserts, snowfall in Tundra, and white wave foam lapping along coastlines.

**Forward-compat notes for Phase 2:**
- Keep `TerrainProvider` concept in mind — do NOT hardcode noise calls directly into renderers; keep generation behind `ChunkGenerator` so it can be swapped later.
- Every decoration placed must use a **deterministic hash** (not Math.random()) so it regenerates identically.
- Add `MapMode` enum to `GameConfig.ts` now: `PROCEDURAL | CAMPAIGN` (even if unused until Phase 6).

### Phase 3 — Intelligent NPCs
- NPC memory with time-decay (`MemoryEntry[]` array already seeded in NPC.ts)
- Needs system: hunger, thirst, safety (drives behavior selection)
- **Faction / tribe identity** — CRITICAL: design `Faction` with a `civ_id` field for Phase 6
- NPC daily schedules (time-of-day behavior switching)
- Utility AI scoring for decision making (weighted sum of need urgency)
- NPC relationships: trust / fear per NPC pair
- NPC persistence across chunk unload/reload (store in a global NPC registry)
- **Spatial Hash Grid (`SpatialGrid.ts`)**: O(1) entity proximity lookups allowing 1000+ NPCs to run AI without FPS drops.

**Forward-compat notes for Phase 3:**
- `Faction` must include: `id`, `name`, `color`, `civ_id?` (nullable civilization owner), `territory: Set<string>` (chunk keys), `capital?: {worldX, worldY}`
- Make the faction system a standalone `FactionManager` that the civilization layer can extend later.

### Phase 4 — Living World (WorldBox-Inspired)
- Day / night cycle with lighting overlay
- Weather per biome (rain in Forest/Swamp, snow in Tundra, sandstorm in Desert)
- God powers: fire, flood, meteor, plague, blessing
- **God Toolbar UI (`GodToolbar.ts`)**: Interactive bottom brush bar (Terraform biomes, Lightning, Fire, Rain, Meteor, Blessing, Plague, NPC/Resource spawners).
- Village formation: NPCs cluster, buildings placed procedurally
- **Village & Building Construction (`BuildingSystem.ts`)**: Resource gathering (Wood/Stone) -> Campfires -> Huts -> Farms -> Palisade Walls -> Castles.
- Economy: resource nodes (wood, stone, food), gathering, trade between factions
- Combat system: faction vs. faction battles
- Dynamic world events: migrations, famines, plagues
- **Live Chronicle & Inspector (`ChroniclePanel.ts`)**: Click any NPC/structure for a detailed biography panel; scrollable live world event history log.

**Forward-compat notes for Phase 4:**
- When building village formation, villages must have a `faction_id` and `civ_id?` owner.
- Combat system must be designed as faction-vs-faction (not just individual NPC fights).
- Resource nodes must use deterministic placement (same as decorations) for reproducibility.

### Phase 5 — Persistence & Scale
- Save / load via **IndexedDB** (browser, no backend needed)
- Persistent NPC state (NPCs survive chunk unloads via global registry)
- Persistent faction / civilization state
- Persistent player-placed structures and god-power effects
- Object pooling for large explored worlds
- Optional Electron desktop wrapper

**Forward-compat notes for Phase 5:**
- Save schema must include: `world_seed`, `map_mode`, `npc_registry`, `faction_registry`, `civ_registry`, `structure_registry`, `event_log`.
- Civilization state (territory, relations, population) must be serializable.

### Phase 6 — Civilization Campaign (THE BIG FEATURE)
_(See Section 5 for full details)_

---

## 3. ARCHITECTURAL RULES (NEVER VIOLATE THESE)

### Rule 1: Append-First Policy
Every `.ts` file starts with a `// CHANGELOG` block. New features are **appended below** existing code with a changelog entry. Do not rewrite existing code unless fixing a bug.

### Rule 2: No Direct Cross-System Imports
Systems communicate via `EventBus` only. `ChunkManager` must not import `NPCScheduler` and vice versa. Add new event types to `EventBus.ts` as needed.

### Rule 3: Deterministic Everything
Any world element (tile, decoration, POI, resource node) that is part of the terrain must be placed using a **deterministic hash** derived from chunk coordinates + world seed. Never use `Math.random()` for world generation.

### Rule 4: TerrainProvider Abstraction (Phase 2+)
`ChunkGenerator` must call noise through a provider interface so it can be swapped for a real-world data sampler in Phase 6. Do not inline noise calls into rendering code.

### Rule 5: Faction-First NPC Design (Phase 3+)
All NPC group logic must go through `FactionManager`. Individual NPC AI is fine to be standalone, but group decisions (war, trade, migration) must be faction-level.

### Rule 6: MapMode-Aware Systems (Phase 2+)
Any system that touches terrain data must check `MapMode` when it is introduced. Procedural and Campaign modes must use the same downstream simulation code.

---

## 4. PHASE 2 — IMPLEMENTATION CHECKLIST

### 4.1 TerrainProvider Abstraction (DO FIRST)
- [ ] Create `src/world/TerrainProvider.ts` with interface + ProceduralTerrainProvider class
- [ ] Update `ChunkGenerator.ts` to accept a TerrainProvider instead of calling noise directly
- [ ] Add `MapMode` enum to `GameConfig.ts`

### 4.2 Tile Sprites (Pixel Art)
- [ ] Generate pixel-art tile sprites for all 10 biomes (32x32px each)
- [ ] Create `src/world/TileSprite.ts` — maps BiomeType to sprite key
- [ ] Update `ChunkGenerator.ts` to render sprites instead of flat rectangles
- [ ] Handle sprite atlas loading in `WorldScene.ts` preload

### 4.3 Decoration Layer
- [ ] Create `src/world/DecorationGenerator.ts`
  - Input: chunk coords + seed -> list of {localTileX, localTileY, type}
  - Use deterministic hash: hash(worldTileX, worldTileY, seed) -> 0-1
  - Decoration types per biome:
    - GRASSLAND: grass_tuft, flower_red, flower_yellow, small_rock
    - FOREST: tree_oak, tree_pine, mushroom, log
    - DESERT: cactus, dead_bush, sand_dune, rock_formation
    - TUNDRA: snow_rock, dead_tree, ice_crystal
    - SWAMP: dead_tree, reed, mud_pool
    - SHORE: seashell, beach_rock, driftwood
    - MOUNTAIN: boulder, cliff_edge
    - SNOW_PEAK: snow_pile, ice_shard
- [ ] Render decorations as Phaser sprites on top of terrain

### 4.4 Water Animation
- [ ] Add `src/world/WaterAnimator.ts`
- [ ] Use sine-wave color oscillation on WATER + DEEP_WATER tiles
- [ ] Subtle: +/-3-5 brightness ripple every ~2 seconds

### 4.5 Collision
- [ ] Create `src/systems/CollisionSystem.ts`
- [ ] Solid tiles: MOUNTAIN, SNOW_PEAK, DEEP_WATER (NPCs cannot enter)
- [ ] Soft barriers: WATER tiles slow NPC movement (50% speed)
- [ ] Register solid tiles in a Set<string> keyed by "worldTileX,worldTileY"
- [ ] NPCs check CollisionSystem before moving (update NPCBehaviors.ts)

### 4.6 Biome Edge Blending
- [ ] Add blending logic in ChunkGenerator.ts
- [ ] When a tile's neighbor is a different biome, blend the edge pixel strip

### 4.7 Mini-Map
- [ ] Create `src/ui/MiniMap.ts`
- [ ] Render 1px-per-tile overview in 200x150px HUD canvas (bottom-right corner)
- [ ] Update as camera moves — show camera viewport rectangle
- [ ] Biome colors from BIOME_VISUALS

### 4.8 Points of Interest
- [ ] Create `src/world/POIGenerator.ts`
- [ ] Spawn rate: ~1 POI per 20x20 chunk grid (rare)
- [ ] Types: ancient_ruin, cave_entrance, shrine, abandoned_camp
- [ ] Deterministic placement: hash(chunkX*7+chunkY*13, seed) < POI_THRESHOLD
- [ ] Visual: unique sprite + glow effect
- [ ] Emit `poi:discovered` event when camera enters range

---

## 5. CIVILIZATION CAMPAIGN — FULL DESIGN

### 5.1 Overview

The game supports TWO modes, both sharing the same civilization simulation layer:

```
CIVILIZATION LAYER (shared)
   CivManager, FactionManager, DiplomacySystem, WarSystem
   TerritoryMap, HistoricalEventLog, CampaignTimeline

MODE A: OPEN WORLD          |  MODE B: CAMPAIGN (REAL MAP)
Procedural infinite terrain  |  Real-world elevation + biome data
Random/player-placed civs    |  Historical starting positions
Emergent sandbox behavior    |  Scripted history + player intervention
```

### 5.2 TerrainProvider Interface

```typescript
// src/world/TerrainProvider.ts
export interface TerrainProvider {
  getBiome(worldTileX: number, worldTileY: number): BiomeType;
  getElevation(worldTileX: number, worldTileY: number): number;
  getMoisture(worldTileX: number, worldTileY: number): number;
  getTemperature(worldTileX: number, worldTileY: number): number;
}

// Implementation A — procedural (what we currently have)
export class ProceduralTerrainProvider implements TerrainProvider { ... }

// Implementation B — real world data (for Campaign mode)
export class RealWorldTerrainProvider implements TerrainProvider { ... }
```

### 5.3 MapMode Enum

```typescript
// src/config/GameConfig.ts (append in Phase 2)
export enum MapMode {
  PROCEDURAL = 'PROCEDURAL',
  CAMPAIGN   = 'CAMPAIGN',
}
export const CURRENT_MAP_MODE: MapMode = MapMode.PROCEDURAL;
```

### 5.4 Real World Map Data

For Campaign Mode:
- **Source**: Natural Earth dataset (free, no API key, offline-capable)
- **Format**: Pre-processed JSON tileset (elevation + biome per tile)
- **Resolution**: 1 tile = ~50km real-world (configurable)
- **Storage**: `public/data/real_world_tiles.json`
- **Coordinate conversion**:
  - worldTileX = (longitude + 180) / 360 * WORLD_TILE_WIDTH
  - worldTileY = (90 - latitude) / 180 * WORLD_TILE_HEIGHT

### 5.5 Civilization Definition Schema

```typescript
interface Civilization {
  id: string;
  name: string;
  color: number;                         // Hex for territory overlay
  startLat?: number;                     // Campaign mode starting lat
  startLon?: number;                     // Campaign mode starting lon
  startWorldX?: number;                  // Open World mode starting X
  startWorldY?: number;                  // Open World mode starting Y
  traits: {
    aggression:       number;            // 0-1
    expansion:        number;            // 0-1
    diplomacy:        number;            // 0-1
    tradeAffinity:    number;            // 0-1
    militaryStrength: number;            // 0-1
  };
  historicalEvents?: HistoricalEvent[];  // Campaign mode only
}

interface HistoricalEvent {
  year: number;
  type: 'war' | 'treaty' | 'expansion' | 'collapse' | 'discovery';
  description: string;
  target_civ_id?: string;
  data?: unknown;
}
```

### 5.6 Pre-Defined Historical Civilizations

| Civilization | Start Location | Period | Key Traits |
|---|---|---|---|
| Roman Empire | Rome, Italy (41.9N 12.5E) | 509 BC - 476 AD | High aggression + expansion |
| Ancient Egypt | Nile Delta (30.0N 31.2E) | 3100 BC - 30 BC | Low aggression, high trade |
| Mongol Empire | Mongolia (47.9N 106.9E) | 1206 AD - 1368 AD | Extreme aggression + expansion |
| Han Dynasty | Yellow River (34.8N 113.6E) | 206 BC - 220 AD | Moderate all, high trade |
| Greek City-States | Athens (37.9N 23.7E) | 800 BC - 146 BC | Internal conflict mechanic |
| Persian Empire | Persepolis (29.9N 52.9E) | 550 BC - 330 BC | High expansion + trade |
| Ottoman Empire | Constantinople (41.0N 28.9E) | 1299 AD - 1922 AD | High aggression, strong navy |
| British Empire | London (51.5N 0.1W) | 1583 AD - 1997 AD | High trade + expansion, naval |
| Aztec Empire | Tenochtitlan (19.4N 99.1W) | 1428 AD - 1521 AD | High aggression, sacrificial economy |
| Maurya Empire | Pataliputra (25.6N 85.1E) | 321 BC - 185 BC | High expansion, Buddhist peace phase |

### 5.7 Civilization AI Loop

```
Every N game ticks (configurable: 1x realtime or fast-forward):
  For each Civilization:
    1. ASSESS  — count population, territory, resources, threats
    2. DECIDE  — utility AI: war vs. expand vs. trade vs. consolidate
    3. ACT     — issue orders to faction NPCs: march, build, trade
    4. EVENT   — check historical event triggers (Campaign mode only)
    5. LOG     — append to HistoricalEventLog for timeline playback
```

### 5.8 God Interaction in Campaign Mode

- Watch history unfold in real-time or fast-forward (1x, 5x, 10x, 50x, pause)
- Drop meteors on Rome, cause the Black Plague, flood Egypt
- Bless a civilization with instant tech advancement
- Trigger early wars between civs
- Protect a civilization from historical collapse

### 5.9 Campaign UI Components

| Component | Description |
|---|---|
| Timeline bar (top) | Scrollable history, markers for major events |
| Territory overlay | Colored semi-transparent regions by civ |
| Event log panel | "Rome declares war on Carthage" etc. |
| Civ info cards | Click territory to see population, power, relations |
| Speed controls | 1x / 5x / 10x / 50x / pause / step |

---

## 6. TARGET FILE STRUCTURE (Phase 6 Complete)

```
src/
├── config/
│   ├── GameConfig.ts          <- Add MapMode enum (Phase 2)
│   └── BiomeConfig.ts
│
├── world/
│   ├── TerrainProvider.ts     <- [NEW Phase 2] Interface + implementations
│   ├── SeededNoise.ts
│   ├── Biome.ts
│   ├── ChunkGenerator.ts      <- Update to use TerrainProvider (Phase 2)
│   ├── ChunkManager.ts
│   ├── WorldScene.ts
│   ├── DecorationGenerator.ts <- [NEW Phase 2]
│   ├── WaterAnimator.ts       <- [NEW Phase 2]
│   └── POIGenerator.ts        <- [NEW Phase 2]
│
├── entities/
│   ├── NPC.ts
│   ├── Village.ts             <- [NEW Phase 4]
│   └── Structure.ts           <- [NEW Phase 4]
│
├── systems/
│   ├── InputSystem.ts
│   ├── CameraSystem.ts
│   ├── NPCBehaviors.ts
│   ├── NPCScheduler.ts
│   ├── CollisionSystem.ts     <- [NEW Phase 2]
│   ├── SpatialGrid.ts         <- [NEW Phase 3] O(1) spatial hashing
│   ├── FactionManager.ts      <- [NEW Phase 3] CRITICAL for Civ Campaign
│   ├── NeedsSystem.ts         <- [NEW Phase 3]
│   ├── BuildingSystem.ts      <- [NEW Phase 4] Resource gathering & village building
│   ├── CombatSystem.ts        <- [NEW Phase 4]
│   ├── EconomySystem.ts       <- [NEW Phase 4]
│   ├── WeatherSystem.ts       <- [NEW Phase 4]
│   ├── GodPowerSystem.ts      <- [NEW Phase 4] Terraforming, lightning, meteor, rain
│   ├── CivManager.ts          <- [NEW Phase 6] TOP-LEVEL CIV AI
│   ├── DiplomacySystem.ts     <- [NEW Phase 6]
│   ├── WarSystem.ts           <- [NEW Phase 6]
│   └── CampaignEventSystem.ts <- [NEW Phase 6]
│
├── ui/
│   ├── DebugOverlay.ts
│   ├── MiniMap.ts             <- [NEW Phase 2]
│   ├── GodToolbar.ts          <- [NEW Phase 4] Bottom action bar for god powers
│   ├── ChroniclePanel.ts      <- [NEW Phase 4] World event log panel
│   ├── HUD.ts                 <- [NEW Phase 4]
│   ├── GodPowerPanel.ts       <- [NEW Phase 4]
│   ├── CampaignTimeline.ts    <- [NEW Phase 6]
│   ├── TerritoryOverlay.ts    <- [NEW Phase 6]
│   ├── CivInfoCard.ts         <- [NEW Phase 6]
│   └── EventLogPanel.ts       <- [NEW Phase 6]
│
└── utils/
    ├── EventBus.ts
    ├── CoordUtils.ts
    ├── SaveManager.ts         <- [NEW Phase 5]
    └── GeoUtils.ts            <- [NEW Phase 6] lat/lon <-> tile conversion
```

---

## 7. OPEN QUESTIONS (for future AI or developer)

1. **Tile art style**: Pixel art (32x32) vs. procedural canvas rendering.
2. **Real-world data format**: Natural Earth (offline JSON) vs. MapTiler API (requires key). Decision needed before Phase 6.
3. **Campaign starting era**: Fixed era vs. player-selectable (e.g. "Start in 500 BC" or "1000 AD").
4. **Civ spawn in Open World**: Manual placement by player vs. auto-spawn based on terrain suitability.
5. **Historical accuracy**: Strict scripted history vs. emergent history with historical seeds.
6. **NPC rendering at civ scale**: May need instanced rendering or GPU particles for 1000s of NPCs.

---

## 8. CURRENT NEXT ACTION

**Phase 2 is starting now.**

Begin with:
1. Add `MapMode` enum to `GameConfig.ts`
2. Create `src/world/TerrainProvider.ts`
3. Update `ChunkGenerator.ts` to use TerrainProvider
4. Create `DecorationGenerator.ts`
5. Create `src/ui/MiniMap.ts`
6. Create `src/world/WaterAnimator.ts`
7. Create `src/systems/CollisionSystem.ts`
8. Create `src/world/POIGenerator.ts`

> **If you are a new AI reading this:** Start with `README.md` for codebase overview, then return here for the full picture. Follow all Architectural Rules in Section 3. Phase 2 changes go into `src/world/` and `src/ui/`.

---

## 9. STATUS UPDATE (Aug 27, 2026)

### ✅ Done This Session
1. **Integration Fixes**: Wired `NeedsSystem` and `FactionManager` into `NPCScheduler`. Fixed double timer bug in `NPCBehaviors`. Replaced AI `Math.random()` with deterministic thresholds. EventBus strongly typed.
2. **NPC Memory**: Added memory recording for god powers (lightning, meteor, blessing) and a decay/prune system in `NPCScheduler`.
3. **Day/Night & Weather**: Built `DayNightSystem` (DOM overlay, clock HUD) and `WeatherSystem` (biome-aware particles). Added sleep cycles for NPCs at night. Debug overlay shows time and weather.

### 📍 Current Phase Status
- **Phase 1 (Foundation)**: 100%
- **Phase 2 (World Detail)**: 100%
- **Phase 3 (Smart NPCs)**: ~70% (needs cross-chunk persistence, relationships)
- **Phase 4 (Living World)**: ~50% (God powers, Day/Night, Weather done. Needs Building, Economy, Combat)
- **Phase 5 & 6**: 0%

---

## 10. STATUS UPDATE (Aug 28, 2026) — Sprint C + Sprint D

### ✅ Done in Sprint C
- `BuildingSystem.ts`: Campfire → Hut → Farm pipeline. Factions auto-build when they have resources.
- `EconomySystem.ts`: Resource nodes (wood/stone/food). Spiral search for gather targets. Tile depletion + 60s respawn.
- `NeedsSystem.ts`: Economy integration — NPCs gather resources for faction, drop off at capital.
- `NPCBehaviors.ts`: Added GATHER + BUILD behavior states. Food GATHER now restores hunger (not stat hack).
- `Structure.ts` + `entities/`: Structure entity with campfire/hut/farm/wall visuals.

### ✅ Done in Sprint D (Aug 28, 2026)
1. **Bug Fixes (6 of 8)**:
   - Hunger restore hack → real GATHER food behavior (NPCs pathfind to food tiles)
   - `NPCScheduler.destroy()` double `EventBus.reset()` removed
   - `BuildingSystem` now uses sequential IDs (not `Math.random()`)
   - `NPCInfoPanel` GATHER/BUILD colors added; Inventory display added
   - `WorldScene` step numbering fixed (duplicate 10-13 corrected)
2. **`CombatSystem.ts`** [NEW]: Faction-vs-faction battles. Auto-HOSTILE detection. SpatialGrid proximity attacks. NPCs flee when hit. Emits `combat:skirmish` events.
3. **`ChroniclePanel.ts`** [NEW]: Scrollable live world event log. Glassmorphism DOM panel (bottom-right). Listens to building, combat, death, POI, weather, day/night events. Toggle with **C** key.
4. **`ChunkManager` public API**: Added `setTileAt()` + `getTileAt()` — eliminates `as any` architectural violation.
5. **`GodPowerSystem`**: Now uses `chunkMgr.setTileAt()` — Rule 2 compliant.
6. **`InputSystem`**: Added C key for ChroniclePanel toggle.
7. **`EventBus`**: Added `combat:skirmish` + `building:constructed` typed event types.

### 📍 Current Phase Status (Aug 28)
- **Phase 1 (Foundation)**: 100%
- **Phase 2 (World Detail)**: 100%
- **Phase 3 (Smart NPCs)**: ~70% (needs cross-chunk NPC persistence, NPC relationships)
- **Phase 4 (Living World)**: ~90% ← BIG JUMP (Combat + Chronicle + Economy all working)
- **Phase 5 & 6**: 0%

### 🚀 Next Action: Sprint E (Phase 4 → 100% + Phase 5 Start)
The next AI taking over should implement:
1. **NPC cross-chunk persistence** (Phase 3 gap) — save NPC state to a global registry when chunk unloads; restore when it reloads. Prevents NPCs from vanishing when you pan away.
2. **`NPC Relationships`** (Phase 3 gap) — trust/fear values between NPC pairs; drives FOLLOW (friendly) and FLEE (fearful) behavior between individuals.
3. **`SaveManager.ts`** (Phase 5 start) — IndexedDB world save/load. Schema: `world_seed`, `npc_registry`, `faction_registry`, `structure_registry`, `event_log`.
4. **Polish run** — FPS profile with 300 NPCs; consider object pooling if drops below 30fps.

### ⚠️ Architecture Reminders for Next AI
- Rule 1: EVERY file must have a `// CHANGELOG` block at top. Append, never rewrite.
- Rule 2: Systems talk via `EventBus` ONLY — no direct cross-system imports.
- Rule 3: Deterministic everything — no `Math.random()` in world/NPC generation.
- Rule 5: All group NPC decisions go through `FactionManager`.
- `CombatSystem.ts` is a global singleton: `export const Combat = new CombatSystem()`.
- `ChroniclePanel.ts` must be destroyed in `WorldScene.shutdown()` to prevent memory leaks.

