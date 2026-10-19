// CHANGELOG
// v0.1 — Initial: NPC info panel — shown on tap/click, auto-dismisses after 6 s
// v0.2 — Phase 3: Added Faction name, Hunger bar, Fatigue bar.
// v0.3 — DOM REWRITE: Converted from Phaser canvas objects to a crisp HTML DOM Overlay.
//         Fixes pixelation on zoom, camera scaling bugs, and positioning issues.
// v0.4 — Phase 3 Fix: Show last NPC memory entry so memory system is visible to player.

import { type NPCState } from '../entities/NPC';

// ── NPCInfoPanel ──────────────────────────────────────────────────────────────
export class NPCInfoPanel {
  private readonly cardEl: HTMLElement;
  private currentNPC: NPCState | null = null;
  private autoHideTimer: number | null = null;

  constructor(_scene?: Phaser.Scene) {
    // Create floating DOM container
    this.cardEl = document.createElement('div');
    this.cardEl.id = 'npc-info-card';

    Object.assign(this.cardEl.style, {
      position:        'fixed',
      top:             '64px',
      right:           '16px',
      width:           '260px',
      padding:         '16px',
      borderRadius:    '12px',
      background:      'rgba(13, 21, 32, 0.92)',
      backdropFilter:  'blur(12px)',
      webkitBackdropFilter: 'blur(12px)',
      border:          '1px solid rgba(59, 130, 246, 0.35)',
      boxShadow:       '0 12px 32px rgba(0, 0, 0, 0.65)',
      fontFamily:      "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      color:           '#e2e8f0',
      zIndex:          '9999',
      display:         'none',
      opacity:         '0',
      transition:      'opacity 0.2s ease, transform 0.2s ease',
      transform:       'translateY(-8px)',
      pointerEvents:   'auto',
    });

    document.body.appendChild(this.cardEl);
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  show(npc: NPCState): void {
    this.currentNPC = npc;
    this._render();
    this.cardEl.style.display = 'block';

    // Trigger smooth fade in
    requestAnimationFrame(() => {
      this.cardEl.style.opacity = '1';
      this.cardEl.style.transform = 'translateY(0)';
    });

    // Reset auto-hide timer (8 seconds)
    if (this.autoHideTimer) clearTimeout(this.autoHideTimer);
    this.autoHideTimer = window.setTimeout(() => this.hide(), 8000);
  }

  hide(): void {
    this.cardEl.style.opacity = '0';
    this.cardEl.style.transform = 'translateY(-8px)';
    setTimeout(() => {
      this.cardEl.style.display = 'none';
      this.currentNPC = null;
    }, 200);

    if (this.autoHideTimer) {
      clearTimeout(this.autoHideTimer);
      this.autoHideTimer = null;
    }
  }

  reposition(): void {
    // Fixed top-right layout, automatically handles screen resize
  }

  destroy(): void {
    if (this.autoHideTimer) clearTimeout(this.autoHideTimer);
    this.cardEl.remove();
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _render(): void {
    if (!this.currentNPC) return;
    const s = this.currentNPC;

    const archetypeLabel: Record<string, string> = {
      villager: 'Villager',
      wanderer: 'Wanderer',
      animal:   'Animal',
    };
    const actionColor: Record<string, string> = {
      IDLE:   '#94a3b8',
      WANDER: '#60a5fa',
      FLEE:   '#f87171',
      FOLLOW: '#4ade80',
      REST:   '#a78bfa',
      GATHER: '#ddaa77',  // Phase 4: resource gathering
      BUILD:  '#eeaa22',  // Phase 4: construction
    };

    const name    = archetypeLabel[s.archetype] ?? s.archetype;
    const faction = s.factionName ?? 'Unbound';
    const hp      = Math.round(Math.max(0, s.health));
    const energy  = Math.round(Math.max(0, s.energy));
    const hunger  = Math.round(Math.max(0, s.hunger));
    const fatigue = Math.round(Math.max(0, s.fatigue));
    const actCol  = actionColor[s.currentAction] ?? '#94a3b8';

    this.cardEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
        <div style="font-size:15px; font-weight:700; color:#f8fafc;">${name}</div>
        <button id="close-npc-card" style="background:none; border:none; color:#64748b; font-size:16px; cursor:pointer; padding:0 4px; line-height:1;">✕</button>
      </div>

      <div style="font-size:11px; font-weight:600; color:#ffd700; margin-bottom:12px; display:flex; align-items:center; gap:4px;">
        <span>🚩</span> <span>${faction}</span>
      </div>

      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px; font-size:11px; margin-bottom:12px; background:rgba(255,255,255,0.04); padding:8px; border-radius:6px;">
        <div><span style="color:#64748b;">Action:</span> <strong style="color:${actCol};">${s.currentAction}</strong></div>
        <div><span style="color:#64748b;">Speed:</span> <strong>${Math.round(s.speed)}px/s</strong></div>
      </div>

      <!-- Bars -->
      <div style="display:flex; flex-direction:column; gap:8px; font-size:11px;">
        <!-- Health -->
        <div>
          <div style="display:flex; justify-content:space-between; margin-bottom:2px;">
            <span style="color:#94a3b8;">Health</span>
            <strong>${hp} / ${s.maxHealth}</strong>
          </div>
          <div style="background:#1e293b; border-radius:4px; height:6px; overflow:hidden;">
            <div style="background:#ef4444; width:${Math.min(100, (hp / s.maxHealth) * 100)}%; height:100%; transition:width 0.3s ease;"></div>
          </div>
        </div>

        <!-- Energy -->
        <div>
          <div style="display:flex; justify-content:space-between; margin-bottom:2px;">
            <span style="color:#94a3b8;">Energy</span>
            <strong>${energy}%</strong>
          </div>
          <div style="background:#1e293b; border-radius:4px; height:6px; overflow:hidden;">
            <div style="background:#22c55e; width:${Math.min(100, energy)}%; height:100%; transition:width 0.3s ease;"></div>
          </div>
        </div>

        <!-- Hunger -->
        <div>
          <div style="display:flex; justify-content:space-between; margin-bottom:2px;">
            <span style="color:#94a3b8;">Hunger</span>
            <strong>${hunger}%</strong>
          </div>
          <div style="background:#1e293b; border-radius:4px; height:6px; overflow:hidden;">
            <div style="background:#f59e0b; width:${Math.min(100, hunger)}%; height:100%; transition:width 0.3s ease;"></div>
          </div>
        </div>

        <!-- Fatigue -->
        <div>
          <div style="display:flex; justify-content:space-between; margin-bottom:2px;">
            <span style="color:#94a3b8;">Stamina</span>
            <strong>${fatigue}%</strong>
          </div>
          <div style="background:#1e293b; border-radius:4px; height:6px; overflow:hidden;">
            <div style="background:#a855f7; width:${Math.min(100, fatigue)}%; height:100%; transition:width 0.3s ease;"></div>
          </div>
        </div>
      </div>

      <!-- Inventory (Phase 4) -->
      ${this._renderInventory(s)}

      <!-- Footer Position -->
      <div style="font-size:10px; color:#64748b; margin-top:12px; padding-top:8px; border-top:1px solid rgba(255,255,255,0.08); display:flex; justify-content:space-between;">
        <span>Pos: (${Math.round(s.worldX)}, ${Math.round(s.worldY)})</span>
        <span>Home Chunk: (${s.homeChunkX}, ${s.homeChunkY})</span>
      </div>

      ${this._renderMemory(s)}
    `;

    // Bind close button event
    const closeBtn = this.cardEl.querySelector('#close-npc-card');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hide();
      });
    }
  }

  /** Render the NPC's current inventory if they're carrying anything. */
  private _renderInventory(s: NPCState): string {
    const { wood, stone, food } = s.inventory;
    if (wood === 0 && stone === 0 && food === 0) return '';

    const items = [
      wood  > 0 ? `🪵 <strong>${wood}</strong> wood`  : '',
      stone > 0 ? `🪨 <strong>${stone}</strong> stone` : '',
      food  > 0 ? `🌾 <strong>${food}</strong> food`   : '',
    ].filter(Boolean).join('&nbsp;&nbsp;');

    return `
      <div style="font-size:10px; color:#94a3b8; margin-top:10px; padding:6px 8px; border-radius:6px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.06);">
        <span style="color:#64748b;">Carrying:</span>&nbsp;${items}
      </div>
    `;
  }

  /** Render the most recent significant NPC memory entry, if any. */
  private _renderMemory(s: NPCState): string {
    if (s.memory.length === 0) return '';

    // Find the most recent memory with enough importance to show
    const recent = s.memory
      .filter(m => m.importance > 0.1)
      .sort((a, b) => b.timestamp - a.timestamp)[0];

    if (!recent) return '';

    const memoryIcons: Record<string, string> = {
      lightning_strike: '⚡',
      meteor_impact:    '☄️',
      blessed:          '✨',
    };
    const icon  = memoryIcons[recent.type] ?? '💭';
    const label = recent.type.replace(/_/g, ' ');
    const fade  = Math.round(recent.importance * 100);

    return `
      <div style="font-size:10px; color:#64748b; margin-top:8px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.06);">
        <span style="color:#94a3b8;">Last memory:</span>
        <span style="color:#cbd5e1; margin-left:4px;">${icon} ${label}</span>
        <span style="color:#475569; margin-left:4px;">(${fade}%)</span>
      </div>
    `;
  }
}
