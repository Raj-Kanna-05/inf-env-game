// CHANGELOG
// v0.1 — Phase 4.1: GodToolbar — Bottom HTML DOM action bar with glassmorphism UI.
//         Contains selectable god tools: Inspect, Terraform, Lightning, Rain, Meteor, Blessing, Spawners.

import { GodPowers, type GodPowerType } from '../systems/GodPowerSystem';
import { BiomeType } from '../world/Biome';

export class GodToolbar {
  private readonly barEl: HTMLElement;
  private activeBtnId = 'tool-inspect';

  constructor() {
    this.barEl = document.createElement('div');
    this.barEl.id = 'god-toolbar';

    Object.assign(this.barEl.style, {
      position:             'fixed',
      bottom:               '16px',
      left:                 '50%',
      transform:            'translateX(-50%)',
      display:              'flex',
      alignItems:           'center',
      gap:                  '6px',
      padding:              '8px 12px',
      borderRadius:         '16px',
      background:           'rgba(13, 21, 32, 0.88)',
      backdropFilter:       'blur(16px)',
      webkitBackdropFilter: 'blur(16px)',
      border:               '1px solid rgba(255, 255, 255, 0.12)',
      boxShadow:            '0 12px 32px rgba(0, 0, 0, 0.55)',
      zIndex:               '9999',
      pointerEvents:        'auto',
      userSelect:           'none',
    });

    this._buildButtons();
    document.body.appendChild(this.barEl);
  }

  private _buildButtons(): void {
    const tools: Array<{
      id: string;
      icon: string;
      label: string;
      power: GodPowerType;
      biome?: BiomeType;
    }> = [
      { id: 'tool-inspect',   icon: '🔍', label: 'Inspect',   power: 'INSPECT' },
      { id: 'tool-grass',     icon: '🌱', label: 'Grass',     power: 'TERRAFORM', biome: BiomeType.GRASSLAND },
      { id: 'tool-forest',    icon: '🌲', label: 'Forest',    power: 'TERRAFORM', biome: BiomeType.FOREST },
      { id: 'tool-desert',    icon: '🏜️', label: 'Desert',    power: 'TERRAFORM', biome: BiomeType.DESERT },
      { id: 'tool-water',     icon: '🌊', label: 'Water',     power: 'TERRAFORM', biome: BiomeType.WATER },
      { id: 'tool-mountain',  icon: '⛰️', label: 'Mountain',  power: 'TERRAFORM', biome: BiomeType.MOUNTAIN },
      { id: 'tool-lightning', icon: '⚡️', label: 'Lightning', power: 'LIGHTNING' },
      { id: 'tool-rain',      icon: '🌧️', label: 'Rain',      power: 'RAIN' },
      { id: 'tool-meteor',    icon: '☄️', label: 'Meteor',    power: 'METEOR' },
      { id: 'tool-blessing',  icon: '🌟', label: 'Blessing',  power: 'BLESSING' },
      { id: 'tool-villager',  icon: '🧍', label: 'Villager',  power: 'SPAWN_VILLAGER' },
      { id: 'tool-animal',    icon: '🐺', label: 'Animal',    power: 'SPAWN_ANIMAL' },
    ];

    tools.forEach((t) => {
      const btn = document.createElement('button');
      btn.id = t.id;
      btn.title = t.label;
      btn.innerHTML = `<span style="font-size:18px;">${t.icon}</span>`;

      Object.assign(btn.style, {
        background:    t.id === this.activeBtnId ? 'rgba(59, 130, 246, 0.35)' : 'rgba(255, 255, 255, 0.06)',
        border:        t.id === this.activeBtnId ? '1px solid #3b82f6' : '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius:  '10px',
        padding:       '8px 12px',
        color:         '#ffffff',
        cursor:        'pointer',
        transition:    'all 0.15s ease',
        display:       'flex',
        alignItems:    'center',
        justifyContent:'center',
      });

      btn.addEventListener('mouseenter', () => {
        if (t.id !== this.activeBtnId) btn.style.background = 'rgba(255, 255, 255, 0.14)';
      });
      btn.addEventListener('mouseleave', () => {
        if (t.id !== this.activeBtnId) btn.style.background = 'rgba(255, 255, 255, 0.06)';
      });

      btn.addEventListener('click', () => {
        this._selectTool(t.id, btn, t.power, t.biome);
      });

      this.barEl.appendChild(btn);
    });
  }

  private _selectTool(id: string, btn: HTMLButtonElement, power: GodPowerType, biome?: BiomeType): void {
    // Reset previous button style
    const prevBtn = this.barEl.querySelector(`#${this.activeBtnId}`) as HTMLButtonElement | null;
    if (prevBtn) {
      prevBtn.style.background = 'rgba(255, 255, 255, 0.06)';
      prevBtn.style.border = '1px solid rgba(255, 255, 255, 0.08)';
    }

    // Set new active button style
    this.activeBtnId = id;
    btn.style.background = 'rgba(59, 130, 246, 0.35)';
    btn.style.border = '1px solid #3b82f6';

    // Set active power in GodPowerSystem
    GodPowers.setActivePower(power, biome);
  }

  destroy(): void {
    this.barEl.remove();
  }
}
