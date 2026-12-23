import Phaser from 'phaser';
import { gameAudio } from '../audio';

export const ANIM_PACKS = [
  'prof_idle',
  'prof_walk',
  'prof_run',
  'prof_jump',
  'prof_fall',
  'prof_collect',
  'prof_hurt',
  'prof_victory',
  'patrol_walk',
  'chaser_fly',
  'turret_idle',
  'turret_attack',
] as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload(): void {
    const { width, height } = this.scale;
    const cx = width / 2;
    const cy = height / 2;

    const bg = this.add.rectangle(cx, cy, width, height, 0x1b2838);
    const barBg = this.add.rectangle(cx, cy + 28, Math.min(340, width - 60), 22, 0x0f1722);
    barBg.setStrokeStyle(3, 0x2b1d14);
    const barFill = this.add.rectangle(
      cx - barBg.width / 2 + 4,
      cy + 28,
      0,
      14,
      0x4cd964,
    ).setOrigin(0, 0.5);

    const label = this.add
      .text(cx, cy - 12, 'Carregando a escola...', {
        fontFamily: 'LilitaOne, sans-serif',
        fontSize: '26px',
        color: '#ffd54f',
        stroke: '#2b1d14',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    this.load.on('progress', (value: number) => {
      barFill.width = Math.max(8, (barBg.width - 8) * value);
    });

    this.load.on('complete', () => {
      bg.destroy();
      barBg.destroy();
      barFill.destroy();
      label.destroy();
    });

    // Backgrounds
    this.load.image('stage1_bg', 'assets/backgrounds/stage1_bg.png');
    this.load.image('stage2_bg', 'assets/backgrounds/stage2_bg.png');
    this.load.image('stage3_bg', 'assets/backgrounds/stage3_bg.png');

    // Collectibles & Props
    this.load.image('item_leaves', 'assets/sprites/item_leaves.png');
    this.load.image('item_banana', 'assets/sprites/item_banana.png');
    this.load.image('item_fruit', 'assets/sprites/item_fruit.png');
    this.load.image('item_twigs', 'assets/sprites/item_twigs.png');
    this.load.image('photo_old', 'assets/sprites/photo_old.png');
    this.load.image('photo_event', 'assets/sprites/photo_event.png');
    this.load.image('photo_portrait', 'assets/sprites/photo_portrait.png');
    this.load.image('photo_special', 'assets/sprites/photo_special.png');

    this.load.image('prop_composter', 'assets/sprites/prop_composter.png');
    this.load.image('prop_door_stairs', 'assets/sprites/prop_door_stairs.png');
    this.load.image('prop_door_staff', 'assets/sprites/prop_door_staff.png');
    this.load.image('prop_crate', 'assets/sprites/prop_crate.png');
    this.load.image('prop_bench', 'assets/sprites/prop_bench.png');
    this.load.image('prop_locker', 'assets/sprites/prop_locker.png');

    // Load all video-generated animation packs
    for (const anim of ANIM_PACKS) {
      this.load.pack(`${anim}_pack`, `assets/${anim}/pack.json`);
    }
  }

  create(): void {
    // Start loading audio asynchronously once sprites are ready
    void gameAudio.init();
    // Generate small crisp particle texture once
    if (!this.textures.exists('fx_spark')) {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xffffff, 1);
      g.fillCircle(8, 8, 7);
      g.generateTexture('fx_spark', 16, 16);
      g.destroy();
    }

    this.scene.start('GameScene', { stageId: 1, mode: 'title', score: 0 });
  }
}
