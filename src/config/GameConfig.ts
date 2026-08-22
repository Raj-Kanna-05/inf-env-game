// CHANGELOG
// v0.1 — Initial: Core game constants — tile size, chunk geometry, camera, seeds

/** Pixel size of one tile in the world. */
export const TILE_SIZE = 32;

/** Number of tiles along one side of a chunk. */
export const CHUNK_TILES = 16;

/** Pixel size of one chunk side. */
export const CHUNK_PX = TILE_SIZE * CHUNK_TILES; // 512

/**
 * How many chunks in each direction to keep rendered around the camera centre.
 * A value of 3 means a 7×7 grid = 49 chunks visible at a time.
 */
export const RENDER_DIST = 3;

/**
 * Distance (in chunks) at which a chunk is unloaded.
 * Must be > RENDER_DIST to avoid thrashing.
 */
export const UNLOAD_DIST = 5;

/** Master seed for deterministic world generation. Change to explore new worlds. */
export const WORLD_SEED = 42069;

/** Camera pan speed in world-pixels per second (at zoom 1×). */
export const CAMERA_SPEED = 600;

/** Scroll-wheel zoom speed multiplier. */
export const ZOOM_SPEED = 0.12;

/** Minimum camera zoom level. */
export const ZOOM_MIN = 0.2;

/** Maximum camera zoom level. */
export const ZOOM_MAX = 6.0;

/** Target render frames per second. */
export const TARGET_FPS = 60;

// ── Noise scales (in tile-units) ──────────────────────────────────────────────
/** Lower = larger, slower-changing biome patches. */
export const ELEVATION_FREQ  = 0.0035;
export const MOISTURE_FREQ   = 0.0060;
export const TEMPERATURE_FREQ = 0.0022;
/** Fine detail layer — adds micro colour variation within a biome. */
export const DETAIL_FREQ     = 0.08;

// ── NPC Tuning ────────────────────────────────────────────────────────────────
/** Maximum number of NPCs that can be active simultaneously. */
export const NPC_MAX = 300;

/** Number of NPCs updated per game tick (staggered scheduling). */
export const NPC_TICK_BATCH = 8;

/** Radius (world-px) within which an NPC can perceive others. */
export const NPC_PERCEPTION_RADIUS = 192;

/** Base NPC movement speed in world-px per second. */
export const NPC_SPEED_BASE = 60;
