// CHANGELOG
// v0.1 — Initial: F3-style HTML overlay — chunk coords, biome, zoom, FPS, NPC count
// v0.2 — Phase 4.3: Added time and weather rows to debug panel.

import { BIOME_VISUALS } from '../config/BiomeConfig';
import { BiomeType } from '../world/Biome';
import { type ChunkGenerator } from '../world/ChunkGenerator';
import { worldToChunk } from '../utils/CoordUtils';

// ── DebugOverlay ──────────────────────────────────────────────────────────────
export class DebugOverlay {
  private readonly el: HTMLElement;
  private readonly generator: ChunkGenerator;
  private visible = true;
  private frameCount = 0;
  private fpsTimer   = 0;
  private fps        = 0;

  constructor(generator: ChunkGenerator) {
    this.generator = generator;

    // Inject overlay element if not present.
    let el = document.getElementById('debug-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'debug-overlay';
      document.body.appendChild(el);
    }
    this.el = el;
    this._injectStyles();
  }

  /** Call every frame. */
  update(
    worldX: number,
    worldY: number,
    zoom: number,
    deltaMs: number,
    chunksLoaded: number,
    npcCount: number,
    timeLabel?: string,
    weatherLabel?: string,
  ): void {
    // FPS counter (update every second).
    this.frameCount++;
    this.fpsTimer += deltaMs;
    if (this.fpsTimer >= 1000) {
      this.fps       = Math.round(this.frameCount * 1000 / this.fpsTimer);
      this.frameCount = 0;
      this.fpsTimer   = 0;
    }

    if (!this.visible) return;

    const { cx, cy } = worldToChunk(worldX, worldY);
    const biome = this.generator.getBiomeAt(worldX, worldY);
    const biomeName = BIOME_VISUALS[biome]?.label ?? 'Unknown';

    const fpsColor =
      this.fps >= 55 ? '#4ade80'
      : this.fps >= 30 ? '#facc15'
      : '#f87171';

    const extraRows = [
      timeLabel    ? `<div class="dbg-row"><span class="dbg-label">Time</span><span class="dbg-val">${timeLabel}</span></div>` : '',
      weatherLabel ? `<div class="dbg-row"><span class="dbg-label">Weather</span><span class="dbg-val">${weatherLabel}</span></div>` : '',
    ].join('');

    this.el.innerHTML = `
      <div class="dbg-row"><span class="dbg-label">Chunk</span><span class="dbg-val">(${cx}, ${cy})</span></div>
      <div class="dbg-row"><span class="dbg-label">World</span><span class="dbg-val">(${Math.floor(worldX)}, ${Math.floor(worldY)})</span></div>
      <div class="dbg-row"><span class="dbg-label">Biome</span><span class="dbg-val" style="color:${this._biomeColor(biome)}">${biomeName}</span></div>
      <div class="dbg-row"><span class="dbg-label">Zoom</span><span class="dbg-val">${zoom.toFixed(2)}×</span></div>
      <div class="dbg-sep"></div>
      <div class="dbg-row"><span class="dbg-label">FPS</span><span class="dbg-val" style="color:${fpsColor}">${this.fps}</span></div>
      <div class="dbg-row"><span class="dbg-label">Chunks</span><span class="dbg-val">${chunksLoaded}</span></div>
      <div class="dbg-row"><span class="dbg-label">NPCs</span><span class="dbg-val">${npcCount}</span></div>
      ${extraRows ? '<div class="dbg-sep"></div>' + extraRows : ''}
      <div class="dbg-hint">F3 toggle</div>
    `;
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.style.opacity = this.visible ? '1' : '0';
    this.el.style.pointerEvents = this.visible ? 'none' : 'none';
  }

  // ── Private ─────────────────────────────────────────────────────────────────
  private _biomeColor(biome: BiomeType): string {
    const hex = BIOME_VISUALS[biome]?.base ?? 0xffffff;
    return `#${hex.toString(16).padStart(6, '0')}`;
  }

  private _injectStyles(): void {
    if (document.getElementById('debug-overlay-style')) return;
    const style = document.createElement('style');
    style.id = 'debug-overlay-style';
    style.textContent = `
      #debug-overlay {
        position: fixed;
        top: 12px;
        left: 12px;
        z-index: 1000;
        background: rgba(8, 12, 22, 0.82);
        backdrop-filter: blur(8px);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 10px;
        padding: 10px 14px 8px;
        font-family: 'JetBrains Mono', 'Fira Code', monospace;
        font-size: 11px;
        line-height: 1.7;
        color: #cbd5e1;
        min-width: 190px;
        pointer-events: none;
        transition: opacity 0.2s ease;
        box-shadow: 0 4px 24px rgba(0,0,0,0.4);
      }
      .dbg-row  { display: flex; justify-content: space-between; gap: 16px; }
      .dbg-label{ color: #64748b; }
      .dbg-val  { color: #e2e8f0; font-weight: 600; }
      .dbg-sep  { border-top: 1px solid rgba(255,255,255,0.06); margin: 5px 0; }
      .dbg-hint { color: #334155; font-size: 9px; margin-top: 4px; text-align: right; letter-spacing: 0.05em; }
    `;
    document.head.appendChild(style);
  }
}
