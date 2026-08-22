// CHANGELOG
// v0.1 — Initial: Phaser 3 bootstrap — Resize scale, WebGL renderer, WorldScene entry

import Phaser from 'phaser';
import { WorldScene } from './world/WorldScene';

// ── Phaser game config ────────────────────────────────────────────────────────
const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,           // WebGL with Canvas fallback
  backgroundColor: '#0d1520',  // Deep ocean colour shown before first chunk loads
  parent: 'game-container',

  scale: {
    mode:       Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },

  scene: [WorldScene],

  render: {
    antialias:    false,  // Sharp tile edges
    pixelArt:     false,
    roundPixels:  true,
  },

  fps: {
    target:    60,
    smoothStep: true,
  },

  // No physics engine in Phase 1 — pure world-coordinate movement.
  physics: {
    default: 'arcade',
    arcade:  { debug: false, gravity: { x: 0, y: 0 } },
  },
};

// ── Bootstrap ─────────────────────────────────────────────────────────────────
const game = new Phaser.Game(config);

// Expose on window for quick console debugging during development.
(window as unknown as Record<string, unknown>)['__game'] = game;
