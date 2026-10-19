// CHANGELOG
// v0.1 — Initial: Load/unload chunks around camera, emit events for NPC system
// v0.2 — Phase 2: Wire in DecorationGenerator, CollisionSystem, WaterAnimator,
//         MiniMap tile registration, and POIGenerator.
// v0.3 — Sprint D: Add setTileAt() and getTileAt() public API to eliminate `as any`
//         in GodPowerSystem. Proper encapsulation for all tile-mutation callers.

import { CHUNK_PX, RENDER_DIST, UNLOAD_DIST, TILE_SIZE, CHUNK_TILES } from '../config/GameConfig';
import { ChunkGenerator, type ChunkData } from './ChunkGenerator';
import { type BiomeType } from './Biome';
import { DecorationGenerator } from './DecorationGenerator';
import { WaterAnimator } from './WaterAnimator';
import { POIGenerator } from './POIGenerator';
import { Collision } from '../systems/CollisionSystem';
import { worldToChunk, chunkToWorld, chunkChebyshev } from '../utils/CoordUtils';
import { EventBus } from '../utils/EventBus';
import type { MiniMap } from '../ui/MiniMap';

// ── Types ──────────────────────────────────────────────────────────────────────
interface LoadedChunk {
  cx:         number;
  cy:         number;
  data:       ChunkData;
  image:      Phaser.GameObjects.Image;
  textureKey: string;
}

// ── ChunkManager ──────────────────────────────────────────────────────────────
export class ChunkManager {
  private readonly scene:     Phaser.Scene;
  private readonly generator: ChunkGenerator;
  private readonly chunks     = new Map<string, LoadedChunk>();

  // Phase 2 systems
  private readonly waterAnim:    WaterAnimator;
  private readonly poiGen:       POIGenerator;
  private miniMap: MiniMap | null = null;

  /** Last chunk coord of the camera — skip update when unchanged. */
  private lastCX = NaN;
  private lastCY = NaN;

  // POI discovery throttle
  private discoveryTimer = 0;
  private readonly DISCOVERY_INTERVAL = 1000; // check every 1s

  constructor(scene: Phaser.Scene, generator: ChunkGenerator, seed: number) {
    this.scene     = scene;
    this.generator = generator;
    this.waterAnim = new WaterAnimator();
    this.poiGen    = new POIGenerator(seed);
  }

  /** Provide a MiniMap reference after it is created in WorldScene. */
  setMiniMap(mm: MiniMap): void {
    this.miniMap = mm;
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Call every frame with the camera's world-space centre.
   * Loads newly visible chunks; unloads chunks that are too far away.
   */
  update(cameraWorldX: number, cameraWorldY: number, deltaMs: number): void {
    const { cx: centerCX, cy: centerCY } = worldToChunk(cameraWorldX, cameraWorldY);

    // Skip expensive iteration if the camera hasn't crossed a chunk boundary.
    if (centerCX === this.lastCX && centerCY === this.lastCY) {
      // Still tick water and POI discovery even if we didn't cross a boundary
      this.waterAnim.update(deltaMs);
      this._tickDiscovery(deltaMs, cameraWorldX, cameraWorldY);
      return;
    }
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

    // Tick water animation
    this.waterAnim.update(deltaMs);
    this._tickDiscovery(deltaMs, cameraWorldX, cameraWorldY);
  }

  /** Total number of currently loaded chunks. */
  get loadedCount(): number { return this.chunks.size; }

  /** Expose POI generator for MiniMap rendering. */
  get poiGenerator(): POIGenerator { return this.poiGen; }

  /**
   * Read the BiomeType of a tile at a world-pixel position.
   * Returns null if the chunk containing that position is not loaded.
   */
  getTileAt(worldX: number, worldY: number): BiomeType | null {
    const cx = Math.floor(worldX / CHUNK_PX);
    const cy = Math.floor(worldY / CHUNK_PX);
    const chunk = this.chunks.get(this._key(cx, cy));
    if (!chunk) return null;
    const tx = Math.floor((worldX - cx * CHUNK_PX) / TILE_SIZE);
    const ty = Math.floor((worldY - cy * CHUNK_PX) / TILE_SIZE);
    const idx = ty * CHUNK_TILES + tx;
    return chunk.data.tiles[idx] as BiomeType;
  }

  /**
   * Set a tile biome at a world-pixel position and re-render the chunk texture.
   * Returns false if the chunk is not loaded (nothing happens).
   */
  setTileAt(worldX: number, worldY: number, biome: BiomeType): boolean {
    const cx = Math.floor(worldX / CHUNK_PX);
    const cy = Math.floor(worldY / CHUNK_PX);
    const key = this._key(cx, cy);
    const chunk = this.chunks.get(key);
    if (!chunk) return false;
    const tx = Math.floor((worldX - cx * CHUNK_PX) / TILE_SIZE);
    const ty = Math.floor((worldY - cy * CHUNK_PX) / TILE_SIZE);
    if (tx < 0 || tx >= CHUNK_TILES || ty < 0 || ty >= CHUNK_TILES) return false;
    chunk.data.tiles[ty * CHUNK_TILES + tx] = biome;
    // Re-render chunk texture with updated tile data
    this.generator.renderToTexture(this.scene, chunk.textureKey, cx, cy, chunk.data.tiles);
    return true;
  }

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

    // 2. Render tiles to a CanvasTexture (Phase 2: rich tile art + edge blending + baked decos).
    this.generator.renderToTexture(this.scene, textureKey, cx, cy, data.tiles);

    // 3. Place image at chunk's world-space top-left corner (pixel-rounded to prevent seam lines).
    const origin = chunkToWorld(cx, cy);
    const image  = this.scene.add.image(Math.round(origin.x), Math.round(origin.y), textureKey).setOrigin(0, 0);
    this.scene.children.sendToBack(image);

    // 4. Register with CollisionSystem.
    Collision.registerChunk(cx, cy, data.tiles);

    // 5. Register with WaterAnimator (only if water-dominant).
    const phaseOffset = ((cx * 7 + cy * 13) % 100) / 100 * Math.PI * 2;
    this.waterAnim.registerChunk(key, image, data.dominantBiome, phaseOffset);

    // 6. Register with MiniMap.
    this.miniMap?.registerChunk(cx, cy, data.tiles);

    // 7. Check for POI in this chunk.
    const poiType = this.poiGen.getPOIForChunk(cx, cy);
    if (poiType) {
      this.poiGen.spawnPOI(this.scene, cx, cy, poiType);
    }

    this.chunks.set(key, { cx, cy, data, image, textureKey });

    // Notify other systems (NPC spawner listens to this).
    EventBus.emit('chunk:loaded', { cx: cx, cy, dominantBiome: data.dominantBiome });
  }

  private _unloadChunk(key: string, chunk: LoadedChunk): void {
    // Destroy terrain image
    chunk.image.destroy();
    if (this.scene.textures.exists(chunk.textureKey)) {
      this.scene.textures.remove(chunk.textureKey);
    }

    // Unregister from subsystems
    Collision.unregisterChunk(chunk.cx, chunk.cy);
    this.waterAnim.unregisterChunk(key);
    this.miniMap?.unregisterChunk(chunk.cx, chunk.cy);
    this.poiGen.destroyPOI(chunk.cx, chunk.cy);

    this.chunks.delete(key);
    EventBus.emit('chunk:unloaded', { cx: chunk.cx, cy: chunk.cy });
  }

  private _tickDiscovery(deltaMs: number, camX: number, camY: number): void {
    this.discoveryTimer += deltaMs;
    if (this.discoveryTimer >= this.DISCOVERY_INTERVAL) {
      this.discoveryTimer = 0;
      this.poiGen.checkDiscovery(camX, camY);
    }
  }
}
