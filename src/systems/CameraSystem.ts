// CHANGELOG
// v0.1 — Initial: God-mode free camera with smooth pan + scroll-wheel zoom

import { CAMERA_SPEED, ZOOM_SPEED, ZOOM_MIN, ZOOM_MAX } from '../config/GameConfig';
import { type InputState } from './InputSystem';
import { clamp } from '../utils/CoordUtils';
import { EventBus } from '../utils/EventBus';

const SPRINT_MULTIPLIER = 3.0;

// ── CameraSystem ──────────────────────────────────────────────────────────────
export class CameraSystem {
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private targetZoom: number;

  constructor(scene: Phaser.Scene) {
    this.cam = scene.cameras.main;
    this.targetZoom = 1.0;

    // Remove default world bounds so the camera can pan infinitely.
    this.cam.removeBounds();

    // Smooth zoom via scroll wheel.
    scene.input.on(
      'wheel',
      (_pointer: unknown, _objs: unknown, _dx: number, dy: number) => {
        const factor = dy > 0 ? (1 - ZOOM_SPEED) : (1 + ZOOM_SPEED);
        this.targetZoom = clamp(this.targetZoom * factor, ZOOM_MIN, ZOOM_MAX);
      },
    );
  }

  /**
   * Update camera scroll and zoom based on current input state.
   * @param input   Current frame input state.
   * @param deltaMs Frame delta in milliseconds.
   */
  update(input: InputState, deltaMs: number): void {
    const deltaSec = deltaMs / 1000;
    const sprint   = input.sprint ? SPRINT_MULTIPLIER : 1.0;

    // Speed scales inversely with zoom so pan speed feels constant in world-space.
    const speed = (CAMERA_SPEED / this.cam.zoom) * sprint;

    if (input.left)  this.cam.scrollX -= speed * deltaSec;
    if (input.right) this.cam.scrollX += speed * deltaSec;
    if (input.up)    this.cam.scrollY -= speed * deltaSec;
    if (input.down)  this.cam.scrollY += speed * deltaSec;

    // Keyboard zoom (+ / -).
    if (input.zoomIn)  this.targetZoom = clamp(this.targetZoom * (1 + ZOOM_SPEED), ZOOM_MIN, ZOOM_MAX);
    if (input.zoomOut) this.targetZoom = clamp(this.targetZoom * (1 - ZOOM_SPEED), ZOOM_MIN, ZOOM_MAX);

    // Lerp current zoom toward target for smooth animation.
    this.cam.zoom += (this.targetZoom - this.cam.zoom) * Math.min(1, 12 * deltaSec);
  }

  /** World-space X of the camera centre. */
  get worldX(): number { return this.cam.scrollX + this.cam.width  / 2; }

  /** World-space Y of the camera centre. */
  get worldY(): number { return this.cam.scrollY + this.cam.height / 2; }

  get zoom(): number { return this.cam.zoom; }
}
