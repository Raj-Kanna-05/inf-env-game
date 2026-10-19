// CHANGELOG
// v0.1 — Initial: WorldScene — wires all systems; god-mode camera; Phase 1 prototype
// v0.2 — Touch: NPC tap info panel + pinch zoom fix
// v0.3 — Phase 2: Wire in MiniMap, pass deltaMs to ChunkManager, POI toast notifications,
//         update ChunkManager constructor signature (seed), welcome toast updated to Phase 2.
// v0.4 — Phase 3/4: Updated welcome toast to reflect current state (Phases 1–4 active).
// v0.5 — Phase 4.3: Wire DayNightSystem + WeatherSystem — day/night cycle + weather particles.
// v0.6 — Phase 4: Wire BuildingSystem and EconomySystem for village construction loop.
// v0.7 — Bug Fix: Corrected duplicate step numbers (10–13 repeated) in create() comments.
// v0.8 — Sprint D: Wire CombatSystem + ChroniclePanel. Add C key for chronicle toggle.
//         GodPowerSystem now uses clean ChunkManager.setTileAt() — no more 'as any'.

import Phaser from 'phaser';
import { WORLD_SEED } from '../config/GameConfig';
import { ChunkGenerator } from './ChunkGenerator';
import { ChunkManager } from './ChunkManager';
import { InputSystem } from '../systems/InputSystem';
import { CameraSystem } from '../systems/CameraSystem';
import { NPCScheduler } from '../systems/NPCScheduler';
import { DayNightSystem } from '../systems/DayNightSystem';
import { WeatherSystem } from '../systems/WeatherSystem';
import { BuildingSystem } from '../systems/BuildingSystem';
import { Economy } from '../systems/EconomySystem';
import { Combat } from '../systems/CombatSystem';
import { DebugOverlay } from '../ui/DebugOverlay';
import { NPCInfoPanel } from '../ui/NPCInfoPanel';
import { MiniMap } from '../ui/MiniMap';
import { GodToolbar } from '../ui/GodToolbar';
import { ChroniclePanel } from '../ui/ChroniclePanel';
import { GodPowers } from '../systems/GodPowerSystem';
import { EventBus } from '../utils/EventBus';

// ── WorldScene ────────────────────────────────────────────────────────────────
export class WorldScene extends Phaser.Scene {
  private generator!: ChunkGenerator;
  private chunkMgr!: ChunkManager;
  private input_!: InputSystem;
  private camera_!: CameraSystem;
  private npcSched!: NPCScheduler;
  private dayNight!: DayNightSystem;
  private weather!: WeatherSystem;
  private building!: BuildingSystem;
  private chronicle!: ChroniclePanel;
  private debugOverlay!: DebugOverlay;
  private npcPanel!: NPCInfoPanel;
  private miniMap!: MiniMap;
  private godToolbar!: GodToolbar;

  // Bottom HUD label.
  private hudText!: Phaser.GameObjects.Text;

  // POI toast ref for cleanup
  private poiToast: Phaser.GameObjects.Text | null = null;

  constructor() {
    super({ key: 'WorldScene' });
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  create(): void {
    // 1. Generator (pure, no Phaser objects).
    this.generator = new ChunkGenerator(WORLD_SEED);

    // 2. ChunkManager — renders chunks, decorations, POIs, water animation.
    this.chunkMgr = new ChunkManager(this, this.generator, WORLD_SEED);

    // 3. Input.
    this.input_ = new InputSystem(this);

    // 4. God camera.
    this.camera_ = new CameraSystem(this);

    // 5. NPC scheduler — listens to chunk events via EventBus.
    this.npcSched = new NPCScheduler(this, this.generator);

    // 6. Debug overlay (F3).
    this.debugOverlay = new DebugOverlay(this.generator);

    // 7. NPC info panel (tap any NPC to inspect).
    this.npcPanel = new NPCInfoPanel(this);
    this._bindNPCTap();

    // 8. Mini-map (Phase 2).
    this.miniMap = new MiniMap();
    this.chunkMgr.setMiniMap(this.miniMap);

    // 9. God Toolbar (Phase 4.1).
    this.godToolbar = new GodToolbar();
    this._bindGodPowerPointer();

    // 10. Day/Night cycle (Phase 4.3).
    this.dayNight = new DayNightSystem();

    // 11. Weather system (Phase 4.3).
    this.weather = new WeatherSystem();

    // 12. Building System (Phase 4 economy).
    this.building = new BuildingSystem(this);

    // 13. ChroniclePanel — live world event log (Sprint D).
    this.chronicle = new ChroniclePanel();

    // 14. Listen for POI discoveries and show toast.
    EventBus.on('poi:discovered', (data: { label: string }) => {
      this._showPOIToast(data.label);
    });

    // 14. Kick off first chunk load by forcing an immediate camera-centre update.
    this.chunkMgr.update(0, 0, 16);

    // 15. HUD — bottom bar.
    this._createHUD();

    // 16. Dismiss loading screen after first render.
    this.time.delayedCall(400, () => {
      const ls = document.getElementById('loading-screen');
      if (ls) ls.classList.add('hidden');
    });

    // 17. Tooltip hints.
    this._showWelcomeToast();

    // 18. Keep panel anchored on resize.
    this.scale.on('resize', () => this.npcPanel.reposition());
  }

  update(_time: number, delta: number): void {
    // — Input snapshot.
    this.input_.update();
    const inp = this.input_.state;

    // — Toggle debug overlay.
    if (inp.debug) this.debugOverlay.toggle();

    // — Move camera.
    this.camera_.update(inp, delta);

    // — Stream world chunks around camera centre (pass deltaMs for water animation).
    this.chunkMgr.update(this.camera_.worldX, this.camera_.worldY, delta);

    // — Day/Night cycle.
    this.dayNight.update(delta);

    // — Weather (biome-aware — sample biome at camera centre).
    const camBiome = this.generator.getBiomeAt(this.camera_.worldX, this.camera_.worldY);
    this.weather.update(delta, camBiome);

    // — Update mini-map.
    const cam = this.cameras.main;
    const camW = cam.width / cam.zoom;
    const camH = cam.height / cam.zoom;
    this.miniMap.update(
      delta,
      this.camera_.worldX,
      this.camera_.worldY,
      camW,
      camH,
      this.chunkMgr.poiGenerator.allPOIs,
    );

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
      `${this.dayNight.clockTime} (${this.dayNight.phase})`,
      this.weather.weather !== 'CLEAR' ? this.weather.weather.toLowerCase() : undefined,
    );

    // — Phase 4: Economy & Building Loop
    Economy.update(_time);
    this.building.update(delta);

    // — Phase 4 Sprint D: Combat Loop.
    Combat.update(delta);

    // — Chronicle toggle (C key).
    if (inp.chronicle) this.chronicle.toggle();

    // — HUD bottom bar.
    this._updateHUD();
  }

  // Called when the scene is shut down (e.g., switching scenes in future phases).
  shutdown(): void {
    this.chunkMgr.destroy();
    this.npcSched.destroy();
    this.npcPanel.destroy();
    this.miniMap.destroy();
    this.dayNight.destroy();
    this.weather.destroy();
    this.building.destroy();
    this.chronicle.destroy();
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
      ? `Drag Pan   Pinch Zoom   Tap NPC   F3 Debug   C Chronicle   Seed: ${WORLD_SEED}`
      : `WASD Pan   Scroll Zoom   Click NPC   Shift Sprint   F3 Debug   C Chronicle   Seed: ${WORLD_SEED}`;
    this.hudText.setText(hint);
  }

  /** Listen for pointer clicks/drags to cast active God Powers. */
  private _bindGodPowerPointer(): void {
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (GodPowers.getActivePower() === 'INSPECT') return;
      this._executePowerAtPointer(ptr);
    });

    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (!ptr.isDown) return;
      if (GodPowers.getActivePower() === 'TERRAFORM') {
        this._executePowerAtPointer(ptr);
      }
    });
  }

  private _executePowerAtPointer(ptr: Phaser.Input.Pointer): void {
    const cam = this.cameras.main;
    const worldPoint = cam.getWorldPoint(ptr.x, ptr.y);
    GodPowers.execute(this, this.chunkMgr, worldPoint.x, worldPoint.y);
  }

  /**
   * On each click or tap (< 18 px movement), check if an NPC sprite was clicked
   * directly or if the click point is within TAP_RADIUS screen-pixels of an NPC.
   */
  private _bindNPCTap(): void {
    /** Max screen-px movement to still count as a click/tap (not a camera drag). */
    const MOVE_TOLERANCE = 18;
    /** Screen-px hit radius around an NPC sprite centre (generous for easy tapping). */
    const TAP_RADIUS = 52;

    // 1. Direct GameObject click listener (works for mouse hover & direct clicks).
    this.input.on('gameobjectup', (ptr: Phaser.Input.Pointer, gameObject: Phaser.GameObjects.GameObject) => {
      const moved = Math.hypot(ptr.x - ptr.downX, ptr.y - ptr.downY);
      if (moved > MOVE_TOLERANCE) return;

      const npcObj = gameObject.getData('npc') as import('../entities/NPC').NPC | undefined;
      if (npcObj) {
        this.npcPanel.show(npcObj.state);
      }
    });

    // 2. Spatial proximity tap/click listener (catches clicks/taps near small NPCs).
    this.input.on('pointerup', (ptr: Phaser.Input.Pointer) => {
      // Ignore if pointer moved too much (it was a drag, not a tap).
      const moved = Math.hypot(ptr.x - ptr.downX, ptr.y - ptr.downY);
      if (moved > MOVE_TOLERANCE) return;

      // Convert screen tap to world-space using built-in camera unprojection.
      const cam = this.cameras.main;
      const worldPoint = cam.getWorldPoint(ptr.x, ptr.y);
      const worldX = worldPoint.x;
      const worldY = worldPoint.y;

      // TAP_RADIUS is in screen-px — convert to world-px for distance check.
      const worldRadius = TAP_RADIUS / cam.zoom;

      let closest: { dist: number; npc: import('../entities/NPC').NPCState } | null = null;

      for (const npc of this.npcSched.allNPCs) {
        const dist = Math.hypot(npc.state.worldX - worldX, npc.state.worldY - worldY);
        if (dist < worldRadius && (!closest || dist < closest.dist)) {
          closest = { dist, npc: npc.state };
        }
      }

      if (closest) {
        this.npcPanel.show(closest.npc);
      }
    });
  }

  /** Show a toast notification when a POI is discovered. */
  private _showPOIToast(label: string): void {
    if (this.poiToast) { this.poiToast.destroy(); this.poiToast = null; }

    const { width, height } = this.scale;
    this.poiToast = this.add
      .text(width / 2, height / 2 - 60, `✦ Discovered: ${label}`, {
        fontFamily: "'Inter', sans-serif",
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd700',
        backgroundColor: 'rgba(8,12,22,0.88)',
        padding: { x: 18, y: 10 },
        resolution: 2,
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(2000)
      .setAlpha(0);

    this.tweens.add({
      targets: this.poiToast,
      alpha: { from: 0, to: 1 },
      y: { from: height / 2 - 40, to: height / 2 - 70 },
      duration: 400,
      yoyo: true,
      hold: 2200,
      ease: 'Sine.easeInOut',
      onComplete: () => { this.poiToast?.destroy(); this.poiToast = null; },
    });
  }

  private _showWelcomeToast(): void {
    const { width, height } = this.scale;
    const toast = this.add
      .text(width / 2, height / 2, '∞ Infinite World God Sandbox\nPhases 1–4 Active | C = Chronicle', {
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
