# 📱 Touch Controls — Implementation Review

> **Feature:** Mobile touch support (drag-to-pan + pinch-to-zoom)
> **Version:** CameraSystem v0.2
> **Files modified:** 3

---

## Overview

This document explains exactly **what was changed**, **why**, and **how** each piece works
so you can review, tweak, or extend the touch controls at any time.

---

## Files Changed

| File | What changed |
|---|---|
| `src/systems/CameraSystem.ts` | Core touch logic |
| `src/world/WorldScene.ts` | HUD hint (desktop vs mobile text) |
| `index.html` | Viewport meta tag + CSS `touch-action` |

---

## 1 · `index.html` — Prevent browser interference

### 1a · Viewport meta tag

```html
<!-- BEFORE -->
<meta name="viewport" content="width=device-width, initial-scale=1.0" />

<!-- AFTER -->
<meta name="viewport" content="width=device-width, initial-scale=1.0,
      maximum-scale=1.0, user-scalable=no" />
```

**Why:** Without `user-scalable=no`, iOS Safari intercepts a two-finger pinch and
zooms the whole browser page before Phaser ever sees the touch event. This disables
that native behaviour so our game's pinch-to-zoom works instead.

---

### 1b · CSS `touch-action: none`

```css
#game-container {
  touch-action: none;   /* added */
}
#game-container canvas {
  touch-action: none;   /* added */
}
```

**Why:** Chrome/Android has a separate "touch action" pipeline. Even if `user-scalable=no`
is set, Chrome still intercepts vertical swipes for page scroll unless you explicitly
tell the element to opt-out with `touch-action: none`. Without this, panning up/down
would cause the page to bounce rather than moving the camera.

---

## 2 · `src/systems/CameraSystem.ts` — The main logic

### State fields added

```ts
// Drag-pan state
private dragPointer: Phaser.Input.Pointer | null = null;
private dragStartWorld = { x: 0, y: 0 };

// Pinch-to-zoom state
private pinchStartDist = 0;
private pinchStartZoom = 1;
private isPinching = false;
```

| Field | Purpose |
|---|---|
| `dragPointer` | Reference to the pointer currently driving the drag. `null` = not dragging. |
| `dragStartWorld` | The **world-space** coordinate under the finger when the drag began. This is the anchor point used to keep the world "glued" to the finger. |
| `pinchStartDist` | Pixel distance between two fingers at the moment the pinch started. |
| `pinchStartZoom` | Camera zoom level when the pinch started. Used as a base multiplier. |
| `isPinching` | Flag that differentiates a two-finger gesture from a single-finger drag. |

---

### Event: `pointerdown` — Starting a gesture

```ts
scene.input.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
  const activePointers = scene.input.manager.pointers.filter(p => p.isDown);

  if (activePointers.length === 1) {
    // ── Single finger: start drag-pan ──────────────────────────────────
    this.dragPointer    = ptr;
    this.dragStartWorld = {
      x: this.cam.scrollX + ptr.x / this.cam.zoom,
      y: this.cam.scrollY + ptr.y / this.cam.zoom,
    };
    this.isPinching = false;

  } else if (activePointers.length === 2) {
    // ── Second finger: switch to pinch mode ────────────────────────────
    this.dragPointer    = null;
    this.isPinching     = true;
    this.pinchStartDist = this._pointerDist(activePointers[0], activePointers[1]);
    this.pinchStartZoom = this.cam.zoom;
    this.targetZoom     = this.cam.zoom;
  }
});
```

**Key concept — world anchor:**

```
dragStartWorld.x = scrollX + (screenX / zoom)
```

`scrollX` is the camera's top-left corner in world-space.
Dividing screen coordinates by zoom converts them to world-space.
Adding them together gives the **world point directly under the finger**.
Later, on every move event we reposition the camera so that same world point
stays under the finger — creating a "grab and drag" feel.

---

### Event: `pointermove` — Executing the gesture

```ts
scene.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
  const activePointers = scene.input.manager.pointers.filter(p => p.isDown);

  if (this.isPinching && activePointers.length === 2) {
    // ── Pinch zoom ─────────────────────────────────────────────────────
    const currentDist = this._pointerDist(activePointers[0], activePointers[1]);
    if (this.pinchStartDist > 0) {
      const ratio = currentDist / this.pinchStartDist;
      this.targetZoom = clamp(this.pinchStartZoom * ratio, ZOOM_MIN, ZOOM_MAX);
      this.cam.zoom   = this.targetZoom; // immediate — no lerp on touch
    }

  } else if (this.dragPointer && ptr.id === this.dragPointer.id && ptr.isDown) {
    // ── Drag pan ───────────────────────────────────────────────────────
    const dx = Math.abs(ptr.x - ptr.downX);
    const dy = Math.abs(ptr.y - ptr.downY);
    if (dx > DRAG_THRESHOLD || dy > DRAG_THRESHOLD) {  // DRAG_THRESHOLD = 4px
      this.cam.scrollX = this.dragStartWorld.x - ptr.x / this.cam.zoom;
      this.cam.scrollY = this.dragStartWorld.y - ptr.y / this.cam.zoom;
    }
  }
});
```

**Pinch zoom formula:**

```
newZoom = pinchStartZoom × (currentFingerDistance / startFingerDistance)
```

If fingers are twice as far apart as when the pinch started → zoom doubles.
If fingers are half as close → zoom halves. Clamped to [ZOOM_MIN, ZOOM_MAX].

**Drag pan formula:**

```
scrollX = dragStartWorld.x - (currentScreenX / zoom)
```

Rearranged from: `worldUnderPointer = scrollX + screenX / zoom`
We always want `worldUnderPointer = dragStartWorld`, so we solve for `scrollX`.

The `DRAG_THRESHOLD = 4px` prevents micro-jitter from tiny accidental taps
registering as pans.

---

### Event: `pointerup` — Ending a gesture

```ts
scene.input.on('pointerup', (_ptr: Phaser.Input.Pointer) => {
  const activePointers = scene.input.manager.pointers.filter(p => p.isDown);

  if (activePointers.length < 2) {
    this.isPinching = false;
  }
  if (activePointers.length === 0) {
    this.dragPointer = null;           // Both fingers lifted
  } else if (activePointers.length === 1) {
    // One finger still down after pinch — seamlessly resume drag-pan
    const remaining     = activePointers[0];
    this.dragPointer    = remaining;
    this.dragStartWorld = {
      x: this.cam.scrollX + remaining.x / this.cam.zoom,
      y: this.cam.scrollY + remaining.y / this.cam.zoom,
    };
  }
});
```

**Why the "seamless resume" matters:**
Without this, lifting one finger after a pinch would cause the camera to snap/jump
because the drag state is stale. By re-anchoring `dragStartWorld` from the remaining
finger's current position, the transition from pinch → single-drag is seamless.

---

### Helper: `_pointerDist`

```ts
private _pointerDist(a: Phaser.Input.Pointer, b: Phaser.Input.Pointer): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}
```

Simple Euclidean (straight-line) distance between two screen-space pointer positions.

---

## 3 · `src/world/WorldScene.ts` — HUD hint

```ts
private _updateHUD(): void {
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const hint = isTouch
    ? `Drag Pan   Pinch Zoom   F3 Debug   Seed: ${WORLD_SEED}`
    : `WASD / ↑↓←→ Pan   Scroll Zoom   Shift Sprint   F3 Debug   Seed: ${WORLD_SEED}`;
  this.hudText.setText(hint);
}
```

`navigator.maxTouchPoints > 0` catches touch-capable Windows laptops (Surface, etc.)
even if `ontouchstart` isn't defined.

---

## How gestures interact with existing controls

| Input | Desktop | Mobile |
|---|---|---|
| Keyboard WASD / arrows | ✅ Pan | ✅ Pan (if keyboard attached) |
| Scroll wheel | ✅ Zoom | — |
| Shift | ✅ Sprint | — |
| Single pointer drag | ✅ Works (mouse drag) | ✅ Works (finger drag) |
| Two-finger pinch | — | ✅ Zoom |

Mouse drag on desktop also works because Phaser uses the same `pointerdown / pointermove / pointerup`
events for both mouse and touch — the same code path handles both.

---

## Tuning constants

These live in `CameraSystem.ts` (top of file):

| Constant | Default | Effect |
|---|---|---|
| `DRAG_THRESHOLD` | `4` (px) | Minimum movement before drag-pan activates. Raise to reduce jitter on shaky hands. |
| `ZOOM_SPEED` (in GameConfig) | `0.12` | Scroll-wheel zoom step size. Does **not** affect pinch (which is ratio-based). |
| `ZOOM_MIN` (in GameConfig) | `0.2` | Minimum zoom for both pinch and scroll. |
| `ZOOM_MAX` (in GameConfig) | `6.0` | Maximum zoom for both pinch and scroll. |

---

## Testing on your phone

1. Run `npm run dev -- --host` to expose on the local network.
2. Vite will print something like `http://192.168.x.x:5173`.
3. Open that URL in your phone's browser (must be on same Wi-Fi).
4. Test single-finger drag → camera should pan smoothly.
5. Test two-finger pinch open/close → camera should zoom in/out.
6. Test lifting one finger mid-pinch → should seamlessly continue as drag.
