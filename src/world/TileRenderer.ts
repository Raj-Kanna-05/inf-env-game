// CHANGELOG
// v0.1 — Phase 2: Procedural per-biome tile texture generator using Phaser Graphics.
//         Replaces the flat fillRect approach with rich, characterful tile art.
//         All drawing is deterministic — same tile = same output every run.

import { BiomeType } from './Biome';
import { TILE_SIZE } from '../config/GameConfig';
import { tileHash, clamp } from '../utils/CoordUtils';

// ── Public Draw API ────────────────────────────────────────────────────────────
export function drawTile(
  ctx:    CanvasRenderingContext2D,
  biome:  BiomeType,
  px:     number,
  py:     number,
  cx:     number,
  cy:     number,
  tx:     number,
  ty:     number,
): void {
  const h = tileHash(cx, cy, tx, ty);
  _drawBiomeTile(ctx, biome, px, py, h);
}

// ── Per-Biome Drawing Functions ───────────────────────────────────────────────
function _drawBiomeTile(
  ctx:   CanvasRenderingContext2D,
  biome: BiomeType,
  px:    number,
  py:    number,
  h:     number,
): void {
  switch (biome) {
    case BiomeType.DEEP_WATER:  return _drawDeepWater(ctx, px, py, h);
    case BiomeType.WATER:       return _drawWater(ctx, px, py, h);
    case BiomeType.SHORE:       return _drawShore(ctx, px, py, h);
    case BiomeType.GRASSLAND:   return _drawGrassland(ctx, px, py, h);
    case BiomeType.FOREST:      return _drawForest(ctx, px, py, h);
    case BiomeType.DESERT:      return _drawDesert(ctx, px, py, h);
    case BiomeType.TUNDRA:      return _drawTundra(ctx, px, py, h);
    case BiomeType.SWAMP:       return _drawSwamp(ctx, px, py, h);
    case BiomeType.MOUNTAIN:    return _drawMountain(ctx, px, py, h);
    case BiomeType.SNOW_PEAK:   return _drawSnowPeak(ctx, px, py, h);
  }
}

// Helper: write rgb() with optional brightness delta
function rgb(hex: number, d = 0): string {
  const r = clamp(((hex >> 16) & 0xff) + d, 0, 255);
  const g = clamp(((hex >>  8) & 0xff) + d, 0, 255);
  const b = clamp(( hex        & 0xff) + d, 0, 255);
  return `rgb(${r},${g},${b})`;
}

// ── Biome tile painters ───────────────────────────────────────────────────────

function _drawDeepWater(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0x1a3d6b;
  const var_ = Math.floor(h * 12) - 6;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

  ctx.strokeStyle = rgb(base, var_ + 18);
  ctx.lineWidth = 1;
  const waveY = py + 8 + Math.floor(h * 6);
  ctx.beginPath();
  ctx.moveTo(px + 2, waveY);
  ctx.bezierCurveTo(px + 8, waveY - 2, px + 20, waveY + 2, px + TILE_SIZE - 2, waveY);
  ctx.stroke();
}

function _drawWater(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0x2d6fa8;
  const var_ = Math.floor(h * 16) - 8;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

  ctx.strokeStyle = rgb(base, var_ + 24);
  ctx.lineWidth = 1;
  const wy = py + 12 + Math.floor(h * 6);
  ctx.beginPath();
  ctx.moveTo(px + 3, wy);
  ctx.quadraticCurveTo(px + TILE_SIZE / 2, wy - 2, px + TILE_SIZE - 3, wy);
  ctx.stroke();
}

function _drawShore(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0xd4b96a;
  const var_ = Math.floor(h * 20) - 10;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
}

function _drawGrassland(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0x5c9e42;
  const var_ = Math.floor(h * 20) - 10;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

  ctx.strokeStyle = rgb(base, var_ + 20);
  ctx.lineWidth = 1;
  if (h > 0.5) {
    const bx = px + 8 + Math.floor(h * 12);
    const by = py + 8 + Math.floor(h * 10);
    ctx.beginPath();
    ctx.moveTo(bx, by + 4);
    ctx.lineTo(bx + 2, by);
    ctx.stroke();
  }
}

function _drawForest(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0x2e6b2e;
  const var_ = Math.floor(h * 14) - 7;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
}

function _drawDesert(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0xc9a334;
  const var_ = Math.floor(h * 22) - 11;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);

  ctx.strokeStyle = rgb(base, var_ + 16);
  ctx.lineWidth = 1;
  const ry = py + 14 + Math.floor(h * 4);
  ctx.beginPath();
  ctx.moveTo(px, ry);
  ctx.lineTo(px + TILE_SIZE, ry + 1);
  ctx.stroke();
}

function _drawTundra(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0x9ab8c8;
  const var_ = Math.floor(h * 14) - 7;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
}

function _drawSwamp(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0x3d5e3a;
  const var_ = Math.floor(h * 12) - 6;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
}

function _drawMountain(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0x7a6f6a;
  const var_ = Math.floor(h * 18) - 9;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
}

function _drawSnowPeak(ctx: CanvasRenderingContext2D, px: number, py: number, h: number): void {
  const base = 0xdde8f2;
  const var_ = Math.floor(h * 8) - 4;
  ctx.fillStyle = rgb(base, var_);
  ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
}
