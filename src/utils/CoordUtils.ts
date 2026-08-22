// CHANGELOG
// v0.1 — Initial: World↔Chunk↔Tile coordinate conversions

import { TILE_SIZE, CHUNK_TILES, CHUNK_PX } from '../config/GameConfig';

// ── Types ──────────────────────────────────────────────────────────────────────
export interface ChunkCoord { cx: number; cy: number; }
export interface TileCoord  { tx: number; ty: number; }
export interface WorldCoord { x: number;  y: number;  }

// ── World → Chunk ──────────────────────────────────────────────────────────────

/** Convert world-pixel position to chunk coordinate. Handles negative coords correctly. */
export function worldToChunk(worldX: number, worldY: number): ChunkCoord {
  return {
    cx: Math.floor(worldX / CHUNK_PX),
    cy: Math.floor(worldY / CHUNK_PX),
  };
}

/** Top-left world-pixel position of a chunk. */
export function chunkToWorld(cx: number, cy: number): WorldCoord {
  return { x: cx * CHUNK_PX, y: cy * CHUNK_PX };
}

/** Centre world-pixel position of a chunk. */
export function chunkCenter(cx: number, cy: number): WorldCoord {
  return { x: cx * CHUNK_PX + CHUNK_PX / 2, y: cy * CHUNK_PX + CHUNK_PX / 2 };
}

// ── World → Tile (local within chunk) ─────────────────────────────────────────

/** Local tile coordinate (0..CHUNK_TILES-1) of a world pixel within its chunk. */
export function worldToLocalTile(worldX: number, worldY: number): TileCoord {
  const chunkOriginX = Math.floor(worldX / CHUNK_PX) * CHUNK_PX;
  const chunkOriginY = Math.floor(worldY / CHUNK_PX) * CHUNK_PX;
  return {
    tx: Math.floor((worldX - chunkOriginX) / TILE_SIZE),
    ty: Math.floor((worldY - chunkOriginY) / TILE_SIZE),
  };
}

/** Tile index (0..CHUNK_TILES²-1) from local tile coordinates. */
export function tileIndex(tx: number, ty: number): number {
  return ty * CHUNK_TILES + tx;
}

// ── Distance helpers ───────────────────────────────────────────────────────────

/** Chebyshev (max-norm) distance between two chunk coords — used for load/unload radius. */
export function chunkChebyshev(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/** Euclidean distance squared between two world positions (cheaper than sqrt). */
export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx, dy = ay - by;
  return dx * dx + dy * dy;
}

// ── Tile colour hash ──────────────────────────────────────────────────────────
/**
 * Deterministic hash → [0,1] for per-tile brightness variation.
 * Uses an integer hash so there is no floating-point drift.
 */
export function tileHash(cx: number, cy: number, tx: number, ty: number): number {
  let h = ((cx * 73856093) ^ (cy * 19349663) ^ (tx * 83492791) ^ (ty * 56798321)) | 0;
  h = (Math.imul(h ^ (h >>> 16), 0x45d9f3b)) | 0;
  h = (Math.imul(h ^ (h >>> 16), 0x45d9f3b)) | 0;
  h =  h ^ (h >>> 16);
  return (h >>> 0) / 0xFFFFFFFF;
}

// ── Clamp ─────────────────────────────────────────────────────────────────────
export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
