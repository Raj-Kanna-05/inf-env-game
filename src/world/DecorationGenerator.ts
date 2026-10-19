// CHANGELOG
// v0.1 — Phase 2: Deterministic decoration placement per chunk.
// v0.2 — Phase 2 PERF FIX: Draw decorations directly onto chunk CanvasTexture.
//         ZERO extra Phaser GameObjects — no per-frame render cost.
//         Densities reduced, sizes capped to fit within tile bounds.

import { BiomeType } from './Biome';
import { TILE_SIZE, CHUNK_TILES } from '../config/GameConfig';
import { tileHash } from '../utils/CoordUtils';

// ── Decoration Types ──────────────────────────────────────────────────────────
type DecoType =
  | 'tree' | 'pine' | 'dead_tree'
  | 'cactus' | 'bush' | 'reed'
  | 'rock' | 'flower_r' | 'flower_y'
  | 'mushroom' | 'crystal' | 'shell';

// ── Biome palettes — much lower density, short list ──────────────────────────
const BIOME_DECOS: Partial<Record<BiomeType, { types: DecoType[]; density: number }>> = {
  [BiomeType.GRASSLAND]: { types: ['bush', 'flower_r', 'flower_y', 'rock'],  density: 0.06 },
  [BiomeType.FOREST]:    { types: ['tree', 'pine', 'mushroom', 'rock'],       density: 0.10 },
  [BiomeType.DESERT]:    { types: ['cactus', 'rock'],                          density: 0.05 },
  [BiomeType.TUNDRA]:    { types: ['rock', 'crystal', 'dead_tree'],            density: 0.04 },
  [BiomeType.SWAMP]:     { types: ['dead_tree', 'reed', 'mushroom'],           density: 0.06 },
  [BiomeType.SHORE]:     { types: ['shell', 'rock'],                           density: 0.04 },
  [BiomeType.MOUNTAIN]:  { types: ['rock'],                                    density: 0.05 },
  [BiomeType.SNOW_PEAK]: { types: ['crystal', 'rock'],                         density: 0.03 },
};

// ── DecorationGenerator ───────────────────────────────────────────────────────
export class DecorationGenerator {
  private readonly seed: number;

  constructor(seed: number) {
    this.seed = seed;
  }

  /**
   * Draw decorations directly onto a chunk's CanvasRenderingContext2D.
   * Called once per chunk during texture generation — ZERO runtime cost.
   * All drawing is within the 512×512 chunk canvas (local coordinates).
   */
  drawOntoCanvas(
    ctx: CanvasRenderingContext2D,
    cx:  number,
    cy:  number,
    tiles: Uint8Array,
  ): void {
    for (let ty = 0; ty < CHUNK_TILES; ty++) {
      for (let tx = 0; tx < CHUNK_TILES; tx++) {
        const biome   = tiles[ty * CHUNK_TILES + tx] as BiomeType;
        const palette = BIOME_DECOS[biome];
        if (!palette) continue;

        const h = tileHash(cx ^ this.seed, cy ^ (this.seed >> 1), tx, ty);
        if (h > palette.density) continue;

        // Pick type + scale
        const typeH  = _variant(h, 1);
        const type   = palette.types[Math.floor(typeH * palette.types.length)];
        const scaleH = _variant(h, 2);
        // Scale: decorations fit within ~60% of tile width (≈19px max)
        const s = (0.5 + scaleH * 0.35) * TILE_SIZE;

        // Position: local tile pixel centre ± small jitter
        const px = tx * TILE_SIZE + TILE_SIZE * (0.25 + _variant(h, 3) * 0.5);
        const py = ty * TILE_SIZE + TILE_SIZE * (0.25 + _variant(h, 4) * 0.5);

        _draw(ctx, type, px, py, s);
      }
    }
  }
}

// ── Canvas-based drawing (local chunk coordinates 0–512) ─────────────────────
// s = base size unit in pixels (≈10–19px). All shapes are proportional to s.

function _draw(ctx: CanvasRenderingContext2D, type: DecoType, x: number, y: number, s: number): void {
  const u = s / TILE_SIZE; // normalised unit (≈0.3–0.6)
  switch (type) {
    case 'tree':     return _tree(ctx, x, y, u);
    case 'pine':     return _pine(ctx, x, y, u);
    case 'dead_tree':return _deadTree(ctx, x, y, u);
    case 'cactus':   return _cactus(ctx, x, y, u);
    case 'bush':     return _bush(ctx, x, y, u);
    case 'reed':     return _reed(ctx, x, y, u);
    case 'rock':     return _rock(ctx, x, y, u);
    case 'flower_r': return _flower(ctx, x, y, u, '#e84040');
    case 'flower_y': return _flower(ctx, x, y, u, '#f5c518');
    case 'mushroom': return _mushroom(ctx, x, y, u);
    case 'crystal':  return _crystal(ctx, x, y, u);
    case 'shell':    return _shell(ctx, x, y, u);
  }
}

// Helper: fill a circle on a canvas 2D context
function fc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.fill();
}
// Helper: fill a rect
function fr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y - h, w, h);
}

function _tree(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  fr(ctx, x, y, T * u * 0.18, T * u * 0.28, '#6b4423'); // trunk
  fc(ctx, x, y - T * u * 0.35, T * u * 0.45, '#2e6b2e'); // canopy base
  fc(ctx, x, y - T * u * 0.48, T * u * 0.32, '#3c8c3c'); // canopy mid
  fc(ctx, x - T*u*0.2, y - T*u*0.38, T*u*0.22, '#3a7a3a'); // side
}

function _pine(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  fr(ctx, x, y, T * u * 0.15, T * u * 0.22, '#5a3a1a');
  // 3 triangle layers drawn as filled triangles
  const tri = (bx: number, by: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(bx, by - h);
    ctx.lineTo(bx - w, by);
    ctx.lineTo(bx + w, by);
    ctx.closePath();
    ctx.fill();
  };
  tri(x, y - T*u*0.18, T*u*0.30, T*u*0.22, '#1e5c1e');
  tri(x, y - T*u*0.32, T*u*0.22, T*u*0.18, '#2a7a2a');
  tri(x, y - T*u*0.44, T*u*0.14, T*u*0.14, '#3a9a3a');
}

function _deadTree(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  ctx.strokeStyle = '#5a4a3a';
  ctx.lineWidth = Math.max(1, T * u * 0.12);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - T * u * 0.55);
  ctx.moveTo(x, y - T*u*0.3);
  ctx.lineTo(x - T*u*0.25, y - T*u*0.5);
  ctx.moveTo(x, y - T*u*0.22);
  ctx.lineTo(x + T*u*0.22, y - T*u*0.42);
  ctx.stroke();
}

function _cactus(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  ctx.fillStyle = '#4a8a2a';
  // Main stem
  ctx.fillRect(x - T*u*0.12, y - T*u*0.55, T*u*0.25, T*u*0.55);
  // Arms
  ctx.fillRect(x - T*u*0.38, y - T*u*0.45, T*u*0.27, T*u*0.12);
  ctx.fillRect(x - T*u*0.38, y - T*u*0.60, T*u*0.14, T*u*0.18);
  ctx.fillRect(x + T*u*0.12, y - T*u*0.35, T*u*0.26, T*u*0.12);
  ctx.fillRect(x + T*u*0.24, y - T*u*0.50, T*u*0.14, T*u*0.18);
}

function _bush(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  fc(ctx, x - T*u*0.18, y - T*u*0.18, T*u*0.22, '#3d7a28');
  fc(ctx, x + T*u*0.18, y - T*u*0.16, T*u*0.20, '#3d7a28');
  fc(ctx, x, y - T*u*0.28, T*u*0.24, '#4c9a32');
}

function _reed(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  ctx.strokeStyle = '#6aaa44';
  ctx.lineWidth = Math.max(1, T * u * 0.10);
  ctx.beginPath();
  ctx.moveTo(x - T*u*0.1, y);
  ctx.lineTo(x - T*u*0.12, y - T*u*0.50);
  ctx.moveTo(x + T*u*0.14, y);
  ctx.lineTo(x + T*u*0.10, y - T*u*0.44);
  ctx.stroke();
  fc(ctx, x - T*u*0.12, y - T*u*0.54, T*u*0.08, '#8a6a22');
  fc(ctx, x + T*u*0.10, y - T*u*0.48, T*u*0.07, '#8a6a22');
}

function _rock(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  fc(ctx, x, y - T*u*0.15, T*u*0.28, '#7a7070');
  fc(ctx, x - T*u*0.12, y - T*u*0.22, T*u*0.18, '#9a9090');
}

function _flower(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, color: string): void {
  const T = TILE_SIZE;
  ctx.strokeStyle = '#4a8a2a';
  ctx.lineWidth = Math.max(1, T * u * 0.08);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - T*u*0.32);
  ctx.stroke();
  const r = T*u*0.10;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    fc(ctx, x + Math.cos(a) * T*u*0.14, y - T*u*0.32 + Math.sin(a) * T*u*0.14, r, color);
  }
  fc(ctx, x, y - T*u*0.32, r * 0.8, '#ffee88');
}

function _mushroom(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  fr(ctx, x, y, T*u*0.16, T*u*0.20, '#eeddcc'); // stem
  // Cap
  ctx.fillStyle = '#cc3322';
  ctx.beginPath();
  ctx.ellipse(x, y - T*u*0.28, T*u*0.28, T*u*0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  // Spots
  fc(ctx, x - T*u*0.10, y - T*u*0.34, T*u*0.05, 'rgba(255,255,255,0.85)');
  fc(ctx, x + T*u*0.08, y - T*u*0.32, T*u*0.04, 'rgba(255,255,255,0.85)');
}

function _crystal(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  ctx.strokeStyle = 'rgba(170,221,239,0.9)';
  ctx.lineWidth = Math.max(1, T * u * 0.10);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * T*u*0.28, y + Math.sin(a) * T*u*0.28);
    ctx.lineTo(x - Math.cos(a) * T*u*0.28, y - Math.sin(a) * T*u*0.28);
    ctx.stroke();
  }
  fc(ctx, x, y, T*u*0.10, 'rgba(220,240,255,0.8)');
}

function _shell(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
  const T = TILE_SIZE;
  ctx.fillStyle = '#eeccaa';
  ctx.beginPath();
  ctx.ellipse(x, y - T*u*0.14, T*u*0.22, T*u*0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cc9966';
  ctx.lineWidth = Math.max(0.5, T * u * 0.06);
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * T*u*0.10, y - T*u*0.06);
    ctx.lineTo(x + i * T*u*0.10, y - T*u*0.22);
    ctx.stroke();
  }
}

// ── Hash variant helper ───────────────────────────────────────────────────────
function _variant(h: number, index: number): number {
  const x = Math.sin(h * 127.1 + index * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
