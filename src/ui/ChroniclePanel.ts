// CHANGELOG
// v0.1 — Phase 4 Sprint D: ChroniclePanel — Live scrollable world event log.
//         DOM overlay panel (bottom-right). Subscribes to all major EventBus events
//         and renders a timestamped feed. Toggle with C key. Max 50 entries auto-pruned.
//         Glassmorphism design matching the rest of the UI.

import { EventBus } from '../utils/EventBus';

// ── Types ─────────────────────────────────────────────────────────────────────
interface ChronicleEntry {
  id:        number;
  timestamp: string;
  icon:      string;
  text:      string;
  color:     string;
}

// ── ChroniclePanel ────────────────────────────────────────────────────────────
export class ChroniclePanel {
  private readonly panelEl:   HTMLDivElement;
  private readonly feedEl:    HTMLDivElement;
  private readonly toggleBtn: HTMLButtonElement;

  private visible = false;
  private entries: ChronicleEntry[] = [];
  private nextId  = 0;
  private readonly MAX_ENTRIES = 50;

  /** Unsubscribe functions returned by EventBus.on() */
  private readonly unsubs: Array<() => void> = [];

  constructor() {
    // ── Toggle button (C icon, bottom-right above mini-map) ─────────────────
    this.toggleBtn = document.createElement('button');
    this.toggleBtn.id = 'chronicle-toggle';
    this.toggleBtn.innerHTML = '📜';
    this.toggleBtn.title = 'Chronicle (C)';
    Object.assign(this.toggleBtn.style, {
      position:             'fixed',
      bottom:               '16px',
      right:                '220px',
      width:                '38px',
      height:               '38px',
      borderRadius:         '10px',
      background:           'rgba(13, 21, 32, 0.88)',
      backdropFilter:       'blur(12px)',
      webkitBackdropFilter: 'blur(12px)',
      border:               '1px solid rgba(255,255,255,0.12)',
      boxShadow:            '0 4px 16px rgba(0,0,0,0.5)',
      fontSize:             '18px',
      cursor:               'pointer',
      zIndex:               '9999',
      display:              'flex',
      alignItems:           'center',
      justifyContent:       'center',
      transition:           'background 0.15s ease',
    });
    this.toggleBtn.addEventListener('click', () => this.toggle());
    document.body.appendChild(this.toggleBtn);

    // ── Main panel ──────────────────────────────────────────────────────────
    this.panelEl = document.createElement('div');
    this.panelEl.id = 'chronicle-panel';
    Object.assign(this.panelEl.style, {
      position:             'fixed',
      bottom:               '62px',
      right:                '12px',
      width:                '290px',
      maxHeight:            '360px',
      borderRadius:         '14px',
      background:           'rgba(10, 16, 28, 0.92)',
      backdropFilter:       'blur(14px)',
      webkitBackdropFilter: 'blur(14px)',
      border:               '1px solid rgba(255,255,255,0.10)',
      boxShadow:            '0 16px 40px rgba(0,0,0,0.65)',
      zIndex:               '9998',
      display:              'none',
      flexDirection:        'column',
      overflow:             'hidden',
      fontFamily:           "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    });

    // Header
    const header = document.createElement('div');
    header.innerHTML = '<span style="font-size:12px;font-weight:700;color:#e2e8f0;letter-spacing:.04em;">📜 World Chronicle</span>';
    Object.assign(header.style, {
      padding:      '10px 14px 8px',
      borderBottom: '1px solid rgba(255,255,255,0.07)',
      display:      'flex',
      alignItems:   'center',
    });
    this.panelEl.appendChild(header);

    // Scrollable feed
    this.feedEl = document.createElement('div');
    Object.assign(this.feedEl.style, {
      overflowY:  'auto',
      maxHeight:  '310px',
      padding:    '6px 0',
      scrollbarWidth: 'thin',
      scrollbarColor: 'rgba(255,255,255,0.15) transparent',
    });
    this.panelEl.appendChild(this.feedEl);

    document.body.appendChild(this.panelEl);

    // Subscribe to events
    this._bindEvents();
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  toggle(): void {
    this.visible = !this.visible;
    this.panelEl.style.display = this.visible ? 'flex' : 'none';
    this.toggleBtn.style.background = this.visible
      ? 'rgba(59, 130, 246, 0.35)'
      : 'rgba(13, 21, 32, 0.88)';
    this.toggleBtn.style.borderColor = this.visible
      ? '#3b82f6'
      : 'rgba(255,255,255,0.12)';
    if (this.visible) this._scrollToBottom();
  }

  destroy(): void {
    this.unsubs.forEach(fn => fn());
    this.panelEl.remove();
    this.toggleBtn.remove();
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _bindEvents(): void {
    this.unsubs.push(EventBus.on<{ type: string; factionName: string }>('building:constructed', (d) => {
      const icons: Record<string, string> = { campfire: '🏕', hut: '🏚', farm: '🌾', wall: '🧱' };
      this._add(icons[d.type] ?? '🏗', `<b>${d.factionName}</b> built a ${d.type}`, '#86efac');
    }));

    this.unsubs.push(EventBus.on<{ attackerFactionName: string; defenderFactionName: string; damage: number; defenderDied: boolean }>('combat:skirmish', (d) => {
      const icon = d.defenderDied ? '💀' : '⚔️';
      const suffix = d.defenderDied ? ' — NPC slain!' : ` (−${d.damage} HP)`;
      this._add(icon, `<b>${d.attackerFactionName}</b> struck <b>${d.defenderFactionName}</b>${suffix}`, '#fca5a5');
    }));

    this.unsubs.push(EventBus.on<{ id: string }>('npc:died', (d) => {
      this._add('💀', `${d.id} perished`, '#94a3b8');
    }));

    this.unsubs.push(EventBus.on<{ label: string }>('poi:discovered', (d) => {
      this._add('✦', `Discovered: <b>${d.label}</b>`, '#fde68a');
    }));

    this.unsubs.push(EventBus.on<{ phase: string }>('time:phase_changed', (d) => {
      const icons: Record<string, string> = { dawn: '🌅', day: '☀️', dusk: '🌆', night: '🌙' };
      const colors: Record<string, string> = { dawn: '#fdba74', day: '#fde68a', dusk: '#c4b5fd', night: '#7dd3fc' };
      this._add(icons[d.phase] ?? '🕐', d.phase.charAt(0).toUpperCase() + d.phase.slice(1) + ' has come', colors[d.phase] ?? '#94a3b8');
    }));

    this.unsubs.push(EventBus.on<{ type: string }>('weather:changed', (d) => {
      const icons: Record<string, string> = { RAIN: '🌧️', SNOW: '❄️', SANDSTORM: '🌪️', FOG: '🌫️', CLEAR: '☀️' };
      this._add(icons[d.type] ?? '🌤', `Weather: ${d.type.toLowerCase()}`, '#93c5fd');
    }));

    this.unsubs.push(EventBus.on<{ archetype: string }>('npc:spawned', (d) => {
      // Only log god-power spawns (rate-limit natural spawns to avoid spam)
      // We can't easily distinguish here, so skip npc:spawned to avoid noise
      void d;
    }));
  }

  private _add(icon: string, html: string, color: string): void {
    const now = new Date();
    const ts  = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;

    const entry: ChronicleEntry = {
      id: ++this.nextId,
      timestamp: ts,
      icon,
      text: html,
      color,
    };

    this.entries.push(entry);
    if (this.entries.length > this.MAX_ENTRIES) {
      this.entries.shift();
    }

    this._renderEntry(entry);
    if (this.visible) this._scrollToBottom();
  }

  private _renderEntry(entry: ChronicleEntry): void {
    // Prune oldest DOM node if over limit
    while (this.feedEl.children.length >= this.MAX_ENTRIES) {
      this.feedEl.removeChild(this.feedEl.firstChild!);
    }

    const row = document.createElement('div');
    row.id = `chronicle-entry-${entry.id}`;
    Object.assign(row.style, {
      display:       'flex',
      alignItems:    'flex-start',
      gap:           '8px',
      padding:       '5px 14px',
      opacity:       '0',
      transition:    'opacity 0.35s ease',
      borderBottom:  '1px solid rgba(255,255,255,0.04)',
    });

    row.innerHTML = `
      <span style="font-size:14px;flex-shrink:0;margin-top:1px;">${entry.icon}</span>
      <div style="flex:1;min-width:0;">
        <div style="font-size:11px;color:${entry.color};line-height:1.4;">${entry.text}</div>
        <div style="font-size:9px;color:#475569;margin-top:1px;font-family:'JetBrains Mono',monospace;">${entry.timestamp}</div>
      </div>
    `;

    this.feedEl.appendChild(row);
    // Trigger fade-in
    requestAnimationFrame(() => { row.style.opacity = '1'; });
  }

  private _scrollToBottom(): void {
    requestAnimationFrame(() => {
      this.feedEl.scrollTop = this.feedEl.scrollHeight;
    });
  }
}
