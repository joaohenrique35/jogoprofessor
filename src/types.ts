export type StageId = 1 | 2 | 3;

export type ScreenState = 'title' | 'playing' | 'stageclear' | 'gameover' | 'victory';

export type CollectibleKind =
  | 'leaves'
  | 'banana'
  | 'fruit'
  | 'twigs'
  | 'photo_old'
  | 'photo_event'
  | 'photo_portrait'
  | 'photo_special';

export type MonsterKind = 'patrol' | 'chaser' | 'turret';

export type PlatformKind = 'ledge' | 'crate' | 'bench' | 'locker';

export interface PlatformDef {
  x: number;
  y: number; // top surface Y for ledges, or bottom-center Y for props
  w: number;
  h: number;
  kind: PlatformKind;
}

export interface CollectibleDef {
  id: string;
  x: number;
  y: number;
  kind: CollectibleKind;
  label: string;
  points: number;
}

export interface MonsterDef {
  id: string;
  kind: MonsterKind;
  x: number;
  y: number;
  minX?: number;
  maxX?: number;
  speed?: number;
  detectRange?: number;
}

export interface StageConfig {
  id: StageId;
  badge: string;
  missionName: string;
  shortObjective: string;
  worldWidth: number;
  worldHeight: number;
  groundY: number;
  bgKey: string;
  bgmKey: 'bgm_school' | 'bgm_spooky';
  floorTopColor: number;
  floorBodyColor: number;
  floorAccentColor: number;
  ledgeTopColor: number;
  ledgeBodyColor: number;
  ambientTint?: number;
  playerStartX: number;
  goalX: number;
  goalPropKey: string;
  goalLabel: string;
  requiresAllItems: boolean;
  inventoryIcons: string[];
  platforms: PlatformDef[];
  collectibles: CollectibleDef[];
  monsters: MonsterDef[];
}

export interface TouchInputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  jumpJustPressed: boolean;
}

export interface GameStateSnapshot {
  screen: ScreenState;
  stage: StageId;
  score: number;
  lives: number;
  maxLives: number;
  energy: number;
  collected: number;
  required: number;
  missionComplete: boolean;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    onGround: boolean;
    anim: string;
  };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startStage?(stage: StageId): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
