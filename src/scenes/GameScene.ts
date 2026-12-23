import Phaser from 'phaser';
import { COLLECTIBLE_TEXTURES, STAGES } from '../levels';
import { gameAudio } from '../audio';
import { hud } from '../hud';
import type {
  CollectibleDef,
  GameStateSnapshot,
  MonsterDef,
  ScreenState,
  StageConfig,
  StageId,
} from '../types';

interface AnimMeta {
  origin: [number, number];
  textureSize: [number, number];
  cycleSeconds?: number;
  strideHeights?: number;
}

interface MonsterRuntime {
  def: MonsterDef;
  sprite: Phaser.Physics.Arcade.Sprite;
  dir: number;
  homeX: number;
  homeY: number;
  attackCooldown: number;
  attackingTimer: number;
  currentAnim: string;
}

interface SceneInitData {
  stageId?: StageId;
  mode?: ScreenState;
  score?: number;
}

const PLAYER_BODY_W = 34;
const PLAYER_BODY_H = 104;
const PLAYER_DISPLAY_H = 120;

const GRAVITY_Y = 1480;
const WALK_SPEED = 245;
const RUN_SPEED = 345;
const JUMP_VELOCITY = -645;
const COYOTE_MS = 115;
const JUMP_BUFFER_MS = 125;

export class GameScene extends Phaser.Scene {
  private stageId: StageId = 1;
  private stageCfg!: StageConfig;
  private screenState: ScreenState = 'title';

  private score = 0;
  private lives = 3;
  private readonly maxLives = 3;
  private energy = 100;
  private collectedCount = 0;
  private requiredCount = 0;
  private missionComplete = false;

  private bgTile!: Phaser.GameObjects.TileSprite;
  private platforms!: Phaser.Physics.Arcade.StaticGroup;
  private collectiblesGroup!: Phaser.Physics.Arcade.Group;
  private monstersGroup!: Phaser.Physics.Arcade.Group;
  private monsters: MonsterRuntime[] = [];

  private player!: Phaser.Physics.Arcade.Sprite;
  private goalSprite!: Phaser.GameObjects.Image;
  private goalZone!: Phaser.GameObjects.Zone;
  private goalArrow!: Phaser.GameObjects.Text;
  private goalLockBadge?: Phaser.GameObjects.Text;

  private keys!: {
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    shift: Phaser.Input.Keyboard.Key;
    r: Phaser.Input.Keyboard.Key;
    enter: Phaser.Input.Keyboard.Key;
  };

  private animMetaCache = new Map<string, AnimMeta>();
  private currentPlayerAnim = '';
  private runHoldTime = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private wasOnGround = true;
  private airDebounce = 0;
  private collectAnimTimer = 0;
  private hurtAnimTimer = 0;
  private invulnTimer = 0;
  private prevGamepadJump = false;

  private resizeHandler?: (gameSize: Phaser.Structs.Size) => void;

  constructor() {
    super('GameScene');
  }

  init(data?: SceneInitData): void {
    this.stageId = data?.stageId ?? 1;
    this.stageCfg = STAGES[this.stageId];
    this.screenState = data?.mode ?? 'playing';
    this.score = data?.score ?? 0;
    this.lives = this.maxLives;
    this.energy = 100;
    this.collectedCount = 0;
    this.requiredCount = this.stageCfg.collectibles.length;
    this.missionComplete = !this.stageCfg.requiresAllItems;

    this.monsters = [];
    this.currentPlayerAnim = '';
    this.runHoldTime = 0;
    this.coyoteTimer = COYOTE_MS;
    this.jumpBufferTimer = 0;
    this.wasOnGround = true;
    this.airDebounce = 0;
    this.collectAnimTimer = 0;
    this.hurtAnimTimer = 0;
    this.invulnTimer = 0;
    this.prevGamepadJump = false;
  }

  create(): void {
    const cfg = this.stageCfg;

    this.physics.world.setBounds(0, 0, cfg.worldWidth, cfg.worldHeight);
    this.physics.world.gravity.y = GRAVITY_Y;

    // Seamless parallax background anchored to camera so it fills 100% of any viewport/zoom
    const bgTex = this.textures.get(cfg.bgKey);
    const bgSrc = bgTex.getSourceImage() as HTMLImageElement | undefined;
    const bgScale = bgSrc && bgSrc.height > 0 ? cfg.worldHeight / bgSrc.height : 0.72;
    this.bgTile = this.add
      .tileSprite(0, 0, cfg.worldWidth, cfg.worldHeight, cfg.bgKey)
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0, 0)
      .setTileScale(bgScale, bgScale)
      .setDepth(-20);

    // Subtle atmospheric vignette for Stage 3
    if (cfg.id === 3) {
      this.add
        .rectangle(cfg.worldWidth / 2, cfg.worldHeight / 2, cfg.worldWidth + 1600, cfg.worldHeight + 800, 0x1a0b2e, 0.24)
        .setDepth(-15);
    }

    // Build solid ground & platforms
    this.platforms = this.physics.add.staticGroup();
    this.buildGroundAndPlatforms(cfg);

    // Build goal prop & trigger zone
    this.buildGoal(cfg);

    // Build collectibles
    this.collectiblesGroup = this.physics.add.group({ allowGravity: false, immovable: true });
    this.buildCollectibles(cfg);

    // Build monsters (Stage 3)
    this.monstersGroup = this.physics.add.group();
    this.buildMonsters(cfg);

    // Build Player
    this.buildPlayer(cfg);

    // Physics Colliders & Overlaps
    this.physics.add.collider(this.player, this.platforms);
    this.physics.add.collider(this.monstersGroup, this.platforms);
    this.physics.add.overlap(
      this.player,
      this.collectiblesGroup,
      this.handleCollectItem as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
      undefined,
      this,
    );
    this.physics.add.overlap(
      this.player,
      this.monstersGroup,
      this.handleMonsterHit as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
      undefined,
      this,
    );
    this.physics.add.overlap(
      this.player,
      this.goalZone,
      this.handleReachGoal as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
      undefined,
      this,
    );

    // Input setup
    this.setupKeyboard();

    // Camera follow & responsive layout
    this.cameras.main.setBounds(0, 0, cfg.worldWidth, cfg.worldHeight);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setFollowOffset(-40, 20);

    this.applyResponsiveLayout(this.scale.width, this.scale.height);
    this.resizeHandler = (gameSize: Phaser.Structs.Size) => {
      this.applyResponsiveLayout(gameSize.width, gameSize.height);
    };
    this.scale.on('resize', this.resizeHandler);
    this.events.once('shutdown', () => {
      if (this.resizeHandler) {
        this.scale.off('resize', this.resizeHandler);
        this.resizeHandler = undefined;
      }
    });

    // HUD callbacks & sync
    hud.bindCallbacks({
      onPlay: () => this.startGameplayFromTitle(),
      onNextStage: () => this.advanceToNextStage(),
      onRetryStage: () => this.restartCurrentStage(),
      onReturnTitle: () => this.scene.start('GameScene', { stageId: 1, mode: 'title', score: 0 }),
      onPlayAgain: () => this.scene.start('GameScene', { stageId: 1, mode: 'playing', score: 0 }),
      onRestartStage: () => this.restartCurrentStage(),
    });
    hud.setReadyToPlay();
    hud.updateStageInfo(cfg);
    hud.setScreen(this.screenState);
    this.syncHud();

    if (this.screenState === 'playing') {
      gameAudio.playBgm(cfg.bgmKey);
      hud.showToast(cfg.shortObjective, cfg.id === 3 ? 'spooky' : 'ok', 3200);
    }

    // Register deterministic window.game handle
    this.registerWindowGameHandle();
  }

  private applyResponsiveLayout(viewW: number, viewH: number): void {
    const cam = this.cameras.main;
    if (!cam) return;
    const isPortrait = viewH > viewW;
    const zoom = isPortrait
      ? Math.max(0.68, Math.min(viewW / 580, viewH / 760))
      : Math.max(0.55, viewH / 720);
    cam.setZoom(zoom);
    cam.setViewport(0, 0, viewW, viewH);

    if (this.bgTile) {
      const worldViewW = Math.ceil(viewW / zoom) + 64;
      const worldViewH = Math.ceil(viewH / zoom) + 64;
      this.bgTile.setPosition(viewW / 2, viewH / 2);
      this.bgTile.setSize(worldViewW, worldViewH);
      const bgTex = this.textures.get(this.stageCfg.bgKey);
      const bgSrc = bgTex?.getSourceImage() as HTMLImageElement | undefined;
      if (bgSrc && bgSrc.height > 0) {
        const bgScale = worldViewH / bgSrc.height;
        this.bgTile.setTileScale(bgScale, bgScale);
      }
    }

    hud.setScreen(this.screenState);
  }

  private getAnimMeta(animKey: string): AnimMeta {
    const cached = this.animMetaCache.get(animKey);
    if (cached) return cached;

    const json = this.cache.json.get(`${animKey}__anims`) as Record<string, unknown> | undefined;
    const meta: AnimMeta = {
      origin: Array.isArray(json?.origin) && json.origin.length >= 2
        ? [Number(json.origin[0]), Number(json.origin[1])]
        : [0.5, 1.0],
      textureSize: Array.isArray(json?.textureSize) && json.textureSize.length >= 2
        ? [Number(json.textureSize[0]), Number(json.textureSize[1])]
        : [128, 128],
      cycleSeconds: typeof json?.cycleSeconds === 'number' ? json.cycleSeconds : undefined,
      strideHeights: typeof json?.strideHeights === 'number' ? json.strideHeights : undefined,
    };
    this.animMetaCache.set(animKey, meta);
    return meta;
  }

  private hasAnim(animKey: string): boolean {
    return this.anims.exists(animKey) && this.textures.exists(`${animKey}__f000`);
  }

  private syncAnimatedBodyOffset(
    sprite: Phaser.Physics.Arcade.Sprite,
    animKey: string,
    bodyW: number,
    bodyH: number,
  ): void {
    const body = sprite.body as Phaser.Physics.Arcade.Body | null;
    if (!body) return;
    const meta = this.getAnimMeta(animKey);
    sprite.setOrigin(meta.origin[0], meta.origin[1]);
    const frameW = sprite.frame?.width || meta.textureSize[0] || sprite.width;
    const frameH = sprite.frame?.height || meta.textureSize[1] || sprite.height;
    body.setSize(bodyW, bodyH, false);
    body.setOffset((frameW - bodyW) / 2, meta.origin[1] * frameH - bodyH);
  }

  private playPlayerAnim(animKey: string, force = false): void {
    if (!force && this.currentPlayerAnim === animKey) return;
    this.currentPlayerAnim = animKey;

    if (this.hasAnim(animKey)) {
      this.player.play(animKey, true);
      this.syncAnimatedBodyOffset(this.player, animKey, PLAYER_BODY_W, PLAYER_BODY_H);
    } else {
      this.player.setTexture('professor_idle_fallback');
      this.player.setOrigin(0.5, 1.0);
      const body = this.player.body as Phaser.Physics.Arcade.Body;
      body.setSize(PLAYER_BODY_W, PLAYER_BODY_H, false);
      body.setOffset((this.player.width - PLAYER_BODY_W) / 2, this.player.height - PLAYER_BODY_H);
    }

    if (animKey !== 'prof_walk' && animKey !== 'prof_run') {
      this.player.anims.timeScale = 1;
    }
  }

  private buildGroundAndPlatforms(cfg: StageConfig): void {
    const groundH = cfg.worldHeight - cfg.groundY;

    // Visual styled floor strip
    const floorGfx = this.add.graphics().setDepth(2);
    floorGfx.fillStyle(cfg.floorBodyColor, 1);
    floorGfx.fillRect(0, cfg.groundY, cfg.worldWidth, groundH);
    floorGfx.fillStyle(cfg.floorTopColor, 1);
    floorGfx.fillRect(0, cfg.groundY, cfg.worldWidth, 20);
    floorGfx.fillStyle(cfg.floorAccentColor, 1);
    floorGfx.fillRect(0, cfg.groundY + 3, cfg.worldWidth, 6);
    floorGfx.lineStyle(4, 0x241912, 1);
    floorGfx.beginPath();
    floorGfx.moveTo(0, cfg.groundY);
    floorGfx.lineTo(cfg.worldWidth, cfg.groundY);
    floorGfx.strokePath();

    // Decorative floor tiles / grass tufts every 140px
    for (let x = 40; x < cfg.worldWidth; x += 140) {
      floorGfx.fillStyle(0xffffff, 0.08);
      floorGfx.fillRoundedRect(x, cfg.groundY + 28, 96, 16, 6);
    }

    // Solid ground physics collider
    const groundZone = this.add.rectangle(
      cfg.worldWidth / 2,
      cfg.groundY + groundH / 2,
      cfg.worldWidth,
      groundH,
      0x000000,
      0,
    );
    this.platforms.add(groundZone);
    (groundZone.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();

    // Platforms & Obstacles
    for (const p of cfg.platforms) {
      if (p.kind === 'ledge') {
        const g = this.add.graphics().setDepth(4);
        g.fillStyle(cfg.ledgeBodyColor, 1);
        g.fillRoundedRect(p.x - p.w / 2, p.y, p.w, p.h, 9);
        g.fillStyle(cfg.ledgeTopColor, 1);
        g.fillRoundedRect(p.x - p.w / 2, p.y, p.w, 11, { tl: 9, tr: 9, bl: 2, br: 2 });
        g.lineStyle(3, 0x241912, 1);
        g.strokeRoundedRect(p.x - p.w / 2, p.y, p.w, p.h, 9);

        const collider = this.add.rectangle(p.x, p.y + p.h / 2, p.w, p.h, 0x000000, 0);
        this.platforms.add(collider);
        (collider.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      } else {
        const texKey =
          p.kind === 'crate'
            ? 'prop_crate'
            : p.kind === 'bench'
              ? 'prop_bench'
              : 'prop_locker';
        const img = this.add.image(p.x, p.y, texKey).setOrigin(0.5, 1).setDepth(4);
        const scale = Math.min(p.w / img.width, p.h / img.height) * 1.12;
        img.setScale(scale);

        // Tight AABB collider matching visual obstacle
        const colW = p.w * 0.88;
        const colH = p.h * 0.88;
        const collider = this.add.rectangle(p.x, p.y - colH / 2, colW, colH, 0x000000, 0);
        this.platforms.add(collider);
        (collider.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      }
    }
  }

  private buildGoal(cfg: StageConfig): void {
    const isDoor = cfg.goalPropKey !== 'prop_composter';
    this.goalSprite = this.add
      .image(cfg.goalX, cfg.groundY + 2, cfg.goalPropKey)
      .setOrigin(0.5, 1)
      .setDepth(5);
    const targetH = isDoor ? 176 : 124;
    const scale = targetH / this.goalSprite.height;
    this.goalSprite.setScale(scale);

    // Goal sign label
    const labelY = cfg.groundY - targetH - 22;
    this.add
      .text(cfg.goalX, labelY, cfg.goalLabel, {
        fontFamily: 'LilitaOne, sans-serif',
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#2b1d14',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(6);

    // Floating directional beacon arrow
    this.goalArrow = this.add
      .text(cfg.goalX, labelY - 30, '⬇', {
        fontFamily: 'LilitaOne, sans-serif',
        fontSize: '28px',
        color: '#ffd54f',
        stroke: '#2b1d14',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(7)
      .setVisible(this.missionComplete);

    this.tweens.add({
      targets: this.goalArrow,
      y: labelY - 18,
      duration: 550,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    if (cfg.requiresAllItems) {
      this.goalLockBadge = this.add
        .text(cfg.goalX, cfg.groundY - targetH * 0.52, '🔒', {
          fontSize: '34px',
        })
        .setOrigin(0.5)
        .setDepth(8);
    }

    this.goalZone = this.add.zone(cfg.goalX, cfg.groundY - targetH / 2, 100, targetH);
    this.physics.add.existing(this.goalZone, true);
  }

  private buildCollectibles(cfg: StageConfig): void {
    for (const def of cfg.collectibles) {
      const tex = COLLECTIBLE_TEXTURES[def.kind] ?? 'item_leaves';
      const item = this.physics.add.sprite(def.x, def.y, tex).setDepth(7);
      this.collectiblesGroup.add(item);
      const body = item.body as Phaser.Physics.Arcade.Body;
      body.setAllowGravity(false);
      body.setImmovable(true);

      const targetSize = def.kind.startsWith('photo_') ? 54 : 50;
      const scale = targetSize / Math.max(item.width, item.height);
      item.setScale(scale);
      body.setSize(item.width * 0.8, item.height * 0.8, true);
      item.setData('def', def);
      item.setData('collected', false);

      // Gentle bobbing animation
      this.tweens.add({
        targets: item,
        y: def.y - 8,
        duration: 850 + (def.x % 300),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private buildMonsters(cfg: StageConfig): void {
    for (const def of cfg.monsters) {
      const initialAnim =
        def.kind === 'patrol'
          ? 'patrol_walk'
          : def.kind === 'chaser'
            ? 'chaser_fly'
            : 'turret_idle';
      const fallbackTex =
        def.kind === 'patrol'
          ? 'monster_patrol_fallback'
          : def.kind === 'chaser'
            ? 'monster_chaser_fallback'
            : 'monster_turret_fallback';

      const startTex = this.hasAnim(initialAnim) ? `${initialAnim}__f000` : fallbackTex;
      const sprite = this.physics.add.sprite(def.x, def.y, startTex).setDepth(9);
      this.monstersGroup.add(sprite);

      const body = sprite.body as Phaser.Physics.Arcade.Body;
      body.setCollideWorldBounds(true);

      const bodyW = def.kind === 'patrol' ? 46 : def.kind === 'chaser' ? 56 : 58;
      const bodyH = def.kind === 'patrol' ? 84 : def.kind === 'chaser' ? 68 : 66;

      if (def.kind === 'chaser') {
        body.setAllowGravity(false);
      } else {
        body.setAllowGravity(true);
      }

      if (this.hasAnim(initialAnim)) {
        sprite.play(initialAnim);
        this.syncAnimatedBodyOffset(sprite, initialAnim, bodyW, bodyH);
      } else {
        sprite.setOrigin(0.5, 1.0);
        body.setSize(bodyW, bodyH, false);
        body.setOffset((sprite.width - bodyW) / 2, sprite.height - bodyH);
      }

      const runtime: MonsterRuntime = {
        def,
        sprite,
        dir: def.kind === 'patrol' ? 1 : -1,
        homeX: def.x,
        homeY: def.y,
        attackCooldown: 0,
        attackingTimer: 0,
        currentAnim: initialAnim,
      };
      sprite.setData('monster', runtime);
      this.monsters.push(runtime);
    }
  }

  private buildPlayer(cfg: StageConfig): void {
    const startTex = this.hasAnim('prof_idle') ? 'prof_idle__f000' : 'professor_idle_fallback';
    this.player = this.physics.add.sprite(cfg.playerStartX, cfg.groundY, startTex).setDepth(10);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setCollideWorldBounds(true);
    body.setMaxVelocity(420, 980);

    this.playPlayerAnim('prof_idle', true);
    const syncPlayerBody = () => {
      if (this.currentPlayerAnim && this.hasAnim(this.currentPlayerAnim)) {
        this.syncAnimatedBodyOffset(this.player, this.currentPlayerAnim, PLAYER_BODY_W, PLAYER_BODY_H);
      }
    };
    this.player.on('animationstart', syncPlayerBody);
    this.player.on('animationupdate', syncPlayerBody);
  }

  private setupKeyboard(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    this.keys = {
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      shift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      r: kb.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      enter: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER),
    };
  }

  private startGameplayFromTitle(): void {
    if (this.screenState !== 'title') return;
    this.screenState = 'playing';
    hud.setScreen('playing');
    gameAudio.unlock();
    gameAudio.playBgm(this.stageCfg.bgmKey);
    hud.showToast(this.stageCfg.shortObjective, 'ok', 3200);
    this.syncHud();
  }

  private restartCurrentStage(): void {
    this.scene.start('GameScene', {
      stageId: this.stageId,
      mode: 'playing',
      score: Math.max(0, this.score - this.collectedCount * 100),
    });
  }

  private advanceToNextStage(): void {
    if (this.stageId < 3) {
      const next = (this.stageId + 1) as StageId;
      this.scene.start('GameScene', {
        stageId: next,
        mode: 'playing',
        score: this.score,
      });
    }
  }

  private handleCollectItem(
    _playerObj: Phaser.GameObjects.GameObject,
    itemObj: Phaser.GameObjects.GameObject,
  ): void {
    if (this.screenState !== 'playing') return;
    const item = itemObj as Phaser.Physics.Arcade.Sprite;
    if (!item.active || item.getData('collected')) return;

    const def = item.getData('def') as CollectibleDef;
    item.setData('collected', true);
    const ix = item.x;
    const iy = item.y;
    item.destroy();

    this.collectedCount += 1;
    this.score += def.points;
    this.energy = Math.min(100, this.energy + 18);

    const isPhoto = def.kind.startsWith('photo_');
    gameAudio.playSfx(isPhoto ? 'sfx_photo' : 'sfx_collect');
    navigator.vibrate?.(12);

    // Play brief collect animation when on ground
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (body.blocked.down && this.hurtAnimTimer <= 0) {
      this.collectAnimTimer = 0.34;
      this.playPlayerAnim('prof_collect', true);
    }

    // Visual pickup burst & floating label
    this.spawnSparkles(ix, iy, isPhoto ? 0xffd54f : 0x7ef29d, 10);
    const popText = this.add
      .text(ix, iy - 16, `${isPhoto ? '📸 ' : '🌿 '}${def.label} +${def.points}`, {
        fontFamily: 'LilitaOne, sans-serif',
        fontSize: '18px',
        color: isPhoto ? '#fff3b0' : '#b7ffcb',
        stroke: '#2b1d14',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(20);
    this.tweens.add({
      targets: popText,
      y: iy - 68,
      alpha: 0,
      duration: 950,
      ease: 'Cubic.easeOut',
      onComplete: () => popText.destroy(),
    });

    // Check mission completion for Stages 1 & 2
    if (this.stageCfg.requiresAllItems && this.collectedCount >= this.requiredCount && !this.missionComplete) {
      this.missionComplete = true;
      this.goalArrow.setVisible(true);
      this.goalLockBadge?.destroy();
      this.goalLockBadge = undefined;
      gameAudio.playSfx('sfx_stage_clear');

      const msg =
        this.stageId === 1
          ? 'Missão Concluída! Leve tudo até a composteira ➜'
          : 'Todas as fotografias salvas! Siga para a escada ➜';
      hud.showToast(msg, 'ok', 4200);
    }

    this.syncHud();
  }

  private handleMonsterHit(
    _playerObj: Phaser.GameObjects.GameObject,
    monsterObj: Phaser.GameObjects.GameObject,
  ): void {
    if (this.screenState !== 'playing' || this.invulnTimer > 0) return;

    const monsterSprite = monsterObj as Phaser.Physics.Arcade.Sprite;
    this.lives = Math.max(0, this.lives - 1);
    this.energy = Math.max(10, this.energy - 30);
    this.invulnTimer = 1.45;
    this.hurtAnimTimer = 0.42;

    gameAudio.playSfx('sfx_hurt');
    navigator.vibrate?.(35);
    this.cameras.main.shake(180, 0.008);

    // Phaser 4 fill tint flash
    this.player.setTint(0xff4d4d).setTintMode(Phaser.TintModes.FILL);
    this.time.delayedCall(150, () => {
      if (this.player?.active) {
        this.player.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      }
    });

    // Knockback away from monster
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const pushDir = this.player.x < monsterSprite.x ? -1 : 1;
    body.setVelocity(pushDir * 240, -340);
    this.playPlayerAnim('prof_hurt', true);

    this.syncHud();

    if (this.lives <= 0) {
      this.triggerGameOver();
    } else {
      hud.showToast('Cuidado com os monstros!', 'warn', 1500);
    }
  }

  private handleReachGoal(): void {
    if (this.screenState !== 'playing') return;

    if (this.stageCfg.requiresAllItems && !this.missionComplete) {
      const rem = this.requiredCount - this.collectedCount;
      hud.showToast(`Faltam ${rem} ${this.stageId === 1 ? 'itens orgânicos' : 'fotografias'}!`, 'warn', 1600);
      return;
    }

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);

    if (this.stageId < 3) {
      this.screenState = 'stageclear';
      this.score += 300;
      this.playPlayerAnim('prof_victory', true);
      gameAudio.playSfx('sfx_stage_clear');
      this.spawnSparkles(this.goalSprite.x, this.goalSprite.y - 60, 0xffd54f, 22);
      this.syncHud();
      hud.showStageClear(this.stageCfg, this.collectedCount, this.requiredCount, this.score);
    } else {
      this.screenState = 'victory';
      this.score += 500 + this.lives * 200;
      this.playPlayerAnim('prof_victory', true);
      gameAudio.stopBgm();
      gameAudio.playSfx('sfx_victory');
      this.spawnSparkles(this.player.x, this.player.y - 60, 0xffd54f, 30);
      this.spawnSparkles(this.goalSprite.x, this.goalSprite.y - 80, 0x7ef29d, 26);
      this.syncHud();
      hud.showVictory(this.score, this.lives, this.maxLives);
    }
  }

  private triggerGameOver(): void {
    this.screenState = 'gameover';
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    gameAudio.playSfx('sfx_gameover');
    hud.showGameOver(this.score);
  }

  private spawnSparkles(x: number, y: number, tint: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.add.image(x, y, 'fx_spark').setTint(tint).setDepth(18).setScale(0.65);
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const dist = 36 + Math.random() * 58;
      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist - 14,
        scale: 0,
        alpha: 0,
        duration: 420 + Math.random() * 240,
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }

  private readGamepad(): { left: boolean; right: boolean; jumpDown: boolean; jumpJustPressed: boolean } {
    const pads = navigator.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (!pad) continue;
      const axisX = pad.axes[0] ?? 0;
      const left = axisX < -0.35 || Boolean(pad.buttons[14]?.pressed);
      const right = axisX > 0.35 || Boolean(pad.buttons[15]?.pressed);
      const jumpDown = Boolean(pad.buttons[0]?.pressed || pad.buttons[1]?.pressed);
      const jumpJustPressed = jumpDown && !this.prevGamepadJump;
      this.prevGamepadJump = jumpDown;
      return { left, right, jumpDown, jumpJustPressed };
    }
    this.prevGamepadJump = false;
    return { left: false, right: false, jumpDown: false, jumpJustPressed: false };
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.05);

    // Quick keyboard shortcuts on modal screens
    if (this.keys) {
      if (this.screenState === 'title' && (Phaser.Input.Keyboard.JustDown(this.keys.enter) || Phaser.Input.Keyboard.JustDown(this.keys.space))) {
        this.startGameplayFromTitle();
        return;
      }
      if (this.screenState === 'stageclear' && (Phaser.Input.Keyboard.JustDown(this.keys.enter) || Phaser.Input.Keyboard.JustDown(this.keys.space))) {
        this.advanceToNextStage();
        return;
      }
      if (this.screenState === 'gameover' && (Phaser.Input.Keyboard.JustDown(this.keys.r) || Phaser.Input.Keyboard.JustDown(this.keys.enter))) {
        this.restartCurrentStage();
        return;
      }
    }

    if (this.screenState !== 'playing') {
      // Gentle idle animation on title screen
      if (this.screenState === 'title') {
        this.bgTile.tilePositionX += dt * 14;
      }
      return;
    }

    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.r)) {
      this.restartCurrentStage();
      return;
    }

    this.stepPlayer(dt, deltaMs);
    this.stepMonsters(dt);
    if (this.bgTile) {
      this.bgTile.tilePositionX = this.cameras.main.scrollX * 0.42;
    }
    this.syncHud();
  }

  private stepPlayer(dt: number, deltaMs: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const gp = this.readGamepad();

    const moveLeft = Boolean(this.keys?.left.isDown || this.keys?.a.isDown || hud.touch.left || gp.left);
    const moveRight = Boolean(this.keys?.right.isDown || this.keys?.d.isDown || hud.touch.right || gp.right);
    const jumpDown = Boolean(
      this.keys?.space.isDown || this.keys?.w.isDown || this.keys?.up.isDown || hud.touch.jump || gp.jumpDown,
    );
    const jumpJustPressed =
      Boolean(
        (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.space)) ||
          (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.w)) ||
          (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.up)) ||
          hud.touch.jumpJustPressed ||
          gp.jumpJustPressed,
      );
    hud.touch.jumpJustPressed = false;

    const onGround = body.blocked.down;

    // Land sound & dust puff
    if (onGround && !this.wasOnGround && body.velocity.y >= 0) {
      gameAudio.playSfx('sfx_land', 0.45);
      this.spawnSparkles(this.player.x, this.player.y - 4, 0xffffff, 4);
    }
    this.wasOnGround = onGround;

    // Timers
    if (onGround) {
      this.coyoteTimer = COYOTE_MS;
      this.airDebounce = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - deltaMs);
      this.airDebounce += 1;
    }

    if (jumpJustPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_MS;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - deltaMs);
    }

    if (this.collectAnimTimer > 0) this.collectAnimTimer = Math.max(0, this.collectAnimTimer - dt);
    if (this.hurtAnimTimer > 0) this.hurtAnimTimer = Math.max(0, this.hurtAnimTimer - dt);
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      this.player.setAlpha(Math.floor(this.invulnTimer * 16) % 2 === 0 ? 0.45 : 1);
      if (this.invulnTimer === 0) this.player.setAlpha(1);
    }

    // Horizontal movement with smooth walk -> run acceleration
    const moveDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    if (this.hurtAnimTimer <= 0.15) {
      if (moveDir !== 0) {
        this.runHoldTime += dt;
        const wantsRun = this.runHoldTime > 0.42 || Boolean(this.keys?.shift.isDown);
        const canRun = wantsRun && this.energy > 8;
        const speed = canRun ? RUN_SPEED : WALK_SPEED;
        body.setVelocityX(moveDir * speed);
        this.player.setFlipX(moveDir < 0);

        if (canRun && onGround) {
          this.energy = Math.max(0, this.energy - dt * 16);
        } else {
          this.energy = Math.min(100, this.energy + dt * 18);
        }
      } else {
        this.runHoldTime = 0;
        body.setVelocityX(body.velocity.x * 0.72);
        if (Math.abs(body.velocity.x) < 12) body.setVelocityX(0);
        this.energy = Math.min(100, this.energy + dt * 28);
      }
    }

    // Variable-height jump with coyote time & jump buffer
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      body.setVelocityY(JUMP_VELOCITY);
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.energy = Math.max(0, this.energy - 8);
      gameAudio.playSfx('sfx_jump', 0.65);
      this.playPlayerAnim('prof_jump', true);
    }

    // Short-hop variable jump cut when releasing jump button early
    if (!jumpDown && body.velocity.y < -220) {
      body.setVelocityY(body.velocity.y * 0.56);
    }

    // Choose animation state cleanly
    if (this.hurtAnimTimer > 0) {
      this.playPlayerAnim('prof_hurt');
    } else if (!onGround && this.airDebounce > 2) {
      if (body.velocity.y < 30) {
        this.playPlayerAnim('prof_jump');
      } else {
        this.playPlayerAnim('prof_fall');
      }
    } else if (this.collectAnimTimer > 0) {
      this.playPlayerAnim('prof_collect');
    } else if (Math.abs(body.velocity.x) > 25) {
      const speed = Math.abs(body.velocity.x);
      const animKey = speed > 290 ? 'prof_run' : 'prof_walk';
      this.playPlayerAnim(animKey);
      const meta = this.getAnimMeta(animKey);
      const stride = meta.strideHeights ?? (animKey === 'prof_run' ? 1.8 : 0.9);
      const cycle = meta.cycleSeconds ?? (animKey === 'prof_run' ? 0.65 : 0.85);
      const rate = Phaser.Math.Clamp((speed * cycle) / (stride * PLAYER_DISPLAY_H), 0.7, 1.85);
      this.player.anims.timeScale = rate;
    } else {
      this.playPlayerAnim('prof_idle');
    }
  }

  private stepMonsters(dt: number): void {
    const px = this.player.x;
    const py = this.player.y;

    for (const m of this.monsters) {
      const body = m.sprite.body as Phaser.Physics.Arcade.Body;
      const dx = px - m.sprite.x;
      const dy = py - m.sprite.y;
      const dist = Math.hypot(dx, dy);

      if (m.def.kind === 'patrol') {
        const speed = m.def.speed ?? 110;
        const minX = m.def.minX ?? m.homeX - 150;
        const maxX = m.def.maxX ?? m.homeX + 150;
        if (m.sprite.x <= minX) m.dir = 1;
        else if (m.sprite.x >= maxX) m.dir = -1;
        body.setVelocityX(m.dir * speed);
        m.sprite.setFlipX(m.dir < 0);
      } else if (m.def.kind === 'chaser') {
        const range = m.def.detectRange ?? 340;
        const speed = m.def.speed ?? 130;
        if (dist < range) {
          const angle = Math.atan2(dy - 24, dx);
          body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
          m.sprite.setFlipX(dx < 0);
        } else {
          // Gently drift back toward home hover point
          const hdx = m.homeX - m.sprite.x;
          const hdy = m.homeY - m.sprite.y;
          const hdist = Math.hypot(hdx, hdy);
          if (hdist > 8) {
            body.setVelocity((hdx / hdist) * 80, (hdy / hdist) * 80);
            m.sprite.setFlipX(hdx < 0);
          } else {
            body.setVelocity(0, Math.sin(this.time.now * 0.004) * 28);
          }
        }
      } else if (m.def.kind === 'turret') {
        m.attackCooldown = Math.max(0, m.attackCooldown - dt);
        m.attackingTimer = Math.max(0, m.attackingTimer - dt);
        const range = m.def.detectRange ?? 215;

        if (m.attackingTimer > 0) {
          // Lunging phase
          body.setVelocityX(m.dir * 165);
        } else {
          body.setVelocityX(0);
          m.sprite.setFlipX(dx < 0);
          if (dist < range && m.attackCooldown <= 0) {
            m.dir = dx < 0 ? -1 : 1;
            m.attackingTimer = 0.36;
            m.attackCooldown = 1.65;
            gameAudio.playSfx('sfx_lunge', 0.55);
            if (this.hasAnim('turret_attack')) {
              m.sprite.play('turret_attack', true);
              this.syncAnimatedBodyOffset(m.sprite, 'turret_attack', 62, 66);
              m.currentAnim = 'turret_attack';
            }
          } else if (m.currentAnim !== 'turret_idle' && m.attackingTimer <= 0) {
            if (this.hasAnim('turret_idle')) {
              m.sprite.play('turret_idle', true);
              this.syncAnimatedBodyOffset(m.sprite, 'turret_idle', 58, 66);
            }
            m.currentAnim = 'turret_idle';
          }
        }
      }
    }
  }

  private syncHud(): void {
    hud.updateStats(
      this.lives,
      this.maxLives,
      this.energy,
      this.collectedCount,
      this.requiredCount,
      this.score,
      this.stageCfg.requiresAllItems,
    );
    this.updateWindowGameState();
  }

  private getSnapshot(): GameStateSnapshot {
    const body = this.player?.body as Phaser.Physics.Arcade.Body | undefined;
    return {
      screen: this.screenState,
      stage: this.stageId,
      score: this.score,
      lives: this.lives,
      maxLives: this.maxLives,
      energy: Math.round(this.energy),
      collected: this.collectedCount,
      required: this.requiredCount,
      missionComplete: this.missionComplete,
      player: {
        x: Math.round(this.player?.x ?? 0),
        y: Math.round(this.player?.y ?? 0),
        vx: Math.round(body?.velocity.x ?? 0),
        vy: Math.round(body?.velocity.y ?? 0),
        onGround: Boolean(body?.blocked.down),
        anim: this.currentPlayerAnim,
      },
    };
  }

  private updateWindowGameState(): void {
    if (window.game) {
      window.game.state = this.getSnapshot();
    }
  }

  private registerWindowGameHandle(): void {
    window.game = {
      state: this.getSnapshot(),
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds * 60));
        for (let i = 0; i < steps; i++) {
          this.physics.world.step(1 / 60);
          this.update(this.time.now, 1000 / 60);
        }
        this.updateWindowGameState();
      },
      pause: () => this.scene.pause(),
      resume: () => this.scene.resume(),
      startStage: (stage: StageId) => {
        this.scene.start('GameScene', { stageId: stage, mode: 'playing', score: this.score });
      },
    };
  }
}
