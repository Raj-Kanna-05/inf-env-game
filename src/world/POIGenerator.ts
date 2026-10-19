// CHANGELOG
// v0.1 — Phase 2: Deterministic Points of Interest generator.
//         Rare (~1 per 400 chunks) world features that serve as landmarks
//         and future quest anchors. Emits `poi:discovered` when camera enters range.

import Phaser from 'phaser';
import { CHUNK_PX, WORLD_SEED } from '../config/GameConfig';
import { EventBus } from '../utils/EventBus';
import { tileHash } from '../utils/CoordUtils';

// ── POI Types ─────────────────────────────────────────────────────────────────
export type POIType = 'ancient_ruin' | 'cave_entrance' | 'shrine' | 'abandoned_camp' | 'standing_stones';

export interface POI {
  type:    POIType;
  worldX:  number;
  worldY:  number;
  chunkX:  number;
  chunkY:  number;
  label:   string;
  sprite?: Phaser.GameObjects.Container;
  discovered: boolean;
}

// How likely a chunk is to have a POI (keeps them rare but findable)
const POI_THRESHOLD = 0.025; // ~2.5% of chunks

// Minimum chunk distance between any two POIs (prevents clustering)
const POI_MIN_CHUNK_DIST = 8;

const POI_TYPES: POIType[] = ['ancient_ruin', 'cave_entrance', 'shrine', 'abandoned_camp', 'standing_stones'];
const POI_LABELS: Record<POIType, string> = {
  ancient_ruin:    '🏛 Ancient Ruin',
  cave_entrance:   '🕳 Cave Entrance',
  shrine:          '⛩ Shrine',
  abandoned_camp:  '🏕 Abandoned Camp',
  standing_stones: '🗿 Standing Stones',
};

// ── POIGenerator ──────────────────────────────────────────────────────────────
export class POIGenerator {
  private readonly seed: number;
  private readonly activePOIs = new Map<string, POI>(); // key = "cx,cy"

  constructor(seed = WORLD_SEED) {
    this.seed = seed;
  }

  /**
   * Check if a chunk has a POI. Deterministic — same inputs → same result.
   * Returns null if no POI for this chunk.
   */
  getPOIForChunk(cx: number, cy: number): POIType | null {
    const h = tileHash(cx ^ this.seed, cy ^ (this.seed >> 3), 7, 13);
    if (h > POI_THRESHOLD) return null;

    // Check spacing: skip if another POI is too close
    for (const [, poi] of this.activePOIs) {
      const dist = Math.max(Math.abs(poi.chunkX - cx), Math.abs(poi.chunkY - cy));
      if (dist < POI_MIN_CHUNK_DIST) return null;
    }

    const typeH = tileHash(cx ^ (this.seed >> 1), cy ^ this.seed, 3, 5);
    return POI_TYPES[Math.floor(typeH * POI_TYPES.length)];
  }

  /**
   * Spawn a POI into the scene.
   * Called by ChunkManager when a chunk with a POI is loaded.
   */
  spawnPOI(scene: Phaser.Scene, cx: number, cy: number, type: POIType): POI {
    const key = `${cx},${cy}`;
    if (this.activePOIs.has(key)) return this.activePOIs.get(key)!;

    // Place at chunk centre with slight offset using hash
    const h = tileHash(cx, cy, 11, 17);
    const worldX = cx * CHUNK_PX + CHUNK_PX * 0.3 + h * CHUNK_PX * 0.4;
    const worldY = cy * CHUNK_PX + CHUNK_PX * 0.3 + tileHash(cy, cx, 7, 3) * CHUNK_PX * 0.4;

    const container = scene.add.container(worldX, worldY);
    _drawPOI(scene, container, type);
    container.setDepth(15); // above terrain + decorations, below NPCs

    const poi: POI = {
      type, worldX, worldY, chunkX: cx, chunkY: cy,
      label: POI_LABELS[type],
      sprite: container,
      discovered: false,
    };

    this.activePOIs.set(key, poi);
    return poi;
  }

  /**
   * Remove POI sprites when a chunk unloads.
   */
  destroyPOI(cx: number, cy: number): void {
    const key = `${cx},${cy}`;
    const poi = this.activePOIs.get(key);
    if (poi) {
      poi.sprite?.destroy();
      this.activePOIs.delete(key);
    }
  }

  /**
   * Check if camera is near any undiscovered POIs and emit discovery events.
   * Call once per second from WorldScene.
   */
  checkDiscovery(cameraWorldX: number, cameraWorldY: number): void {
    const DISCOVERY_RADIUS_SQ = (CHUNK_PX * 2.5) ** 2;
    for (const [, poi] of this.activePOIs) {
      if (poi.discovered) continue;
      const dx = poi.worldX - cameraWorldX;
      const dy = poi.worldY - cameraWorldY;
      if (dx * dx + dy * dy < DISCOVERY_RADIUS_SQ) {
        poi.discovered = true;
        EventBus.emit('poi:discovered', { type: poi.type, worldX: poi.worldX, worldY: poi.worldY, label: poi.label });
      }
    }
  }

  /** All active POIs — used by MiniMap for rendering dots. */
  get allPOIs(): IterableIterator<POI> { return this.activePOIs.values(); }
}

// ── POI visual drawing ─────────────────────────────────────────────────────────

function _drawPOI(scene: Phaser.Scene, container: Phaser.GameObjects.Container, type: POIType): void {
  const g = scene.add.graphics();

  // Glow halo
  g.fillStyle(0xffd700, 0.18);
  g.fillCircle(0, 0, 28);

  switch (type) {
    case 'ancient_ruin':     _drawRuin(g);         break;
    case 'cave_entrance':    _drawCave(g);          break;
    case 'shrine':           _drawShrine(g);        break;
    case 'abandoned_camp':   _drawCamp(g);          break;
    case 'standing_stones':  _drawStones(g);        break;
  }

  // Label text
  const text = scene.add.text(0, 22, POI_LABELS[type], {
    fontFamily: "'Inter', sans-serif",
    fontSize: '9px',
    color: '#ffd700',
    backgroundColor: 'rgba(0,0,0,0.55)',
    padding: { x: 4, y: 2 },
    resolution: 2,
  }).setOrigin(0.5, 0);

  container.add([g, text]);

  // Pulsing glow tween
  scene.tweens.add({
    targets: g,
    alpha: { from: 0.75, to: 1 },
    duration: 1800,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
}

function _drawRuin(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(0x9a8870, 1);
  // Broken pillars
  g.fillRect(-14, -14, 6, 18);
  g.fillRect(8, -10, 6, 14);
  g.fillRect(-6, -6, 6, 10);
  // Base slabs
  g.fillStyle(0x7a6850, 1);
  g.fillRect(-16, 4, 34, 4);
  // Rubble
  g.fillStyle(0x8a7860, 1);
  g.fillEllipse(-4, 8, 10, 5);
  g.fillEllipse(8, 6, 7, 4);
}

function _drawCave(g: Phaser.GameObjects.Graphics): void {
  // Rock arch
  g.fillStyle(0x6a6060, 1);
  g.fillEllipse(0, 0, 32, 24);
  // Dark mouth
  g.fillStyle(0x111111, 1);
  g.fillEllipse(0, 2, 20, 16);
  // Ground
  g.fillStyle(0x5a5050, 1);
  g.fillRect(-16, 8, 32, 6);
}

function _drawShrine(g: Phaser.GameObjects.Graphics): void {
  // Torii gate style
  g.fillStyle(0xcc2222, 1);
  g.fillRect(-14, -6, 28, 4);  // Top beam
  g.fillRect(-12, -2, 24, 3);  // Lower beam
  g.fillRect(-12, -16, 3, 14); // Left pillar
  g.fillRect(9,   -16, 3, 14); // Right pillar
  // Base
  g.fillStyle(0x8a3322, 1);
  g.fillRect(-14, 2, 28, 4);
  // Glow
  g.fillStyle(0xffaa00, 0.3);
  g.fillCircle(0, -6, 10);
}

function _drawCamp(g: Phaser.GameObjects.Graphics): void {
  // Tent
  g.fillStyle(0x8a6a3a, 1);
  g.fillTriangle(0, -18, -14, 6, 14, 6);
  g.fillStyle(0x6a4a2a, 1);
  g.fillRect(-3, -2, 6, 8);
  // Campfire embers
  g.fillStyle(0xff6622, 0.8);
  g.fillCircle(0, 10, 5);
  g.fillStyle(0xff2200, 0.6);
  g.fillCircle(0, 10, 3);
  // Log
  g.fillStyle(0x5a3a1a, 1);
  g.fillRect(-7, 8, 14, 3);
}

function _drawStones(g: Phaser.GameObjects.Graphics): void {
  // Circle of standing stones
  g.fillStyle(0x8a8080, 1);
  const count = 6;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const sx = Math.cos(angle) * 12;
    const sy = Math.sin(angle) * 12;
    g.fillRect(sx - 2, sy - 8, 4, 10);
  }
  // Centre marker
  g.fillStyle(0xaaaaaa, 1);
  g.fillCircle(0, 0, 3);
}
