// CHANGELOG
// v0.1 — Initial: NPC info panel — shown on tap/click, auto-dismisses after 4 s

import { type NPCState } from '../entities/NPC';

const PANEL_DEPTH  = 5000;
const AUTO_DISMISS = 6000; // ms

// ── NPCInfoPanel ──────────────────────────────────────────────────────────────
export class NPCInfoPanel {
  private readonly scene: Phaser.Scene;

  private container!: Phaser.GameObjects.Container;
  private bg!:         Phaser.GameObjects.Rectangle;
  private titleText!:  Phaser.GameObjects.Text;
  private bodyText!:   Phaser.GameObjects.Text;
  private hpBarBg!:    Phaser.GameObjects.Rectangle;
  private hpBar!:      Phaser.GameObjects.Rectangle;
  private enBarBg!:    Phaser.GameObjects.Rectangle;
  private enBar!:      Phaser.GameObjects.Rectangle;
  private closeBtn!:   Phaser.GameObjects.Text;

  private dismissTimer: ReturnType<Phaser.Scene['time']['delayedCall']> | null = null;
  private isVisible = false;

  private static readonly W     = 220;
  private static readonly H     = 180;
  private static readonly PAD   = 12;
  private static readonly BAR_W = 196;
  private static readonly BAR_H = 8;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this._build();
    this.hide();
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  show(npc: NPCState): void {
    this._cancelDismiss();
    this._populate(npc);
    this.reposition();
    this.container.setVisible(true);
    this.container.setAlpha(0);
    this.scene.tweens.add({
      targets:  this.container,
      alpha:    1,
      duration: 200,
      ease:     'Sine.easeOut',
    });
    this.isVisible = true;
    this.dismissTimer = this.scene.time.delayedCall(AUTO_DISMISS, () => this.hide());
  }

  hide(): void {
    this._cancelDismiss();
    if (!this.isVisible) { this.container.setVisible(false); return; }
    this.scene.tweens.add({
      targets:  this.container,
      alpha:    0,
      duration: 150,
      ease:     'Sine.easeIn',
      onComplete: () => this.container.setVisible(false),
    });
    this.isVisible = false;
  }

  reposition(): void {
    const { width, height } = this.scene.scale;
    if (width < 600) {
      // On mobile / narrow screens, place panel at bottom-center (above HUD text)
      // to avoid overlapping with top-left DebugOverlay.
      const x = Math.max(12, Math.floor((width - NPCInfoPanel.W) / 2));
      const y = height - NPCInfoPanel.H - 36;
      this.container.setPosition(x, y);
    } else {
      // On desktop / wide screens, place panel at top-right.
      this.container.setPosition(width - NPCInfoPanel.W - 12, 12);
    }
  }

  destroy(): void {
    this._cancelDismiss();
    this.container.destroy();
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _build(): void {
    const W   = NPCInfoPanel.W;
    const H   = NPCInfoPanel.H;
    const PAD = NPCInfoPanel.PAD;

    this.bg = this.scene.add.rectangle(0, 0, W, H, 0x0d1520, 0.88)
      .setStrokeStyle(1, 0x3b82f6, 0.6)
      .setOrigin(0, 0);

    this.titleText = this.scene.add.text(PAD, PAD, '', {
      fontFamily: "'Inter', sans-serif",
      fontSize:   '13px',
      fontStyle:  'bold',
      color:      '#60a5fa',
      resolution: 2,
    });

    this.bodyText = this.scene.add.text(PAD, 34, '', {
      fontFamily:  "'JetBrains Mono', monospace",
      fontSize:    '10px',
      color:       '#94a3b8',
      lineSpacing: 4,
      resolution:  2,
    });

    const barX = PAD;
    const hpLbl = this.scene.add.text(barX, H - 68, 'HP', {
      fontFamily: "'JetBrains Mono', monospace",
      fontSize:   '9px', color: '#64748b', resolution: 2,
    });
    this.hpBarBg = this.scene.add.rectangle(barX, H - 54, NPCInfoPanel.BAR_W, NPCInfoPanel.BAR_H, 0x1e293b).setOrigin(0, 0);
    this.hpBar   = this.scene.add.rectangle(barX, H - 54, NPCInfoPanel.BAR_W, NPCInfoPanel.BAR_H, 0x22c55e).setOrigin(0, 0);

    const enLbl = this.scene.add.text(barX, H - 42, 'EN', {
      fontFamily: "'JetBrains Mono', monospace",
      fontSize:   '9px', color: '#64748b', resolution: 2,
    });
    this.enBarBg = this.scene.add.rectangle(barX, H - 28, NPCInfoPanel.BAR_W, NPCInfoPanel.BAR_H, 0x1e293b).setOrigin(0, 0);
    this.enBar   = this.scene.add.rectangle(barX, H - 28, NPCInfoPanel.BAR_W, NPCInfoPanel.BAR_H, 0xf59e0b).setOrigin(0, 0);

    this.closeBtn = this.scene.add.text(W - PAD, PAD - 2, 'x', {
      fontFamily: "'Inter', sans-serif",
      fontSize:   '16px', color: '#475569', resolution: 2,
    }).setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerup', () => this.hide());

    this.container = this.scene.add.container(0, 0, [
      this.bg, this.titleText, this.bodyText,
      hpLbl, this.hpBarBg, this.hpBar,
      enLbl, this.enBarBg, this.enBar,
      this.closeBtn,
    ]);
    this.container.setScrollFactor(0).setDepth(PANEL_DEPTH);
    this.reposition();
  }

  private _populate(s: NPCState): void {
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
    };

    this.titleText.setText(`[ ${archetypeLabel[s.archetype] ?? s.archetype.toUpperCase()} ]`);
    this.titleText.setColor(actionColor[s.currentAction] ?? '#94a3b8');

    this.bodyText.setText([
      `ID     ${s.id}`,
      `Action ${s.currentAction}`,
      `Pos    ${Math.round(s.worldX)}, ${Math.round(s.worldY)}`,
      `Mem    ${s.memory.length} entries`,
    ].join('\n'));

    const hpRatio = Math.max(0, Math.min(1, s.health / s.maxHealth));
    const enRatio = Math.max(0, Math.min(1, s.energy / 100));
    this.hpBar.width = Math.max(2, hpRatio * NPCInfoPanel.BAR_W);
    this.enBar.width = Math.max(2, enRatio * NPCInfoPanel.BAR_W);
    this.hpBar.fillColor = hpRatio < 0.3 ? 0xef4444 : 0x22c55e;
  }

  private _cancelDismiss(): void {
    if (this.dismissTimer) {
      this.dismissTimer.remove(false);
      this.dismissTimer = null;
    }
  }
}
