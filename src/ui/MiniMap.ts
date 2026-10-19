// CHANGELOG
// v0.1 — Phase 2: Mini-map HUD — bottom-right corner overview canvas.
//         Renders 1 pixel per tile using biome colors.
//         Shows camera viewport rectangle + POI dots.
//         Updates every 200ms for performance (not every frame).

import { BIOME_VISUALS } from '../config/BiomeConfig';
import { BiomeType } from '../world/Biome';
import { CHUNK_PX, CHUNK_TILES, TILE_SIZE } from '../config/GameConfig';
import type { POI } from '../world/POIGenerator';

// ── MiniMap ───────────────────────────────────────────────────────────────────
export class MiniMap {
  private readonly canvas:  HTMLCanvasElement;
  private readonly ctx:     CanvasRenderingContext2D;

  /** World-pixel bounding box that the mini-map currently covers. */
  private mapOriginWorldX = 0;
  private mapOriginWorldY = 0;
  private readonly DISPLAY_W = 200;
  private readonly DISPLAY_H = 150;

  /** 1 mini-map pixel = this many world pixels. */
  private worldPerPixel = CHUNK_PX * 2; // fits ~6 chunks across

  /** Throttle: only redraw every N ms. */
  private readonly REFRESH_MS = 200;
  private timeSinceRefresh = 0;

  // Tile data cache: keyed by "cx,cy" → BiomeType for each tile
  private readonly chunkBiomes = new Map<string, Uint8Array>();

  constructor() {
    // Create a DOM canvas positioned bottom-right
    this.canvas = document.createElement('canvas');
    this.canvas.width  = this.DISPLAY_W;
    this.canvas.height = this.DISPLAY_H;

    Object.assign(this.canvas.style, {
      position:     'fixed',
      bottom:       '48px',
      right:        '12px',
      width:        `${this.DISPLAY_W}px`,
      height:       `${this.DISPLAY_H}px`,
      border:       '1px solid rgba(255,255,255,0.12)',
      borderRadius: '6px',
      background:   'rgba(8,12,22,0.78)',
      backdropFilter: 'blur(4px)',
      zIndex:       '500',
      pointerEvents:'none',
      boxShadow:    '0 4px 24px rgba(0,0,0,0.5)',
    });

    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
  }

  // ── Chunk data registration ────────────────────────────────────────────────

  /** Register tile data for a loaded chunk so mini-map can draw it. */
  registerChunk(cx: number, cy: number, tiles: Uint8Array): void {
    this.chunkBiomes.set(`${cx},${cy}`, tiles);
  }

  /** Remove tile data when a chunk unloads. */
  unregisterChunk(cx: number, cy: number): void {
    this.chunkBiomes.delete(`${cx},${cy}`);
  }

  // ── Per-frame update ───────────────────────────────────────────────────────

  update(
    deltaMs:      number,
    cameraWorldX: number,
    cameraWorldY: number,
    cameraW:      number,    // viewport width in world-px
    cameraH:      number,    // viewport height in world-px
    pois:         Iterable<POI>,
  ): void {
    this.timeSinceRefresh += deltaMs;
    if (this.timeSinceRefresh < this.REFRESH_MS) return;
    this.timeSinceRefresh = 0;

    this._redraw(cameraWorldX, cameraWorldY, cameraW, cameraH, pois);
  }

  destroy(): void {
    this.canvas.remove();
  }

  // ── Private rendering ──────────────────────────────────────────────────────

  private _redraw(
    camX: number,
    camY: number,
    camW: number,
    camH: number,
    pois: Iterable<POI>,
  ): void {
    const ctx = this.ctx;
    const W = this.DISPLAY_W;
    const H = this.DISPLAY_H;

    // Recalculate world-per-pixel so the mini-map covers ~6 chunks in each direction
    this.worldPerPixel = (CHUNK_PX * 12) / W;

    // Centre the mini-map on the camera
    this.mapOriginWorldX = camX - (W / 2) * this.worldPerPixel;
    this.mapOriginWorldY = camY - (H / 2) * this.worldPerPixel;

    // Clear
    ctx.fillStyle = 'rgba(8,12,22,0.9)';
    ctx.fillRect(0, 0, W, H);

    // ── Draw tile pixels ───────────────────────────────────────────────────
    // Pixel size: 1 mini-map pixel per (worldPerPixel / TILE_SIZE) tiles → we accumulate
    const pixelsPerTile = TILE_SIZE / this.worldPerPixel;

    for (const [key, tiles] of this.chunkBiomes) {
      const [cxStr, cyStr] = key.split(',');
      const cx = Number(cxStr);
      const cy = Number(cyStr);
      const chunkWorldX = cx * CHUNK_PX;
      const chunkWorldY = cy * CHUNK_PX;

      for (let ty = 0; ty < CHUNK_TILES; ty++) {
        for (let tx = 0; tx < CHUNK_TILES; tx++) {
          const biome = tiles[ty * CHUNK_TILES + tx] as BiomeType;
          const tileWorldX = chunkWorldX + tx * TILE_SIZE;
          const tileWorldY = chunkWorldY + ty * TILE_SIZE;

          const mmX = (tileWorldX - this.mapOriginWorldX) / this.worldPerPixel;
          const mmY = (tileWorldY - this.mapOriginWorldY) / this.worldPerPixel;

          if (mmX < -1 || mmY < -1 || mmX > W + 1 || mmY > H + 1) continue;

          const pxSize = Math.max(1, Math.ceil(pixelsPerTile));
          ctx.fillStyle = _biomeColor(biome);
          ctx.fillRect(Math.floor(mmX), Math.floor(mmY), pxSize, pxSize);
        }
      }
    }

    // ── POI dots ──────────────────────────────────────────────────────────
    for (const poi of pois) {
      const mmX = (poi.worldX - this.mapOriginWorldX) / this.worldPerPixel;
      const mmY = (poi.worldY - this.mapOriginWorldY) / this.worldPerPixel;
      if (mmX < 0 || mmY < 0 || mmX > W || mmY > H) continue;

      ctx.fillStyle = poi.discovered ? '#ffd700' : 'rgba(255,215,0,0.45)';
      ctx.beginPath();
      ctx.arc(mmX, mmY, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // ── Camera viewport rectangle ──────────────────────────────────────────
    const vpX = (camX - camW / 2 - this.mapOriginWorldX) / this.worldPerPixel;
    const vpY = (camY - camH / 2 - this.mapOriginWorldY) / this.worldPerPixel;
    const vpW = camW / this.worldPerPixel;
    const vpH = camH / this.worldPerPixel;

    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth   = 1;
    ctx.strokeRect(vpX, vpY, vpW, vpH);

    // ── Border label ───────────────────────────────────────────────────────
    ctx.fillStyle = 'rgba(148,163,184,0.7)';
    ctx.font = "9px 'JetBrains Mono', monospace";
    ctx.fillText('MAP', 5, 12);
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

// CSS color strings pre-computed from BIOME_VISUALS hex values
const _colorCache = new Map<BiomeType, string>();

function _biomeColor(biome: BiomeType): string {
  let c = _colorCache.get(biome);
  if (c) return c;
  const hex = BIOME_VISUALS[biome].base;
  const r = (hex >> 16) & 0xff;
  const g = (hex >>  8) & 0xff;
  const b =  hex        & 0xff;
  c = `rgb(${r},${g},${b})`;
  _colorCache.set(biome, c);
  return c;
}
