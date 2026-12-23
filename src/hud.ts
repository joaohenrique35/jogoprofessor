import type { ScreenState, StageConfig, TouchInputState } from './types';
import { gameAudio } from './audio';

export interface HudCallbacks {
  onPlay: () => void;
  onNextStage: () => void;
  onRetryStage: () => void;
  onReturnTitle: () => void;
  onPlayAgain: () => void;
  onRestartStage: () => void;
}

export class HudController {
  public readonly touch: TouchInputState = {
    left: false,
    right: false,
    jump: false,
    jumpJustPressed: false,
  };

  private hudTop = document.getElementById('hud-top') as HTMLElement;
  private hudHearts = document.getElementById('hud-hearts') as HTMLElement;
  private hudEnergyFill = document.getElementById('hud-energy-fill') as HTMLElement;
  private hudStageBadge = document.getElementById('hud-stage-badge') as HTMLElement;
  private hudMissionName = document.getElementById('hud-mission-name') as HTMLElement;
  private hudInvIcons = document.getElementById('hud-inv-icons') as HTMLElement;
  private hudItemCount = document.getElementById('hud-item-count') as HTMLElement;
  private hudScore = document.getElementById('hud-score') as HTMLElement;
  private hudToast = document.getElementById('hud-toast') as HTMLElement;

  private titleScreen = document.getElementById('title-screen') as HTMLElement;
  private stageClearScreen = document.getElementById('stage-clear-screen') as HTMLElement;
  private gameoverScreen = document.getElementById('gameover-screen') as HTMLElement;
  private victoryScreen = document.getElementById('victory-screen') as HTMLElement;

  private btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
  private btnNextStage = document.getElementById('btn-next-stage') as HTMLButtonElement;
  private btnRetry = document.getElementById('btn-retry') as HTMLButtonElement;
  private btnGameoverMenu = document.getElementById('btn-gameover-menu') as HTMLButtonElement;
  private btnPlayAgain = document.getElementById('btn-play-again') as HTMLButtonElement;
  private btnRestartStage = document.getElementById('btn-restart-stage') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;

  private clearTitle = document.getElementById('clear-title') as HTMLElement;
  private clearSubtitle = document.getElementById('clear-subtitle') as HTMLElement;
  private clearItems = document.getElementById('clear-items') as HTMLElement;
  private clearScore = document.getElementById('clear-score') as HTMLElement;
  private gameoverScore = document.getElementById('gameover-score') as HTMLElement;
  private victoryScore = document.getElementById('victory-score') as HTMLElement;
  private victoryHearts = document.getElementById('victory-hearts') as HTMLElement;
  private titleControlsHint = document.getElementById('title-controls-hint') as HTMLElement;

  private touchControls = document.getElementById('touch-controls') as HTMLElement;
  private touchLeft = document.getElementById('touch-left') as HTMLButtonElement;
  private touchRight = document.getElementById('touch-right') as HTMLButtonElement;
  private touchJump = document.getElementById('touch-jump') as HTMLButtonElement;

  private toastTimer: number | null = null;
  private callbacks: HudCallbacks | null = null;
  private isTouchDevice = false;

  constructor() {
    this.detectTouchDevice();
    this.bindTouchButtons();
    this.updateMuteIcon();
  }

  private detectTouchDevice(): void {
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.isTouchDevice = coarse || hasTouch;
    if (this.isTouchDevice && this.titleControlsHint) {
      this.titleControlsHint.innerHTML =
        '<strong>Controles Touch:</strong> Use ◀ ▶ para andar e <strong>PULAR</strong> para saltar!';
    }
  }

  public bindCallbacks(cb: HudCallbacks): void {
    this.callbacks = cb;

    this.btnPlay.onclick = () => {
      gameAudio.unlock();
      gameAudio.playSfx('sfx_click');
      this.callbacks?.onPlay();
    };
    this.btnNextStage.onclick = () => {
      gameAudio.unlock();
      gameAudio.playSfx('sfx_click');
      this.callbacks?.onNextStage();
    };
    this.btnRetry.onclick = () => {
      gameAudio.unlock();
      gameAudio.playSfx('sfx_click');
      this.callbacks?.onRetryStage();
    };
    this.btnGameoverMenu.onclick = () => {
      gameAudio.unlock();
      gameAudio.playSfx('sfx_click');
      this.callbacks?.onReturnTitle();
    };
    this.btnPlayAgain.onclick = () => {
      gameAudio.unlock();
      gameAudio.playSfx('sfx_click');
      this.callbacks?.onPlayAgain();
    };
    this.btnRestartStage.onclick = () => {
      gameAudio.unlock();
      gameAudio.playSfx('sfx_click');
      this.callbacks?.onRestartStage();
    };
    this.btnMute.onclick = () => {
      gameAudio.unlock();
      gameAudio.toggleMute();
      this.updateMuteIcon();
    };
  }

  public setReadyToPlay(): void {
    this.btnPlay.disabled = false;
    this.btnPlay.textContent = 'JOGAR';
  }

  private updateMuteIcon(): void {
    this.btnMute.textContent = gameAudio.isMuted() ? '🔇' : '🔊';
  }

  private bindTouchButtons(): void {
    const bindHold = (
      el: HTMLButtonElement,
      onChange: (down: boolean) => void,
      isJump = false,
    ) => {
      const start = (e: Event) => {
        e.preventDefault();
        gameAudio.unlock();
        el.classList.add('pressed');
        onChange(true);
        if (isJump) this.touch.jumpJustPressed = true;
      };
      const end = (e: Event) => {
        e.preventDefault();
        el.classList.remove('pressed');
        onChange(false);
      };
      el.addEventListener('pointerdown', start);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('pointerleave', end);
    };

    bindHold(this.touchLeft, (d) => {
      this.touch.left = d;
    });
    bindHold(this.touchRight, (d) => {
      this.touch.right = d;
    });
    bindHold(
      this.touchJump,
      (d) => {
        this.touch.jump = d;
      },
      true,
    );
  }

  public setScreen(screen: ScreenState): void {
    this.titleScreen.classList.toggle('hidden', screen !== 'title');
    this.stageClearScreen.classList.toggle('hidden', screen !== 'stageclear');
    this.gameoverScreen.classList.toggle('hidden', screen !== 'gameover');
    this.victoryScreen.classList.toggle('hidden', screen !== 'victory');
    this.hudTop.classList.toggle('hidden', screen === 'title');

    const showTouch =
      screen === 'playing' && (this.isTouchDevice || window.innerWidth <= 900);
    this.touchControls.classList.toggle('active', showTouch);

    if (screen !== 'playing') {
      this.touch.left = false;
      this.touch.right = false;
      this.touch.jump = false;
      this.touch.jumpJustPressed = false;
    }
  }

  public updateStageInfo(stage: StageConfig): void {
    this.hudStageBadge.textContent = stage.badge;
    this.hudMissionName.textContent = stage.missionName;
    this.hudInvIcons.innerHTML = '';
    for (const src of stage.inventoryIcons) {
      const img = document.createElement('img');
      img.src = src;
      img.className = 'inv-mini-icon';
      img.alt = '';
      this.hudInvIcons.appendChild(img);
    }
  }

  public updateStats(
    lives: number,
    maxLives: number,
    energy: number,
    collected: number,
    required: number,
    score: number,
    requiresAll: boolean,
  ): void {
    const heartSpans = this.hudHearts.querySelectorAll('.heart-icon');
    heartSpans.forEach((span, idx) => {
      span.classList.toggle('empty', idx >= lives);
    });

    const pct = Math.max(0, Math.min(100, Math.round(energy)));
    this.hudEnergyFill.style.width = `${pct}%`;
    if (pct < 30) {
      this.hudEnergyFill.style.background = 'linear-gradient(90deg, #ff6b6b 0%, #f39c12 100%)';
    } else {
      this.hudEnergyFill.style.background = 'linear-gradient(90deg, #35d07f 0%, #7ef29d 100%)';
    }

    if (requiresAll) {
      this.hudItemCount.textContent = `${collected}/${required}`;
      this.hudItemCount.style.color = collected >= required ? '#ffd54f' : '#7ef29d';
    } else {
      this.hudItemCount.textContent = collected > 0 ? `★ ${collected}/${required}` : 'SALA ➜';
      this.hudItemCount.style.color = '#ffd54f';
    }

    this.hudScore.textContent = `${score} PTS`;
    void maxLives;
  }

  public showToast(message: string, style: 'ok' | 'warn' | 'spooky' = 'ok', durationMs = 2800): void {
    this.hudToast.textContent = message;
    this.hudToast.classList.remove('hidden', 'warn', 'spooky');
    if (style !== 'ok') this.hudToast.classList.add(style);

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.hudToast.classList.add('hidden');
      this.toastTimer = null;
    }, durationMs);
  }

  public showStageClear(stage: StageConfig, collected: number, required: number, score: number): void {
    if (stage.id === 1) {
      this.clearTitle.textContent = 'MISSÃO CONCLUÍDA!';
      this.clearSubtitle.textContent = 'Composteira abastecida! Hora de subir ao 2º Andar.';
    } else {
      this.clearTitle.textContent = 'FOTOGRAFIAS SALVAS!';
      this.clearSubtitle.textContent = 'A escada para o misterioso 3º Andar foi liberada!';
    }
    this.clearItems.textContent = `${collected}/${required}`;
    this.clearScore.textContent = String(score);
    this.setScreen('stageclear');
  }

  public showGameOver(score: number): void {
    this.gameoverScore.textContent = String(score);
    this.setScreen('gameover');
  }

  public showVictory(score: number, lives: number, maxLives: number): void {
    this.victoryScore.textContent = String(score);
    this.victoryHearts.textContent = `${lives}/${maxLives} ❤️`;
    this.setScreen('victory');
  }
}

export const hud = new HudController();
