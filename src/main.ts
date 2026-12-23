import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';

function enableTileSpriteHardwareRepeat(game: Phaser.Game): void {
  const nodes = (game.renderer as unknown as { renderNodes?: { getNode?: (k: string) => unknown } })?.renderNodes;
  const submitter = nodes?.getNode?.('SubmitterTileSprite') as { _renderOptions?: { wrapFrame?: boolean } } | undefined;
  const texturer = nodes?.getNode?.('TexturerTileSprite') as {
    _hwRepeatPatched?: boolean;
    run?: (ctx: unknown, go: { isCropped?: boolean }, el: unknown) => void;
    frame?: {
      u0: number;
      v0: number;
      u1: number;
      v1: number;
      source?: { glTexture?: { wrapS: number; wrapT: number } };
    };
    uvMatrix?: { quad: number[] };
  } | undefined;
  if (!submitter || !texturer || texturer._hwRepeatPatched || !texturer.run) return;
  texturer._hwRepeatPatched = true;
  const origRun = texturer.run;
  texturer.run = function (ctx, go, el) {
    origRun.call(this, ctx, go, el);
    const f = this.frame;
    const glTex = f?.source?.glTexture;
    const hwRepeat =
      !go.isCropped &&
      glTex?.wrapS === Phaser.Textures.WrapMode.REPEAT &&
      glTex?.wrapT === Phaser.Textures.WrapMode.REPEAT &&
      f?.u0 === 0 &&
      f?.v0 === 1 &&
      f?.u1 === 1 &&
      f?.v1 === 0;
    if (submitter._renderOptions) {
      submitter._renderOptions.wrapFrame = !hwRepeat;
    }
    if (hwRepeat && this.uvMatrix?.quad) {
      const q = this.uvMatrix.quad;
      q[1] = 1 - q[1];
      q[3] = 1 - q[3];
      q[5] = 1 - q[5];
      q[7] = 1 - q[7];
    }
  };
}

function boot(): void {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: '#1b2838',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    render: {
      antialias: true,
      mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 1480 },
        debug: false,
      },
    },
    callbacks: {
      postBoot: enableTileSpriteHardwareRepeat,
    },
    scene: [BootScene, GameScene],
  };

  const game = new Phaser.Game(config);

  // Guard WebGL context loss cleanly
  game.canvas?.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });
}

void boot();
