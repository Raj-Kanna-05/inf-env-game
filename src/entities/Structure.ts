// CHANGELOG
// v0.1 — Phase 4: Structure entity — Represents buildings constructed by Factions.

import Phaser from 'phaser';

export type StructureType = 'campfire' | 'hut' | 'farm' | 'wall';

export interface StructureState {
  id: string;
  type: StructureType;
  factionId: string;
  worldX: number;
  worldY: number;
  health: number;
  maxHealth: number;
}

export class Structure {
  readonly state: StructureState;
  readonly sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc | Phaser.GameObjects.Rectangle;
  private readonly shadow: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Arc;

  constructor(
    scene: Phaser.Scene,
    id: string,
    type: StructureType,
    factionId: string,
    factionColor: number,
    worldX: number,
    worldY: number
  ) {
    this.state = {
      id,
      type,
      factionId,
      worldX,
      worldY,
      health: 100,
      maxHealth: 100,
    };

    // Placeholder visual representations based on type
    switch (type) {
      case 'campfire':
        this.sprite = scene.add.arc(worldX, worldY, 6, 0, 360, false, 0xffaa00);
        this.sprite.setStrokeStyle(1, 0x884400);
        this.shadow = scene.add.arc(worldX + 2, worldY + 2, 6, 0, 360, false, 0x000000, 0.3);
        break;
      case 'hut':
        this.sprite = scene.add.rectangle(worldX, worldY, 20, 20, 0x8b5a2b);
        this.sprite.setStrokeStyle(2, factionColor);
        this.shadow = scene.add.rectangle(worldX + 2, worldY + 2, 20, 20, 0x000000, 0.3);
        break;
      case 'farm':
        this.sprite = scene.add.rectangle(worldX, worldY, 24, 24, 0x55aa55);
        this.sprite.setStrokeStyle(1, 0x336633);
        this.shadow = scene.add.rectangle(worldX + 2, worldY + 2, 24, 24, 0x000000, 0.3);
        break;
      case 'wall':
        this.sprite = scene.add.rectangle(worldX, worldY, 16, 16, 0x888888);
        this.sprite.setStrokeStyle(1, 0x444444);
        this.shadow = scene.add.rectangle(worldX + 2, worldY + 2, 16, 16, 0x000000, 0.3);
        break;
    }

    this.sprite.setDepth(15); // Above terrain, below NPCs
    this.shadow.setDepth(14);
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
