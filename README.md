# ∞ Infinite World — God Sandbox

> A browser-based infinite procedural world generator and god-game prototype.  
> Built with **Phaser 3 · TypeScript · Vite · simplex-noise**

---

## Quick Start

```bash
npm install
npm run dev
# Open http://localhost:3000
```

| Control | Action |
|---|---|
| `WASD` / `↑ ↓ ← →` | Pan the god camera |
| `Shift` + direction | Sprint (3× speed) |
| Scroll wheel | Zoom in / out (0.2× → 6×) |
| `F3` | Toggle debug overlay |

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [File Structure](#3-file-structure)
4. [How Procedural World Generation Works](#4-how-procedural-world-generation-works)
5. [The Seed — Why It Matters](#5-the-seed--why-it-matters)
6. [The Chunk System](#6-the-chunk-system)
7. [How the World is "Infinite"](#7-how-the-world-is-infinite)
8. [NPC Architecture](#8-npc-architecture)
9. [NPC Attributes Reference](#9-npc-attributes-reference)
10. [Systems & Design Patterns](#10-systems--design-patterns)
11. [Configuration Reference](#11-configuration-reference)
12. [Biome Reference](#12-biome-reference)
13. [Development Phases](#13-development-phases)
14. [Q&A — Deep Understanding](#14-qa--deep-understanding)
15. [Known Limitations & Roadmap](#15-known-limitations--roadmap)

---

## 1. Project Overview

This is a **Phase 1 prototype** of an infinite 2D procedural sandbox game in the spirit of WorldBox.

The core concept:
- The world has **no fixed boundaries** — it extends infinitely in all directions.
- The terrain is **procedurally generated** using layered simplex noise, seeded for determinism.
- The world is split into **chunks** — only chunks near the camera are generated and rendered.
- **NPCs** (villagers, wanderers, animals) spawn in biomes and run lightweight AI behaviors.
- There is **no save file needed** for terrain — a chunk is always reconstructed identically from its coordinates and the world seed.

This prototype proves the following core systems:
- ✅ Infinite chunk streaming
- ✅ Deterministic procedural world generation
- ✅ 10 biome types driven by 3 noise layers
- ✅ God-mode camera (free pan, smooth zoom)
- ✅ Event-driven NPC spawning and lifecycle
- ✅ Staggered NPC update queue (performance-safe)
- ✅ Live F3 debug overlay

---

## 2. Tech Stack

| Layer | Technology | Role |
|---|---|---|
| Renderer / Engine | **Phaser 3** (`^3.80.1`) | Game loop, scene, camera, input, Canvas/WebGL rendering |
| Language | **TypeScript** (`^5.3.3`) | Type safety, structured architecture |
| Build / Dev Server | **Vite** (`^5.1.4`) | Hot module replacement, fast builds |
| Noise | **simplex-noise** (`^4.0.1`) | Smooth, multi-octave terrain noise |
| Runtime | Browser (HTML + Canvas) | No backend, no native runtime required |
| Fonts | Google Fonts (Inter + JetBrains Mono) | UI typography |

This is a **lightweight front-end only** stack — no server, no database, no native engine.

---

## 3. File Structure

```
inf-env-game/
├── index.html                  ← Entry HTML, loading screen, canvas mount
├── package.json                ← Dependencies and scripts
├── tsconfig.json               ← TypeScript compiler config
├── vite.config.ts              ← Vite dev server config
│
└── src/
    ├── main.ts                 ← Phaser game bootstrap (scene list, renderer settings)
    │
    ├── config/
    │   ├── GameConfig.ts       ← ALL tunable constants (tile size, chunk size, seed, speeds)
    │   └── BiomeConfig.ts      ← Biome colours, NPC spawn probabilities per biome
    │
    ├── utils/
    │   ├── EventBus.ts         ← Typed pub/sub — decouples ChunkManager from NPCScheduler
    │   └── CoordUtils.ts       ← World ↔ Chunk ↔ Tile coordinate math + tile colour hash
    │
    ├── world/
    │   ├── SeededNoise.ts      ← Mulberry32 PRNG + multi-octave simplex noise wrapper
    │   ├── Biome.ts            ← BiomeType enum + 3-layer noise classifier
    │   ├── ChunkGenerator.ts   ← Generates tile data + renders CanvasTexture per chunk
    │   ├── ChunkManager.ts     ← Loads/unloads chunks around camera, emits events
    │   └── WorldScene.ts       ← Main Phaser Scene — wires all systems together
    │
    ├── entities/
    │   └── NPC.ts              ← NPC state container + Phaser Arc sprite
    │
    ├── systems/
    │   ├── InputSystem.ts      ← Keyboard state (WASD + Arrows unified, F3, Shift)
    │   ├── CameraSystem.ts     ← God camera: infinite pan, lerp zoom, scroll wheel
    │   ├── NPCBehaviors.ts     ← Pure behavior functions: WANDER/IDLE/REST/FLEE/FOLLOW
    │   └── NPCScheduler.ts     ← Staggered NPC tick queue + event-driven spawn/despawn
    │
    └── ui/
        └── DebugOverlay.ts     ← F3 glassmorphism overlay (chunk, biome, FPS, NPCs)
```

**Append-first policy:** Every `.ts` file begins with a `// CHANGELOG` block. New features are appended below existing code with a changelog entry, so file history is readable without opening git.

---

## 4. How Procedural World Generation Works

### The Three Noise Layers

The world is generated from three independent noise fields, each derived from the same master seed but with a **salt offset** so they behave differently:

```
Master seed (WORLD_SEED = 42069)
    │
    ├── Elevation noise  (salt 0) — large-scale terrain height
    ├── Moisture noise   (salt 1) — wetness / dryness
    ├── Temperature noise(salt 2) — cold ↔ hot gradient
    └── Detail noise     (salt 3) — micro brightness variation per tile
```

Each layer uses **multi-octave (fractal) simplex noise**:
- Multiple noise passes are stacked, each at a higher frequency and lower amplitude.
- This produces terrain that has both large-scale structure (continents, mountain ranges) and fine local variation.

### Biome Classification

For each tile, all three noise values are sampled at the tile's world position and fed into the classifier in `src/world/Biome.ts`:

```
elevation < 0.28  →  DEEP_WATER
elevation < 0.38  →  WATER
elevation < 0.43  →  SHORE
elevation > 0.82  →  SNOW_PEAK
elevation > 0.70  →  MOUNTAIN
temperature < 0.22           →  TUNDRA
temperature > 0.72, moisture < 0.38  →  DESERT
moisture > 0.60, temperature < 0.50  →  SWAMP
moisture > 0.52              →  FOREST
moisture > 0.35              →  GRASSLAND
else                         →  DESERT / GRASSLAND (fallback)
```

### Chunk Tile Rendering

Once tile biome data is computed, `ChunkGenerator.ts` renders a `CHUNK_PX × CHUNK_PX` (512 × 512 px) **CanvasTexture**:

1. Each tile is drawn as a `32 × 32 px` filled rectangle.
2. A **tile hash** (deterministic per-tile integer hash) applies a ±brightness variation so tiles of the same biome look slightly different.
3. A **detail noise** layer adds occasional bright highlight or shadow pockets within each tile.
4. The canvas is wrapped into a Phaser texture and placed as an image at the chunk's world position.

### Why This Approach

- No giant pre-computed map stored in memory.
- Generation happens **on demand** as the camera moves.
- The same coordinate **always** produces the same result (deterministic).

---

## 5. The Seed — Why It Matters

**File:** `src/config/GameConfig.ts`

```ts
export const WORLD_SEED = 42069;
```

The seed is the **single master value** that controls the entire world layout.

How it flows through the system:

```
WORLD_SEED
  └──► SeededNoise (mulberry32 PRNG)
          ├── elevation noise  (seed + 0)
          ├── moisture noise   (seed + 1,000,003)
          ├── temperature noise(seed + 2,000,006)
          └── detail noise     (seed + 3,000,009)
```

**Mulberry32** is a fast, integer-based pseudo-random number generator. Given the same seed it always produces the same sequence of numbers — which means the same world.

Key properties:
- **Same seed = identical world** every time, on any device, in any browser.
- **Different seed = completely different world** — no extra data files needed.
- **Debugging** is easy because a problematic location can always be reproduced exactly.
- **World sharing** requires only one number.

To generate a new world, change `WORLD_SEED` in `GameConfig.ts` and reload.

---

## 6. The Chunk System

### Chunk Geometry

```
TILE_SIZE   = 32 px      (one tile)
CHUNK_TILES = 16         (tiles per chunk side)
CHUNK_PX    = 512 px     (one chunk side = TILE_SIZE × CHUNK_TILES)
```

A chunk is a **16 × 16 grid of tiles**, rendered as a single 512 × 512 texture.

### Chunk Coordinates

World-pixel position maps to chunk coordinate via integer division:

```
chunkX = floor(worldX / CHUNK_PX)
chunkY = floor(worldY / CHUNK_PX)
```

Negative chunk coordinates are fully supported — they cover the world in all directions.

### Load / Unload Radius

```
RENDER_DIST = 3    →  7 × 7 = 49 chunks loaded at once  (~25 km² at default scale)
UNLOAD_DIST = 5    →  chunks beyond 5-chunk radius are destroyed
```

Every frame, `ChunkManager.update(cameraWorldX, cameraWorldY)` runs:
1. Converts camera centre to chunk coordinates.
2. Skips the full update if the camera hasn't crossed a chunk boundary (perf optimisation).
3. Loads any missing chunks in the render radius.
4. Destroys chunks that are beyond the unload radius.

All chunk events are broadcast via **EventBus** so other systems (NPCScheduler) react without being imported by ChunkManager.

---

## 7. How the World is "Infinite"

The world is infinite because **no terrain state is stored**. Instead:

```
chunk(cx, cy) = generate(cx, cy, seed, noiseFunction)
```

This function is **pure** — the same inputs always produce the same output. Therefore:

- When the camera moves away from a chunk, the chunk is **destroyed** to free memory.
- When the camera returns, the same function runs again and produces **identical terrain**.
- There is no database, no save file, no map array.

This is standard practice for procedural infinite worlds (used in Minecraft, No Man's Sky, etc.).

**Important distinction:**
- Terrain state (biome layout, tile type) → always reconstructed, never stored.
- NPC state → tied to loaded chunks, despawned when chunk unloads (Phase 1). Persistent NPC state is a Phase 3 feature.

---

## 8. NPC Architecture

NPC intelligence is **externalized** from the NPC data container. The `NPC` class in `src/entities/NPC.ts` holds state and a Phaser sprite — it has no AI logic of its own.

```
NPC.ts          → state container + Phaser Arc sprite
NPCBehaviors.ts → pure functions that read/write NPCState and return ActionType
NPCScheduler.ts → decides when to tick which NPC, and calls behavior functions
```

This separation means:
- Behaviors can be swapped without touching the NPC entity.
- Behavior functions can be unit-tested without Phaser.
- Phase 3 can append utility AI or behavior tree functions below the existing behavior functions.

### Behavior Flow (per NPC per tick)

```
NPCScheduler.update()
  └──► _tick(npc)
         ├── WANDER → behaviorWander() → may transition to IDLE or REST
         ├── IDLE   → behaviorIdle()   → may transition to WANDER
         ├── REST   → behaviorRest()   → may transition to IDLE
         └── FLEE   → behaviorFlee()   → may transition to IDLE
```

### Spawn Flow

```
ChunkManager loads chunk
  └──► EventBus.emit('chunk:loaded', { cx, cy, dominantBiome })
         └──► NPCScheduler._trySpawn()
                └──► rolls probability from BiomeConfig.BIOME_SPAWN[biome]
                       └──► spawns 1–3 NPCs of the appropriate archetype
```

### Performance

Only `NPC_TICK_BATCH = 8` NPCs are updated per frame. With 200 NPCs active, each NPC is updated roughly every 25 frames (~2.4× per second at 60 fps), which is more than enough for believable wandering behavior.

---

## 9. NPC Attributes Reference

**File:** `src/entities/NPC.ts`

```ts
interface NPCState {
  // Identity
  id:        string;           // unique ID, e.g. "npc_42"
  archetype: 'villager' | 'wanderer' | 'animal';

  // Position & movement
  worldX:    number;           // world-pixel X
  worldY:    number;           // world-pixel Y
  velocityX: number;           // px per second
  velocityY: number;
  speed:     number;           // base speed (slightly randomised per NPC)

  // Health & energy
  health:    number;           // 0–100
  maxHealth: number;
  energy:    number;           // drains while moving, recovers while resting

  // Behavior state machine
  currentAction: 'IDLE' | 'WANDER' | 'FLEE' | 'FOLLOW' | 'REST';
  behaviorTimer: number;       // ms until next decision
  targetX:   number;           // current movement / flee target
  targetY:   number;

  // Home reference (NPCs stay loosely tethered to their spawn chunk)
  homeChunkX: number;
  homeChunkY: number;

  // Perception (what this NPC can sense)
  perception: {
    radius:       number;      // world-px detection radius
    nearbyNPCIds: string[];    // IDs of NPCs currently in range
  };

  // Memory (Phase 3 — seeded here for architecture)
  memory: MemoryEntry[];       // max 20 entries, FIFO

  // Goals (Phase 3 — seeded here for architecture)
  goals: Goal[];
}

interface MemoryEntry {
  type:      string;           // e.g. "threat_seen", "resource_found"
  worldX:    number;
  worldY:    number;
  timestamp: number;           // game time ms when recorded
  importance:number;           // 0–1, decays over time
}

interface Goal {
  type:     string;            // e.g. "find_food", "reach_shelter"
  priority: number;            // higher = more urgent
  data?:    unknown;           // arbitrary goal-specific payload
}
```

**Visual fields (on `NPC` class, not in `NPCState`):**

| Field | Type | Description |
|---|---|---|
| `sprite` | `Phaser.GameObjects.Arc` | Filled circle representing the NPC body |
| `eyeIndicator` | `Phaser.GameObjects.Arc` | Small dot offset in the direction of movement |

**Archetype colours:**

| Archetype | Colour | Hex |
|---|---|---|
| villager | Golden yellow | `#f0c040` |
| wanderer | Sky blue | `#4a9ff5` |
| animal | Earthy brown | `#c07830` |

**Action state tints:**

| Action | Visual |
|---|---|
| IDLE / WANDER | Normal archetype colour |
| FLEE | Red tint (`#ff5555`) |
| REST | Muted purple (`#9090cc`) |

---

## 10. Systems & Design Patterns

### EventBus (Decoupling)

`ChunkManager` and `NPCScheduler` never import each other. They communicate exclusively through `EventBus`:

```
ChunkManager → EventBus.emit('chunk:loaded')   → NPCScheduler (spawns NPCs)
ChunkManager → EventBus.emit('chunk:unloaded') → NPCScheduler (despawns NPCs)
```

This makes each system independently replaceable.

### CoordUtils (Coordinate Math)

All world ↔ chunk ↔ tile conversions are in `src/utils/CoordUtils.ts`. Nothing else does coordinate math.

### BiomeConfig (Data-Driven Tuning)

Biome visuals and NPC spawn weights live in `src/config/BiomeConfig.ts` as plain data tables. Changing a biome's colour or spawn rate requires editing one line, not touching any system logic.

### CameraSystem (God Mode)

- Camera has **no world bounds** — pans infinitely.
- Pan speed is divided by zoom so world-space speed feels constant regardless of zoom level.
- Zoom lerps smoothly toward a target value each frame (`zoom += (target - zoom) * 12 * dt`).

---

## 11. Configuration Reference

**File:** `src/config/GameConfig.ts`

| Constant | Default | Effect |
|---|---|---|
| `TILE_SIZE` | `32` | Pixel size of one tile |
| `CHUNK_TILES` | `16` | Tiles per chunk side |
| `CHUNK_PX` | `512` | Pixel size of one chunk (auto-computed) |
| `RENDER_DIST` | `3` | Chunks loaded in each direction (7×7 grid) |
| `UNLOAD_DIST` | `5` | Chunks beyond this radius are destroyed |
| `WORLD_SEED` | `42069` | Master seed — change for a new world |
| `CAMERA_SPEED` | `600` | Pan speed in world-px/s at zoom 1× |
| `ZOOM_MIN` | `0.2` | Minimum zoom |
| `ZOOM_MAX` | `6.0` | Maximum zoom |
| `ELEVATION_FREQ` | `0.0035` | Lower = larger biome patches |
| `MOISTURE_FREQ` | `0.006` | Moisture variation frequency |
| `TEMPERATURE_FREQ` | `0.0022` | Temperature variation frequency |
| `NPC_MAX` | `300` | Maximum simultaneous NPCs |
| `NPC_TICK_BATCH` | `8` | NPCs updated per frame |
| `NPC_SPEED_BASE` | `60` | Base NPC movement speed (px/s) |

---

## 12. Biome Reference

| # | Biome | Colour | Conditions |
|---|---|---|---|
| 0 | Deep Ocean | `#1a3d6b` | elevation < 0.28 |
| 1 | Ocean | `#2d6fa8` | elevation < 0.38 |
| 2 | Shore | `#d4b96a` | elevation < 0.43 |
| 3 | Grassland | `#5c9e42` | default land |
| 4 | Forest | `#2e6b2e` | moisture > 0.52 |
| 5 | Desert | `#c9a334` | high temp, low moisture |
| 6 | Tundra | `#9ab8c8` | temperature < 0.22 |
| 7 | Swamp | `#3d5e3a` | high moisture, low temp |
| 8 | Mountain | `#7a6f6a` | elevation > 0.70 |
| 9 | Snow Peak | `#dde8f2` | elevation > 0.82 |

---

## 13. Development Phases

### Phase 1 — Foundation ✅ (current)
- Infinite procedural world with chunk streaming
- 10 biome types via 3-layer noise
- God-mode camera (pan + zoom)
- 3 NPC archetypes: Villager, Wanderer, Animal
- 5 behaviors: WANDER, IDLE, REST, FLEE, FOLLOW
- F3 debug overlay
- EventBus-decoupled systems

### Phase 2 — World Detail
- Tile sprites (pixel art) per biome
- Decoration layer: trees, rocks, flowers, cacti
- Water tile animation (shimmer)
- Collision for solid tiles
- Biome transition blending at edges
- Mini-map (corner overview)
- Points of interest: ruins, caves, shrines

### Phase 3 — Intelligent NPCs
- NPC memory with time-decay
- Needs system: hunger, thirst, safety
- Faction / tribe identity
- NPC daily schedules
- Utility AI scoring for decision making
- NPC relationships (trust / fear)
- NPC persistence across chunk unload/reload

### Phase 4 — Living World (WorldBox-Inspired)
- Day / night cycle
- Weather per biome (rain, snow, sandstorm)
- God powers: fire, flood, meteor, plague
- Village formation (NPC clustering, building placement)
- Economy: resource gathering and trade
- Combat system
- Dynamic world events

### Phase 5 — Persistence & Scale
- Save / load via IndexedDB (browser)
- Persistent NPC state
- Persistent player-placed structures
- Object pooling for large explored worlds
- Optional Electron desktop wrapper

---

## 14. Q&A — Deep Understanding

**Q1: What kind of project is this?**  
A browser-based procedural sandbox prototype. It generates an infinite world, streams chunks around the camera, and simulates NPC activity — with no backend.

**Q2: How is the world "infinite" if it runs in a finite browser?**  
Terrain is generated procedurally on demand. Only chunks near the camera exist in memory. Far chunks are destroyed. Returning to a location regenerates the same terrain via deterministic math.

**Q3: How does the chunk system work?**  
Camera centre → chunk coordinate. Nearby chunks (render radius = 3) are loaded. Distant chunks (unload radius = 5) are destroyed. Handled by `ChunkManager.ts`.

**Q4: What is a seed and why is it important?**  
A seed is the master value for the noise generator. Same seed = same world. Different seed = different world. It ensures reproducibility and makes debugging easy.

**Q5: What are the main procedural generation inputs?**  
Elevation, moisture, and temperature noise. These three values, sampled at a tile's world position, determine its biome according to rules in `Biome.ts`.

**Q6: Why chunk generation instead of one giant world?**  
Performance. A pre-generated infinite map would exhaust memory and CPU. Chunking streams just enough world to fill the screen.

**Q7: How do NPCs spawn?**  
When a chunk loads, `NPCScheduler` receives a `chunk:loaded` event. The chunk's dominant biome determines spawn probability, count, and archetype.

**Q8: What are the main NPC states?**  
`IDLE` → `WANDER` → `REST` (energy-based cycle). `FLEE` triggers from threats. `FOLLOW` used for group behaviour. All implemented as pure functions in `NPCBehaviors.ts`.

**Q9: Why doesn't the game need a save file for terrain?**  
Terrain is always computed from coordinates + seed. It is not stored. The same coordinate always returns the same tile.

**Q10: What are the strongest design choices?**  
- Separation of concerns (state vs. behaviour vs. rendering)
- Deterministic generation (seed-based, reproducible)
- Chunk-based streaming (scalable to infinite size)
- EventBus decoupling (systems don't import each other)
- Staggered NPC updates (performance-safe)

**Q11: What are the current weaknesses?**  
- NPC AI is lightweight (no memory/needs in Phase 1)
- No terrain persistence (chunk state is discarded)
- No interaction system, combat, or economy yet
- No save/load system

**Q12: Why is this called a "Phase 1 prototype"?**  
It proves all core systems — infinite generation, streaming, rendering, god camera, NPC lifecycle — without full gameplay. It is the foundation every future phase builds on.

---

## 15. Known Limitations & Roadmap

| Limitation | Phase Targeted |
|---|---|
| NPCs despawn when their home chunk unloads | Phase 3 |
| No collision detection | Phase 2 |
| No terrain decorations (trees, rocks) | Phase 2 |
| No save / load system | Phase 5 |
| No day/night cycle | Phase 4 |
| NPC memory and needs not active | Phase 3 |
| No biome transition blending at edges | Phase 2 |
| No mini-map | Phase 2 |
| Single scene only | Phase 4+ |

---

## One-Line Pitch

> An infinite procedurally generated god-game world — deterministic, chunk-streamed, NPC-inhabited, and running entirely in the browser with no backend.

---

*Change `WORLD_SEED` in `src/config/GameConfig.ts` to explore a new world.*
