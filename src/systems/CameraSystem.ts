// CHANGELOG
// v0.1 — Initial: God-mode free camera with smooth pan + scroll-wheel zoom
// v0.2 — Touch: single-finger drag pan + two-finger pinch-to-zoom for mobile

import { CAMERA_SPEED, ZOOM_SPEED, ZOOM_MIN, ZOOM_MAX } from '../config/GameConfig';
import { type InputState } from './InputSystem';
import { clamp } from '../utils/CoordUtils';
import { EventBus } from '../utils/EventBus';

const SPRINT_MULTIPLIER = 3.0;

/** Minimum distance (px) a pointer must move before drag pan activates. */
const DRAG_THRESHOLD = 4;

// ── CameraSystem ──────────────────────────────────────────────────────────────
export class CameraSystem {
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private targetZoom: number;

  // ── Touch / pointer drag state ──────────────────────────────────────────────
  /** Pointer currently being used for drag-pan (null = not dragging). */
  private dragPointer: Phaser.Input.Pointer | null = null;
  /** World-space position where the drag started. */
  private dragStartWorld = { x: 0, y: 0 };

  // ── Pinch-to-zoom state ──────────────────────────────────────────────────────
  /** Distance between two pointers at the start of a pinch gesture. */
  private pinchStartDist  = 0;
  /** Camera zoom at the start of the pinch gesture. */
  private pinchStartZoom  = 1;
  /** Whether a two-finger pinch is currently active. */
  private isPinching = false;

  constructor(scene: Phaser.Scene) {
    this.cam = scene.cameras.main;
    this.targetZoom = 1.0;

    // Remove default world bounds so the camera can pan infinitely.
    this.cam.removeBounds();

    // ── Scroll-wheel zoom ─────────────────────────────────────────────────────
    scene.input.on(
      'wheel',
      (_pointer: unknown, _objs: unknown, _dx: number, dy: number) => {
        const factor = dy > 0 ? (1 - ZOOM_SPEED) : (1 + ZOOM_SPEED);
        this.targetZoom = clamp(this.targetZoom * factor, ZOOM_MIN, ZOOM_MAX);
      },
    );

    // ── Pointer down — begin drag or pinch ────────────────────────────────────
    scene.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      const activePointers = scene.input.manager.pointers.filter(
        (p) => p.isDown,
      );

      if (activePointers.length === 1) {
        // Single finger/mouse — start a potential drag-pan.
        this.dragPointer     = ptr;
        this.dragStartWorld  = {
          x: this.cam.scrollX + ptr.x / this.cam.zoom,
          y: this.cam.scrollY + ptr.y / this.cam.zoom,
        };
        this.isPinching = false;
      } else if (activePointers.length === 2) {
        // Second finger landed — switch to pinch mode.
        this.dragPointer    = null;
        this.isPinching     = true;
        this.pinchStartDist = this._pointerDist(activePointers[0], activePointers[1]);
        this.pinchStartZoom = this.cam.zoom;
        this.targetZoom     = this.cam.zoom;
      }
    });

    // ── Pointer move — drag pan or adjust pinch zoom ──────────────────────────
    scene.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      const activePointers = scene.input.manager.pointers.filter(
        (p) => p.isDown,
      );

      if (this.isPinching && activePointers.length === 2) {
        // Pinch: scale zoom proportionally to finger distance change.
        const currentDist = this._pointerDist(activePointers[0], activePointers[1]);
        if (this.pinchStartDist > 0) {
          const ratio = currentDist / this.pinchStartDist;
          this.targetZoom = clamp(this.pinchStartZoom * ratio, ZOOM_MIN, ZOOM_MAX);
          // Apply immediately (no lag) for a tight feel on touch.
          this.cam.zoom = this.targetZoom;
        }
      } else if (this.dragPointer && ptr.id === this.dragPointer.id && ptr.isDown) {
        // Single-finger drag pan.
        const dx = Math.abs(ptr.x - ptr.downX);
        const dy = Math.abs(ptr.y - ptr.downY);
        if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) {
          // Shift camera so the world point under the pointer stays fixed.
          this.cam.scrollX = this.dragStartWorld.x - ptr.x / this.cam.zoom;
          this.cam.scrollY = this.dragStartWorld.y - ptr.y / this.cam.zoom;
        }
      }
    });

    // ── Pointer up — end drag / pinch ─────────────────────────────────────────
    scene.input.on('pointerup', (_ptr: Phaser.Input.Pointer) => {
      const activePointers = scene.input.manager.pointers.filter(
        (p) => p.isDown,
      );

      if (activePointers.length < 2) {
        this.isPinching = false;
      }
      if (activePointers.length === 0) {
        this.dragPointer = null;
      } else if (activePointers.length === 1) {
        // One finger remains after pinch ended — restart drag from current pos.
        const remaining      = activePointers[0];
        this.dragPointer     = remaining;
        this.dragStartWorld  = {
          x: this.cam.scrollX + remaining.x / this.cam.zoom,
          y: this.cam.scrollY + remaining.y / this.cam.zoom,
        };
      }
    });
  }

  // ── Private helpers ──────────────────────────────────────────────────────────

  /** Euclidean pixel distance between two Phaser pointers. */
  private _pointerDist(
    a: Phaser.Input.Pointer,
    b: Phaser.Input.Pointer,
  ): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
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
