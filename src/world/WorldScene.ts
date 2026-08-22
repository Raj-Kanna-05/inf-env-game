// CHANGELOG
// v0.1 — Initial: WorldScene — wires all systems; god-mode camera; Phase 1 prototype

import Phaser from 'phaser';
import { WORLD_SEED } from '../config/GameConfig';
import { ChunkGenerator } from './ChunkGenerator';
import { ChunkManager }   from './ChunkManager';
import { InputSystem }    from '../systems/InputSystem';
import { CameraSystem }   from '../systems/CameraSystem';
import { NPCScheduler }   from '../systems/NPCScheduler';
import { DebugOverlay }   from '../ui/DebugOverlay';
import { EventBus }       from '../utils/EventBus';

// ── WorldScene ────────────────────────────────────────────────────────────────
export class WorldScene extends Phaser.Scene {
  private generator!: ChunkGenerator;
  private chunkMgr!:  ChunkManager;
  private input_!:    InputSystem;
  private camera_!:   CameraSystem;
  private npcSched!:  NPCScheduler;
  private debugOverlay!: DebugOverlay;

  // Bottom HUD label.
  private hudText!: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'WorldScene' });
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  create(): void {
    // 1. Generator (pure, no Phaser objects).
    this.generator = new ChunkGenerator(WORLD_SEED);

    // 2. ChunkManager — renders chunks to the scene.
    this.chunkMgr = new ChunkManager(this, this.generator);

    // 3. Input.
    this.input_  = new InputSystem(this);

    // 4. God camera.
    this.camera_ = new CameraSystem(this);

    // 5. NPC scheduler — listens to chunk events via EventBus.
    this.npcSched = new NPCScheduler(this);

    // 6. Debug overlay (F3).
    this.debugOverlay = new DebugOverlay(this.generator);

    // 7. Kick off first chunk load by forcing an immediate camera-centre update.
    this.chunkMgr.update(0, 0);

    // 8. HUD — bottom bar.
    this._createHUD();

    // 9. Dismiss loading screen after first render.
    this.time.delayedCall(400, () => {
      const ls = document.getElementById('loading-screen');
      if (ls) ls.classList.add('hidden');
    });

    // 10. Tooltip hints.
    this._showWelcomeToast();
  }

  update(_time: number, delta: number): void {
    // — Input snapshot.
    this.input_.update();
    const inp = this.input_.state;

    // — Toggle debug overlay.
    if (inp.debug) this.debugOverlay.toggle();

    // — Move camera.
    this.camera_.update(inp, delta);

    // — Stream world chunks around camera centre.
    this.chunkMgr.update(this.camera_.worldX, this.camera_.worldY);

    // — Tick NPCs.
    this.npcSched.update(_time, delta);

    // — Refresh debug overlay.
    this.debugOverlay.update(
      this.camera_.worldX,
      this.camera_.worldY,
      this.camera_.zoom,
      delta,
      this.chunkMgr.loadedCount,
      this.npcSched.count,
    );

    // — HUD bottom bar.
    this._updateHUD();
  }

  // Called when the scene is shut down (e.g., switching scenes in future phases).
  shutdown(): void {
    this.chunkMgr.destroy();
    this.npcSched.destroy();
    EventBus.reset();
  }

  // ── Private helpers ──────────────────────────────────────────────────────────

  private _createHUD(): void {
    const { width, height } = this.scale;
    this.hudText = this.add
      .text(width / 2, height - 14, '', {
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: '11px',
        color: '#94a3b8',
        backgroundColor: 'rgba(8,12,22,0.75)',
        padding: { x: 10, y: 4 },
        resolution: 2,
      })
      .setOrigin(0.5, 1)
      .setScrollFactor(0)   // Fixed to screen.
      .setDepth(1000);
  }

  private _updateHUD(): void {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const hint = isTouch
      ? `Drag Pan   Pinch Zoom   F3 Debug   Seed: ${WORLD_SEED}`
      : `WASD / ↑↓←→ Pan   Scroll Zoom   Shift Sprint   F3 Debug   Seed: ${WORLD_SEED}`;
    this.hudText.setText(hint);
  }

  private _showWelcomeToast(): void {
    const { width, height } = this.scale;
    const toast = this.add
      .text(width / 2, height / 2, '∞ Infinite World\nGod Sandbox — Phase 1', {
        fontFamily: "'Inter', sans-serif",
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        backgroundColor: 'rgba(8,12,22,0.88)',
        padding: { x: 24, y: 14 },
        align: 'center',
        resolution: 2,
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(2000)
      .setAlpha(0);

    this.tweens.add({
      targets: toast,
      alpha: { from: 0, to: 1 },
      duration: 500,
      yoyo: true,
      hold: 2000,
      ease: 'Sine.easeInOut',
      onComplete: () => toast.destroy(),
    });
  }
}
