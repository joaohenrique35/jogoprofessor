import { createAudio, type AudioManager } from '@pillowfort/web-kit/audio';

const TRACKS: Record<string, string> = {
  bgm_school: 'assets/audio/bgm_school.mp3',
  bgm_spooky: 'assets/audio/bgm_spooky.mp3',
  sfx_jump: 'assets/audio/sfx_jump.wav',
  sfx_land: 'assets/audio/sfx_land.wav',
  sfx_collect: 'assets/audio/sfx_collect.wav',
  sfx_photo: 'assets/audio/sfx_photo.wav',
  sfx_hurt: 'assets/audio/sfx_hurt.wav',
  sfx_lunge: 'assets/audio/sfx_lunge.wav',
  sfx_stage_clear: 'assets/audio/sfx_stage_clear.wav',
  sfx_victory: 'assets/audio/sfx_victory.wav',
  sfx_gameover: 'assets/audio/sfx_gameover.wav',
  sfx_click: 'assets/audio/sfx_click.wav',
};

export class GameAudio {
  private mgr: AudioManager;
  private loaded = false;
  private currentBgm: string | null = null;

  constructor() {
    this.mgr = createAudio({
      bgmVolume: 0.38,
      sfxVolume: 0.72,
      muteStorageKey: 'missao_professor_muted',
      defaultSfxMinGapMs: 45,
    });
  }

  async init(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    await this.mgr.load(TRACKS);
  }

  unlock(): void {
    this.mgr.unlock();
    if (!this.loaded) {
      void this.init();
    }
  }

  playBgm(key: 'bgm_school' | 'bgm_spooky'): void {
    if (this.currentBgm === key) return;
    this.currentBgm = key;
    this.mgr.playBgm(key, { loop: true, volume: 0.42, fadeMs: 350 });
  }

  stopBgm(): void {
    this.currentBgm = null;
    this.mgr.stopBgm();
  }

  playSfx(
    key:
      | 'sfx_jump'
      | 'sfx_land'
      | 'sfx_collect'
      | 'sfx_photo'
      | 'sfx_hurt'
      | 'sfx_lunge'
      | 'sfx_stage_clear'
      | 'sfx_victory'
      | 'sfx_gameover'
      | 'sfx_click',
    volume = 0.8,
  ): void {
    this.mgr.playSfx(key, { volume, jitter: 0.05 });
  }

  toggleMute(): boolean {
    this.mgr.toggleMute();
    return this.mgr.isMuted();
  }

  isMuted(): boolean {
    return this.mgr.isMuted();
  }
}

export const gameAudio = new GameAudio();
