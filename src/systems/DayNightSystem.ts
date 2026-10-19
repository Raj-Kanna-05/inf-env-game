// CHANGELOG
// v0.1 — Phase 4.3: DayNightSystem — Real-time day/night lighting cycle via DOM overlay.
//         Emits 'time:phase_changed' on every phase boundary (dawn/day/dusk/night).
//         Drives NPC sleep cycle in NPCScheduler. Shows a clock HUD at top-center.
//         Full cycle = DAY_CYCLE_DURATION_MS real milliseconds (default 120s = 2 min).

import { DAY_CYCLE_DURATION_MS } from '../config/GameConfig';
import { EventBus } from '../utils/EventBus';

// ── Phase boundaries (normalized 0–1 where 0 = midnight) ─────────────────────
const DAWN_START  = 0.20;  // 04:48 game-time
const DAY_START   = 0.28;  // 06:43
const DUSK_START  = 0.70;  // 16:48
const NIGHT_START = 0.80;  // 19:12

export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk';

// ── DayNightSystem ────────────────────────────────────────────────────────────
export class DayNightSystem {
  private timeOfDay: number = 0.30;
  private currentPhase: DayPhase = 'day';

  private readonly overlayEl:   HTMLDivElement;
  private readonly clockEl:     HTMLDivElement;

  constructor() {
    this.overlayEl = document.createElement('div');
    this.overlayEl.id = 'day-night-overlay';
    Object.assign(this.overlayEl.style, {
      position:        'fixed',
      top:             '0',
      left:            '0',
      right:           '0',
      bottom:          '0',
      pointerEvents:   'none',
      zIndex:          '50',
      background:      'transparent',
      transition:      'background 1.8s ease',
    });
    document.body.appendChild(this.overlayEl);

    this.clockEl = document.createElement('div');
    this.clockEl.id = 'time-indicator';
    Object.assign(this.clockEl.style, {
      position:        'fixed',
      top:             '12px',
      left:            '50%',
      transform:       'translateX(-50%)',
      padding:         '4px 16px',
      borderRadius:    '20px',
      background:      'rgba(13, 21, 32, 0.80)',
      backdropFilter:  'blur(10px)',
      webkitBackdropFilter: 'blur(10px)',
      border:          '1px solid rgba(255,255,255,0.10)',
      fontFamily:      "'JetBrains Mono', monospace",
      fontSize:        '11px',
      letterSpacing:   '0.06em',
      pointerEvents:   'none',
      zIndex:          '510',
      boxShadow:       '0 2px 12px rgba(0,0,0,0.4)',
      whiteSpace:      'nowrap',
    });
    document.body.appendChild(this.clockEl);

    this._applyOverlay();
    this._updateClock();
  }

  update(deltaMs: number): void {
    const prevPhase = this.currentPhase;
    this.timeOfDay = (this.timeOfDay + deltaMs / DAY_CYCLE_DURATION_MS) % 1;
    this.currentPhase = _getPhase(this.timeOfDay);
    this._applyOverlay();
    this._updateClock();
    if (this.currentPhase !== prevPhase) {
      EventBus.emit('time:phase_changed', { phase: this.currentPhase });
    }
  }

  get phase(): DayPhase { return this.currentPhase; }
  get normalizedTime(): number { return this.timeOfDay; }
  get clockTime(): string {
    const totalMinutes = Math.floor(this.timeOfDay * 24 * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  destroy(): void {
    this.overlayEl.remove();
    this.clockEl.remove();
  }

  private _applyOverlay(): void {
    const t = this.timeOfDay;
    let r = 0, g = 0, b = 0, alpha = 0;

    if (t >= NIGHT_START || t < DAWN_START) {
      const nightLen = (1 - NIGHT_START) + DAWN_START;
      const elapsed  = t >= NIGHT_START ? (t - NIGHT_START) : (1 - NIGHT_START + t);
      const progress = elapsed / nightLen;
      const peak = Math.sin(progress * Math.PI);
      alpha = 0.35 + peak * 0.23;
      r = 0; g = 6; b = 22;
    } else if (t < DAY_START) {
      const p = (t - DAWN_START) / (DAY_START - DAWN_START);
      alpha = 0.22 * (1 - p);
      r = 255; g = 110; b = 30;
    } else if (t < DUSK_START) {
      alpha = 0;
    } else {
      const p = (t - DUSK_START) / (NIGHT_START - DUSK_START);
      alpha = p * 0.30;
      r = 100; g = 15; b = 75;
    }

    this.overlayEl.style.background = alpha > 0.005
      ? `rgba(${r},${g},${b},${alpha.toFixed(3)})`
      : 'transparent';
  }

  private _updateClock(): void {
    const phase = this.currentPhase;
    const icons: Record<DayPhase, string>  = { night: '🌙', dawn: '🌅', day: '☀️', dusk: '🌆' };
    const colors: Record<DayPhase, string> = {
      night: '#7dd3fc', dawn: '#fb923c', day: '#fde68a', dusk: '#c084fc',
    };
    this.clockEl.style.borderColor = `${colors[phase]}44`;
    this.clockEl.innerHTML =
      `${icons[phase]}&nbsp;<span style="color:${colors[phase]};font-weight:700">${this.clockTime}</span>` +
      `&nbsp;<span style="color:${colors[phase]}88;font-size:9px;text-transform:uppercase;letter-spacing:.08em">${phase}</span>`;
  }
}

function _getPhase(t: number): DayPhase {
  if (t >= NIGHT_START || t < DAWN_START) return 'night';
  if (t < DAY_START)                      return 'dawn';
  if (t < DUSK_START)                     return 'day';
  return 'dusk';
}
