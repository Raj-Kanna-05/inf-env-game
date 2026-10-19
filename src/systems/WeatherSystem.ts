// CHANGELOG
// v0.1 — Phase 4.3: WeatherSystem — Per-biome weather particles via DOM canvas overlay.
//         Weather types: CLEAR, RAIN, SNOW, SANDSTORM, FOG.
//         Auto-transitions between biome-appropriate weather every WEATHER_CHANGE_INTERVAL_MS.
//         Emits 'weather:changed' on transition. Zero Phaser GameObjects — DOM canvas only.

import { BiomeType } from '../world/Biome';
import { WEATHER_CHANGE_INTERVAL_MS } from '../config/GameConfig';
import { EventBus } from '../utils/EventBus';

export type WeatherType = 'CLEAR' | 'RAIN' | 'SNOW' | 'SANDSTORM' | 'FOG';

interface Particle {
  x: number; y: number;
  speedY: number; drift: number;
  size: number; alpha: number;
}

// Biome → weighted weather table (picked deterministically on timer)
const BIOME_WEATHER: Partial<Record<BiomeType, WeatherType[]>> = {
  [BiomeType.FOREST]:    ['CLEAR', 'RAIN', 'CLEAR', 'FOG'],
  [BiomeType.SWAMP]:     ['RAIN', 'RAIN', 'FOG', 'FOG'],
  [BiomeType.GRASSLAND]: ['CLEAR', 'CLEAR', 'CLEAR', 'RAIN'],
  [BiomeType.DESERT]:    ['CLEAR', 'SANDSTORM', 'CLEAR', 'SANDSTORM'],
  [BiomeType.TUNDRA]:    ['SNOW', 'SNOW', 'CLEAR', 'SNOW'],
  [BiomeType.SNOW_PEAK]: ['SNOW', 'SNOW', 'SNOW', 'FOG'],
  [BiomeType.MOUNTAIN]:  ['CLEAR', 'SNOW', 'FOG', 'CLEAR'],
  [BiomeType.WATER]:     ['CLEAR', 'RAIN', 'FOG', 'RAIN'],
  [BiomeType.SHORE]:     ['CLEAR', 'CLEAR', 'RAIN', 'FOG'],
  [BiomeType.DEEP_WATER]:['RAIN', 'RAIN', 'FOG', 'CLEAR'],
};

const MAX_PARTICLES: Record<WeatherType, number> = {
  CLEAR: 0, RAIN: 220, SNOW: 130, SANDSTORM: 280, FOG: 18,
};

export class WeatherSystem {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];

  private currentWeather: WeatherType = 'CLEAR';
  private intensity = 0;
  private targetIntensity = 0;

  // Weather label HUD (bottom-left, above god toolbar)
  private readonly labelEl: HTMLDivElement;

  private transitionTimer = 0;
  private weatherIndex = 0; // deterministic cycling through weather table

  private readonly _resizeBound: () => void;

  constructor() {
    // ── Weather particle canvas ─────────────────────────────────────────────
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'weather-canvas';
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight;
    Object.assign(this.canvas.style, {
      position:      'fixed',
      top:           '0',
      left:          '0',
      pointerEvents: 'none',
      zIndex:        '51',
    });
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;

    // ── Weather label HUD ───────────────────────────────────────────────────
    this.labelEl = document.createElement('div');
    this.labelEl.id = 'weather-label';
    Object.assign(this.labelEl.style, {
      position:      'fixed',
      bottom:        '72px',
      left:          '12px',
      padding:       '4px 12px',
      borderRadius:  '12px',
      background:    'rgba(13, 21, 32, 0.75)',
      backdropFilter:'blur(8px)',
      webkitBackdropFilter: 'blur(8px)',
      border:        '1px solid rgba(255,255,255,0.08)',
      fontFamily:    "'JetBrains Mono', monospace",
      fontSize:      '10px',
      color:         '#94a3b8',
      pointerEvents: 'none',
      zIndex:        '510',
      display:       'none',
    });
    document.body.appendChild(this.labelEl);

    this._resizeBound = this._onResize.bind(this);
    window.addEventListener('resize', this._resizeBound);
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Call every frame. Handles auto-transitions and particle simulation.
   * @param dominantBiome  BiomeType at camera centre — used for weather selection.
   */
  update(deltaMs: number, dominantBiome: BiomeType): void {
    // Auto-transition timer
    this.transitionTimer += deltaMs;
    if (this.transitionTimer >= WEATHER_CHANGE_INTERVAL_MS) {
      this.transitionTimer = 0;
      this._pickWeather(dominantBiome);
    }

    // Smooth intensity lerp (in/out fade)
    const lerpSpeed = 0.008 * (deltaMs / 16.67);
    this.intensity += (this.targetIntensity - this.intensity) * lerpSpeed;

    // Clear canvas
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.currentWeather === 'CLEAR' || this.intensity < 0.03) {
      this.particles = [];
      return;
    }

    this._spawnParticles();
    this._updateAndDraw(deltaMs);
    this._updateLabel();
  }

  get weather(): WeatherType { return this.currentWeather; }

  destroy(): void {
    this.canvas.remove();
    this.labelEl.remove();
    window.removeEventListener('resize', this._resizeBound);
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _pickWeather(biome: BiomeType): void {
    const table = BIOME_WEATHER[biome] ?? ['CLEAR'];
    this.weatherIndex = (this.weatherIndex + 1) % table.length;
    const next = table[this.weatherIndex];
    if (next === this.currentWeather) return;

    this.currentWeather   = next;
    this.targetIntensity  = next === 'CLEAR' ? 0 : 0.85;
    if (next === 'CLEAR') this.labelEl.style.display = 'none';

    EventBus.emit('weather:changed', { type: next });
  }

  private _spawnParticles(): void {
    const max = Math.floor(MAX_PARTICLES[this.currentWeather] * this.intensity);
    const toSpawn = Math.ceil((max - this.particles.length) * 0.12);
    for (let i = 0; i < toSpawn && this.particles.length < max; i++) {
      this.particles.push(this._newParticle());
    }
  }

  private _newParticle(): Particle {
    const W = this.canvas.width;
    switch (this.currentWeather) {
      case 'RAIN': return {
        x: Math.random() * W, y: -10,
        speedY: 12 + Math.random() * 8, drift: -1.5 + Math.random(),
        size: 0.5 + Math.random() * 0.7, alpha: 0.4 + Math.random() * 0.4,
      };
      case 'SNOW': return {
        x: Math.random() * W, y: -8,
        speedY: 0.6 + Math.random() * 1.2, drift: -0.8 + Math.random() * 1.6,
        size: 2 + Math.random() * 3, alpha: 0.55 + Math.random() * 0.35,
      };
      case 'SANDSTORM': return {
        x: -20, y: Math.random() * this.canvas.height,
        speedY: -0.5 + Math.random(), drift: 7 + Math.random() * 8,
        size: 1.5 + Math.random() * 2.5, alpha: 0.25 + Math.random() * 0.35,
      };
      case 'FOG': return {
        x: Math.random() * W, y: Math.random() * this.canvas.height,
        speedY: -0.05 + Math.random() * 0.1, drift: -0.08 + Math.random() * 0.16,
        size: 60 + Math.random() * 80, alpha: 0.04 + Math.random() * 0.06,
      };
      default: return { x: 0, y: 0, speedY: 0, drift: 0, size: 1, alpha: 0 };
    }
  }

  private _updateAndDraw(deltaMs: number): void {
    const ctx = this.ctx;
    const dt  = deltaMs / 16.67;
    const W = this.canvas.width;
    const H = this.canvas.height;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.y += p.speedY * dt;
      p.x += p.drift  * dt;

      // Recycle instead of splice — set off-screen particle back to top
      if (p.y > H + 20 || p.x > W + 60 || p.x < -60) {
        this.particles.splice(i, 1);
        continue;
      }

      ctx.globalAlpha = p.alpha * this.intensity;

      switch (this.currentWeather) {
        case 'RAIN': {
          ctx.strokeStyle = '#93c5fd';
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.drift * 3, p.y + p.speedY * 3);
          ctx.stroke();
          break;
        }
        case 'SNOW': {
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          // Tiny star cross on larger flakes
          if (p.size > 3.5) {
            ctx.strokeStyle = '#bae6fd';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(p.x - p.size, p.y); ctx.lineTo(p.x + p.size, p.y);
            ctx.moveTo(p.x, p.y - p.size); ctx.lineTo(p.x, p.y + p.size);
            ctx.stroke();
          }
          break;
        }
        case 'SANDSTORM': {
          ctx.fillStyle = '#c2a334';
          ctx.fillRect(p.x, p.y, p.size * 4, p.size * 0.6);
          break;
        }
        case 'FOG': {
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          grad.addColorStop(0, `rgba(195,210,220,${p.alpha})`);
          grad.addColorStop(1, 'rgba(195,210,220,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
      }
    }

    ctx.globalAlpha = 1;
  }

  private _updateLabel(): void {
    const icons: Partial<Record<WeatherType, string>> = {
      RAIN: '🌧️', SNOW: '❄️', SANDSTORM: '🌪️', FOG: '🌫️',
    };
    const icon = icons[this.currentWeather];
    if (!icon) { this.labelEl.style.display = 'none'; return; }
    this.labelEl.style.display = 'block';
    this.labelEl.innerHTML = `${icon} <span style="color:#cbd5e1">${this.currentWeather.toLowerCase()}</span>`;
  }

  private _onResize(): void {
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }
}
