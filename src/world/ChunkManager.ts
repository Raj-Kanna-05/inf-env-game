// CHANGELOG
// v0.1 — Initial: Load/unload chunks around camera, emit events for NPC system

import { CHUNK_PX, RENDER_DIST, UNLOAD_DIST } from '../config/GameConfig';
import { ChunkGenerator, type ChunkData } from './ChunkGenerator';
import { worldToChunk, chunkToWorld, chunkChebyshev } from '../utils/CoordUtils';
import { EventBus } from '../utils/EventBus';

// ── Types ──────────────────────────────────────────────────────────────────────
interface LoadedChunk {
  cx: number;
  cy: number;
  data: ChunkData;
  image: Phaser.GameObjects.Image;
  textureKey: string;
}

// ── ChunkManager ──────────────────────────────────────────────────────────────
export class ChunkManager {
  private readonly scene: Phaser.Scene;
  private readonly generator: ChunkGenerator;
  private readonly chunks = new Map<string, LoadedChunk>();

  /** Last chunk coord of the camera — skip update when unchanged. */
  private lastCX = NaN;
  private lastCY = NaN;

  constructor(scene: Phaser.Scene, generator: ChunkGenerator) {
    this.scene     = scene;
    this.generator = generator;
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Call every frame with the camera's world-space centre.
   * Loads newly visible chunks; unloads chunks that are too far away.
   */
  update(cameraWorldX: number, cameraWorldY: number): void {
    const { cx: centerCX, cy: centerCY } = worldToChunk(cameraWorldX, cameraWorldY);

    // Skip expensive iteration if the camera hasn't crossed a chunk boundary.
    if (centerCX === this.lastCX && centerCY === this.lastCY) return;
    this.lastCX = centerCX;
    this.lastCY = centerCY;

    // ── Load missing chunks in render radius ───────────────────────────────
    for (let dy = -RENDER_DIST; dy <= RENDER_DIST; dy++) {
      for (let dx = -RENDER_DIST; dx <= RENDER_DIST; dx++) {
        const cx = centerCX + dx;
        const cy = centerCY + dy;
        const key = this._key(cx, cy);
        if (!this.chunks.has(key)) {
          this._loadChunk(cx, cy, key);
        }
      }
    }

    // ── Unload distant chunks ──────────────────────────────────────────────
    for (const [key, chunk] of this.chunks) {
      if (chunkChebyshev(chunk.cx, chunk.cy, centerCX, centerCY) > UNLOAD_DIST) {
        this._unloadChunk(key, chunk);
      }
    }
  }

  /** Total number of currently loaded chunks. */
  get loadedCount(): number { return this.chunks.size; }

  /** Destroy all loaded chunks (call on scene shutdown). */
  destroy(): void {
    for (const [key, chunk] of this.chunks) {
      this._unloadChunk(key, chunk);
    }
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  private _key(cx: number, cy: number): string { return `${cx},${cy}`; }

  private _loadChunk(cx: number, cy: number, key: string): void {
    // Safety guard: Phaser will error if a texture key already exists.
    const textureKey = `chunk_${key}`;
    if (this.scene.textures.exists(textureKey)) {
      this.scene.textures.remove(textureKey);
    }

    // 1. Generate tile data (pure computation, no Phaser objects).
    const data = this.generator.generate(cx, cy);

    // 2. Render tiles to a CanvasTexture.
    this.generator.renderToTexture(this.scene, textureKey, cx, cy, data.tiles);

    // 3. Place image at chunk's world-space top-left corner.
    const origin = chunkToWorld(cx, cy);
    const image  = this.scene.add.image(origin.x, origin.y, textureKey).setOrigin(0, 0);

    // 4. Send to back so NPCs always render on top.
    this.scene.children.sendToBack(image);

    this.chunks.set(key, { cx, cy, data, image, textureKey });

    // Notify other systems (NPC spawner listens to this).
    EventBus.emit('chunk:loaded', { cx, cy, dominantBiome: data.dominantBiome });
  }

  private _unloadChunk(key: string, chunk: LoadedChunk): void {
    chunk.image.destroy();
    if (this.scene.textures.exists(chunk.textureKey)) {
      this.scene.textures.remove(chunk.textureKey);
    }
    this.chunks.delete(key);

    EventBus.emit('chunk:unloaded', { cx: chunk.cx, cy: chunk.cy });
  }
}
