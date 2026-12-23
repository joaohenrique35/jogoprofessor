(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // ../tmp/pf-build-phaser-shim-7B35iL/phaser-global-shim.cjs
  var require_phaser_global_shim = __commonJS({
    "../tmp/pf-build-phaser-shim-7B35iL/phaser-global-shim.cjs"(exports, module) {
      module.exports = globalThis.Phaser;
    }
  });

  // src/main.ts
  var import_phaser3 = __toESM(require_phaser_global_shim());

  // src/scenes/BootScene.ts
  var import_phaser = __toESM(require_phaser_global_shim());

  // ../opt/pillowfort/web-kit/platform.ts
  var HOST_STORAGE_TIMEOUT_MS = 2e3;
  var timedOutStorages = /* @__PURE__ */ new WeakSet();
  function getPillowfort() {
    return globalThis.pillowfort;
  }
  function callHostStorage(storage, fn) {
    if (timedOutStorages.has(storage)) {
      return Promise.reject(new Error("Host storage timed out"));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        timedOutStorages.add(storage);
        console.warn(
          "[web-kit] host storage timed out; falling back to localStorage for this session."
        );
        reject(new Error("Host storage timed out"));
      }, HOST_STORAGE_TIMEOUT_MS);
      Promise.resolve().then(fn).then(
        (value) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(value);
          }
        },
        (err) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        }
      );
    });
  }
  function readLocalStorage(key, defaultValue) {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      if (raw === null || raw === void 0) return defaultValue;
      return JSON.parse(raw);
    } catch {
      return defaultValue;
    }
  }
  function writeLocalStorage(key, value) {
    try {
      if (value === void 0) {
        globalThis.localStorage?.removeItem(key);
        return;
      }
      const serialized = JSON.stringify(value);
      if (serialized !== void 0) {
        globalThis.localStorage?.setItem(key, serialized);
      }
    } catch {
    }
  }
  async function loadState(key, defaultValue) {
    const storage = getPillowfort()?.storage;
    if (storage?.get) {
      try {
        const value = await callHostStorage(
          storage,
          () => storage.get(key, defaultValue)
        );
        return value === null || value === void 0 ? defaultValue : value;
      } catch {
      }
    }
    return readLocalStorage(key, defaultValue);
  }
  async function saveState(key, value) {
    const storage = getPillowfort()?.storage;
    if (storage?.set) {
      try {
        return await callHostStorage(storage, () => storage.set(key, value));
      } catch {
      }
    }
    writeLocalStorage(key, value);
    return value;
  }

  // ../opt/pillowfort/web-kit/audio.ts
  function clamp01(v) {
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
  }
  async function readSavedMute(key) {
    const val = await loadState(key, null);
    return typeof val === "boolean" ? val : null;
  }
  function writeSavedMute(key, muted) {
    void saveState(key, muted);
  }
  function createAudio(options = {}) {
    let bgmVolume = clamp01(options.bgmVolume ?? 0.5);
    let sfxVolume = clamp01(options.sfxVolume ?? 0.8);
    let muted = Boolean(options.muted ?? false);
    const muteStorageKey = options.muteStorageKey;
    const defaultSfxMinGapMs = Math.max(0, options.defaultSfxMinGapMs ?? 40);
    const now = options.now ?? (() => performance.now());
    let ctx = null;
    let masterGain = null;
    let bgmGain = null;
    let sfxGain = null;
    let disposed = false;
    let muteExplicitlySet = false;
    const rawBytes = /* @__PURE__ */ new Map();
    const decoded = /* @__PURE__ */ new Map();
    const pendingLoads = /* @__PURE__ */ new Map();
    const registeredKeys = /* @__PURE__ */ new Set();
    const pendingDecodes = /* @__PURE__ */ new Map();
    const lastSfxAt = /* @__PURE__ */ new Map();
    let currentBgm = null;
    let pendingBgm = null;
    let loadingBgmKey = null;
    let bgmGeneration = 0;
    if (muteStorageKey) {
      void readSavedMute(muteStorageKey).then((saved) => {
        if (!disposed && !muteExplicitlySet && saved !== null) {
          muted = saved;
          syncGains();
        }
      });
    }
    function syncGains() {
      if (masterGain) masterGain.gain.value = muted ? 0 : 1;
      if (bgmGain) bgmGain.gain.value = bgmVolume;
      if (sfxGain) sfxGain.gain.value = sfxVolume;
    }
    function ensureContext() {
      if (disposed) return null;
      if (ctx) return ctx;
      const ctor = options.createContext ?? (() => {
        const AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!AudioCtx) throw new Error("AudioContext unavailable");
        return new AudioCtx();
      });
      try {
        ctx = ctor();
        masterGain = ctx.createGain();
        bgmGain = ctx.createGain();
        sfxGain = ctx.createGain();
        bgmGain.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(ctx.destination);
        syncGains();
        return ctx;
      } catch {
        ctx = null;
        return null;
      }
    }
    async function fetchBytes(url) {
      try {
        const res = await fetch(String(url));
        if (!res.ok) return null;
        return await res.arrayBuffer();
      } catch {
        return null;
      }
    }
    async function resolveBuffer(keyOrUrl) {
      if (disposed) return null;
      const cached = decoded.get(keyOrUrl);
      if (cached) return cached;
      const inflight = pendingDecodes.get(keyOrUrl);
      if (inflight) return inflight;
      const task = (async () => {
        try {
          const pendingLoad = pendingLoads.get(keyOrUrl);
          if (pendingLoad) {
            await pendingLoad;
            if (disposed) return null;
            const afterLoad = decoded.get(keyOrUrl);
            if (afterLoad) return afterLoad;
          }
          const audioCtx = ensureContext();
          if (!audioCtx) return null;
          let bytes = rawBytes.get(keyOrUrl);
          if (!bytes) {
            if (registeredKeys.has(keyOrUrl)) return null;
            const fetched = await fetchBytes(keyOrUrl);
            if (!fetched || disposed) return null;
            bytes = fetched;
          }
          const buf = await audioCtx.decodeAudioData(bytes.slice(0));
          if (disposed) return null;
          rawBytes.delete(keyOrUrl);
          decoded.set(keyOrUrl, buf);
          return buf;
        } catch {
          rawBytes.delete(keyOrUrl);
          return null;
        } finally {
          pendingDecodes.delete(keyOrUrl);
        }
      })();
      pendingDecodes.set(keyOrUrl, task);
      return task;
    }
    function stopBgm(fadeMs = 0) {
      bgmGeneration++;
      pendingBgm = null;
      loadingBgmKey = null;
      if (!currentBgm) return;
      const active = currentBgm;
      currentBgm = null;
      try {
        if (fadeMs > 0 && ctx && active.gain.gain.linearRampToValueAtTime) {
          const t = ctx.currentTime;
          active.gain.gain.cancelScheduledValues?.(t);
          active.gain.gain.setValueAtTime?.(active.gain.gain.value, t);
          active.gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1e3);
          active.source.stop(t + fadeMs / 1e3);
        } else {
          active.source.stop();
        }
      } catch {
      }
    }
    function startBgmNow(key, opts, gen) {
      loadingBgmKey = key;
      void resolveBuffer(key).then((buffer) => {
        if (gen === bgmGeneration && loadingBgmKey === key) {
          loadingBgmKey = null;
        }
        if (disposed || gen !== bgmGeneration || !buffer || !ctx || !bgmGain) {
          return;
        }
        if (ctx.state === "suspended") {
          pendingBgm = { key, opts };
          return;
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const targetVol = clamp01(opts.volume ?? 1);
        source.buffer = buffer;
        source.loop = opts.loop ?? true;
        source.connect(gain);
        gain.connect(bgmGain);
        const fadeMs = Math.max(0, opts.fadeMs ?? 0);
        if (fadeMs > 0 && gain.gain.linearRampToValueAtTime) {
          const t = ctx.currentTime;
          gain.gain.setValueAtTime?.(0, t);
          gain.gain.linearRampToValueAtTime(targetVol, t + fadeMs / 1e3);
        } else {
          gain.gain.value = targetVol;
        }
        source.onended = () => {
          if (currentBgm?.source === source) {
            currentBgm = null;
          }
        };
        source.start();
        currentBgm = { key, source, gain };
      });
    }
    function playBgm(keyOrUrl, opts = {}) {
      if (disposed) return;
      if (currentBgm?.key === keyOrUrl || loadingBgmKey === keyOrUrl) return;
      stopBgm(opts.fadeMs ?? 0);
      const gen = ++bgmGeneration;
      const audioCtx = ensureContext();
      if (!audioCtx || audioCtx.state === "suspended") {
        pendingBgm = { key: keyOrUrl, opts };
        return;
      }
      startBgmNow(keyOrUrl, opts, gen);
    }
    async function unlock() {
      if (disposed) return;
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") {
        try {
          await audioCtx.resume();
        } catch {
          return;
        }
      }
      if (audioCtx.state === "running") {
        abort.abort();
        if (pendingBgm && !disposed) {
          const { key, opts } = pendingBgm;
          pendingBgm = null;
          startBgmNow(key, opts, bgmGeneration);
        }
      }
    }
    const abort = new AbortController();
    const win = globalThis.window;
    if (win?.addEventListener) {
      const onGesture = () => {
        void unlock();
      };
      win.addEventListener("pointerdown", onGesture, { signal: abort.signal });
      win.addEventListener("keydown", onGesture, { signal: abort.signal });
    }
    return {
      get context() {
        return ctx;
      },
      get bgmGain() {
        return bgmGain;
      },
      get sfxGain() {
        return sfxGain;
      },
      unlock,
      async load(tracks) {
        if (disposed) return { loaded: [], failed: Object.keys(tracks) };
        const loaded = [];
        const failed = [];
        await Promise.all(
          Object.entries(tracks).map(([key, url]) => {
            registeredKeys.add(key);
            const task = (async () => {
              const bytes = await fetchBytes(url);
              if (!bytes || disposed) {
                failed.push(key);
                return;
              }
              if (ctx) {
                try {
                  const buf = await ctx.decodeAudioData(bytes.slice(0));
                  if (disposed) {
                    failed.push(key);
                    return;
                  }
                  decoded.set(key, buf);
                  loaded.push(key);
                  return;
                } catch {
                  failed.push(key);
                  return;
                }
              }
              rawBytes.set(key, bytes);
              loaded.push(key);
            })();
            const tracked = task.finally(() => {
              if (pendingLoads.get(key) === tracked) {
                pendingLoads.delete(key);
              }
            });
            pendingLoads.set(key, tracked);
            return tracked;
          })
        );
        return { loaded, failed };
      },
      playBgm,
      stopBgm,
      playSfx(keyOrUrl, opts = {}) {
        if (disposed || muted) return;
        const audioCtx = ensureContext();
        if (!audioCtx || audioCtx.state === "suspended" || !sfxGain) return;
        const minGap = opts.minGapMs ?? defaultSfxMinGapMs;
        const t = now();
        const prev = lastSfxAt.get(keyOrUrl);
        if (minGap > 0 && prev !== void 0 && t - prev < minGap) return;
        lastSfxAt.set(keyOrUrl, t);
        void resolveBuffer(keyOrUrl).then((buffer) => {
          if (disposed || muted || !buffer || !ctx || !sfxGain) return;
          const source = ctx.createBufferSource();
          const gain = ctx.createGain();
          source.buffer = buffer;
          const baseRate = opts.rate ?? 1;
          const jitter = opts.jitter ?? 0;
          if (source.playbackRate) {
            source.playbackRate.value = jitter > 0 ? Math.max(0.25, baseRate + (Math.random() * 2 - 1) * jitter) : baseRate;
          }
          gain.gain.value = clamp01(opts.volume ?? 1);
          source.connect(gain);
          gain.connect(sfxGain);
          source.start();
        });
      },
      setMuted(next) {
        muteExplicitlySet = true;
        muted = Boolean(next);
        syncGains();
        if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
      },
      toggleMute() {
        muteExplicitlySet = true;
        muted = !muted;
        syncGains();
        if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
        return muted;
      },
      isMuted: () => muted,
      setBgmVolume(volume) {
        bgmVolume = clamp01(volume);
        syncGains();
      },
      setSfxVolume(volume) {
        sfxVolume = clamp01(volume);
        syncGains();
      },
      dispose() {
        disposed = true;
        stopBgm();
        abort.abort();
        const toClose = ctx;
        ctx = null;
        masterGain = null;
        bgmGain = null;
        sfxGain = null;
        void toClose?.close?.().catch(() => {
        });
      }
    };
  }

  // src/audio.ts
  var TRACKS = {
    bgm_school: "assets/audio/bgm_school.mp3",
    bgm_spooky: "assets/audio/bgm_spooky.mp3",
    sfx_jump: "assets/audio/sfx_jump.wav",
    sfx_land: "assets/audio/sfx_land.wav",
    sfx_collect: "assets/audio/sfx_collect.wav",
    sfx_photo: "assets/audio/sfx_photo.wav",
    sfx_hurt: "assets/audio/sfx_hurt.wav",
    sfx_lunge: "assets/audio/sfx_lunge.wav",
    sfx_stage_clear: "assets/audio/sfx_stage_clear.wav",
    sfx_victory: "assets/audio/sfx_victory.wav",
    sfx_gameover: "assets/audio/sfx_gameover.wav",
    sfx_click: "assets/audio/sfx_click.wav"
  };
  var GameAudio = class {
    mgr;
    loaded = false;
    currentBgm = null;
    constructor() {
      this.mgr = createAudio({
        bgmVolume: 0.38,
        sfxVolume: 0.72,
        muteStorageKey: "missao_professor_muted",
        defaultSfxMinGapMs: 45
      });
    }
    async init() {
      if (this.loaded) return;
      this.loaded = true;
      await this.mgr.load(TRACKS);
    }
    unlock() {
      this.mgr.unlock();
      if (!this.loaded) {
        void this.init();
      }
    }
    playBgm(key) {
      if (this.currentBgm === key) return;
      this.currentBgm = key;
      this.mgr.playBgm(key, { loop: true, volume: 0.42, fadeMs: 350 });
    }
    stopBgm() {
      this.currentBgm = null;
      this.mgr.stopBgm();
    }
    playSfx(key, volume = 0.8) {
      this.mgr.playSfx(key, { volume, jitter: 0.05 });
    }
    toggleMute() {
      this.mgr.toggleMute();
      return this.mgr.isMuted();
    }
    isMuted() {
      return this.mgr.isMuted();
    }
  };
  var gameAudio = new GameAudio();

  // src/scenes/BootScene.ts
  var ANIM_PACKS = [
    "prof_idle",
    "prof_walk",
    "prof_run",
    "prof_jump",
    "prof_fall",
    "prof_collect",
    "prof_hurt",
    "prof_victory",
    "patrol_walk",
    "chaser_fly",
    "turret_idle",
    "turret_attack"
  ];
  var BootScene = class extends import_phaser.default.Scene {
    constructor() {
      super("BootScene");
    }
    preload() {
      const { width, height } = this.scale;
      const cx = width / 2;
      const cy = height / 2;
      const bg = this.add.rectangle(cx, cy, width, height, 1779768);
      const barBg = this.add.rectangle(cx, cy + 28, Math.min(340, width - 60), 22, 988962);
      barBg.setStrokeStyle(3, 2825492);
      const barFill = this.add.rectangle(
        cx - barBg.width / 2 + 4,
        cy + 28,
        0,
        14,
        5036388
      ).setOrigin(0, 0.5);
      const label = this.add.text(cx, cy - 12, "Carregando a escola...", {
        fontFamily: "LilitaOne, sans-serif",
        fontSize: "26px",
        color: "#ffd54f",
        stroke: "#2b1d14",
        strokeThickness: 5
      }).setOrigin(0.5);
      this.load.on("progress", (value) => {
        barFill.width = Math.max(8, (barBg.width - 8) * value);
      });
      this.load.on("complete", () => {
        bg.destroy();
        barBg.destroy();
        barFill.destroy();
        label.destroy();
      });
      this.load.image("stage1_bg", "assets/backgrounds/stage1_bg.png");
      this.load.image("stage2_bg", "assets/backgrounds/stage2_bg.png");
      this.load.image("stage3_bg", "assets/backgrounds/stage3_bg.png");
      this.load.image("item_leaves", "assets/sprites/item_leaves.png");
      this.load.image("item_banana", "assets/sprites/item_banana.png");
      this.load.image("item_fruit", "assets/sprites/item_fruit.png");
      this.load.image("item_twigs", "assets/sprites/item_twigs.png");
      this.load.image("photo_old", "assets/sprites/photo_old.png");
      this.load.image("photo_event", "assets/sprites/photo_event.png");
      this.load.image("photo_portrait", "assets/sprites/photo_portrait.png");
      this.load.image("photo_special", "assets/sprites/photo_special.png");
      this.load.image("prop_composter", "assets/sprites/prop_composter.png");
      this.load.image("prop_door_stairs", "assets/sprites/prop_door_stairs.png");
      this.load.image("prop_door_staff", "assets/sprites/prop_door_staff.png");
      this.load.image("prop_crate", "assets/sprites/prop_crate.png");
      this.load.image("prop_bench", "assets/sprites/prop_bench.png");
      this.load.image("prop_locker", "assets/sprites/prop_locker.png");
      for (const anim of ANIM_PACKS) {
        this.load.pack(`${anim}_pack`, `assets/${anim}/pack.json`);
      }
    }
    create() {
      void gameAudio.init();
      if (!this.textures.exists("fx_spark")) {
        const g = this.make.graphics({ x: 0, y: 0 });
        g.fillStyle(16777215, 1);
        g.fillCircle(8, 8, 7);
        g.generateTexture("fx_spark", 16, 16);
        g.destroy();
      }
      this.scene.start("GameScene", { stageId: 1, mode: "title", score: 0 });
    }
  };

  // src/scenes/GameScene.ts
  var import_phaser2 = __toESM(require_phaser_global_shim());

  // src/levels.ts
  var COLLECTIBLE_TEXTURES = {
    leaves: "item_leaves",
    banana: "item_banana",
    fruit: "item_fruit",
    twigs: "item_twigs",
    photo_old: "photo_old",
    photo_event: "photo_event",
    photo_portrait: "photo_portrait",
    photo_special: "photo_special"
  };
  var STAGES = {
    1: {
      id: 1,
      badge: "FASE 1 \u2022 T\xC9RREO",
      missionName: "Miss\xE3o Compostagem",
      shortObjective: "Colete os 8 materiais org\xE2nicos e leve at\xE9 a composteira!",
      worldWidth: 2800,
      worldHeight: 720,
      groundY: 604,
      bgKey: "stage1_bg",
      bgmKey: "bgm_school",
      floorTopColor: 5420872,
      floorBodyColor: 8148019,
      floorAccentColor: 9166951,
      ledgeTopColor: 6735700,
      ledgeBodyColor: 10185535,
      playerStartX: 120,
      goalX: 2610,
      goalPropKey: "prop_composter",
      goalLabel: "COMPOSTEIRA",
      requiresAllItems: true,
      inventoryIcons: [
        "assets/sprites/item_leaves.png",
        "assets/sprites/item_banana.png",
        "assets/sprites/item_fruit.png",
        "assets/sprites/item_twigs.png"
      ],
      platforms: [
        // Garden benches, crates, and natural wooden ledges (all jump steps <= 110px)
        { x: 430, y: 604, w: 136, h: 64, kind: "bench" },
        { x: 640, y: 486, w: 180, h: 28, kind: "ledge" },
        { x: 900, y: 604, w: 72, h: 72, kind: "crate" },
        { x: 1090, y: 500, w: 200, h: 28, kind: "ledge" },
        { x: 1320, y: 405, w: 180, h: 28, kind: "ledge" },
        { x: 1580, y: 604, w: 136, h: 64, kind: "bench" },
        { x: 1790, y: 604, w: 72, h: 72, kind: "crate" },
        { x: 1960, y: 495, w: 210, h: 28, kind: "ledge" },
        { x: 2220, y: 400, w: 190, h: 28, kind: "ledge" },
        { x: 2380, y: 604, w: 72, h: 72, kind: "crate" }
      ],
      collectibles: [
        { id: "s1_1", x: 310, y: 562, kind: "leaves", label: "Folhas Secas", points: 100 },
        { id: "s1_2", x: 640, y: 438, kind: "banana", label: "Casca de Banana", points: 100 },
        { id: "s1_3", x: 900, y: 484, kind: "twigs", label: "Pequenos Galhos", points: 100 },
        { id: "s1_4", x: 1320, y: 355, kind: "fruit", label: "Restos de Frutas", points: 150 },
        { id: "s1_5", x: 1580, y: 496, kind: "leaves", label: "Folhas Secas", points: 100 },
        { id: "s1_6", x: 1960, y: 446, kind: "banana", label: "Casca de Banana", points: 100 },
        { id: "s1_7", x: 2220, y: 350, kind: "fruit", label: "Restos de Frutas", points: 150 },
        { id: "s1_8", x: 2380, y: 486, kind: "twigs", label: "Pequenos Galhos", points: 100 }
      ],
      monsters: []
    },
    2: {
      id: 2,
      badge: "FASE 2 \u2022 2\xBA ANDAR",
      missionName: "Fotografias Perdidas",
      shortObjective: "Recupere as 8 fotografias hist\xF3ricas para liberar a escada!",
      worldWidth: 3e3,
      worldHeight: 720,
      groundY: 604,
      bgKey: "stage2_bg",
      bgmKey: "bgm_school",
      floorTopColor: 15247432,
      floorBodyColor: 3894940,
      floorAccentColor: 16764791,
      ledgeTopColor: 15965202,
      ledgeBodyColor: 2907274,
      playerStartX: 120,
      goalX: 2810,
      goalPropKey: "prop_door_stairs",
      goalLabel: "ESCADA 3\xBA ANDAR",
      requiresAllItems: true,
      inventoryIcons: [
        "assets/sprites/photo_old.png",
        "assets/sprites/photo_event.png",
        "assets/sprites/photo_portrait.png",
        "assets/sprites/photo_special.png"
      ],
      platforms: [
        // Climbable lockers, supply crates, and high hallway shelves (alternate upper/lower routes)
        { x: 400, y: 604, w: 120, h: 102, kind: "locker" },
        { x: 610, y: 430, w: 190, h: 26, kind: "ledge" },
        { x: 860, y: 335, w: 180, h: 26, kind: "ledge" },
        { x: 960, y: 604, w: 72, h: 72, kind: "crate" },
        { x: 1180, y: 502, w: 200, h: 26, kind: "ledge" },
        { x: 1450, y: 604, w: 120, h: 102, kind: "locker" },
        { x: 1680, y: 430, w: 200, h: 26, kind: "ledge" },
        { x: 1940, y: 335, w: 190, h: 26, kind: "ledge" },
        { x: 2180, y: 486, w: 190, h: 26, kind: "ledge" },
        { x: 2410, y: 604, w: 120, h: 102, kind: "locker" },
        { x: 2600, y: 435, w: 160, h: 26, kind: "ledge" }
      ],
      collectibles: [
        { id: "s2_1", x: 400, y: 454, kind: "photo_old", label: "Fotografia Antiga", points: 150 },
        { id: "s2_2", x: 860, y: 282, kind: "photo_special", label: "Fotografia Especial!", points: 250 },
        { id: "s2_3", x: 960, y: 486, kind: "photo_event", label: "Evento Escolar", points: 150 },
        { id: "s2_4", x: 1180, y: 450, kind: "photo_portrait", label: "Retrato Hist\xF3rico", points: 150 },
        { id: "s2_5", x: 1680, y: 378, kind: "photo_old", label: "Fotografia Antiga", points: 150 },
        { id: "s2_6", x: 1940, y: 282, kind: "photo_special", label: "Fotografia Especial!", points: 250 },
        { id: "s2_7", x: 2180, y: 434, kind: "photo_event", label: "Evento Escolar", points: 150 },
        { id: "s2_8", x: 2600, y: 382, kind: "photo_portrait", label: "Retrato Hist\xF3rico", points: 150 }
      ],
      monsters: []
    },
    3: {
      id: 3,
      badge: "FASE 3 \u2022 3\xBA ANDAR",
      missionName: "Fuga dos Monstros",
      shortObjective: "Desvie dos monstros e chegue \xE0 Sala dos Professores!",
      worldWidth: 3200,
      worldHeight: 720,
      groundY: 604,
      bgKey: "stage3_bg",
      bgmKey: "bgm_spooky",
      floorTopColor: 8211675,
      floorBodyColor: 2365757,
      floorAccentColor: 11568373,
      ledgeTopColor: 10181046,
      ledgeBodyColor: 2891082,
      playerStartX: 110,
      goalX: 3010,
      goalPropKey: "prop_door_staff",
      goalLabel: "SALA DOS PROFESSORES",
      requiresAllItems: false,
      inventoryIcons: ["assets/sprites/photo_special.png"],
      platforms: [
        // Escape platforms, crates, and lockers to leap over patrolling/chasing/ambush monsters
        { x: 420, y: 604, w: 72, h: 72, kind: "crate" },
        { x: 640, y: 492, w: 200, h: 26, kind: "ledge" },
        { x: 960, y: 604, w: 120, h: 102, kind: "locker" },
        { x: 1210, y: 440, w: 210, h: 26, kind: "ledge" },
        { x: 1540, y: 604, w: 72, h: 72, kind: "crate" },
        { x: 1750, y: 492, w: 210, h: 26, kind: "ledge" },
        { x: 2020, y: 392, w: 190, h: 26, kind: "ledge" },
        { x: 2300, y: 604, w: 120, h: 102, kind: "locker" },
        { x: 2560, y: 472, w: 220, h: 26, kind: "ledge" }
      ],
      collectibles: [
        // Optional bonus special photos along high escape paths
        { id: "s3_1", x: 640, y: 438, kind: "photo_special", label: "Foto B\xF4nus!", points: 200 },
        { id: "s3_2", x: 1210, y: 386, kind: "photo_special", label: "Foto B\xF4nus!", points: 200 },
        { id: "s3_3", x: 2020, y: 338, kind: "photo_special", label: "Foto B\xF4nus!", points: 200 },
        { id: "s3_4", x: 2560, y: 418, kind: "photo_special", label: "Foto B\xF4nus!", points: 200 }
      ],
      monsters: [
        // Patrol corridor goblin 1
        { id: "m1", kind: "patrol", x: 650, y: 604, minX: 500, maxX: 840, speed: 105 },
        // Ambush textbook monster near locker
        { id: "m2", kind: "turret", x: 1120, y: 604, detectRange: 220 },
        // Floating chaser phantom in mid corridor
        { id: "m3", kind: "chaser", x: 1450, y: 430, speed: 128, detectRange: 340 },
        // Patrol corridor goblin 2
        { id: "m4", kind: "patrol", x: 1850, y: 604, minX: 1640, maxX: 2140, speed: 125 },
        // Ambush textbook monster on high shelf
        { id: "m5", kind: "turret", x: 2190, y: 604, detectRange: 210 },
        // Second chaser phantom guarding final stretch
        { id: "m6", kind: "chaser", x: 2550, y: 360, speed: 138, detectRange: 360 },
        // Final patrol goblin before Staff Room door
        { id: "m7", kind: "patrol", x: 2740, y: 604, minX: 2440, maxX: 2880, speed: 130 }
      ]
    }
  };

  // src/hud.ts
  var HudController = class {
    touch = {
      left: false,
      right: false,
      jump: false,
      jumpJustPressed: false
    };
    hudTop = document.getElementById("hud-top");
    hudHearts = document.getElementById("hud-hearts");
    hudEnergyFill = document.getElementById("hud-energy-fill");
    hudStageBadge = document.getElementById("hud-stage-badge");
    hudMissionName = document.getElementById("hud-mission-name");
    hudInvIcons = document.getElementById("hud-inv-icons");
    hudItemCount = document.getElementById("hud-item-count");
    hudScore = document.getElementById("hud-score");
    hudToast = document.getElementById("hud-toast");
    titleScreen = document.getElementById("title-screen");
    stageClearScreen = document.getElementById("stage-clear-screen");
    gameoverScreen = document.getElementById("gameover-screen");
    victoryScreen = document.getElementById("victory-screen");
    btnPlay = document.getElementById("btn-play");
    btnNextStage = document.getElementById("btn-next-stage");
    btnRetry = document.getElementById("btn-retry");
    btnGameoverMenu = document.getElementById("btn-gameover-menu");
    btnPlayAgain = document.getElementById("btn-play-again");
    btnRestartStage = document.getElementById("btn-restart-stage");
    btnMute = document.getElementById("btn-mute");
    clearTitle = document.getElementById("clear-title");
    clearSubtitle = document.getElementById("clear-subtitle");
    clearItems = document.getElementById("clear-items");
    clearScore = document.getElementById("clear-score");
    gameoverScore = document.getElementById("gameover-score");
    victoryScore = document.getElementById("victory-score");
    victoryHearts = document.getElementById("victory-hearts");
    titleControlsHint = document.getElementById("title-controls-hint");
    touchControls = document.getElementById("touch-controls");
    touchLeft = document.getElementById("touch-left");
    touchRight = document.getElementById("touch-right");
    touchJump = document.getElementById("touch-jump");
    toastTimer = null;
    callbacks = null;
    isTouchDevice = false;
    constructor() {
      this.detectTouchDevice();
      this.bindTouchButtons();
      this.updateMuteIcon();
    }
    detectTouchDevice() {
      const coarse = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
      const hasTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
      this.isTouchDevice = coarse || hasTouch;
      if (this.isTouchDevice && this.titleControlsHint) {
        this.titleControlsHint.innerHTML = "<strong>Controles Touch:</strong> Use \u25C0 \u25B6 para andar e <strong>PULAR</strong> para saltar!";
      }
    }
    bindCallbacks(cb) {
      this.callbacks = cb;
      this.btnPlay.onclick = () => {
        gameAudio.unlock();
        gameAudio.playSfx("sfx_click");
        this.callbacks?.onPlay();
      };
      this.btnNextStage.onclick = () => {
        gameAudio.unlock();
        gameAudio.playSfx("sfx_click");
        this.callbacks?.onNextStage();
      };
      this.btnRetry.onclick = () => {
        gameAudio.unlock();
        gameAudio.playSfx("sfx_click");
        this.callbacks?.onRetryStage();
      };
      this.btnGameoverMenu.onclick = () => {
        gameAudio.unlock();
        gameAudio.playSfx("sfx_click");
        this.callbacks?.onReturnTitle();
      };
      this.btnPlayAgain.onclick = () => {
        gameAudio.unlock();
        gameAudio.playSfx("sfx_click");
        this.callbacks?.onPlayAgain();
      };
      this.btnRestartStage.onclick = () => {
        gameAudio.unlock();
        gameAudio.playSfx("sfx_click");
        this.callbacks?.onRestartStage();
      };
      this.btnMute.onclick = () => {
        gameAudio.unlock();
        gameAudio.toggleMute();
        this.updateMuteIcon();
      };
    }
    setReadyToPlay() {
      this.btnPlay.disabled = false;
      this.btnPlay.textContent = "JOGAR";
    }
    updateMuteIcon() {
      this.btnMute.textContent = gameAudio.isMuted() ? "\u{1F507}" : "\u{1F50A}";
    }
    bindTouchButtons() {
      const bindHold = (el, onChange, isJump = false) => {
        const start = (e) => {
          e.preventDefault();
          gameAudio.unlock();
          el.classList.add("pressed");
          onChange(true);
          if (isJump) this.touch.jumpJustPressed = true;
        };
        const end = (e) => {
          e.preventDefault();
          el.classList.remove("pressed");
          onChange(false);
        };
        el.addEventListener("pointerdown", start);
        el.addEventListener("pointerup", end);
        el.addEventListener("pointercancel", end);
        el.addEventListener("pointerleave", end);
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
        true
      );
    }
    setScreen(screen) {
      this.titleScreen.classList.toggle("hidden", screen !== "title");
      this.stageClearScreen.classList.toggle("hidden", screen !== "stageclear");
      this.gameoverScreen.classList.toggle("hidden", screen !== "gameover");
      this.victoryScreen.classList.toggle("hidden", screen !== "victory");
      this.hudTop.classList.toggle("hidden", screen === "title");
      const showTouch = screen === "playing" && (this.isTouchDevice || window.innerWidth <= 900);
      this.touchControls.classList.toggle("active", showTouch);
      if (screen !== "playing") {
        this.touch.left = false;
        this.touch.right = false;
        this.touch.jump = false;
        this.touch.jumpJustPressed = false;
      }
    }
    updateStageInfo(stage) {
      this.hudStageBadge.textContent = stage.badge;
      this.hudMissionName.textContent = stage.missionName;
      this.hudInvIcons.innerHTML = "";
      for (const src of stage.inventoryIcons) {
        const img = document.createElement("img");
        img.src = src;
        img.className = "inv-mini-icon";
        img.alt = "";
        this.hudInvIcons.appendChild(img);
      }
    }
    updateStats(lives, maxLives, energy, collected, required, score, requiresAll) {
      const heartSpans = this.hudHearts.querySelectorAll(".heart-icon");
      heartSpans.forEach((span, idx) => {
        span.classList.toggle("empty", idx >= lives);
      });
      const pct = Math.max(0, Math.min(100, Math.round(energy)));
      this.hudEnergyFill.style.width = `${pct}%`;
      if (pct < 30) {
        this.hudEnergyFill.style.background = "linear-gradient(90deg, #ff6b6b 0%, #f39c12 100%)";
      } else {
        this.hudEnergyFill.style.background = "linear-gradient(90deg, #35d07f 0%, #7ef29d 100%)";
      }
      if (requiresAll) {
        this.hudItemCount.textContent = `${collected}/${required}`;
        this.hudItemCount.style.color = collected >= required ? "#ffd54f" : "#7ef29d";
      } else {
        this.hudItemCount.textContent = collected > 0 ? `\u2605 ${collected}/${required}` : "SALA \u279C";
        this.hudItemCount.style.color = "#ffd54f";
      }
      this.hudScore.textContent = `${score} PTS`;
      void maxLives;
    }
    showToast(message, style = "ok", durationMs = 2800) {
      this.hudToast.textContent = message;
      this.hudToast.classList.remove("hidden", "warn", "spooky");
      if (style !== "ok") this.hudToast.classList.add(style);
      if (this.toastTimer !== null) {
        window.clearTimeout(this.toastTimer);
      }
      this.toastTimer = window.setTimeout(() => {
        this.hudToast.classList.add("hidden");
        this.toastTimer = null;
      }, durationMs);
    }
    showStageClear(stage, collected, required, score) {
      if (stage.id === 1) {
        this.clearTitle.textContent = "MISS\xC3O CONCLU\xCDDA!";
        this.clearSubtitle.textContent = "Composteira abastecida! Hora de subir ao 2\xBA Andar.";
      } else {
        this.clearTitle.textContent = "FOTOGRAFIAS SALVAS!";
        this.clearSubtitle.textContent = "A escada para o misterioso 3\xBA Andar foi liberada!";
      }
      this.clearItems.textContent = `${collected}/${required}`;
      this.clearScore.textContent = String(score);
      this.setScreen("stageclear");
    }
    showGameOver(score) {
      this.gameoverScore.textContent = String(score);
      this.setScreen("gameover");
    }
    showVictory(score, lives, maxLives) {
      this.victoryScore.textContent = String(score);
      this.victoryHearts.textContent = `${lives}/${maxLives} \u2764\uFE0F`;
      this.setScreen("victory");
    }
  };
  var hud = new HudController();

  // src/scenes/GameScene.ts
  var PLAYER_BODY_W = 34;
  var PLAYER_BODY_H = 104;
  var PLAYER_DISPLAY_H = 120;
  var GRAVITY_Y = 1480;
  var WALK_SPEED = 245;
  var RUN_SPEED = 345;
  var JUMP_VELOCITY = -645;
  var COYOTE_MS = 115;
  var JUMP_BUFFER_MS = 125;
  var GameScene = class extends import_phaser2.default.Scene {
    stageId = 1;
    stageCfg;
    screenState = "title";
    score = 0;
    lives = 3;
    maxLives = 3;
    energy = 100;
    collectedCount = 0;
    requiredCount = 0;
    missionComplete = false;
    bgTile;
    platforms;
    collectiblesGroup;
    monstersGroup;
    monsters = [];
    player;
    goalSprite;
    goalZone;
    goalArrow;
    goalLockBadge;
    keys;
    animMetaCache = /* @__PURE__ */ new Map();
    currentPlayerAnim = "";
    runHoldTime = 0;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    wasOnGround = true;
    airDebounce = 0;
    collectAnimTimer = 0;
    hurtAnimTimer = 0;
    invulnTimer = 0;
    prevGamepadJump = false;
    resizeHandler;
    constructor() {
      super("GameScene");
    }
    init(data) {
      this.stageId = data?.stageId ?? 1;
      this.stageCfg = STAGES[this.stageId];
      this.screenState = data?.mode ?? "playing";
      this.score = data?.score ?? 0;
      this.lives = this.maxLives;
      this.energy = 100;
      this.collectedCount = 0;
      this.requiredCount = this.stageCfg.collectibles.length;
      this.missionComplete = !this.stageCfg.requiresAllItems;
      this.monsters = [];
      this.currentPlayerAnim = "";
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
    create() {
      const cfg = this.stageCfg;
      this.physics.world.setBounds(0, 0, cfg.worldWidth, cfg.worldHeight);
      this.physics.world.gravity.y = GRAVITY_Y;
      const bgTex = this.textures.get(cfg.bgKey);
      const bgSrc = bgTex.getSourceImage();
      const bgScale = bgSrc && bgSrc.height > 0 ? cfg.worldHeight / bgSrc.height : 0.72;
      this.bgTile = this.add.tileSprite(0, 0, cfg.worldWidth, cfg.worldHeight, cfg.bgKey).setOrigin(0.5, 0.5).setScrollFactor(0, 0).setTileScale(bgScale, bgScale).setDepth(-20);
      if (cfg.id === 3) {
        this.add.rectangle(cfg.worldWidth / 2, cfg.worldHeight / 2, cfg.worldWidth + 1600, cfg.worldHeight + 800, 1706798, 0.24).setDepth(-15);
      }
      this.platforms = this.physics.add.staticGroup();
      this.buildGroundAndPlatforms(cfg);
      this.buildGoal(cfg);
      this.collectiblesGroup = this.physics.add.group({ allowGravity: false, immovable: true });
      this.buildCollectibles(cfg);
      this.monstersGroup = this.physics.add.group();
      this.buildMonsters(cfg);
      this.buildPlayer(cfg);
      this.physics.add.collider(this.player, this.platforms);
      this.physics.add.collider(this.monstersGroup, this.platforms);
      this.physics.add.overlap(
        this.player,
        this.collectiblesGroup,
        this.handleCollectItem,
        void 0,
        this
      );
      this.physics.add.overlap(
        this.player,
        this.monstersGroup,
        this.handleMonsterHit,
        void 0,
        this
      );
      this.physics.add.overlap(
        this.player,
        this.goalZone,
        this.handleReachGoal,
        void 0,
        this
      );
      this.setupKeyboard();
      this.cameras.main.setBounds(0, 0, cfg.worldWidth, cfg.worldHeight);
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
      this.cameras.main.setFollowOffset(-40, 20);
      this.applyResponsiveLayout(this.scale.width, this.scale.height);
      this.resizeHandler = (gameSize) => {
        this.applyResponsiveLayout(gameSize.width, gameSize.height);
      };
      this.scale.on("resize", this.resizeHandler);
      this.events.once("shutdown", () => {
        if (this.resizeHandler) {
          this.scale.off("resize", this.resizeHandler);
          this.resizeHandler = void 0;
        }
      });
      hud.bindCallbacks({
        onPlay: () => this.startGameplayFromTitle(),
        onNextStage: () => this.advanceToNextStage(),
        onRetryStage: () => this.restartCurrentStage(),
        onReturnTitle: () => this.scene.start("GameScene", { stageId: 1, mode: "title", score: 0 }),
        onPlayAgain: () => this.scene.start("GameScene", { stageId: 1, mode: "playing", score: 0 }),
        onRestartStage: () => this.restartCurrentStage()
      });
      hud.setReadyToPlay();
      hud.updateStageInfo(cfg);
      hud.setScreen(this.screenState);
      this.syncHud();
      if (this.screenState === "playing") {
        gameAudio.playBgm(cfg.bgmKey);
        hud.showToast(cfg.shortObjective, cfg.id === 3 ? "spooky" : "ok", 3200);
      }
      this.registerWindowGameHandle();
    }
    applyResponsiveLayout(viewW, viewH) {
      const cam = this.cameras.main;
      if (!cam) return;
      const isPortrait = viewH > viewW;
      const zoom = isPortrait ? Math.max(0.68, Math.min(viewW / 580, viewH / 760)) : Math.max(0.55, viewH / 720);
      cam.setZoom(zoom);
      cam.setViewport(0, 0, viewW, viewH);
      if (this.bgTile) {
        const worldViewW = Math.ceil(viewW / zoom) + 64;
        const worldViewH = Math.ceil(viewH / zoom) + 64;
        this.bgTile.setPosition(viewW / 2, viewH / 2);
        this.bgTile.setSize(worldViewW, worldViewH);
        const bgTex = this.textures.get(this.stageCfg.bgKey);
        const bgSrc = bgTex?.getSourceImage();
        if (bgSrc && bgSrc.height > 0) {
          const bgScale = worldViewH / bgSrc.height;
          this.bgTile.setTileScale(bgScale, bgScale);
        }
      }
      hud.setScreen(this.screenState);
    }
    getAnimMeta(animKey) {
      const cached = this.animMetaCache.get(animKey);
      if (cached) return cached;
      const json = this.cache.json.get(`${animKey}__anims`);
      const meta = {
        origin: Array.isArray(json?.origin) && json.origin.length >= 2 ? [Number(json.origin[0]), Number(json.origin[1])] : [0.5, 1],
        textureSize: Array.isArray(json?.textureSize) && json.textureSize.length >= 2 ? [Number(json.textureSize[0]), Number(json.textureSize[1])] : [128, 128],
        cycleSeconds: typeof json?.cycleSeconds === "number" ? json.cycleSeconds : void 0,
        strideHeights: typeof json?.strideHeights === "number" ? json.strideHeights : void 0
      };
      this.animMetaCache.set(animKey, meta);
      return meta;
    }
    hasAnim(animKey) {
      return this.anims.exists(animKey) && this.textures.exists(`${animKey}__f000`);
    }
    syncAnimatedBodyOffset(sprite, animKey, bodyW, bodyH) {
      const body = sprite.body;
      if (!body) return;
      const meta = this.getAnimMeta(animKey);
      sprite.setOrigin(meta.origin[0], meta.origin[1]);
      const frameW = sprite.frame?.width || meta.textureSize[0] || sprite.width;
      const frameH = sprite.frame?.height || meta.textureSize[1] || sprite.height;
      body.setSize(bodyW, bodyH, false);
      body.setOffset((frameW - bodyW) / 2, meta.origin[1] * frameH - bodyH);
    }
    playPlayerAnim(animKey, force = false) {
      if (!force && this.currentPlayerAnim === animKey) return;
      this.currentPlayerAnim = animKey;
      if (this.hasAnim(animKey)) {
        this.player.play(animKey, true);
        this.syncAnimatedBodyOffset(this.player, animKey, PLAYER_BODY_W, PLAYER_BODY_H);
      } else {
        this.player.setTexture("professor_idle_fallback");
        this.player.setOrigin(0.5, 1);
        const body = this.player.body;
        body.setSize(PLAYER_BODY_W, PLAYER_BODY_H, false);
        body.setOffset((this.player.width - PLAYER_BODY_W) / 2, this.player.height - PLAYER_BODY_H);
      }
      if (animKey !== "prof_walk" && animKey !== "prof_run") {
        this.player.anims.timeScale = 1;
      }
    }
    buildGroundAndPlatforms(cfg) {
      const groundH = cfg.worldHeight - cfg.groundY;
      const floorGfx = this.add.graphics().setDepth(2);
      floorGfx.fillStyle(cfg.floorBodyColor, 1);
      floorGfx.fillRect(0, cfg.groundY, cfg.worldWidth, groundH);
      floorGfx.fillStyle(cfg.floorTopColor, 1);
      floorGfx.fillRect(0, cfg.groundY, cfg.worldWidth, 20);
      floorGfx.fillStyle(cfg.floorAccentColor, 1);
      floorGfx.fillRect(0, cfg.groundY + 3, cfg.worldWidth, 6);
      floorGfx.lineStyle(4, 2365714, 1);
      floorGfx.beginPath();
      floorGfx.moveTo(0, cfg.groundY);
      floorGfx.lineTo(cfg.worldWidth, cfg.groundY);
      floorGfx.strokePath();
      for (let x = 40; x < cfg.worldWidth; x += 140) {
        floorGfx.fillStyle(16777215, 0.08);
        floorGfx.fillRoundedRect(x, cfg.groundY + 28, 96, 16, 6);
      }
      const groundZone = this.add.rectangle(
        cfg.worldWidth / 2,
        cfg.groundY + groundH / 2,
        cfg.worldWidth,
        groundH,
        0,
        0
      );
      this.platforms.add(groundZone);
      groundZone.body.updateFromGameObject();
      for (const p of cfg.platforms) {
        if (p.kind === "ledge") {
          const g = this.add.graphics().setDepth(4);
          g.fillStyle(cfg.ledgeBodyColor, 1);
          g.fillRoundedRect(p.x - p.w / 2, p.y, p.w, p.h, 9);
          g.fillStyle(cfg.ledgeTopColor, 1);
          g.fillRoundedRect(p.x - p.w / 2, p.y, p.w, 11, { tl: 9, tr: 9, bl: 2, br: 2 });
          g.lineStyle(3, 2365714, 1);
          g.strokeRoundedRect(p.x - p.w / 2, p.y, p.w, p.h, 9);
          const collider = this.add.rectangle(p.x, p.y + p.h / 2, p.w, p.h, 0, 0);
          this.platforms.add(collider);
          collider.body.updateFromGameObject();
        } else {
          const texKey = p.kind === "crate" ? "prop_crate" : p.kind === "bench" ? "prop_bench" : "prop_locker";
          const img = this.add.image(p.x, p.y, texKey).setOrigin(0.5, 1).setDepth(4);
          const scale = Math.min(p.w / img.width, p.h / img.height) * 1.12;
          img.setScale(scale);
          const colW = p.w * 0.88;
          const colH = p.h * 0.88;
          const collider = this.add.rectangle(p.x, p.y - colH / 2, colW, colH, 0, 0);
          this.platforms.add(collider);
          collider.body.updateFromGameObject();
        }
      }
    }
    buildGoal(cfg) {
      const isDoor = cfg.goalPropKey !== "prop_composter";
      this.goalSprite = this.add.image(cfg.goalX, cfg.groundY + 2, cfg.goalPropKey).setOrigin(0.5, 1).setDepth(5);
      const targetH = isDoor ? 176 : 124;
      const scale = targetH / this.goalSprite.height;
      this.goalSprite.setScale(scale);
      const labelY = cfg.groundY - targetH - 22;
      this.add.text(cfg.goalX, labelY, cfg.goalLabel, {
        fontFamily: "LilitaOne, sans-serif",
        fontSize: "18px",
        color: "#ffffff",
        backgroundColor: "#2b1d14",
        padding: { x: 10, y: 4 }
      }).setOrigin(0.5).setDepth(6);
      this.goalArrow = this.add.text(cfg.goalX, labelY - 30, "\u2B07", {
        fontFamily: "LilitaOne, sans-serif",
        fontSize: "28px",
        color: "#ffd54f",
        stroke: "#2b1d14",
        strokeThickness: 5
      }).setOrigin(0.5).setDepth(7).setVisible(this.missionComplete);
      this.tweens.add({
        targets: this.goalArrow,
        y: labelY - 18,
        duration: 550,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut"
      });
      if (cfg.requiresAllItems) {
        this.goalLockBadge = this.add.text(cfg.goalX, cfg.groundY - targetH * 0.52, "\u{1F512}", {
          fontSize: "34px"
        }).setOrigin(0.5).setDepth(8);
      }
      this.goalZone = this.add.zone(cfg.goalX, cfg.groundY - targetH / 2, 100, targetH);
      this.physics.add.existing(this.goalZone, true);
    }
    buildCollectibles(cfg) {
      for (const def of cfg.collectibles) {
        const tex = COLLECTIBLE_TEXTURES[def.kind] ?? "item_leaves";
        const item = this.physics.add.sprite(def.x, def.y, tex).setDepth(7);
        this.collectiblesGroup.add(item);
        const body = item.body;
        body.setAllowGravity(false);
        body.setImmovable(true);
        const targetSize = def.kind.startsWith("photo_") ? 54 : 50;
        const scale = targetSize / Math.max(item.width, item.height);
        item.setScale(scale);
        body.setSize(item.width * 0.8, item.height * 0.8, true);
        item.setData("def", def);
        item.setData("collected", false);
        this.tweens.add({
          targets: item,
          y: def.y - 8,
          duration: 850 + def.x % 300,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut"
        });
      }
    }
    buildMonsters(cfg) {
      for (const def of cfg.monsters) {
        const initialAnim = def.kind === "patrol" ? "patrol_walk" : def.kind === "chaser" ? "chaser_fly" : "turret_idle";
        const fallbackTex = def.kind === "patrol" ? "monster_patrol_fallback" : def.kind === "chaser" ? "monster_chaser_fallback" : "monster_turret_fallback";
        const startTex = this.hasAnim(initialAnim) ? `${initialAnim}__f000` : fallbackTex;
        const sprite = this.physics.add.sprite(def.x, def.y, startTex).setDepth(9);
        this.monstersGroup.add(sprite);
        const body = sprite.body;
        body.setCollideWorldBounds(true);
        const bodyW = def.kind === "patrol" ? 46 : def.kind === "chaser" ? 56 : 58;
        const bodyH = def.kind === "patrol" ? 84 : def.kind === "chaser" ? 68 : 66;
        if (def.kind === "chaser") {
          body.setAllowGravity(false);
        } else {
          body.setAllowGravity(true);
        }
        if (this.hasAnim(initialAnim)) {
          sprite.play(initialAnim);
          this.syncAnimatedBodyOffset(sprite, initialAnim, bodyW, bodyH);
        } else {
          sprite.setOrigin(0.5, 1);
          body.setSize(bodyW, bodyH, false);
          body.setOffset((sprite.width - bodyW) / 2, sprite.height - bodyH);
        }
        const runtime = {
          def,
          sprite,
          dir: def.kind === "patrol" ? 1 : -1,
          homeX: def.x,
          homeY: def.y,
          attackCooldown: 0,
          attackingTimer: 0,
          currentAnim: initialAnim
        };
        sprite.setData("monster", runtime);
        this.monsters.push(runtime);
      }
    }
    buildPlayer(cfg) {
      const startTex = this.hasAnim("prof_idle") ? "prof_idle__f000" : "professor_idle_fallback";
      this.player = this.physics.add.sprite(cfg.playerStartX, cfg.groundY, startTex).setDepth(10);
      const body = this.player.body;
      body.setCollideWorldBounds(true);
      body.setMaxVelocity(420, 980);
      this.playPlayerAnim("prof_idle", true);
      const syncPlayerBody = () => {
        if (this.currentPlayerAnim && this.hasAnim(this.currentPlayerAnim)) {
          this.syncAnimatedBodyOffset(this.player, this.currentPlayerAnim, PLAYER_BODY_W, PLAYER_BODY_H);
        }
      };
      this.player.on("animationstart", syncPlayerBody);
      this.player.on("animationupdate", syncPlayerBody);
    }
    setupKeyboard() {
      const kb = this.input.keyboard;
      if (!kb) return;
      this.keys = {
        left: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.LEFT),
        right: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.RIGHT),
        a: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.A),
        d: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.D),
        w: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.W),
        up: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.UP),
        space: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.SPACE),
        shift: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.SHIFT),
        r: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.R),
        enter: kb.addKey(import_phaser2.default.Input.Keyboard.KeyCodes.ENTER)
      };
    }
    startGameplayFromTitle() {
      if (this.screenState !== "title") return;
      this.screenState = "playing";
      hud.setScreen("playing");
      gameAudio.unlock();
      gameAudio.playBgm(this.stageCfg.bgmKey);
      hud.showToast(this.stageCfg.shortObjective, "ok", 3200);
      this.syncHud();
    }
    restartCurrentStage() {
      this.scene.start("GameScene", {
        stageId: this.stageId,
        mode: "playing",
        score: Math.max(0, this.score - this.collectedCount * 100)
      });
    }
    advanceToNextStage() {
      if (this.stageId < 3) {
        const next = this.stageId + 1;
        this.scene.start("GameScene", {
          stageId: next,
          mode: "playing",
          score: this.score
        });
      }
    }
    handleCollectItem(_playerObj, itemObj) {
      if (this.screenState !== "playing") return;
      const item = itemObj;
      if (!item.active || item.getData("collected")) return;
      const def = item.getData("def");
      item.setData("collected", true);
      const ix = item.x;
      const iy = item.y;
      item.destroy();
      this.collectedCount += 1;
      this.score += def.points;
      this.energy = Math.min(100, this.energy + 18);
      const isPhoto = def.kind.startsWith("photo_");
      gameAudio.playSfx(isPhoto ? "sfx_photo" : "sfx_collect");
      navigator.vibrate?.(12);
      const body = this.player.body;
      if (body.blocked.down && this.hurtAnimTimer <= 0) {
        this.collectAnimTimer = 0.34;
        this.playPlayerAnim("prof_collect", true);
      }
      this.spawnSparkles(ix, iy, isPhoto ? 16766287 : 8319645, 10);
      const popText = this.add.text(ix, iy - 16, `${isPhoto ? "\u{1F4F8} " : "\u{1F33F} "}${def.label} +${def.points}`, {
        fontFamily: "LilitaOne, sans-serif",
        fontSize: "18px",
        color: isPhoto ? "#fff3b0" : "#b7ffcb",
        stroke: "#2b1d14",
        strokeThickness: 5
      }).setOrigin(0.5).setDepth(20);
      this.tweens.add({
        targets: popText,
        y: iy - 68,
        alpha: 0,
        duration: 950,
        ease: "Cubic.easeOut",
        onComplete: () => popText.destroy()
      });
      if (this.stageCfg.requiresAllItems && this.collectedCount >= this.requiredCount && !this.missionComplete) {
        this.missionComplete = true;
        this.goalArrow.setVisible(true);
        this.goalLockBadge?.destroy();
        this.goalLockBadge = void 0;
        gameAudio.playSfx("sfx_stage_clear");
        const msg = this.stageId === 1 ? "Miss\xE3o Conclu\xEDda! Leve tudo at\xE9 a composteira \u279C" : "Todas as fotografias salvas! Siga para a escada \u279C";
        hud.showToast(msg, "ok", 4200);
      }
      this.syncHud();
    }
    handleMonsterHit(_playerObj, monsterObj) {
      if (this.screenState !== "playing" || this.invulnTimer > 0) return;
      const monsterSprite = monsterObj;
      this.lives = Math.max(0, this.lives - 1);
      this.energy = Math.max(10, this.energy - 30);
      this.invulnTimer = 1.45;
      this.hurtAnimTimer = 0.42;
      gameAudio.playSfx("sfx_hurt");
      navigator.vibrate?.(35);
      this.cameras.main.shake(180, 8e-3);
      this.player.setTint(16731469).setTintMode(import_phaser2.default.TintModes.FILL);
      this.time.delayedCall(150, () => {
        if (this.player?.active) {
          this.player.clearTint().setTintMode(import_phaser2.default.TintModes.MULTIPLY);
        }
      });
      const body = this.player.body;
      const pushDir = this.player.x < monsterSprite.x ? -1 : 1;
      body.setVelocity(pushDir * 240, -340);
      this.playPlayerAnim("prof_hurt", true);
      this.syncHud();
      if (this.lives <= 0) {
        this.triggerGameOver();
      } else {
        hud.showToast("Cuidado com os monstros!", "warn", 1500);
      }
    }
    handleReachGoal() {
      if (this.screenState !== "playing") return;
      if (this.stageCfg.requiresAllItems && !this.missionComplete) {
        const rem = this.requiredCount - this.collectedCount;
        hud.showToast(`Faltam ${rem} ${this.stageId === 1 ? "itens org\xE2nicos" : "fotografias"}!`, "warn", 1600);
        return;
      }
      const body = this.player.body;
      body.setVelocity(0, 0);
      if (this.stageId < 3) {
        this.screenState = "stageclear";
        this.score += 300;
        this.playPlayerAnim("prof_victory", true);
        gameAudio.playSfx("sfx_stage_clear");
        this.spawnSparkles(this.goalSprite.x, this.goalSprite.y - 60, 16766287, 22);
        this.syncHud();
        hud.showStageClear(this.stageCfg, this.collectedCount, this.requiredCount, this.score);
      } else {
        this.screenState = "victory";
        this.score += 500 + this.lives * 200;
        this.playPlayerAnim("prof_victory", true);
        gameAudio.stopBgm();
        gameAudio.playSfx("sfx_victory");
        this.spawnSparkles(this.player.x, this.player.y - 60, 16766287, 30);
        this.spawnSparkles(this.goalSprite.x, this.goalSprite.y - 80, 8319645, 26);
        this.syncHud();
        hud.showVictory(this.score, this.lives, this.maxLives);
      }
    }
    triggerGameOver() {
      this.screenState = "gameover";
      const body = this.player.body;
      body.setVelocity(0, 0);
      gameAudio.playSfx("sfx_gameover");
      hud.showGameOver(this.score);
    }
    spawnSparkles(x, y, tint, count) {
      for (let i = 0; i < count; i++) {
        const p = this.add.image(x, y, "fx_spark").setTint(tint).setDepth(18).setScale(0.65);
        const angle = Math.PI * 2 * i / count + Math.random() * 0.4;
        const dist = 36 + Math.random() * 58;
        this.tweens.add({
          targets: p,
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist - 14,
          scale: 0,
          alpha: 0,
          duration: 420 + Math.random() * 240,
          ease: "Cubic.easeOut",
          onComplete: () => p.destroy()
        });
      }
    }
    readGamepad() {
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
    update(_time, deltaMs) {
      const dt = Math.min(deltaMs / 1e3, 0.05);
      if (this.keys) {
        if (this.screenState === "title" && (import_phaser2.default.Input.Keyboard.JustDown(this.keys.enter) || import_phaser2.default.Input.Keyboard.JustDown(this.keys.space))) {
          this.startGameplayFromTitle();
          return;
        }
        if (this.screenState === "stageclear" && (import_phaser2.default.Input.Keyboard.JustDown(this.keys.enter) || import_phaser2.default.Input.Keyboard.JustDown(this.keys.space))) {
          this.advanceToNextStage();
          return;
        }
        if (this.screenState === "gameover" && (import_phaser2.default.Input.Keyboard.JustDown(this.keys.r) || import_phaser2.default.Input.Keyboard.JustDown(this.keys.enter))) {
          this.restartCurrentStage();
          return;
        }
      }
      if (this.screenState !== "playing") {
        if (this.screenState === "title") {
          this.bgTile.tilePositionX += dt * 14;
        }
        return;
      }
      if (this.keys && import_phaser2.default.Input.Keyboard.JustDown(this.keys.r)) {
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
    stepPlayer(dt, deltaMs) {
      const body = this.player.body;
      const gp = this.readGamepad();
      const moveLeft = Boolean(this.keys?.left.isDown || this.keys?.a.isDown || hud.touch.left || gp.left);
      const moveRight = Boolean(this.keys?.right.isDown || this.keys?.d.isDown || hud.touch.right || gp.right);
      const jumpDown = Boolean(
        this.keys?.space.isDown || this.keys?.w.isDown || this.keys?.up.isDown || hud.touch.jump || gp.jumpDown
      );
      const jumpJustPressed = Boolean(
        this.keys && import_phaser2.default.Input.Keyboard.JustDown(this.keys.space) || this.keys && import_phaser2.default.Input.Keyboard.JustDown(this.keys.w) || this.keys && import_phaser2.default.Input.Keyboard.JustDown(this.keys.up) || hud.touch.jumpJustPressed || gp.jumpJustPressed
      );
      hud.touch.jumpJustPressed = false;
      const onGround = body.blocked.down;
      if (onGround && !this.wasOnGround && body.velocity.y >= 0) {
        gameAudio.playSfx("sfx_land", 0.45);
        this.spawnSparkles(this.player.x, this.player.y - 4, 16777215, 4);
      }
      this.wasOnGround = onGround;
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
      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        body.setVelocityY(JUMP_VELOCITY);
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.energy = Math.max(0, this.energy - 8);
        gameAudio.playSfx("sfx_jump", 0.65);
        this.playPlayerAnim("prof_jump", true);
      }
      if (!jumpDown && body.velocity.y < -220) {
        body.setVelocityY(body.velocity.y * 0.56);
      }
      if (this.hurtAnimTimer > 0) {
        this.playPlayerAnim("prof_hurt");
      } else if (!onGround && this.airDebounce > 2) {
        if (body.velocity.y < 30) {
          this.playPlayerAnim("prof_jump");
        } else {
          this.playPlayerAnim("prof_fall");
        }
      } else if (this.collectAnimTimer > 0) {
        this.playPlayerAnim("prof_collect");
      } else if (Math.abs(body.velocity.x) > 25) {
        const speed = Math.abs(body.velocity.x);
        const animKey = speed > 290 ? "prof_run" : "prof_walk";
        this.playPlayerAnim(animKey);
        const meta = this.getAnimMeta(animKey);
        const stride = meta.strideHeights ?? (animKey === "prof_run" ? 1.8 : 0.9);
        const cycle = meta.cycleSeconds ?? (animKey === "prof_run" ? 0.65 : 0.85);
        const rate = import_phaser2.default.Math.Clamp(speed * cycle / (stride * PLAYER_DISPLAY_H), 0.7, 1.85);
        this.player.anims.timeScale = rate;
      } else {
        this.playPlayerAnim("prof_idle");
      }
    }
    stepMonsters(dt) {
      const px = this.player.x;
      const py = this.player.y;
      for (const m of this.monsters) {
        const body = m.sprite.body;
        const dx = px - m.sprite.x;
        const dy = py - m.sprite.y;
        const dist = Math.hypot(dx, dy);
        if (m.def.kind === "patrol") {
          const speed = m.def.speed ?? 110;
          const minX = m.def.minX ?? m.homeX - 150;
          const maxX = m.def.maxX ?? m.homeX + 150;
          if (m.sprite.x <= minX) m.dir = 1;
          else if (m.sprite.x >= maxX) m.dir = -1;
          body.setVelocityX(m.dir * speed);
          m.sprite.setFlipX(m.dir < 0);
        } else if (m.def.kind === "chaser") {
          const range = m.def.detectRange ?? 340;
          const speed = m.def.speed ?? 130;
          if (dist < range) {
            const angle = Math.atan2(dy - 24, dx);
            body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
            m.sprite.setFlipX(dx < 0);
          } else {
            const hdx = m.homeX - m.sprite.x;
            const hdy = m.homeY - m.sprite.y;
            const hdist = Math.hypot(hdx, hdy);
            if (hdist > 8) {
              body.setVelocity(hdx / hdist * 80, hdy / hdist * 80);
              m.sprite.setFlipX(hdx < 0);
            } else {
              body.setVelocity(0, Math.sin(this.time.now * 4e-3) * 28);
            }
          }
        } else if (m.def.kind === "turret") {
          m.attackCooldown = Math.max(0, m.attackCooldown - dt);
          m.attackingTimer = Math.max(0, m.attackingTimer - dt);
          const range = m.def.detectRange ?? 215;
          if (m.attackingTimer > 0) {
            body.setVelocityX(m.dir * 165);
          } else {
            body.setVelocityX(0);
            m.sprite.setFlipX(dx < 0);
            if (dist < range && m.attackCooldown <= 0) {
              m.dir = dx < 0 ? -1 : 1;
              m.attackingTimer = 0.36;
              m.attackCooldown = 1.65;
              gameAudio.playSfx("sfx_lunge", 0.55);
              if (this.hasAnim("turret_attack")) {
                m.sprite.play("turret_attack", true);
                this.syncAnimatedBodyOffset(m.sprite, "turret_attack", 62, 66);
                m.currentAnim = "turret_attack";
              }
            } else if (m.currentAnim !== "turret_idle" && m.attackingTimer <= 0) {
              if (this.hasAnim("turret_idle")) {
                m.sprite.play("turret_idle", true);
                this.syncAnimatedBodyOffset(m.sprite, "turret_idle", 58, 66);
              }
              m.currentAnim = "turret_idle";
            }
          }
        }
      }
    }
    syncHud() {
      hud.updateStats(
        this.lives,
        this.maxLives,
        this.energy,
        this.collectedCount,
        this.requiredCount,
        this.score,
        this.stageCfg.requiresAllItems
      );
      this.updateWindowGameState();
    }
    getSnapshot() {
      const body = this.player?.body;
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
          anim: this.currentPlayerAnim
        }
      };
    }
    updateWindowGameState() {
      if (window.game) {
        window.game.state = this.getSnapshot();
      }
    }
    registerWindowGameHandle() {
      window.game = {
        state: this.getSnapshot(),
        sim: (seconds) => {
          const steps = Math.max(1, Math.round(seconds * 60));
          for (let i = 0; i < steps; i++) {
            this.physics.world.step(1 / 60);
            this.update(this.time.now, 1e3 / 60);
          }
          this.updateWindowGameState();
        },
        pause: () => this.scene.pause(),
        resume: () => this.scene.resume(),
        startStage: (stage) => {
          this.scene.start("GameScene", { stageId: stage, mode: "playing", score: this.score });
        }
      };
    }
  };

  // src/main.ts
  function enableTileSpriteHardwareRepeat(game) {
    const nodes = game.renderer?.renderNodes;
    const submitter = nodes?.getNode?.("SubmitterTileSprite");
    const texturer = nodes?.getNode?.("TexturerTileSprite");
    if (!submitter || !texturer || texturer._hwRepeatPatched || !texturer.run) return;
    texturer._hwRepeatPatched = true;
    const origRun = texturer.run;
    texturer.run = function(ctx, go, el) {
      origRun.call(this, ctx, go, el);
      const f = this.frame;
      const glTex = f?.source?.glTexture;
      const hwRepeat = !go.isCropped && glTex?.wrapS === import_phaser3.default.Textures.WrapMode.REPEAT && glTex?.wrapT === import_phaser3.default.Textures.WrapMode.REPEAT && f?.u0 === 0 && f?.v0 === 1 && f?.u1 === 1 && f?.v1 === 0;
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
  function boot() {
    const config = {
      type: import_phaser3.default.AUTO,
      parent: "game-container",
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: "#1b2838",
      scale: {
        mode: import_phaser3.default.Scale.RESIZE,
        autoCenter: import_phaser3.default.Scale.NO_CENTER
      },
      render: {
        antialias: true,
        mipmapFilter: "LINEAR_MIPMAP_LINEAR"
      },
      physics: {
        default: "arcade",
        arcade: {
          gravity: { x: 0, y: 1480 },
          debug: false
        }
      },
      callbacks: {
        postBoot: enableTileSpriteHardwareRepeat
      },
      scene: [BootScene, GameScene]
    };
    const game = new import_phaser3.default.Game(config);
    game.canvas?.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
    });
  }
  void boot();
})();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vdG1wL3BmLWJ1aWxkLXBoYXNlci1zaGltLTdCMzVpTC9waGFzZXItZ2xvYmFsLXNoaW0uY2pzIiwgIi4uL3NyYy9tYWluLnRzIiwgIi4uL3NyYy9zY2VuZXMvQm9vdFNjZW5lLnRzIiwgIi4uLy4uL29wdC9waWxsb3dmb3J0L3dlYi1raXQvcGxhdGZvcm0udHMiLCAiLi4vLi4vb3B0L3BpbGxvd2ZvcnQvd2ViLWtpdC9hdWRpby50cyIsICIuLi9zcmMvYXVkaW8udHMiLCAiLi4vc3JjL3NjZW5lcy9HYW1lU2NlbmUudHMiLCAiLi4vc3JjL2xldmVscy50cyIsICIuLi9zcmMvaHVkLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJtb2R1bGUuZXhwb3J0cyA9IGdsb2JhbFRoaXMuUGhhc2VyO1xuIiwgImltcG9ydCBQaGFzZXIgZnJvbSAncGhhc2VyJztcbmltcG9ydCB7IEJvb3RTY2VuZSB9IGZyb20gJy4vc2NlbmVzL0Jvb3RTY2VuZSc7XG5pbXBvcnQgeyBHYW1lU2NlbmUgfSBmcm9tICcuL3NjZW5lcy9HYW1lU2NlbmUnO1xuXG5mdW5jdGlvbiBlbmFibGVUaWxlU3ByaXRlSGFyZHdhcmVSZXBlYXQoZ2FtZTogUGhhc2VyLkdhbWUpOiB2b2lkIHtcbiAgY29uc3Qgbm9kZXMgPSAoZ2FtZS5yZW5kZXJlciBhcyB1bmtub3duIGFzIHsgcmVuZGVyTm9kZXM/OiB7IGdldE5vZGU/OiAoazogc3RyaW5nKSA9PiB1bmtub3duIH0gfSk/LnJlbmRlck5vZGVzO1xuICBjb25zdCBzdWJtaXR0ZXIgPSBub2Rlcz8uZ2V0Tm9kZT8uKCdTdWJtaXR0ZXJUaWxlU3ByaXRlJykgYXMgeyBfcmVuZGVyT3B0aW9ucz86IHsgd3JhcEZyYW1lPzogYm9vbGVhbiB9IH0gfCB1bmRlZmluZWQ7XG4gIGNvbnN0IHRleHR1cmVyID0gbm9kZXM/LmdldE5vZGU/LignVGV4dHVyZXJUaWxlU3ByaXRlJykgYXMge1xuICAgIF9od1JlcGVhdFBhdGNoZWQ/OiBib29sZWFuO1xuICAgIHJ1bj86IChjdHg6IHVua25vd24sIGdvOiB7IGlzQ3JvcHBlZD86IGJvb2xlYW4gfSwgZWw6IHVua25vd24pID0+IHZvaWQ7XG4gICAgZnJhbWU/OiB7XG4gICAgICB1MDogbnVtYmVyO1xuICAgICAgdjA6IG51bWJlcjtcbiAgICAgIHUxOiBudW1iZXI7XG4gICAgICB2MTogbnVtYmVyO1xuICAgICAgc291cmNlPzogeyBnbFRleHR1cmU/OiB7IHdyYXBTOiBudW1iZXI7IHdyYXBUOiBudW1iZXIgfSB9O1xuICAgIH07XG4gICAgdXZNYXRyaXg/OiB7IHF1YWQ6IG51bWJlcltdIH07XG4gIH0gfCB1bmRlZmluZWQ7XG4gIGlmICghc3VibWl0dGVyIHx8ICF0ZXh0dXJlciB8fCB0ZXh0dXJlci5faHdSZXBlYXRQYXRjaGVkIHx8ICF0ZXh0dXJlci5ydW4pIHJldHVybjtcbiAgdGV4dHVyZXIuX2h3UmVwZWF0UGF0Y2hlZCA9IHRydWU7XG4gIGNvbnN0IG9yaWdSdW4gPSB0ZXh0dXJlci5ydW47XG4gIHRleHR1cmVyLnJ1biA9IGZ1bmN0aW9uIChjdHgsIGdvLCBlbCkge1xuICAgIG9yaWdSdW4uY2FsbCh0aGlzLCBjdHgsIGdvLCBlbCk7XG4gICAgY29uc3QgZiA9IHRoaXMuZnJhbWU7XG4gICAgY29uc3QgZ2xUZXggPSBmPy5zb3VyY2U/LmdsVGV4dHVyZTtcbiAgICBjb25zdCBod1JlcGVhdCA9XG4gICAgICAhZ28uaXNDcm9wcGVkICYmXG4gICAgICBnbFRleD8ud3JhcFMgPT09IFBoYXNlci5UZXh0dXJlcy5XcmFwTW9kZS5SRVBFQVQgJiZcbiAgICAgIGdsVGV4Py53cmFwVCA9PT0gUGhhc2VyLlRleHR1cmVzLldyYXBNb2RlLlJFUEVBVCAmJlxuICAgICAgZj8udTAgPT09IDAgJiZcbiAgICAgIGY/LnYwID09PSAxICYmXG4gICAgICBmPy51MSA9PT0gMSAmJlxuICAgICAgZj8udjEgPT09IDA7XG4gICAgaWYgKHN1Ym1pdHRlci5fcmVuZGVyT3B0aW9ucykge1xuICAgICAgc3VibWl0dGVyLl9yZW5kZXJPcHRpb25zLndyYXBGcmFtZSA9ICFod1JlcGVhdDtcbiAgICB9XG4gICAgaWYgKGh3UmVwZWF0ICYmIHRoaXMudXZNYXRyaXg/LnF1YWQpIHtcbiAgICAgIGNvbnN0IHEgPSB0aGlzLnV2TWF0cml4LnF1YWQ7XG4gICAgICBxWzFdID0gMSAtIHFbMV07XG4gICAgICBxWzNdID0gMSAtIHFbM107XG4gICAgICBxWzVdID0gMSAtIHFbNV07XG4gICAgICBxWzddID0gMSAtIHFbN107XG4gICAgfVxuICB9O1xufVxuXG5mdW5jdGlvbiBib290KCk6IHZvaWQge1xuICBjb25zdCBjb25maWc6IFBoYXNlci5UeXBlcy5Db3JlLkdhbWVDb25maWcgPSB7XG4gICAgdHlwZTogUGhhc2VyLkFVVE8sXG4gICAgcGFyZW50OiAnZ2FtZS1jb250YWluZXInLFxuICAgIHdpZHRoOiB3aW5kb3cuaW5uZXJXaWR0aCxcbiAgICBoZWlnaHQ6IHdpbmRvdy5pbm5lckhlaWdodCxcbiAgICBiYWNrZ3JvdW5kQ29sb3I6ICcjMWIyODM4JyxcbiAgICBzY2FsZToge1xuICAgICAgbW9kZTogUGhhc2VyLlNjYWxlLlJFU0laRSxcbiAgICAgIGF1dG9DZW50ZXI6IFBoYXNlci5TY2FsZS5OT19DRU5URVIsXG4gICAgfSxcbiAgICByZW5kZXI6IHtcbiAgICAgIGFudGlhbGlhczogdHJ1ZSxcbiAgICAgIG1pcG1hcEZpbHRlcjogJ0xJTkVBUl9NSVBNQVBfTElORUFSJyxcbiAgICB9LFxuICAgIHBoeXNpY3M6IHtcbiAgICAgIGRlZmF1bHQ6ICdhcmNhZGUnLFxuICAgICAgYXJjYWRlOiB7XG4gICAgICAgIGdyYXZpdHk6IHsgeDogMCwgeTogMTQ4MCB9LFxuICAgICAgICBkZWJ1ZzogZmFsc2UsXG4gICAgICB9LFxuICAgIH0sXG4gICAgY2FsbGJhY2tzOiB7XG4gICAgICBwb3N0Qm9vdDogZW5hYmxlVGlsZVNwcml0ZUhhcmR3YXJlUmVwZWF0LFxuICAgIH0sXG4gICAgc2NlbmU6IFtCb290U2NlbmUsIEdhbWVTY2VuZV0sXG4gIH07XG5cbiAgY29uc3QgZ2FtZSA9IG5ldyBQaGFzZXIuR2FtZShjb25maWcpO1xuXG4gIC8vIEd1YXJkIFdlYkdMIGNvbnRleHQgbG9zcyBjbGVhbmx5XG4gIGdhbWUuY2FudmFzPy5hZGRFdmVudExpc3RlbmVyKCd3ZWJnbGNvbnRleHRsb3N0JywgKGUpID0+IHtcbiAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gIH0pO1xufVxuXG52b2lkIGJvb3QoKTtcbiIsICJpbXBvcnQgUGhhc2VyIGZyb20gJ3BoYXNlcic7XG5pbXBvcnQgeyBnYW1lQXVkaW8gfSBmcm9tICcuLi9hdWRpbyc7XG5cbmV4cG9ydCBjb25zdCBBTklNX1BBQ0tTID0gW1xuICAncHJvZl9pZGxlJyxcbiAgJ3Byb2Zfd2FsaycsXG4gICdwcm9mX3J1bicsXG4gICdwcm9mX2p1bXAnLFxuICAncHJvZl9mYWxsJyxcbiAgJ3Byb2ZfY29sbGVjdCcsXG4gICdwcm9mX2h1cnQnLFxuICAncHJvZl92aWN0b3J5JyxcbiAgJ3BhdHJvbF93YWxrJyxcbiAgJ2NoYXNlcl9mbHknLFxuICAndHVycmV0X2lkbGUnLFxuICAndHVycmV0X2F0dGFjaycsXG5dIGFzIGNvbnN0O1xuXG5leHBvcnQgY2xhc3MgQm9vdFNjZW5lIGV4dGVuZHMgUGhhc2VyLlNjZW5lIHtcbiAgY29uc3RydWN0b3IoKSB7XG4gICAgc3VwZXIoJ0Jvb3RTY2VuZScpO1xuICB9XG5cbiAgcHJlbG9hZCgpOiB2b2lkIHtcbiAgICBjb25zdCB7IHdpZHRoLCBoZWlnaHQgfSA9IHRoaXMuc2NhbGU7XG4gICAgY29uc3QgY3ggPSB3aWR0aCAvIDI7XG4gICAgY29uc3QgY3kgPSBoZWlnaHQgLyAyO1xuXG4gICAgY29uc3QgYmcgPSB0aGlzLmFkZC5yZWN0YW5nbGUoY3gsIGN5LCB3aWR0aCwgaGVpZ2h0LCAweDFiMjgzOCk7XG4gICAgY29uc3QgYmFyQmcgPSB0aGlzLmFkZC5yZWN0YW5nbGUoY3gsIGN5ICsgMjgsIE1hdGgubWluKDM0MCwgd2lkdGggLSA2MCksIDIyLCAweDBmMTcyMik7XG4gICAgYmFyQmcuc2V0U3Ryb2tlU3R5bGUoMywgMHgyYjFkMTQpO1xuICAgIGNvbnN0IGJhckZpbGwgPSB0aGlzLmFkZC5yZWN0YW5nbGUoXG4gICAgICBjeCAtIGJhckJnLndpZHRoIC8gMiArIDQsXG4gICAgICBjeSArIDI4LFxuICAgICAgMCxcbiAgICAgIDE0LFxuICAgICAgMHg0Y2Q5NjQsXG4gICAgKS5zZXRPcmlnaW4oMCwgMC41KTtcblxuICAgIGNvbnN0IGxhYmVsID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KGN4LCBjeSAtIDEyLCAnQ2FycmVnYW5kbyBhIGVzY29sYS4uLicsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0xpbGl0YU9uZSwgc2Fucy1zZXJpZicsXG4gICAgICAgIGZvbnRTaXplOiAnMjZweCcsXG4gICAgICAgIGNvbG9yOiAnI2ZmZDU0ZicsXG4gICAgICAgIHN0cm9rZTogJyMyYjFkMTQnLFxuICAgICAgICBzdHJva2VUaGlja25lc3M6IDUsXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLjUpO1xuXG4gICAgdGhpcy5sb2FkLm9uKCdwcm9ncmVzcycsICh2YWx1ZTogbnVtYmVyKSA9PiB7XG4gICAgICBiYXJGaWxsLndpZHRoID0gTWF0aC5tYXgoOCwgKGJhckJnLndpZHRoIC0gOCkgKiB2YWx1ZSk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmxvYWQub24oJ2NvbXBsZXRlJywgKCkgPT4ge1xuICAgICAgYmcuZGVzdHJveSgpO1xuICAgICAgYmFyQmcuZGVzdHJveSgpO1xuICAgICAgYmFyRmlsbC5kZXN0cm95KCk7XG4gICAgICBsYWJlbC5kZXN0cm95KCk7XG4gICAgfSk7XG5cbiAgICAvLyBCYWNrZ3JvdW5kc1xuICAgIHRoaXMubG9hZC5pbWFnZSgnc3RhZ2UxX2JnJywgJ2Fzc2V0cy9iYWNrZ3JvdW5kcy9zdGFnZTFfYmcucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdzdGFnZTJfYmcnLCAnYXNzZXRzL2JhY2tncm91bmRzL3N0YWdlMl9iZy5wbmcnKTtcbiAgICB0aGlzLmxvYWQuaW1hZ2UoJ3N0YWdlM19iZycsICdhc3NldHMvYmFja2dyb3VuZHMvc3RhZ2UzX2JnLnBuZycpO1xuXG4gICAgLy8gQ29sbGVjdGlibGVzICYgUHJvcHNcbiAgICB0aGlzLmxvYWQuaW1hZ2UoJ2l0ZW1fbGVhdmVzJywgJ2Fzc2V0cy9zcHJpdGVzL2l0ZW1fbGVhdmVzLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgnaXRlbV9iYW5hbmEnLCAnYXNzZXRzL3Nwcml0ZXMvaXRlbV9iYW5hbmEucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdpdGVtX2ZydWl0JywgJ2Fzc2V0cy9zcHJpdGVzL2l0ZW1fZnJ1aXQucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdpdGVtX3R3aWdzJywgJ2Fzc2V0cy9zcHJpdGVzL2l0ZW1fdHdpZ3MucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdwaG90b19vbGQnLCAnYXNzZXRzL3Nwcml0ZXMvcGhvdG9fb2xkLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgncGhvdG9fZXZlbnQnLCAnYXNzZXRzL3Nwcml0ZXMvcGhvdG9fZXZlbnQucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdwaG90b19wb3J0cmFpdCcsICdhc3NldHMvc3ByaXRlcy9waG90b19wb3J0cmFpdC5wbmcnKTtcbiAgICB0aGlzLmxvYWQuaW1hZ2UoJ3Bob3RvX3NwZWNpYWwnLCAnYXNzZXRzL3Nwcml0ZXMvcGhvdG9fc3BlY2lhbC5wbmcnKTtcblxuICAgIHRoaXMubG9hZC5pbWFnZSgncHJvcF9jb21wb3N0ZXInLCAnYXNzZXRzL3Nwcml0ZXMvcHJvcF9jb21wb3N0ZXIucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdwcm9wX2Rvb3Jfc3RhaXJzJywgJ2Fzc2V0cy9zcHJpdGVzL3Byb3BfZG9vcl9zdGFpcnMucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdwcm9wX2Rvb3Jfc3RhZmYnLCAnYXNzZXRzL3Nwcml0ZXMvcHJvcF9kb29yX3N0YWZmLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgncHJvcF9jcmF0ZScsICdhc3NldHMvc3ByaXRlcy9wcm9wX2NyYXRlLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgncHJvcF9iZW5jaCcsICdhc3NldHMvc3ByaXRlcy9wcm9wX2JlbmNoLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgncHJvcF9sb2NrZXInLCAnYXNzZXRzL3Nwcml0ZXMvcHJvcF9sb2NrZXIucG5nJyk7XG5cbiAgICAvLyBMb2FkIGFsbCB2aWRlby1nZW5lcmF0ZWQgYW5pbWF0aW9uIHBhY2tzXG4gICAgZm9yIChjb25zdCBhbmltIG9mIEFOSU1fUEFDS1MpIHtcbiAgICAgIHRoaXMubG9hZC5wYWNrKGAke2FuaW19X3BhY2tgLCBgYXNzZXRzLyR7YW5pbX0vcGFjay5qc29uYCk7XG4gICAgfVxuICB9XG5cbiAgY3JlYXRlKCk6IHZvaWQge1xuICAgIC8vIFN0YXJ0IGxvYWRpbmcgYXVkaW8gYXN5bmNocm9ub3VzbHkgb25jZSBzcHJpdGVzIGFyZSByZWFkeVxuICAgIHZvaWQgZ2FtZUF1ZGlvLmluaXQoKTtcbiAgICAvLyBHZW5lcmF0ZSBzbWFsbCBjcmlzcCBwYXJ0aWNsZSB0ZXh0dXJlIG9uY2VcbiAgICBpZiAoIXRoaXMudGV4dHVyZXMuZXhpc3RzKCdmeF9zcGFyaycpKSB7XG4gICAgICBjb25zdCBnID0gdGhpcy5tYWtlLmdyYXBoaWNzKHsgeDogMCwgeTogMCB9KTtcbiAgICAgIGcuZmlsbFN0eWxlKDB4ZmZmZmZmLCAxKTtcbiAgICAgIGcuZmlsbENpcmNsZSg4LCA4LCA3KTtcbiAgICAgIGcuZ2VuZXJhdGVUZXh0dXJlKCdmeF9zcGFyaycsIDE2LCAxNik7XG4gICAgICBnLmRlc3Ryb3koKTtcbiAgICB9XG5cbiAgICB0aGlzLnNjZW5lLnN0YXJ0KCdHYW1lU2NlbmUnLCB7IHN0YWdlSWQ6IDEsIG1vZGU6ICd0aXRsZScsIHNjb3JlOiAwIH0pO1xuICB9XG59XG4iLCAiLyoqXG4gKiBAZmlsZW92ZXJ2aWV3IFBsYXRmb3JtIHN0b3JhZ2UsIGF1dG8tc2F2ZSwgYW5kIHRvdWNoLWdhbWVwYWQgaGVscGVycyBmb3JcbiAqIFBpbGxvd2ZvcnQgV2ViIGdhbWVzLlxuICpcbiAqIFdyYXBzIGB3aW5kb3cucGlsbG93Zm9ydD8uc3RvcmFnZWAgKHdpdGggYSBzYWZlIGBsb2NhbFN0b3JhZ2VgIGZhbGxiYWNrIGZvclxuICogbG9jYWwgcGxheXRlc3RzIGFuZCBzdGFuZGFsb25lIHByZXZpZXdzKSBhbmQgYHdpbmRvdy5waWxsb3dmb3J0Py5nYW1lcGFkYFxuICogc28gZ2FtZXMgZG8gbm90IG5lZWQgdG8gcmUtaW1wbGVtZW50IHBlcnNpc3RlbmNlIHBsdW1iaW5nIG9yIHJlYWQgU0RLIGAuZC50c2BcbiAqIGZpbGVzIG9uIGV2ZXJ5IGJ1aWxkLlxuICovXG5cbi8qKiBBIHRvdWNoLWdhbWVwYWQgYnV0dG9uIHNwZWMgbWF0Y2hpbmcgYHBpbGxvd2ZvcnQvZ2FtZXBhZC5kLnRzYC4gKi9cbmV4cG9ydCB0eXBlIEdhbWVwYWRCdXR0b24gPSB0cnVlIHwgc3RyaW5nIHwge2xhYmVsOiBzdHJpbmc7IGtleTogc3RyaW5nfTtcblxuLyoqIFRvdWNoLWdhbWVwYWQgY29udHJvbCBsYXlvdXQgbWF0Y2hpbmcgYHBpbGxvd2ZvcnQvZ2FtZXBhZC5kLnRzYC4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgR2FtZXBhZENvbnRyb2xzIHtcbiAgZHBhZD86IHRydWUgfCAnYXJyb3dzJyB8ICd3YXNkJztcbiAgYT86IEdhbWVwYWRCdXR0b247XG4gIGI/OiBHYW1lcGFkQnV0dG9uO1xuICB4PzogR2FtZXBhZEJ1dHRvbjtcbiAgeT86IEdhbWVwYWRCdXR0b247XG4gIGxvb2s/OiAoZHg6IG51bWJlciwgZHk6IG51bWJlcikgPT4gdm9pZDtcbiAgem9vbT86IHRydWU7XG59XG5cbi8qKiBPcHRpb25zIGZvciByZWdpc3RlckF1dG9TYXZlKCksIG1hdGNoaW5nIGBwaWxsb3dmb3J0L3N0b3JhZ2UuZC50c2AuICovXG5leHBvcnQgaW50ZXJmYWNlIEF1dG9TYXZlT3B0aW9ucyB7XG4gIC8qKiBQZXJpb2RpYyBzYXZlIGludGVydmFsIGluIG1zIChkZWZhdWx0IDEwMDAwLCBtaW4gMTAwMDsgMCBkaXNhYmxlcykuICovXG4gIGludGVydmFsTXM/OiBudW1iZXI7XG4gIC8qKiBXaGVuIHNldCwgcGVyc2lzdHMgdGhlIGNhbGxiYWNrJ3MgcmV0dXJuIHZhbHVlIHVuZGVyIHRoaXMgc2luZ2xlIGtleS4gKi9cbiAga2V5Pzogc3RyaW5nO1xufVxuXG4vKiogQ2FsbGJhY2sgcGFzc2VkIHRvIHJlZ2lzdGVyQXV0b1NhdmUoKS4gKi9cbmV4cG9ydCB0eXBlIEF1dG9TYXZlQ2FsbGJhY2sgPSAoXG4gIHJlYXNvbjogc3RyaW5nLFxuKSA9PlxuICB8IFJlY29yZDxzdHJpbmcsIHVua25vd24+XG4gIHwgdW5rbm93blxuICB8IHZvaWRcbiAgfCBQcm9taXNlPFJlY29yZDxzdHJpbmcsIHVua25vd24+IHwgdW5rbm93biB8IHZvaWQ+O1xuXG5pbnRlcmZhY2UgUGlsbG93Zm9ydFN0b3JhZ2Uge1xuICBnZXQ8VCA9IHVua25vd24+KGtleTogc3RyaW5nLCBkZWZhdWx0VmFsdWU/OiBUKTogUHJvbWlzZTxUIHwgbnVsbD47XG4gIHNldDxUPihrZXk6IHN0cmluZywgdmFsdWU6IFQpOiBQcm9taXNlPFQ+O1xuICBkZWxldGUoa2V5OiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+O1xuICBvbkF1dG9TYXZlKGNhbGxiYWNrOiBBdXRvU2F2ZUNhbGxiYWNrLCBvcHRpb25zPzogQXV0b1NhdmVPcHRpb25zKTogKCkgPT4gdm9pZDtcbn1cblxuaW50ZXJmYWNlIFBpbGxvd2ZvcnRHbG9iYWwge1xuICBzdG9yYWdlPzogUGlsbG93Zm9ydFN0b3JhZ2U7XG4gIGdhbWVwYWQ/OiB7XG4gICAgc2V0Q29udHJvbHMoY29udHJvbHM6IEdhbWVwYWRDb250cm9scyB8IG51bGwpOiB2b2lkO1xuICB9O1xufVxuXG4vKipcbiAqIE1heCB0aW1lIChtcykgdG8gd2FpdCBmb3IgdGhlIHBhcmVudC1mcmFtZSBzdG9yYWdlIGJyaWRnZSBiZWZvcmUgZmFsbGluZyBiYWNrXG4gKiB0byBgbG9jYWxTdG9yYWdlYC4gUHJldmVudHMgMTVzIGZyZWV6ZXMgd2hlbiBhIGdhbWUgaXMgZW1iZWRkZWQgaW4gYW4gaWZyYW1lXG4gKiB3aXRob3V0IFBpbGxvd2ZvcnQncyBzdG9yYWdlIGhvc3QgKGUuZy4gWmlwbGluZSBTeFMgb3IgQ3Jvd2RQaXgpLlxuICovXG5jb25zdCBIT1NUX1NUT1JBR0VfVElNRU9VVF9NUyA9IDIwMDA7XG5cbi8qKiBTdG9yYWdlIGluc3RhbmNlcyB0aGF0IHRpbWVkIG91dCB3aXRoIG5vIGhvc3QgcmVzcG9uZGVyIChjaXJjdWl0IGJyZWFrZXIpLiAqL1xuY29uc3QgdGltZWRPdXRTdG9yYWdlcyA9IG5ldyBXZWFrU2V0PFBpbGxvd2ZvcnRTdG9yYWdlPigpO1xuXG5mdW5jdGlvbiBnZXRQaWxsb3dmb3J0KCk6IFBpbGxvd2ZvcnRHbG9iYWwgfCB1bmRlZmluZWQge1xuICByZXR1cm4gKGdsb2JhbFRoaXMgYXMge3BpbGxvd2ZvcnQ/OiBQaWxsb3dmb3J0R2xvYmFsfSkucGlsbG93Zm9ydDtcbn1cblxuZnVuY3Rpb24gY2FsbEhvc3RTdG9yYWdlPFQ+KFxuICBzdG9yYWdlOiBQaWxsb3dmb3J0U3RvcmFnZSxcbiAgZm46ICgpID0+IFByb21pc2U8VD4sXG4pOiBQcm9taXNlPFQ+IHtcbiAgaWYgKHRpbWVkT3V0U3RvcmFnZXMuaGFzKHN0b3JhZ2UpKSB7XG4gICAgcmV0dXJuIFByb21pc2UucmVqZWN0KG5ldyBFcnJvcignSG9zdCBzdG9yYWdlIHRpbWVkIG91dCcpKTtcbiAgfVxuICByZXR1cm4gbmV3IFByb21pc2U8VD4oKHJlc29sdmUsIHJlamVjdCkgPT4ge1xuICAgIGxldCBzZXR0bGVkID0gZmFsc2U7XG4gICAgY29uc3QgdGltZXIgPSBzZXRUaW1lb3V0KCgpID0+IHtcbiAgICAgIGlmIChzZXR0bGVkKSByZXR1cm47XG4gICAgICBzZXR0bGVkID0gdHJ1ZTtcbiAgICAgIHRpbWVkT3V0U3RvcmFnZXMuYWRkKHN0b3JhZ2UpO1xuICAgICAgY29uc29sZS53YXJuKFxuICAgICAgICAnW3dlYi1raXRdIGhvc3Qgc3RvcmFnZSB0aW1lZCBvdXQ7IGZhbGxpbmcgYmFjayB0byBsb2NhbFN0b3JhZ2UgZm9yIHRoaXMgc2Vzc2lvbi4nLFxuICAgICAgKTtcbiAgICAgIHJlamVjdChuZXcgRXJyb3IoJ0hvc3Qgc3RvcmFnZSB0aW1lZCBvdXQnKSk7XG4gICAgfSwgSE9TVF9TVE9SQUdFX1RJTUVPVVRfTVMpO1xuXG4gICAgUHJvbWlzZS5yZXNvbHZlKClcbiAgICAgIC50aGVuKGZuKVxuICAgICAgLnRoZW4oXG4gICAgICAgICh2YWx1ZSkgPT4ge1xuICAgICAgICAgIGNsZWFyVGltZW91dCh0aW1lcik7XG4gICAgICAgICAgaWYgKCFzZXR0bGVkKSB7XG4gICAgICAgICAgICBzZXR0bGVkID0gdHJ1ZTtcbiAgICAgICAgICAgIHJlc29sdmUodmFsdWUpO1xuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICAgKGVycikgPT4ge1xuICAgICAgICAgIGNsZWFyVGltZW91dCh0aW1lcik7XG4gICAgICAgICAgaWYgKCFzZXR0bGVkKSB7XG4gICAgICAgICAgICBzZXR0bGVkID0gdHJ1ZTtcbiAgICAgICAgICAgIHJlamVjdChlcnIpO1xuICAgICAgICAgIH1cbiAgICAgICAgfSxcbiAgICAgICk7XG4gIH0pO1xufVxuXG5mdW5jdGlvbiByZWFkTG9jYWxTdG9yYWdlPFQ+KGtleTogc3RyaW5nLCBkZWZhdWx0VmFsdWU6IFQpOiBUIHtcbiAgdHJ5IHtcbiAgICBjb25zdCByYXcgPSBnbG9iYWxUaGlzLmxvY2FsU3RvcmFnZT8uZ2V0SXRlbShrZXkpO1xuICAgIGlmIChyYXcgPT09IG51bGwgfHwgcmF3ID09PSB1bmRlZmluZWQpIHJldHVybiBkZWZhdWx0VmFsdWU7XG4gICAgcmV0dXJuIEpTT04ucGFyc2UocmF3KSBhcyBUO1xuICB9IGNhdGNoIHtcbiAgICByZXR1cm4gZGVmYXVsdFZhbHVlO1xuICB9XG59XG5cbmZ1bmN0aW9uIHdyaXRlTG9jYWxTdG9yYWdlKGtleTogc3RyaW5nLCB2YWx1ZTogdW5rbm93bik6IHZvaWQge1xuICB0cnkge1xuICAgIGlmICh2YWx1ZSA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICBnbG9iYWxUaGlzLmxvY2FsU3RvcmFnZT8ucmVtb3ZlSXRlbShrZXkpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBzZXJpYWxpemVkID0gSlNPTi5zdHJpbmdpZnkodmFsdWUpO1xuICAgIGlmIChzZXJpYWxpemVkICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIGdsb2JhbFRoaXMubG9jYWxTdG9yYWdlPy5zZXRJdGVtKGtleSwgc2VyaWFsaXplZCk7XG4gICAgfVxuICB9IGNhdGNoIHtcbiAgICAvLyBPcGFxdWUgYmxvYjogaWZyYW1lcyBhbmQgcXVvdGEgZXJyb3JzIHRocm93OyBpZ25vcmUgc2FmZWx5LlxuICB9XG59XG5cbi8qKlxuICogUmVhZHMgcGVyc2lzdGVkIEpTT04gZm9yIGBrZXlgLCBmYWxsaW5nIGJhY2sgdG8gYGxvY2FsU3RvcmFnZWAgYW5kIHRoZW5cbiAqIGBkZWZhdWx0VmFsdWVgIHdoZW4gbWlzc2luZyBvciB1bnJlYWRhYmxlLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gbG9hZFN0YXRlPFQ+KGtleTogc3RyaW5nLCBkZWZhdWx0VmFsdWU6IFQpOiBQcm9taXNlPFQ+IHtcbiAgY29uc3Qgc3RvcmFnZSA9IGdldFBpbGxvd2ZvcnQoKT8uc3RvcmFnZTtcbiAgaWYgKHN0b3JhZ2U/LmdldCkge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCB2YWx1ZSA9IGF3YWl0IGNhbGxIb3N0U3RvcmFnZShzdG9yYWdlLCAoKSA9PlxuICAgICAgICBzdG9yYWdlLmdldDxUPihrZXksIGRlZmF1bHRWYWx1ZSksXG4gICAgICApO1xuICAgICAgcmV0dXJuIHZhbHVlID09PSBudWxsIHx8IHZhbHVlID09PSB1bmRlZmluZWQgPyBkZWZhdWx0VmFsdWUgOiB2YWx1ZTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIEZhbGwgdGhyb3VnaCB0byBsb2NhbFN0b3JhZ2UgZmFsbGJhY2suXG4gICAgfVxuICB9XG4gIHJldHVybiByZWFkTG9jYWxTdG9yYWdlKGtleSwgZGVmYXVsdFZhbHVlKTtcbn1cblxuLyoqXG4gKiBQZXJzaXN0cyBKU09OLXNlcmlhbGl6YWJsZSBgdmFsdWVgIHVuZGVyIGBrZXlgIHZpYSBwbGF0Zm9ybSBzdG9yYWdlLCBmYWxsaW5nXG4gKiBiYWNrIHRvIGBsb2NhbFN0b3JhZ2VgLiBOZXZlciB0aHJvd3Mgb24gc3RvcmFnZSB1bmF2YWlsYWJpbGl0eS5cbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHNhdmVTdGF0ZTxUPihrZXk6IHN0cmluZywgdmFsdWU6IFQpOiBQcm9taXNlPFQ+IHtcbiAgY29uc3Qgc3RvcmFnZSA9IGdldFBpbGxvd2ZvcnQoKT8uc3RvcmFnZTtcbiAgaWYgKHN0b3JhZ2U/LnNldCkge1xuICAgIHRyeSB7XG4gICAgICByZXR1cm4gYXdhaXQgY2FsbEhvc3RTdG9yYWdlKHN0b3JhZ2UsICgpID0+IHN0b3JhZ2Uuc2V0KGtleSwgdmFsdWUpKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIEZhbGwgdGhyb3VnaCB0byBsb2NhbFN0b3JhZ2UgZmFsbGJhY2suXG4gICAgfVxuICB9XG4gIHdyaXRlTG9jYWxTdG9yYWdlKGtleSwgdmFsdWUpO1xuICByZXR1cm4gdmFsdWU7XG59XG5cbi8qKiBEZWxldGVzIGBrZXlgIGZyb20gcGxhdGZvcm0gc3RvcmFnZSAob3IgYGxvY2FsU3RvcmFnZWAgZmFsbGJhY2spLiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGRlbGV0ZVN0YXRlKGtleTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnN0IHN0b3JhZ2UgPSBnZXRQaWxsb3dmb3J0KCk/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlPy5kZWxldGUpIHtcbiAgICB0cnkge1xuICAgICAgYXdhaXQgY2FsbEhvc3RTdG9yYWdlKHN0b3JhZ2UsICgpID0+IHN0b3JhZ2UuZGVsZXRlKGtleSkpO1xuICAgICAgcmV0dXJuO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gRmFsbCB0aHJvdWdoIHRvIGxvY2FsU3RvcmFnZSBmYWxsYmFjay5cbiAgICB9XG4gIH1cbiAgdHJ5IHtcbiAgICBnbG9iYWxUaGlzLmxvY2FsU3RvcmFnZT8ucmVtb3ZlSXRlbShrZXkpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBJZ25vcmUgaW4gb3BhcXVlIGlmcmFtZXMuXG4gIH1cbn1cblxuZnVuY3Rpb24gbWlycm9yQXV0b1NhdmVUb0xvY2FsU3RvcmFnZShcbiAgZGF0YTogdW5rbm93bixcbiAgb3B0aW9uczogQXV0b1NhdmVPcHRpb25zLFxuKTogdm9pZCB7XG4gIGlmIChkYXRhID09PSB1bmRlZmluZWQgfHwgZGF0YSA9PT0gbnVsbCkgcmV0dXJuO1xuICBpZiAob3B0aW9ucy5rZXkpIHtcbiAgICB3cml0ZUxvY2FsU3RvcmFnZShvcHRpb25zLmtleSwgZGF0YSk7XG4gIH0gZWxzZSBpZiAodHlwZW9mIGRhdGEgPT09ICdvYmplY3QnICYmICFBcnJheS5pc0FycmF5KGRhdGEpKSB7XG4gICAgZm9yIChjb25zdCBbaywgdl0gb2YgT2JqZWN0LmVudHJpZXMoZGF0YSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPikpIHtcbiAgICAgIGlmICh2ICE9PSB1bmRlZmluZWQpIHdyaXRlTG9jYWxTdG9yYWdlKGssIHYpO1xuICAgIH1cbiAgfVxufVxuXG5hc3luYyBmdW5jdGlvbiBwZXJzaXN0QXV0b1NhdmVSZXN1bHQoXG4gIGRhdGE6IHVua25vd24sXG4gIG9wdGlvbnM6IEF1dG9TYXZlT3B0aW9ucyxcbik6IFByb21pc2U8dm9pZD4ge1xuICBpZiAoZGF0YSA9PT0gdW5kZWZpbmVkIHx8IGRhdGEgPT09IG51bGwpIHJldHVybjtcbiAgaWYgKG9wdGlvbnMua2V5KSB7XG4gICAgYXdhaXQgc2F2ZVN0YXRlKG9wdGlvbnMua2V5LCBkYXRhKTtcbiAgfSBlbHNlIGlmICh0eXBlb2YgZGF0YSA9PT0gJ29iamVjdCcgJiYgIUFycmF5LmlzQXJyYXkoZGF0YSkpIHtcbiAgICBhd2FpdCBQcm9taXNlLmFsbChcbiAgICAgIE9iamVjdC5lbnRyaWVzKGRhdGEgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4pXG4gICAgICAgIC5maWx0ZXIoKFssIHZdKSA9PiB2ICE9PSB1bmRlZmluZWQpXG4gICAgICAgIC5tYXAoKFtrLCB2XSkgPT4gc2F2ZVN0YXRlKGssIHYpKSxcbiAgICApO1xuICB9XG59XG5cbi8qKlxuICogUmVnaXN0ZXJzIGFuIGF1dG8tc2F2ZSBjYWxsYmFjayB1c2luZyBgcGlsbG93Zm9ydC5zdG9yYWdlLm9uQXV0b1NhdmVgIHdoZW5cbiAqIGF2YWlsYWJsZSwgb3IgZmFsbHMgYmFjayB0byBgdmlzaWJpbGl0eWNoYW5nZWAsIGBwYWdlaGlkZWAsIGFuZCBhIHBlcmlvZGljXG4gKiB0aW1lciB3cml0aW5nIHRocm91Z2ggYHNhdmVTdGF0ZWAuIFJldHVybnMgYHVuc3Vic2NyaWJlKClgLlxuICovXG5leHBvcnQgZnVuY3Rpb24gcmVnaXN0ZXJBdXRvU2F2ZShcbiAgY2FsbGJhY2s6IEF1dG9TYXZlQ2FsbGJhY2ssXG4gIG9wdGlvbnM6IEF1dG9TYXZlT3B0aW9ucyA9IHt9LFxuKTogKCkgPT4gdm9pZCB7XG4gIGNvbnN0IHN0b3JhZ2UgPSBnZXRQaWxsb3dmb3J0KCk/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlPy5vbkF1dG9TYXZlICYmICF0aW1lZE91dFN0b3JhZ2VzLmhhcyhzdG9yYWdlKSkge1xuICAgIHJldHVybiBzdG9yYWdlLm9uQXV0b1NhdmUoYXN5bmMgKHJlYXNvbikgPT4ge1xuICAgICAgY29uc3QgZGF0YSA9IGF3YWl0IGNhbGxiYWNrKHJlYXNvbik7XG4gICAgICBpZiAodGltZWRPdXRTdG9yYWdlcy5oYXMoc3RvcmFnZSkpIHtcbiAgICAgICAgYXdhaXQgcGVyc2lzdEF1dG9TYXZlUmVzdWx0KGRhdGEsIG9wdGlvbnMpO1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgICAgLy8gTWlycm9yIHRvIGxvY2FsU3RvcmFnZSAoY2F1Z2h0IG5vLW9wIGluIHJlYWwgUGlsbG93Zm9ydCBnYW1lIGlmcmFtZXMpXG4gICAgICAvLyBzbyBob3N0bGVzcyBpZnJhbWVzIHN0aWxsIHBlcnNpc3QgaWYgbm8gZWFybGllciByZWFkIHRpbWVkIG91dCwgd2hpbGVcbiAgICAgIC8vIHJldHVybmluZyBgZGF0YWAgcHJlc2VydmVzIHN0b3JhZ2UuanMncyBzZXRCYXRjaCArIGZsdXNoSW1tZWRpYXRlLlxuICAgICAgbWlycm9yQXV0b1NhdmVUb0xvY2FsU3RvcmFnZShkYXRhLCBvcHRpb25zKTtcbiAgICAgIHJldHVybiBkYXRhO1xuICAgIH0sIG9wdGlvbnMpO1xuICB9XG5cbiAgbGV0IGRpc3Bvc2VkID0gZmFsc2U7XG4gIGNvbnN0IHJ1biA9IGFzeW5jIChyZWFzb246IHN0cmluZykgPT4ge1xuICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuO1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBkYXRhID0gYXdhaXQgY2FsbGJhY2socmVhc29uKTtcbiAgICAgIGF3YWl0IHBlcnNpc3RBdXRvU2F2ZVJlc3VsdChkYXRhLCBvcHRpb25zKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgY29uc29sZS5lcnJvcignW3dlYi1raXRdIGF1dG8tc2F2ZTonLCBlcnJvcik7XG4gICAgfVxuICB9O1xuXG4gIGNvbnN0IGFib3J0ID0gbmV3IEFib3J0Q29udHJvbGxlcigpO1xuICBjb25zdCBsaXN0ZW5lck9wdHMgPSB7c2lnbmFsOiBhYm9ydC5zaWduYWx9O1xuICBjb25zdCBkb2MgPSAoZ2xvYmFsVGhpcyBhcyB7ZG9jdW1lbnQ/OiBEb2N1bWVudH0pLmRvY3VtZW50O1xuICBjb25zdCB3aW4gPSAoZ2xvYmFsVGhpcyBhcyB7d2luZG93PzogV2luZG93fSkud2luZG93O1xuICBkb2M/LmFkZEV2ZW50TGlzdGVuZXIoXG4gICAgJ3Zpc2liaWxpdHljaGFuZ2UnLFxuICAgICgpID0+IHtcbiAgICAgIGlmIChkb2M/LnZpc2liaWxpdHlTdGF0ZSA9PT0gJ2hpZGRlbicpIHZvaWQgcnVuKCd2aXNpYmlsaXR5Y2hhbmdlJyk7XG4gICAgfSxcbiAgICBsaXN0ZW5lck9wdHMsXG4gICk7XG4gIHdpbj8uYWRkRXZlbnRMaXN0ZW5lcigncGFnZWhpZGUnLCAoKSA9PiB2b2lkIHJ1bigncGFnZWhpZGUnKSwgbGlzdGVuZXJPcHRzKTtcblxuICBjb25zdCByYXdJbnRlcnZhbCA9IG9wdGlvbnMuaW50ZXJ2YWxNcyA/PyAxMDAwMDtcbiAgbGV0IHRpbWVyOiBSZXR1cm5UeXBlPHR5cGVvZiBzZXRJbnRlcnZhbD4gfCBudWxsID0gbnVsbDtcbiAgaWYgKE51bWJlci5pc0Zpbml0ZShyYXdJbnRlcnZhbCkgJiYgcmF3SW50ZXJ2YWwgPiAwKSB7XG4gICAgY29uc3QgY2xhbXBlZE1zID0gTWF0aC5tYXgoMTAwMCwgcmF3SW50ZXJ2YWwpO1xuICAgIHRpbWVyID0gc2V0SW50ZXJ2YWwoKCkgPT4gdm9pZCBydW4oJ2ludGVydmFsJyksIGNsYW1wZWRNcyk7XG4gIH1cblxuICByZXR1cm4gKCkgPT4ge1xuICAgIGRpc3Bvc2VkID0gdHJ1ZTtcbiAgICBhYm9ydC5hYm9ydCgpO1xuICAgIGlmICh0aW1lciAhPT0gbnVsbCkgY2xlYXJJbnRlcnZhbCh0aW1lcik7XG4gIH07XG59XG5cbi8qKlxuICogU2hvd3Mgb3IgdXBkYXRlcyB0b3VjaCBjb250cm9scyBvbiBwaG9uZXMsIG9yIGhpZGVzIHRoZW0gd2hlbiBgbnVsbGAuXG4gKiBTYWZlIG5vLW9wIHdoZW4gdGhlIHRvdWNoLWdhbWVwYWQgc2NyaXB0IGlzIG5vdCBsb2FkZWQuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBzZXRUb3VjaENvbnRyb2xzKGNvbnRyb2xzOiBHYW1lcGFkQ29udHJvbHMgfCBudWxsKTogdm9pZCB7XG4gIHRyeSB7XG4gICAgKFxuICAgICAgZ2xvYmFsVGhpcyBhcyB7cGlsbG93Zm9ydD86IFBpbGxvd2ZvcnRHbG9iYWx9XG4gICAgKS5waWxsb3dmb3J0Py5nYW1lcGFkPy5zZXRDb250cm9scyhjb250cm9scyk7XG4gIH0gY2F0Y2gge1xuICAgIC8vIElnbm9yZSBpZiB0b3VjaC1nYW1lcGFkIGhvc3Qgc2NyaXB0IGlzIHVuYXZhaWxhYmxlLlxuICB9XG59XG4iLCAiLyoqXG4gKiBAZmlsZW92ZXJ2aWV3IEVuZ2luZS1hZ25vc3RpYyBXZWIgQXVkaW8gcGx1bWJpbmcgZm9yIFBpbGxvd2ZvcnQgV2ViIGdhbWVzLlxuICpcbiAqIEhhbmRsZXMgZmlyc3QtZ2VzdHVyZSBBdWRpb0NvbnRleHQgdW5sb2NrLCBpZnJhbWUtc2FmZSBgZmV0Y2goc3RyaW5nKWAgYXVkaW9cbiAqIGxvYWRpbmcsIGxvb3BpbmcgQkdNIHdpdGggY3Jvc3NmYWRlL3N0b3AsIHJhdGUtbGltaXRlZCBvbmUtc2hvdCBTRlgsIHZvbHVtZVxuICogYnVzZXMsIGFuZCBvcHRpb25hbCBtdXRlIHBlcnNpc3RlbmNlLiBDb250YWlucyBubyBwcmVzZXQgc291bmRzOyBleHBvc2VzXG4gKiBgY29udGV4dGAgYW5kIGBzZnhHYWluYC9gYmdtR2FpbmAgc28gZ2FtZXMgd2l0aCBjdXN0b20gV2ViIEF1ZGlvIHN5bnRocyBjYW5cbiAqIGNvbm5lY3QgaW50byB0aGUgc2FtZSB1bmxvY2tlZCwgbXV0ZS1hd2FyZSBidXMuXG4gKi9cblxuaW1wb3J0IHtsb2FkU3RhdGUsIHNhdmVTdGF0ZX0gZnJvbSAnQHBpbGxvd2ZvcnQvd2ViLWtpdC9wbGF0Zm9ybSc7XG5cbi8qKiBPcHRpb25zIGZvciBjcmVhdGVBdWRpbygpLiAqL1xuZXhwb3J0IGludGVyZmFjZSBBdWRpb09wdGlvbnMge1xuICAvKiogSW5pdGlhbCBCR00gYnVzIGdhaW4gaW4gWzAsIDFdLiBEZWZhdWx0IDAuNS4gKi9cbiAgYmdtVm9sdW1lPzogbnVtYmVyO1xuICAvKiogSW5pdGlhbCBTRlggYnVzIGdhaW4gaW4gWzAsIDFdLiBEZWZhdWx0IDAuOC4gKi9cbiAgc2Z4Vm9sdW1lPzogbnVtYmVyO1xuICAvKiogSW5pdGlhbCBtdXRlIHN0YXRlIChvdmVycmlkZGVuIGlmIGBtdXRlU3RvcmFnZUtleWAgaGFzIGEgc2F2ZWQgdmFsdWUpLiAqL1xuICBtdXRlZD86IGJvb2xlYW47XG4gIC8qKiBXaGVuIHNldCwgbG9hZHMgYW5kIHBlcnNpc3RzIHRoZSBtdXRlIGJvb2xlYW4gdW5kZXIgdGhpcyBzdG9yYWdlIGtleS4gKi9cbiAgbXV0ZVN0b3JhZ2VLZXk/OiBzdHJpbmc7XG4gIC8qKiBEZWZhdWx0IG1pbmltdW0gbXMgYmV0d2VlbiBpZGVudGljYWwgU0ZYIHBsYXlzLiBEZWZhdWx0IDQwLiAqL1xuICBkZWZhdWx0U2Z4TWluR2FwTXM/OiBudW1iZXI7XG4gIC8qKiBUZXN0IGhvb2sgZm9yIHN1cHBseWluZyBhIGZha2UgQXVkaW9Db250ZXh0LiAqL1xuICBjcmVhdGVDb250ZXh0PzogKCkgPT4gQXVkaW9Db250ZXh0O1xuICAvKiogVGVzdCBob29rIGZvciB0aGUgbW9ub3RvbmljIGNsb2NrIChtcykuIERlZmF1bHRzIHRvIGBwZXJmb3JtYW5jZS5ub3dgLiAqL1xuICBub3c/OiAoKSA9PiBudW1iZXI7XG59XG5cbi8qKiBPcHRpb25zIGZvciBwbGF5QmdtKCkuICovXG5leHBvcnQgaW50ZXJmYWNlIEJnbVBsYXlPcHRpb25zIHtcbiAgbG9vcD86IGJvb2xlYW47XG4gIC8qKiBQZXItdHJhY2sgZ2FpbiBtdWx0aXBsaWVyIGluIFswLCAxXS4gRGVmYXVsdCAxLiAqL1xuICB2b2x1bWU/OiBudW1iZXI7XG4gIC8qKiBPcHRpb25hbCBmYWRlLWluL291dCBkdXJhdGlvbiBpbiBtcy4gRGVmYXVsdCAwLiAqL1xuICBmYWRlTXM/OiBudW1iZXI7XG59XG5cbi8qKiBPcHRpb25zIGZvciBwbGF5U2Z4KCkuICovXG5leHBvcnQgaW50ZXJmYWNlIFNmeFBsYXlPcHRpb25zIHtcbiAgLyoqIFBlci1wbGF5IGdhaW4gbXVsdGlwbGllciBpbiBbMCwgMV0uIERlZmF1bHQgMS4gKi9cbiAgdm9sdW1lPzogbnVtYmVyO1xuICAvKiogQmFzZSBwbGF5YmFjayByYXRlLiBEZWZhdWx0IDEuICovXG4gIHJhdGU/OiBudW1iZXI7XG4gIC8qKiBSYW5kb20gXHUwMEIxIHBsYXliYWNrIHJhdGUgc3ByZWFkIChlLmcuIDAuMDggXHUyMTkyIFtyYXRlLTAuMDgsIHJhdGUrMC4wOF0pLiAqL1xuICBqaXR0ZXI/OiBudW1iZXI7XG4gIC8qKiBNaW5pbXVtIG1zIGJldHdlZW4gcGxheXMgb2YgdGhlIHNhbWUga2V5LiBEZWZhdWx0cyB0byBgZGVmYXVsdFNmeE1pbkdhcE1zYC4gKi9cbiAgbWluR2FwTXM/OiBudW1iZXI7XG59XG5cbi8qKiBIYW5kbGUgcmV0dXJuZWQgYnkgY3JlYXRlQXVkaW8oKS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgQXVkaW9NYW5hZ2VyIHtcbiAgLyoqIFVubG9ja2VkIEF1ZGlvQ29udGV4dCAobnVsbCBiZWZvcmUgZmlyc3QgdW5sb2NrIG9yIHdoZW4gdW5zdXBwb3J0ZWQpLiAqL1xuICByZWFkb25seSBjb250ZXh0OiBBdWRpb0NvbnRleHQgfCBudWxsO1xuICAvKiogQkdNIGdhaW4gYnVzIGZvciBjdXN0b20gcm91dGluZy4gKi9cbiAgcmVhZG9ubHkgYmdtR2FpbjogR2Fpbk5vZGUgfCBudWxsO1xuICAvKiogU0ZYIGdhaW4gYnVzIGZvciBjdXN0b20gV2ViIEF1ZGlvIHN5bnRocy4gKi9cbiAgcmVhZG9ubHkgc2Z4R2FpbjogR2Fpbk5vZGUgfCBudWxsO1xuICAvKiogTGF6aWx5IGNyZWF0ZXMgYW5kIHJlc3VtZXMgdGhlIEF1ZGlvQ29udGV4dDsgc2FmZSB0byBjYWxsIHJlcGVhdGVkbHkuICovXG4gIHVubG9jaygpOiBQcm9taXNlPHZvaWQ+O1xuICAvKiogUHJlbG9hZHMgbmFtZWQgYXVkaW8gVVJMcyBpbiBwYXJhbGxlbDsgbmV2ZXIgcmVqZWN0cyBvbiBtaXNzaW5nIGZpbGVzLiAqL1xuICBsb2FkKFxuICAgIHRyYWNrczogUmVjb3JkPHN0cmluZywgc3RyaW5nIHwgVVJMPixcbiAgKTogUHJvbWlzZTx7bG9hZGVkOiBzdHJpbmdbXTsgZmFpbGVkOiBzdHJpbmdbXX0+O1xuICAvKiogUGxheXMgYSBwcmVsb2FkZWQga2V5IG9yIFVSTCBhcyBsb29waW5nIEJHTS4gKi9cbiAgcGxheUJnbShrZXlPclVybDogc3RyaW5nLCBvcHRpb25zPzogQmdtUGxheU9wdGlvbnMpOiB2b2lkO1xuICAvKiogU3RvcHMgYWN0aXZlIEJHTSAod2l0aCBvcHRpb25hbCBmYWRlLW91dCBpbiBtcykuICovXG4gIHN0b3BCZ20oZmFkZU1zPzogbnVtYmVyKTogdm9pZDtcbiAgLyoqIFBsYXlzIGEgcHJlbG9hZGVkIGtleSBvciBVUkwgYXMgYSBvbmUtc2hvdCBTRlguICovXG4gIHBsYXlTZngoa2V5T3JVcmw6IHN0cmluZywgb3B0aW9ucz86IFNmeFBsYXlPcHRpb25zKTogdm9pZDtcbiAgc2V0TXV0ZWQobXV0ZWQ6IGJvb2xlYW4pOiB2b2lkO1xuICB0b2dnbGVNdXRlKCk6IGJvb2xlYW47XG4gIGlzTXV0ZWQoKTogYm9vbGVhbjtcbiAgc2V0QmdtVm9sdW1lKHZvbHVtZTogbnVtYmVyKTogdm9pZDtcbiAgc2V0U2Z4Vm9sdW1lKHZvbHVtZTogbnVtYmVyKTogdm9pZDtcbiAgLyoqIFN0b3BzIGF1ZGlvLCByZW1vdmVzIGdlc3R1cmUgbGlzdGVuZXJzLCBhbmQgY2xvc2VzIHRoZSBBdWRpb0NvbnRleHQuICovXG4gIGRpc3Bvc2UoKTogdm9pZDtcbn1cblxuZnVuY3Rpb24gY2xhbXAwMSh2OiBudW1iZXIpOiBudW1iZXIge1xuICByZXR1cm4gTnVtYmVyLmlzRmluaXRlKHYpID8gTWF0aC5taW4oMSwgTWF0aC5tYXgoMCwgdikpIDogMDtcbn1cblxuYXN5bmMgZnVuY3Rpb24gcmVhZFNhdmVkTXV0ZShrZXk6IHN0cmluZyk6IFByb21pc2U8Ym9vbGVhbiB8IG51bGw+IHtcbiAgY29uc3QgdmFsID0gYXdhaXQgbG9hZFN0YXRlPGJvb2xlYW4gfCBudWxsPihrZXksIG51bGwpO1xuICByZXR1cm4gdHlwZW9mIHZhbCA9PT0gJ2Jvb2xlYW4nID8gdmFsIDogbnVsbDtcbn1cblxuZnVuY3Rpb24gd3JpdGVTYXZlZE11dGUoa2V5OiBzdHJpbmcsIG11dGVkOiBib29sZWFuKTogdm9pZCB7XG4gIHZvaWQgc2F2ZVN0YXRlKGtleSwgbXV0ZWQpO1xufVxuXG4vKiogQ3JlYXRlcyBhbiBlbmdpbmUtYWdub3N0aWMgV2ViIEF1ZGlvIG1hbmFnZXIgd2l0aCBhdXRvbWF0aWMgZ2VzdHVyZSB1bmxvY2suICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlQXVkaW8ob3B0aW9uczogQXVkaW9PcHRpb25zID0ge30pOiBBdWRpb01hbmFnZXIge1xuICBsZXQgYmdtVm9sdW1lID0gY2xhbXAwMShvcHRpb25zLmJnbVZvbHVtZSA/PyAwLjUpO1xuICBsZXQgc2Z4Vm9sdW1lID0gY2xhbXAwMShvcHRpb25zLnNmeFZvbHVtZSA/PyAwLjgpO1xuICBsZXQgbXV0ZWQgPSBCb29sZWFuKG9wdGlvbnMubXV0ZWQgPz8gZmFsc2UpO1xuICBjb25zdCBtdXRlU3RvcmFnZUtleSA9IG9wdGlvbnMubXV0ZVN0b3JhZ2VLZXk7XG4gIGNvbnN0IGRlZmF1bHRTZnhNaW5HYXBNcyA9IE1hdGgubWF4KDAsIG9wdGlvbnMuZGVmYXVsdFNmeE1pbkdhcE1zID8/IDQwKTtcbiAgY29uc3Qgbm93ID0gb3B0aW9ucy5ub3cgPz8gKCgpID0+IHBlcmZvcm1hbmNlLm5vdygpKTtcblxuICBsZXQgY3R4OiBBdWRpb0NvbnRleHQgfCBudWxsID0gbnVsbDtcbiAgbGV0IG1hc3RlckdhaW46IEdhaW5Ob2RlIHwgbnVsbCA9IG51bGw7XG4gIGxldCBiZ21HYWluOiBHYWluTm9kZSB8IG51bGwgPSBudWxsO1xuICBsZXQgc2Z4R2FpbjogR2Fpbk5vZGUgfCBudWxsID0gbnVsbDtcbiAgbGV0IGRpc3Bvc2VkID0gZmFsc2U7XG4gIGxldCBtdXRlRXhwbGljaXRseVNldCA9IGZhbHNlO1xuXG4gIGNvbnN0IHJhd0J5dGVzID0gbmV3IE1hcDxzdHJpbmcsIEFycmF5QnVmZmVyPigpO1xuICBjb25zdCBkZWNvZGVkID0gbmV3IE1hcDxzdHJpbmcsIEF1ZGlvQnVmZmVyPigpO1xuICBjb25zdCBwZW5kaW5nTG9hZHMgPSBuZXcgTWFwPHN0cmluZywgUHJvbWlzZTx2b2lkPj4oKTtcbiAgY29uc3QgcmVnaXN0ZXJlZEtleXMgPSBuZXcgU2V0PHN0cmluZz4oKTtcbiAgY29uc3QgcGVuZGluZ0RlY29kZXMgPSBuZXcgTWFwPHN0cmluZywgUHJvbWlzZTxBdWRpb0J1ZmZlciB8IG51bGw+PigpO1xuICBjb25zdCBsYXN0U2Z4QXQgPSBuZXcgTWFwPHN0cmluZywgbnVtYmVyPigpO1xuXG4gIGxldCBjdXJyZW50QmdtOiB7XG4gICAga2V5OiBzdHJpbmc7XG4gICAgc291cmNlOiBBdWRpb0J1ZmZlclNvdXJjZU5vZGU7XG4gICAgZ2FpbjogR2Fpbk5vZGU7XG4gIH0gfCBudWxsID0gbnVsbDtcbiAgbGV0IHBlbmRpbmdCZ206IHtrZXk6IHN0cmluZzsgb3B0czogQmdtUGxheU9wdGlvbnN9IHwgbnVsbCA9IG51bGw7XG4gIGxldCBsb2FkaW5nQmdtS2V5OiBzdHJpbmcgfCBudWxsID0gbnVsbDtcbiAgbGV0IGJnbUdlbmVyYXRpb24gPSAwO1xuXG4gIGlmIChtdXRlU3RvcmFnZUtleSkge1xuICAgIHZvaWQgcmVhZFNhdmVkTXV0ZShtdXRlU3RvcmFnZUtleSkudGhlbigoc2F2ZWQpID0+IHtcbiAgICAgIGlmICghZGlzcG9zZWQgJiYgIW11dGVFeHBsaWNpdGx5U2V0ICYmIHNhdmVkICE9PSBudWxsKSB7XG4gICAgICAgIG11dGVkID0gc2F2ZWQ7XG4gICAgICAgIHN5bmNHYWlucygpO1xuICAgICAgfVxuICAgIH0pO1xuICB9XG5cbiAgZnVuY3Rpb24gc3luY0dhaW5zKCk6IHZvaWQge1xuICAgIGlmIChtYXN0ZXJHYWluKSBtYXN0ZXJHYWluLmdhaW4udmFsdWUgPSBtdXRlZCA/IDAgOiAxO1xuICAgIGlmIChiZ21HYWluKSBiZ21HYWluLmdhaW4udmFsdWUgPSBiZ21Wb2x1bWU7XG4gICAgaWYgKHNmeEdhaW4pIHNmeEdhaW4uZ2Fpbi52YWx1ZSA9IHNmeFZvbHVtZTtcbiAgfVxuXG4gIGZ1bmN0aW9uIGVuc3VyZUNvbnRleHQoKTogQXVkaW9Db250ZXh0IHwgbnVsbCB7XG4gICAgaWYgKGRpc3Bvc2VkKSByZXR1cm4gbnVsbDtcbiAgICBpZiAoY3R4KSByZXR1cm4gY3R4O1xuICAgIGNvbnN0IGN0b3IgPVxuICAgICAgb3B0aW9ucy5jcmVhdGVDb250ZXh0ID8/XG4gICAgICAoKCkgPT4ge1xuICAgICAgICBjb25zdCBBdWRpb0N0eCA9XG4gICAgICAgICAgZ2xvYmFsVGhpcy5BdWRpb0NvbnRleHQgPz9cbiAgICAgICAgICAoZ2xvYmFsVGhpcyBhcyB7d2Via2l0QXVkaW9Db250ZXh0PzogdHlwZW9mIEF1ZGlvQ29udGV4dH0pXG4gICAgICAgICAgICAud2Via2l0QXVkaW9Db250ZXh0O1xuICAgICAgICBpZiAoIUF1ZGlvQ3R4KSB0aHJvdyBuZXcgRXJyb3IoJ0F1ZGlvQ29udGV4dCB1bmF2YWlsYWJsZScpO1xuICAgICAgICByZXR1cm4gbmV3IEF1ZGlvQ3R4KCk7XG4gICAgICB9KTtcbiAgICB0cnkge1xuICAgICAgY3R4ID0gY3RvcigpO1xuICAgICAgbWFzdGVyR2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBiZ21HYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIHNmeEdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgYmdtR2Fpbi5jb25uZWN0KG1hc3RlckdhaW4pO1xuICAgICAgc2Z4R2Fpbi5jb25uZWN0KG1hc3RlckdhaW4pO1xuICAgICAgbWFzdGVyR2Fpbi5jb25uZWN0KGN0eC5kZXN0aW5hdGlvbik7XG4gICAgICBzeW5jR2FpbnMoKTtcbiAgICAgIHJldHVybiBjdHg7XG4gICAgfSBjYXRjaCB7XG4gICAgICBjdHggPSBudWxsO1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgZnVuY3Rpb24gZmV0Y2hCeXRlcyh1cmw6IHN0cmluZyB8IFVSTCk6IFByb21pc2U8QXJyYXlCdWZmZXIgfCBudWxsPiB7XG4gICAgdHJ5IHtcbiAgICAgIC8vIFBsYWluIHN0cmluZyBmZXRjaCgpIHdvcmtzIGluc2lkZSB0aGUgYmxvYjogcHJldmlldyBpZnJhbWUgYnJpZGdlLlxuICAgICAgY29uc3QgcmVzID0gYXdhaXQgZmV0Y2goU3RyaW5nKHVybCkpO1xuICAgICAgaWYgKCFyZXMub2spIHJldHVybiBudWxsO1xuICAgICAgcmV0dXJuIGF3YWl0IHJlcy5hcnJheUJ1ZmZlcigpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICB9XG5cbiAgYXN5bmMgZnVuY3Rpb24gcmVzb2x2ZUJ1ZmZlcihrZXlPclVybDogc3RyaW5nKTogUHJvbWlzZTxBdWRpb0J1ZmZlciB8IG51bGw+IHtcbiAgICBpZiAoZGlzcG9zZWQpIHJldHVybiBudWxsO1xuICAgIGNvbnN0IGNhY2hlZCA9IGRlY29kZWQuZ2V0KGtleU9yVXJsKTtcbiAgICBpZiAoY2FjaGVkKSByZXR1cm4gY2FjaGVkO1xuICAgIGNvbnN0IGluZmxpZ2h0ID0gcGVuZGluZ0RlY29kZXMuZ2V0KGtleU9yVXJsKTtcbiAgICBpZiAoaW5mbGlnaHQpIHJldHVybiBpbmZsaWdodDtcblxuICAgIGNvbnN0IHRhc2sgPSAoYXN5bmMgKCkgPT4ge1xuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgcGVuZGluZ0xvYWQgPSBwZW5kaW5nTG9hZHMuZ2V0KGtleU9yVXJsKTtcbiAgICAgICAgaWYgKHBlbmRpbmdMb2FkKSB7XG4gICAgICAgICAgYXdhaXQgcGVuZGluZ0xvYWQ7XG4gICAgICAgICAgaWYgKGRpc3Bvc2VkKSByZXR1cm4gbnVsbDtcbiAgICAgICAgICBjb25zdCBhZnRlckxvYWQgPSBkZWNvZGVkLmdldChrZXlPclVybCk7XG4gICAgICAgICAgaWYgKGFmdGVyTG9hZCkgcmV0dXJuIGFmdGVyTG9hZDtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBhdWRpb0N0eCA9IGVuc3VyZUNvbnRleHQoKTtcbiAgICAgICAgaWYgKCFhdWRpb0N0eCkgcmV0dXJuIG51bGw7XG4gICAgICAgIGxldCBieXRlcyA9IHJhd0J5dGVzLmdldChrZXlPclVybCk7XG4gICAgICAgIGlmICghYnl0ZXMpIHtcbiAgICAgICAgICBpZiAocmVnaXN0ZXJlZEtleXMuaGFzKGtleU9yVXJsKSkgcmV0dXJuIG51bGw7XG4gICAgICAgICAgY29uc3QgZmV0Y2hlZCA9IGF3YWl0IGZldGNoQnl0ZXMoa2V5T3JVcmwpO1xuICAgICAgICAgIGlmICghZmV0Y2hlZCB8fCBkaXNwb3NlZCkgcmV0dXJuIG51bGw7XG4gICAgICAgICAgYnl0ZXMgPSBmZXRjaGVkO1xuICAgICAgICB9XG4gICAgICAgIC8vIFNsaWNlIHNvIGRlY29kZUF1ZGlvRGF0YSBkZXRhY2hpbmcgdGhlIGJ1ZmZlciBkb2VzIG5vdCBjb3JydXB0IGNhY2hlLlxuICAgICAgICBjb25zdCBidWYgPSBhd2FpdCBhdWRpb0N0eC5kZWNvZGVBdWRpb0RhdGEoYnl0ZXMuc2xpY2UoMCkpO1xuICAgICAgICBpZiAoZGlzcG9zZWQpIHJldHVybiBudWxsO1xuICAgICAgICByYXdCeXRlcy5kZWxldGUoa2V5T3JVcmwpO1xuICAgICAgICBkZWNvZGVkLnNldChrZXlPclVybCwgYnVmKTtcbiAgICAgICAgcmV0dXJuIGJ1ZjtcbiAgICAgIH0gY2F0Y2gge1xuICAgICAgICByYXdCeXRlcy5kZWxldGUoa2V5T3JVcmwpO1xuICAgICAgICByZXR1cm4gbnVsbDtcbiAgICAgIH0gZmluYWxseSB7XG4gICAgICAgIHBlbmRpbmdEZWNvZGVzLmRlbGV0ZShrZXlPclVybCk7XG4gICAgICB9XG4gICAgfSkoKTtcbiAgICBwZW5kaW5nRGVjb2Rlcy5zZXQoa2V5T3JVcmwsIHRhc2spO1xuICAgIHJldHVybiB0YXNrO1xuICB9XG5cbiAgZnVuY3Rpb24gc3RvcEJnbShmYWRlTXMgPSAwKTogdm9pZCB7XG4gICAgYmdtR2VuZXJhdGlvbisrO1xuICAgIHBlbmRpbmdCZ20gPSBudWxsO1xuICAgIGxvYWRpbmdCZ21LZXkgPSBudWxsO1xuICAgIGlmICghY3VycmVudEJnbSkgcmV0dXJuO1xuICAgIGNvbnN0IGFjdGl2ZSA9IGN1cnJlbnRCZ207XG4gICAgY3VycmVudEJnbSA9IG51bGw7XG4gICAgdHJ5IHtcbiAgICAgIGlmIChmYWRlTXMgPiAwICYmIGN0eCAmJiBhY3RpdmUuZ2Fpbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKSB7XG4gICAgICAgIGNvbnN0IHQgPSBjdHguY3VycmVudFRpbWU7XG4gICAgICAgIGFjdGl2ZS5nYWluLmdhaW4uY2FuY2VsU2NoZWR1bGVkVmFsdWVzPy4odCk7XG4gICAgICAgIGFjdGl2ZS5nYWluLmdhaW4uc2V0VmFsdWVBdFRpbWU/LihhY3RpdmUuZ2Fpbi5nYWluLnZhbHVlLCB0KTtcbiAgICAgICAgYWN0aXZlLmdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSgwLCB0ICsgZmFkZU1zIC8gMTAwMCk7XG4gICAgICAgIGFjdGl2ZS5zb3VyY2Uuc3RvcCh0ICsgZmFkZU1zIC8gMTAwMCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBhY3RpdmUuc291cmNlLnN0b3AoKTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIFNvdXJjZSBtYXkgYWxyZWFkeSBoYXZlIGVuZGVkLlxuICAgIH1cbiAgfVxuXG4gIGZ1bmN0aW9uIHN0YXJ0QmdtTm93KGtleTogc3RyaW5nLCBvcHRzOiBCZ21QbGF5T3B0aW9ucywgZ2VuOiBudW1iZXIpOiB2b2lkIHtcbiAgICBsb2FkaW5nQmdtS2V5ID0ga2V5O1xuICAgIHZvaWQgcmVzb2x2ZUJ1ZmZlcihrZXkpLnRoZW4oKGJ1ZmZlcikgPT4ge1xuICAgICAgaWYgKGdlbiA9PT0gYmdtR2VuZXJhdGlvbiAmJiBsb2FkaW5nQmdtS2V5ID09PSBrZXkpIHtcbiAgICAgICAgbG9hZGluZ0JnbUtleSA9IG51bGw7XG4gICAgICB9XG4gICAgICBpZiAoZGlzcG9zZWQgfHwgZ2VuICE9PSBiZ21HZW5lcmF0aW9uIHx8ICFidWZmZXIgfHwgIWN0eCB8fCAhYmdtR2Fpbikge1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAoY3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykge1xuICAgICAgICBwZW5kaW5nQmdtID0ge2tleSwgb3B0c307XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHNvdXJjZSA9IGN0eC5jcmVhdGVCdWZmZXJTb3VyY2UoKTtcbiAgICAgIGNvbnN0IGdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgY29uc3QgdGFyZ2V0Vm9sID0gY2xhbXAwMShvcHRzLnZvbHVtZSA/PyAxKTtcbiAgICAgIHNvdXJjZS5idWZmZXIgPSBidWZmZXI7XG4gICAgICBzb3VyY2UubG9vcCA9IG9wdHMubG9vcCA/PyB0cnVlO1xuICAgICAgc291cmNlLmNvbm5lY3QoZ2Fpbik7XG4gICAgICBnYWluLmNvbm5lY3QoYmdtR2Fpbik7XG4gICAgICBjb25zdCBmYWRlTXMgPSBNYXRoLm1heCgwLCBvcHRzLmZhZGVNcyA/PyAwKTtcbiAgICAgIGlmIChmYWRlTXMgPiAwICYmIGdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSkge1xuICAgICAgICBjb25zdCB0ID0gY3R4LmN1cnJlbnRUaW1lO1xuICAgICAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWU/LigwLCB0KTtcbiAgICAgICAgZ2Fpbi5nYWluLmxpbmVhclJhbXBUb1ZhbHVlQXRUaW1lKHRhcmdldFZvbCwgdCArIGZhZGVNcyAvIDEwMDApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgZ2Fpbi5nYWluLnZhbHVlID0gdGFyZ2V0Vm9sO1xuICAgICAgfVxuICAgICAgc291cmNlLm9uZW5kZWQgPSAoKSA9PiB7XG4gICAgICAgIGlmIChjdXJyZW50QmdtPy5zb3VyY2UgPT09IHNvdXJjZSkge1xuICAgICAgICAgIGN1cnJlbnRCZ20gPSBudWxsO1xuICAgICAgICB9XG4gICAgICB9O1xuICAgICAgc291cmNlLnN0YXJ0KCk7XG4gICAgICBjdXJyZW50QmdtID0ge2tleSwgc291cmNlLCBnYWlufTtcbiAgICB9KTtcbiAgfVxuXG4gIGZ1bmN0aW9uIHBsYXlCZ20oa2V5T3JVcmw6IHN0cmluZywgb3B0czogQmdtUGxheU9wdGlvbnMgPSB7fSk6IHZvaWQge1xuICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuO1xuICAgIGlmIChjdXJyZW50QmdtPy5rZXkgPT09IGtleU9yVXJsIHx8IGxvYWRpbmdCZ21LZXkgPT09IGtleU9yVXJsKSByZXR1cm47XG4gICAgc3RvcEJnbShvcHRzLmZhZGVNcyA/PyAwKTtcbiAgICBjb25zdCBnZW4gPSArK2JnbUdlbmVyYXRpb247XG4gICAgY29uc3QgYXVkaW9DdHggPSBlbnN1cmVDb250ZXh0KCk7XG4gICAgaWYgKCFhdWRpb0N0eCB8fCBhdWRpb0N0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgIHBlbmRpbmdCZ20gPSB7a2V5OiBrZXlPclVybCwgb3B0c307XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHN0YXJ0QmdtTm93KGtleU9yVXJsLCBvcHRzLCBnZW4pO1xuICB9XG5cbiAgYXN5bmMgZnVuY3Rpb24gdW5sb2NrKCk6IFByb21pc2U8dm9pZD4ge1xuICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuO1xuICAgIGNvbnN0IGF1ZGlvQ3R4ID0gZW5zdXJlQ29udGV4dCgpO1xuICAgIGlmICghYXVkaW9DdHgpIHJldHVybjtcbiAgICBpZiAoYXVkaW9DdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICB0cnkge1xuICAgICAgICBhd2FpdCBhdWRpb0N0eC5yZXN1bWUoKTtcbiAgICAgIH0gY2F0Y2gge1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChhdWRpb0N0eC5zdGF0ZSA9PT0gJ3J1bm5pbmcnKSB7XG4gICAgICBhYm9ydC5hYm9ydCgpO1xuICAgICAgaWYgKHBlbmRpbmdCZ20gJiYgIWRpc3Bvc2VkKSB7XG4gICAgICAgIGNvbnN0IHtrZXksIG9wdHN9ID0gcGVuZGluZ0JnbTtcbiAgICAgICAgcGVuZGluZ0JnbSA9IG51bGw7XG4gICAgICAgIHN0YXJ0QmdtTm93KGtleSwgb3B0cywgYmdtR2VuZXJhdGlvbik7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgY29uc3QgYWJvcnQgPSBuZXcgQWJvcnRDb250cm9sbGVyKCk7XG4gIGNvbnN0IHdpbiA9IChnbG9iYWxUaGlzIGFzIHt3aW5kb3c/OiBXaW5kb3d9KS53aW5kb3c7XG4gIGlmICh3aW4/LmFkZEV2ZW50TGlzdGVuZXIpIHtcbiAgICBjb25zdCBvbkdlc3R1cmUgPSAoKSA9PiB7XG4gICAgICB2b2lkIHVubG9jaygpO1xuICAgIH07XG4gICAgd2luLmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgb25HZXN0dXJlLCB7c2lnbmFsOiBhYm9ydC5zaWduYWx9KTtcbiAgICB3aW4uYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIG9uR2VzdHVyZSwge3NpZ25hbDogYWJvcnQuc2lnbmFsfSk7XG4gIH1cblxuICByZXR1cm4ge1xuICAgIGdldCBjb250ZXh0KCkge1xuICAgICAgcmV0dXJuIGN0eDtcbiAgICB9LFxuICAgIGdldCBiZ21HYWluKCkge1xuICAgICAgcmV0dXJuIGJnbUdhaW47XG4gICAgfSxcbiAgICBnZXQgc2Z4R2FpbigpIHtcbiAgICAgIHJldHVybiBzZnhHYWluO1xuICAgIH0sXG4gICAgdW5sb2NrLFxuICAgIGFzeW5jIGxvYWQodHJhY2tzKSB7XG4gICAgICBpZiAoZGlzcG9zZWQpIHJldHVybiB7bG9hZGVkOiBbXSwgZmFpbGVkOiBPYmplY3Qua2V5cyh0cmFja3MpfTtcbiAgICAgIGNvbnN0IGxvYWRlZDogc3RyaW5nW10gPSBbXTtcbiAgICAgIGNvbnN0IGZhaWxlZDogc3RyaW5nW10gPSBbXTtcbiAgICAgIGF3YWl0IFByb21pc2UuYWxsKFxuICAgICAgICBPYmplY3QuZW50cmllcyh0cmFja3MpLm1hcCgoW2tleSwgdXJsXSkgPT4ge1xuICAgICAgICAgIHJlZ2lzdGVyZWRLZXlzLmFkZChrZXkpO1xuICAgICAgICAgIGNvbnN0IHRhc2sgPSAoYXN5bmMgKCkgPT4ge1xuICAgICAgICAgICAgY29uc3QgYnl0ZXMgPSBhd2FpdCBmZXRjaEJ5dGVzKHVybCk7XG4gICAgICAgICAgICBpZiAoIWJ5dGVzIHx8IGRpc3Bvc2VkKSB7XG4gICAgICAgICAgICAgIGZhaWxlZC5wdXNoKGtleSk7XG4gICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmIChjdHgpIHtcbiAgICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgICBjb25zdCBidWYgPSBhd2FpdCBjdHguZGVjb2RlQXVkaW9EYXRhKGJ5dGVzLnNsaWNlKDApKTtcbiAgICAgICAgICAgICAgICBpZiAoZGlzcG9zZWQpIHtcbiAgICAgICAgICAgICAgICAgIGZhaWxlZC5wdXNoKGtleSk7XG4gICAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgIGRlY29kZWQuc2V0KGtleSwgYnVmKTtcbiAgICAgICAgICAgICAgICBsb2FkZWQucHVzaChrZXkpO1xuICAgICAgICAgICAgICAgIHJldHVybjtcbiAgICAgICAgICAgICAgfSBjYXRjaCB7XG4gICAgICAgICAgICAgICAgZmFpbGVkLnB1c2goa2V5KTtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIHJhd0J5dGVzLnNldChrZXksIGJ5dGVzKTtcbiAgICAgICAgICAgIGxvYWRlZC5wdXNoKGtleSk7XG4gICAgICAgICAgfSkoKTtcbiAgICAgICAgICBjb25zdCB0cmFja2VkID0gdGFzay5maW5hbGx5KCgpID0+IHtcbiAgICAgICAgICAgIGlmIChwZW5kaW5nTG9hZHMuZ2V0KGtleSkgPT09IHRyYWNrZWQpIHtcbiAgICAgICAgICAgICAgcGVuZGluZ0xvYWRzLmRlbGV0ZShrZXkpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH0pO1xuICAgICAgICAgIHBlbmRpbmdMb2Fkcy5zZXQoa2V5LCB0cmFja2VkKTtcbiAgICAgICAgICByZXR1cm4gdHJhY2tlZDtcbiAgICAgICAgfSksXG4gICAgICApO1xuICAgICAgcmV0dXJuIHtsb2FkZWQsIGZhaWxlZH07XG4gICAgfSxcbiAgICBwbGF5QmdtLFxuICAgIHN0b3BCZ20sXG4gICAgcGxheVNmeChrZXlPclVybCwgb3B0cyA9IHt9KSB7XG4gICAgICBpZiAoZGlzcG9zZWQgfHwgbXV0ZWQpIHJldHVybjtcbiAgICAgIGNvbnN0IGF1ZGlvQ3R4ID0gZW5zdXJlQ29udGV4dCgpO1xuICAgICAgaWYgKCFhdWRpb0N0eCB8fCBhdWRpb0N0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcgfHwgIXNmeEdhaW4pIHJldHVybjtcbiAgICAgIGNvbnN0IG1pbkdhcCA9IG9wdHMubWluR2FwTXMgPz8gZGVmYXVsdFNmeE1pbkdhcE1zO1xuICAgICAgY29uc3QgdCA9IG5vdygpO1xuICAgICAgY29uc3QgcHJldiA9IGxhc3RTZnhBdC5nZXQoa2V5T3JVcmwpO1xuICAgICAgaWYgKG1pbkdhcCA+IDAgJiYgcHJldiAhPT0gdW5kZWZpbmVkICYmIHQgLSBwcmV2IDwgbWluR2FwKSByZXR1cm47XG4gICAgICBsYXN0U2Z4QXQuc2V0KGtleU9yVXJsLCB0KTtcblxuICAgICAgdm9pZCByZXNvbHZlQnVmZmVyKGtleU9yVXJsKS50aGVuKChidWZmZXIpID0+IHtcbiAgICAgICAgaWYgKGRpc3Bvc2VkIHx8IG11dGVkIHx8ICFidWZmZXIgfHwgIWN0eCB8fCAhc2Z4R2FpbikgcmV0dXJuO1xuICAgICAgICBjb25zdCBzb3VyY2UgPSBjdHguY3JlYXRlQnVmZmVyU291cmNlKCk7XG4gICAgICAgIGNvbnN0IGdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgICBzb3VyY2UuYnVmZmVyID0gYnVmZmVyO1xuICAgICAgICBjb25zdCBiYXNlUmF0ZSA9IG9wdHMucmF0ZSA/PyAxO1xuICAgICAgICBjb25zdCBqaXR0ZXIgPSBvcHRzLmppdHRlciA/PyAwO1xuICAgICAgICBpZiAoc291cmNlLnBsYXliYWNrUmF0ZSkge1xuICAgICAgICAgIHNvdXJjZS5wbGF5YmFja1JhdGUudmFsdWUgPVxuICAgICAgICAgICAgaml0dGVyID4gMFxuICAgICAgICAgICAgICA/IE1hdGgubWF4KDAuMjUsIGJhc2VSYXRlICsgKE1hdGgucmFuZG9tKCkgKiAyIC0gMSkgKiBqaXR0ZXIpXG4gICAgICAgICAgICAgIDogYmFzZVJhdGU7XG4gICAgICAgIH1cbiAgICAgICAgZ2Fpbi5nYWluLnZhbHVlID0gY2xhbXAwMShvcHRzLnZvbHVtZSA/PyAxKTtcbiAgICAgICAgc291cmNlLmNvbm5lY3QoZ2Fpbik7XG4gICAgICAgIGdhaW4uY29ubmVjdChzZnhHYWluKTtcbiAgICAgICAgc291cmNlLnN0YXJ0KCk7XG4gICAgICB9KTtcbiAgICB9LFxuICAgIHNldE11dGVkKG5leHQpIHtcbiAgICAgIG11dGVFeHBsaWNpdGx5U2V0ID0gdHJ1ZTtcbiAgICAgIG11dGVkID0gQm9vbGVhbihuZXh0KTtcbiAgICAgIHN5bmNHYWlucygpO1xuICAgICAgaWYgKG11dGVTdG9yYWdlS2V5KSB3cml0ZVNhdmVkTXV0ZShtdXRlU3RvcmFnZUtleSwgbXV0ZWQpO1xuICAgIH0sXG4gICAgdG9nZ2xlTXV0ZSgpIHtcbiAgICAgIG11dGVFeHBsaWNpdGx5U2V0ID0gdHJ1ZTtcbiAgICAgIG11dGVkID0gIW11dGVkO1xuICAgICAgc3luY0dhaW5zKCk7XG4gICAgICBpZiAobXV0ZVN0b3JhZ2VLZXkpIHdyaXRlU2F2ZWRNdXRlKG11dGVTdG9yYWdlS2V5LCBtdXRlZCk7XG4gICAgICByZXR1cm4gbXV0ZWQ7XG4gICAgfSxcbiAgICBpc011dGVkOiAoKSA9PiBtdXRlZCxcbiAgICBzZXRCZ21Wb2x1bWUodm9sdW1lKSB7XG4gICAgICBiZ21Wb2x1bWUgPSBjbGFtcDAxKHZvbHVtZSk7XG4gICAgICBzeW5jR2FpbnMoKTtcbiAgICB9LFxuICAgIHNldFNmeFZvbHVtZSh2b2x1bWUpIHtcbiAgICAgIHNmeFZvbHVtZSA9IGNsYW1wMDEodm9sdW1lKTtcbiAgICAgIHN5bmNHYWlucygpO1xuICAgIH0sXG4gICAgZGlzcG9zZSgpIHtcbiAgICAgIGRpc3Bvc2VkID0gdHJ1ZTtcbiAgICAgIHN0b3BCZ20oKTtcbiAgICAgIGFib3J0LmFib3J0KCk7XG4gICAgICBjb25zdCB0b0Nsb3NlID0gY3R4O1xuICAgICAgY3R4ID0gbnVsbDtcbiAgICAgIG1hc3RlckdhaW4gPSBudWxsO1xuICAgICAgYmdtR2FpbiA9IG51bGw7XG4gICAgICBzZnhHYWluID0gbnVsbDtcbiAgICAgIHZvaWQgdG9DbG9zZT8uY2xvc2U/LigpLmNhdGNoKCgpID0+IHt9KTtcbiAgICB9LFxuICB9O1xufVxuIiwgImltcG9ydCB7IGNyZWF0ZUF1ZGlvLCB0eXBlIEF1ZGlvTWFuYWdlciB9IGZyb20gJ0BwaWxsb3dmb3J0L3dlYi1raXQvYXVkaW8nO1xuXG5jb25zdCBUUkFDS1M6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7XG4gIGJnbV9zY2hvb2w6ICdhc3NldHMvYXVkaW8vYmdtX3NjaG9vbC5tcDMnLFxuICBiZ21fc3Bvb2t5OiAnYXNzZXRzL2F1ZGlvL2JnbV9zcG9va3kubXAzJyxcbiAgc2Z4X2p1bXA6ICdhc3NldHMvYXVkaW8vc2Z4X2p1bXAud2F2JyxcbiAgc2Z4X2xhbmQ6ICdhc3NldHMvYXVkaW8vc2Z4X2xhbmQud2F2JyxcbiAgc2Z4X2NvbGxlY3Q6ICdhc3NldHMvYXVkaW8vc2Z4X2NvbGxlY3Qud2F2JyxcbiAgc2Z4X3Bob3RvOiAnYXNzZXRzL2F1ZGlvL3NmeF9waG90by53YXYnLFxuICBzZnhfaHVydDogJ2Fzc2V0cy9hdWRpby9zZnhfaHVydC53YXYnLFxuICBzZnhfbHVuZ2U6ICdhc3NldHMvYXVkaW8vc2Z4X2x1bmdlLndhdicsXG4gIHNmeF9zdGFnZV9jbGVhcjogJ2Fzc2V0cy9hdWRpby9zZnhfc3RhZ2VfY2xlYXIud2F2JyxcbiAgc2Z4X3ZpY3Rvcnk6ICdhc3NldHMvYXVkaW8vc2Z4X3ZpY3Rvcnkud2F2JyxcbiAgc2Z4X2dhbWVvdmVyOiAnYXNzZXRzL2F1ZGlvL3NmeF9nYW1lb3Zlci53YXYnLFxuICBzZnhfY2xpY2s6ICdhc3NldHMvYXVkaW8vc2Z4X2NsaWNrLndhdicsXG59O1xuXG5leHBvcnQgY2xhc3MgR2FtZUF1ZGlvIHtcbiAgcHJpdmF0ZSBtZ3I6IEF1ZGlvTWFuYWdlcjtcbiAgcHJpdmF0ZSBsb2FkZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBjdXJyZW50QmdtOiBzdHJpbmcgfCBudWxsID0gbnVsbDtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLm1nciA9IGNyZWF0ZUF1ZGlvKHtcbiAgICAgIGJnbVZvbHVtZTogMC4zOCxcbiAgICAgIHNmeFZvbHVtZTogMC43MixcbiAgICAgIG11dGVTdG9yYWdlS2V5OiAnbWlzc2FvX3Byb2Zlc3Nvcl9tdXRlZCcsXG4gICAgICBkZWZhdWx0U2Z4TWluR2FwTXM6IDQ1LFxuICAgIH0pO1xuICB9XG5cbiAgYXN5bmMgaW5pdCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodGhpcy5sb2FkZWQpIHJldHVybjtcbiAgICB0aGlzLmxvYWRlZCA9IHRydWU7XG4gICAgYXdhaXQgdGhpcy5tZ3IubG9hZChUUkFDS1MpO1xuICB9XG5cbiAgdW5sb2NrKCk6IHZvaWQge1xuICAgIHRoaXMubWdyLnVubG9jaygpO1xuICAgIGlmICghdGhpcy5sb2FkZWQpIHtcbiAgICAgIHZvaWQgdGhpcy5pbml0KCk7XG4gICAgfVxuICB9XG5cbiAgcGxheUJnbShrZXk6ICdiZ21fc2Nob29sJyB8ICdiZ21fc3Bvb2t5Jyk6IHZvaWQge1xuICAgIGlmICh0aGlzLmN1cnJlbnRCZ20gPT09IGtleSkgcmV0dXJuO1xuICAgIHRoaXMuY3VycmVudEJnbSA9IGtleTtcbiAgICB0aGlzLm1nci5wbGF5QmdtKGtleSwgeyBsb29wOiB0cnVlLCB2b2x1bWU6IDAuNDIsIGZhZGVNczogMzUwIH0pO1xuICB9XG5cbiAgc3RvcEJnbSgpOiB2b2lkIHtcbiAgICB0aGlzLmN1cnJlbnRCZ20gPSBudWxsO1xuICAgIHRoaXMubWdyLnN0b3BCZ20oKTtcbiAgfVxuXG4gIHBsYXlTZngoXG4gICAga2V5OlxuICAgICAgfCAnc2Z4X2p1bXAnXG4gICAgICB8ICdzZnhfbGFuZCdcbiAgICAgIHwgJ3NmeF9jb2xsZWN0J1xuICAgICAgfCAnc2Z4X3Bob3RvJ1xuICAgICAgfCAnc2Z4X2h1cnQnXG4gICAgICB8ICdzZnhfbHVuZ2UnXG4gICAgICB8ICdzZnhfc3RhZ2VfY2xlYXInXG4gICAgICB8ICdzZnhfdmljdG9yeSdcbiAgICAgIHwgJ3NmeF9nYW1lb3ZlcidcbiAgICAgIHwgJ3NmeF9jbGljaycsXG4gICAgdm9sdW1lID0gMC44LFxuICApOiB2b2lkIHtcbiAgICB0aGlzLm1nci5wbGF5U2Z4KGtleSwgeyB2b2x1bWUsIGppdHRlcjogMC4wNSB9KTtcbiAgfVxuXG4gIHRvZ2dsZU11dGUoKTogYm9vbGVhbiB7XG4gICAgdGhpcy5tZ3IudG9nZ2xlTXV0ZSgpO1xuICAgIHJldHVybiB0aGlzLm1nci5pc011dGVkKCk7XG4gIH1cblxuICBpc011dGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLm1nci5pc011dGVkKCk7XG4gIH1cbn1cblxuZXhwb3J0IGNvbnN0IGdhbWVBdWRpbyA9IG5ldyBHYW1lQXVkaW8oKTtcbiIsICJpbXBvcnQgUGhhc2VyIGZyb20gJ3BoYXNlcic7XG5pbXBvcnQgeyBDT0xMRUNUSUJMRV9URVhUVVJFUywgU1RBR0VTIH0gZnJvbSAnLi4vbGV2ZWxzJztcbmltcG9ydCB7IGdhbWVBdWRpbyB9IGZyb20gJy4uL2F1ZGlvJztcbmltcG9ydCB7IGh1ZCB9IGZyb20gJy4uL2h1ZCc7XG5pbXBvcnQgdHlwZSB7XG4gIENvbGxlY3RpYmxlRGVmLFxuICBHYW1lU3RhdGVTbmFwc2hvdCxcbiAgTW9uc3RlckRlZixcbiAgU2NyZWVuU3RhdGUsXG4gIFN0YWdlQ29uZmlnLFxuICBTdGFnZUlkLFxufSBmcm9tICcuLi90eXBlcyc7XG5cbmludGVyZmFjZSBBbmltTWV0YSB7XG4gIG9yaWdpbjogW251bWJlciwgbnVtYmVyXTtcbiAgdGV4dHVyZVNpemU6IFtudW1iZXIsIG51bWJlcl07XG4gIGN5Y2xlU2Vjb25kcz86IG51bWJlcjtcbiAgc3RyaWRlSGVpZ2h0cz86IG51bWJlcjtcbn1cblxuaW50ZXJmYWNlIE1vbnN0ZXJSdW50aW1lIHtcbiAgZGVmOiBNb25zdGVyRGVmO1xuICBzcHJpdGU6IFBoYXNlci5QaHlzaWNzLkFyY2FkZS5TcHJpdGU7XG4gIGRpcjogbnVtYmVyO1xuICBob21lWDogbnVtYmVyO1xuICBob21lWTogbnVtYmVyO1xuICBhdHRhY2tDb29sZG93bjogbnVtYmVyO1xuICBhdHRhY2tpbmdUaW1lcjogbnVtYmVyO1xuICBjdXJyZW50QW5pbTogc3RyaW5nO1xufVxuXG5pbnRlcmZhY2UgU2NlbmVJbml0RGF0YSB7XG4gIHN0YWdlSWQ/OiBTdGFnZUlkO1xuICBtb2RlPzogU2NyZWVuU3RhdGU7XG4gIHNjb3JlPzogbnVtYmVyO1xufVxuXG5jb25zdCBQTEFZRVJfQk9EWV9XID0gMzQ7XG5jb25zdCBQTEFZRVJfQk9EWV9IID0gMTA0O1xuY29uc3QgUExBWUVSX0RJU1BMQVlfSCA9IDEyMDtcblxuY29uc3QgR1JBVklUWV9ZID0gMTQ4MDtcbmNvbnN0IFdBTEtfU1BFRUQgPSAyNDU7XG5jb25zdCBSVU5fU1BFRUQgPSAzNDU7XG5jb25zdCBKVU1QX1ZFTE9DSVRZID0gLTY0NTtcbmNvbnN0IENPWU9URV9NUyA9IDExNTtcbmNvbnN0IEpVTVBfQlVGRkVSX01TID0gMTI1O1xuXG5leHBvcnQgY2xhc3MgR2FtZVNjZW5lIGV4dGVuZHMgUGhhc2VyLlNjZW5lIHtcbiAgcHJpdmF0ZSBzdGFnZUlkOiBTdGFnZUlkID0gMTtcbiAgcHJpdmF0ZSBzdGFnZUNmZyE6IFN0YWdlQ29uZmlnO1xuICBwcml2YXRlIHNjcmVlblN0YXRlOiBTY3JlZW5TdGF0ZSA9ICd0aXRsZSc7XG5cbiAgcHJpdmF0ZSBzY29yZSA9IDA7XG4gIHByaXZhdGUgbGl2ZXMgPSAzO1xuICBwcml2YXRlIHJlYWRvbmx5IG1heExpdmVzID0gMztcbiAgcHJpdmF0ZSBlbmVyZ3kgPSAxMDA7XG4gIHByaXZhdGUgY29sbGVjdGVkQ291bnQgPSAwO1xuICBwcml2YXRlIHJlcXVpcmVkQ291bnQgPSAwO1xuICBwcml2YXRlIG1pc3Npb25Db21wbGV0ZSA9IGZhbHNlO1xuXG4gIHByaXZhdGUgYmdUaWxlITogUGhhc2VyLkdhbWVPYmplY3RzLlRpbGVTcHJpdGU7XG4gIHByaXZhdGUgcGxhdGZvcm1zITogUGhhc2VyLlBoeXNpY3MuQXJjYWRlLlN0YXRpY0dyb3VwO1xuICBwcml2YXRlIGNvbGxlY3RpYmxlc0dyb3VwITogUGhhc2VyLlBoeXNpY3MuQXJjYWRlLkdyb3VwO1xuICBwcml2YXRlIG1vbnN0ZXJzR3JvdXAhOiBQaGFzZXIuUGh5c2ljcy5BcmNhZGUuR3JvdXA7XG4gIHByaXZhdGUgbW9uc3RlcnM6IE1vbnN0ZXJSdW50aW1lW10gPSBbXTtcblxuICBwcml2YXRlIHBsYXllciE6IFBoYXNlci5QaHlzaWNzLkFyY2FkZS5TcHJpdGU7XG4gIHByaXZhdGUgZ29hbFNwcml0ZSE6IFBoYXNlci5HYW1lT2JqZWN0cy5JbWFnZTtcbiAgcHJpdmF0ZSBnb2FsWm9uZSE6IFBoYXNlci5HYW1lT2JqZWN0cy5ab25lO1xuICBwcml2YXRlIGdvYWxBcnJvdyE6IFBoYXNlci5HYW1lT2JqZWN0cy5UZXh0O1xuICBwcml2YXRlIGdvYWxMb2NrQmFkZ2U/OiBQaGFzZXIuR2FtZU9iamVjdHMuVGV4dDtcblxuICBwcml2YXRlIGtleXMhOiB7XG4gICAgbGVmdDogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICByaWdodDogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICBhOiBQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5O1xuICAgIGQ6IFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXk7XG4gICAgdzogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICB1cDogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICBzcGFjZTogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICBzaGlmdDogUGhhc2VyLklucHV0LktleWJvYXJkLktleTtcbiAgICByOiBQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5O1xuICAgIGVudGVyOiBQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5O1xuICB9O1xuXG4gIHByaXZhdGUgYW5pbU1ldGFDYWNoZSA9IG5ldyBNYXA8c3RyaW5nLCBBbmltTWV0YT4oKTtcbiAgcHJpdmF0ZSBjdXJyZW50UGxheWVyQW5pbSA9ICcnO1xuICBwcml2YXRlIHJ1bkhvbGRUaW1lID0gMDtcbiAgcHJpdmF0ZSBjb3lvdGVUaW1lciA9IDA7XG4gIHByaXZhdGUganVtcEJ1ZmZlclRpbWVyID0gMDtcbiAgcHJpdmF0ZSB3YXNPbkdyb3VuZCA9IHRydWU7XG4gIHByaXZhdGUgYWlyRGVib3VuY2UgPSAwO1xuICBwcml2YXRlIGNvbGxlY3RBbmltVGltZXIgPSAwO1xuICBwcml2YXRlIGh1cnRBbmltVGltZXIgPSAwO1xuICBwcml2YXRlIGludnVsblRpbWVyID0gMDtcbiAgcHJpdmF0ZSBwcmV2R2FtZXBhZEp1bXAgPSBmYWxzZTtcblxuICBwcml2YXRlIHJlc2l6ZUhhbmRsZXI/OiAoZ2FtZVNpemU6IFBoYXNlci5TdHJ1Y3RzLlNpemUpID0+IHZvaWQ7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgc3VwZXIoJ0dhbWVTY2VuZScpO1xuICB9XG5cbiAgaW5pdChkYXRhPzogU2NlbmVJbml0RGF0YSk6IHZvaWQge1xuICAgIHRoaXMuc3RhZ2VJZCA9IGRhdGE/LnN0YWdlSWQgPz8gMTtcbiAgICB0aGlzLnN0YWdlQ2ZnID0gU1RBR0VTW3RoaXMuc3RhZ2VJZF07XG4gICAgdGhpcy5zY3JlZW5TdGF0ZSA9IGRhdGE/Lm1vZGUgPz8gJ3BsYXlpbmcnO1xuICAgIHRoaXMuc2NvcmUgPSBkYXRhPy5zY29yZSA/PyAwO1xuICAgIHRoaXMubGl2ZXMgPSB0aGlzLm1heExpdmVzO1xuICAgIHRoaXMuZW5lcmd5ID0gMTAwO1xuICAgIHRoaXMuY29sbGVjdGVkQ291bnQgPSAwO1xuICAgIHRoaXMucmVxdWlyZWRDb3VudCA9IHRoaXMuc3RhZ2VDZmcuY29sbGVjdGlibGVzLmxlbmd0aDtcbiAgICB0aGlzLm1pc3Npb25Db21wbGV0ZSA9ICF0aGlzLnN0YWdlQ2ZnLnJlcXVpcmVzQWxsSXRlbXM7XG5cbiAgICB0aGlzLm1vbnN0ZXJzID0gW107XG4gICAgdGhpcy5jdXJyZW50UGxheWVyQW5pbSA9ICcnO1xuICAgIHRoaXMucnVuSG9sZFRpbWUgPSAwO1xuICAgIHRoaXMuY295b3RlVGltZXIgPSBDT1lPVEVfTVM7XG4gICAgdGhpcy5qdW1wQnVmZmVyVGltZXIgPSAwO1xuICAgIHRoaXMud2FzT25Hcm91bmQgPSB0cnVlO1xuICAgIHRoaXMuYWlyRGVib3VuY2UgPSAwO1xuICAgIHRoaXMuY29sbGVjdEFuaW1UaW1lciA9IDA7XG4gICAgdGhpcy5odXJ0QW5pbVRpbWVyID0gMDtcbiAgICB0aGlzLmludnVsblRpbWVyID0gMDtcbiAgICB0aGlzLnByZXZHYW1lcGFkSnVtcCA9IGZhbHNlO1xuICB9XG5cbiAgY3JlYXRlKCk6IHZvaWQge1xuICAgIGNvbnN0IGNmZyA9IHRoaXMuc3RhZ2VDZmc7XG5cbiAgICB0aGlzLnBoeXNpY3Mud29ybGQuc2V0Qm91bmRzKDAsIDAsIGNmZy53b3JsZFdpZHRoLCBjZmcud29ybGRIZWlnaHQpO1xuICAgIHRoaXMucGh5c2ljcy53b3JsZC5ncmF2aXR5LnkgPSBHUkFWSVRZX1k7XG5cbiAgICAvLyBTZWFtbGVzcyBwYXJhbGxheCBiYWNrZ3JvdW5kIGFuY2hvcmVkIHRvIGNhbWVyYSBzbyBpdCBmaWxscyAxMDAlIG9mIGFueSB2aWV3cG9ydC96b29tXG4gICAgY29uc3QgYmdUZXggPSB0aGlzLnRleHR1cmVzLmdldChjZmcuYmdLZXkpO1xuICAgIGNvbnN0IGJnU3JjID0gYmdUZXguZ2V0U291cmNlSW1hZ2UoKSBhcyBIVE1MSW1hZ2VFbGVtZW50IHwgdW5kZWZpbmVkO1xuICAgIGNvbnN0IGJnU2NhbGUgPSBiZ1NyYyAmJiBiZ1NyYy5oZWlnaHQgPiAwID8gY2ZnLndvcmxkSGVpZ2h0IC8gYmdTcmMuaGVpZ2h0IDogMC43MjtcbiAgICB0aGlzLmJnVGlsZSA9IHRoaXMuYWRkXG4gICAgICAudGlsZVNwcml0ZSgwLCAwLCBjZmcud29ybGRXaWR0aCwgY2ZnLndvcmxkSGVpZ2h0LCBjZmcuYmdLZXkpXG4gICAgICAuc2V0T3JpZ2luKDAuNSwgMC41KVxuICAgICAgLnNldFNjcm9sbEZhY3RvcigwLCAwKVxuICAgICAgLnNldFRpbGVTY2FsZShiZ1NjYWxlLCBiZ1NjYWxlKVxuICAgICAgLnNldERlcHRoKC0yMCk7XG5cbiAgICAvLyBTdWJ0bGUgYXRtb3NwaGVyaWMgdmlnbmV0dGUgZm9yIFN0YWdlIDNcbiAgICBpZiAoY2ZnLmlkID09PSAzKSB7XG4gICAgICB0aGlzLmFkZFxuICAgICAgICAucmVjdGFuZ2xlKGNmZy53b3JsZFdpZHRoIC8gMiwgY2ZnLndvcmxkSGVpZ2h0IC8gMiwgY2ZnLndvcmxkV2lkdGggKyAxNjAwLCBjZmcud29ybGRIZWlnaHQgKyA4MDAsIDB4MWEwYjJlLCAwLjI0KVxuICAgICAgICAuc2V0RGVwdGgoLTE1KTtcbiAgICB9XG5cbiAgICAvLyBCdWlsZCBzb2xpZCBncm91bmQgJiBwbGF0Zm9ybXNcbiAgICB0aGlzLnBsYXRmb3JtcyA9IHRoaXMucGh5c2ljcy5hZGQuc3RhdGljR3JvdXAoKTtcbiAgICB0aGlzLmJ1aWxkR3JvdW5kQW5kUGxhdGZvcm1zKGNmZyk7XG5cbiAgICAvLyBCdWlsZCBnb2FsIHByb3AgJiB0cmlnZ2VyIHpvbmVcbiAgICB0aGlzLmJ1aWxkR29hbChjZmcpO1xuXG4gICAgLy8gQnVpbGQgY29sbGVjdGlibGVzXG4gICAgdGhpcy5jb2xsZWN0aWJsZXNHcm91cCA9IHRoaXMucGh5c2ljcy5hZGQuZ3JvdXAoeyBhbGxvd0dyYXZpdHk6IGZhbHNlLCBpbW1vdmFibGU6IHRydWUgfSk7XG4gICAgdGhpcy5idWlsZENvbGxlY3RpYmxlcyhjZmcpO1xuXG4gICAgLy8gQnVpbGQgbW9uc3RlcnMgKFN0YWdlIDMpXG4gICAgdGhpcy5tb25zdGVyc0dyb3VwID0gdGhpcy5waHlzaWNzLmFkZC5ncm91cCgpO1xuICAgIHRoaXMuYnVpbGRNb25zdGVycyhjZmcpO1xuXG4gICAgLy8gQnVpbGQgUGxheWVyXG4gICAgdGhpcy5idWlsZFBsYXllcihjZmcpO1xuXG4gICAgLy8gUGh5c2ljcyBDb2xsaWRlcnMgJiBPdmVybGFwc1xuICAgIHRoaXMucGh5c2ljcy5hZGQuY29sbGlkZXIodGhpcy5wbGF5ZXIsIHRoaXMucGxhdGZvcm1zKTtcbiAgICB0aGlzLnBoeXNpY3MuYWRkLmNvbGxpZGVyKHRoaXMubW9uc3RlcnNHcm91cCwgdGhpcy5wbGF0Zm9ybXMpO1xuICAgIHRoaXMucGh5c2ljcy5hZGQub3ZlcmxhcChcbiAgICAgIHRoaXMucGxheWVyLFxuICAgICAgdGhpcy5jb2xsZWN0aWJsZXNHcm91cCxcbiAgICAgIHRoaXMuaGFuZGxlQ29sbGVjdEl0ZW0gYXMgUGhhc2VyLlR5cGVzLlBoeXNpY3MuQXJjYWRlLkFyY2FkZVBoeXNpY3NDYWxsYmFjayxcbiAgICAgIHVuZGVmaW5lZCxcbiAgICAgIHRoaXMsXG4gICAgKTtcbiAgICB0aGlzLnBoeXNpY3MuYWRkLm92ZXJsYXAoXG4gICAgICB0aGlzLnBsYXllcixcbiAgICAgIHRoaXMubW9uc3RlcnNHcm91cCxcbiAgICAgIHRoaXMuaGFuZGxlTW9uc3RlckhpdCBhcyBQaGFzZXIuVHlwZXMuUGh5c2ljcy5BcmNhZGUuQXJjYWRlUGh5c2ljc0NhbGxiYWNrLFxuICAgICAgdW5kZWZpbmVkLFxuICAgICAgdGhpcyxcbiAgICApO1xuICAgIHRoaXMucGh5c2ljcy5hZGQub3ZlcmxhcChcbiAgICAgIHRoaXMucGxheWVyLFxuICAgICAgdGhpcy5nb2FsWm9uZSxcbiAgICAgIHRoaXMuaGFuZGxlUmVhY2hHb2FsIGFzIFBoYXNlci5UeXBlcy5QaHlzaWNzLkFyY2FkZS5BcmNhZGVQaHlzaWNzQ2FsbGJhY2ssXG4gICAgICB1bmRlZmluZWQsXG4gICAgICB0aGlzLFxuICAgICk7XG5cbiAgICAvLyBJbnB1dCBzZXR1cFxuICAgIHRoaXMuc2V0dXBLZXlib2FyZCgpO1xuXG4gICAgLy8gQ2FtZXJhIGZvbGxvdyAmIHJlc3BvbnNpdmUgbGF5b3V0XG4gICAgdGhpcy5jYW1lcmFzLm1haW4uc2V0Qm91bmRzKDAsIDAsIGNmZy53b3JsZFdpZHRoLCBjZmcud29ybGRIZWlnaHQpO1xuICAgIHRoaXMuY2FtZXJhcy5tYWluLnN0YXJ0Rm9sbG93KHRoaXMucGxheWVyLCB0cnVlLCAwLjEyLCAwLjEyKTtcbiAgICB0aGlzLmNhbWVyYXMubWFpbi5zZXRGb2xsb3dPZmZzZXQoLTQwLCAyMCk7XG5cbiAgICB0aGlzLmFwcGx5UmVzcG9uc2l2ZUxheW91dCh0aGlzLnNjYWxlLndpZHRoLCB0aGlzLnNjYWxlLmhlaWdodCk7XG4gICAgdGhpcy5yZXNpemVIYW5kbGVyID0gKGdhbWVTaXplOiBQaGFzZXIuU3RydWN0cy5TaXplKSA9PiB7XG4gICAgICB0aGlzLmFwcGx5UmVzcG9uc2l2ZUxheW91dChnYW1lU2l6ZS53aWR0aCwgZ2FtZVNpemUuaGVpZ2h0KTtcbiAgICB9O1xuICAgIHRoaXMuc2NhbGUub24oJ3Jlc2l6ZScsIHRoaXMucmVzaXplSGFuZGxlcik7XG4gICAgdGhpcy5ldmVudHMub25jZSgnc2h1dGRvd24nLCAoKSA9PiB7XG4gICAgICBpZiAodGhpcy5yZXNpemVIYW5kbGVyKSB7XG4gICAgICAgIHRoaXMuc2NhbGUub2ZmKCdyZXNpemUnLCB0aGlzLnJlc2l6ZUhhbmRsZXIpO1xuICAgICAgICB0aGlzLnJlc2l6ZUhhbmRsZXIgPSB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBIVUQgY2FsbGJhY2tzICYgc3luY1xuICAgIGh1ZC5iaW5kQ2FsbGJhY2tzKHtcbiAgICAgIG9uUGxheTogKCkgPT4gdGhpcy5zdGFydEdhbWVwbGF5RnJvbVRpdGxlKCksXG4gICAgICBvbk5leHRTdGFnZTogKCkgPT4gdGhpcy5hZHZhbmNlVG9OZXh0U3RhZ2UoKSxcbiAgICAgIG9uUmV0cnlTdGFnZTogKCkgPT4gdGhpcy5yZXN0YXJ0Q3VycmVudFN0YWdlKCksXG4gICAgICBvblJldHVyblRpdGxlOiAoKSA9PiB0aGlzLnNjZW5lLnN0YXJ0KCdHYW1lU2NlbmUnLCB7IHN0YWdlSWQ6IDEsIG1vZGU6ICd0aXRsZScsIHNjb3JlOiAwIH0pLFxuICAgICAgb25QbGF5QWdhaW46ICgpID0+IHRoaXMuc2NlbmUuc3RhcnQoJ0dhbWVTY2VuZScsIHsgc3RhZ2VJZDogMSwgbW9kZTogJ3BsYXlpbmcnLCBzY29yZTogMCB9KSxcbiAgICAgIG9uUmVzdGFydFN0YWdlOiAoKSA9PiB0aGlzLnJlc3RhcnRDdXJyZW50U3RhZ2UoKSxcbiAgICB9KTtcbiAgICBodWQuc2V0UmVhZHlUb1BsYXkoKTtcbiAgICBodWQudXBkYXRlU3RhZ2VJbmZvKGNmZyk7XG4gICAgaHVkLnNldFNjcmVlbih0aGlzLnNjcmVlblN0YXRlKTtcbiAgICB0aGlzLnN5bmNIdWQoKTtcblxuICAgIGlmICh0aGlzLnNjcmVlblN0YXRlID09PSAncGxheWluZycpIHtcbiAgICAgIGdhbWVBdWRpby5wbGF5QmdtKGNmZy5iZ21LZXkpO1xuICAgICAgaHVkLnNob3dUb2FzdChjZmcuc2hvcnRPYmplY3RpdmUsIGNmZy5pZCA9PT0gMyA/ICdzcG9va3knIDogJ29rJywgMzIwMCk7XG4gICAgfVxuXG4gICAgLy8gUmVnaXN0ZXIgZGV0ZXJtaW5pc3RpYyB3aW5kb3cuZ2FtZSBoYW5kbGVcbiAgICB0aGlzLnJlZ2lzdGVyV2luZG93R2FtZUhhbmRsZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBhcHBseVJlc3BvbnNpdmVMYXlvdXQodmlld1c6IG51bWJlciwgdmlld0g6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGNhbSA9IHRoaXMuY2FtZXJhcy5tYWluO1xuICAgIGlmICghY2FtKSByZXR1cm47XG4gICAgY29uc3QgaXNQb3J0cmFpdCA9IHZpZXdIID4gdmlld1c7XG4gICAgY29uc3Qgem9vbSA9IGlzUG9ydHJhaXRcbiAgICAgID8gTWF0aC5tYXgoMC42OCwgTWF0aC5taW4odmlld1cgLyA1ODAsIHZpZXdIIC8gNzYwKSlcbiAgICAgIDogTWF0aC5tYXgoMC41NSwgdmlld0ggLyA3MjApO1xuICAgIGNhbS5zZXRab29tKHpvb20pO1xuICAgIGNhbS5zZXRWaWV3cG9ydCgwLCAwLCB2aWV3Vywgdmlld0gpO1xuXG4gICAgaWYgKHRoaXMuYmdUaWxlKSB7XG4gICAgICBjb25zdCB3b3JsZFZpZXdXID0gTWF0aC5jZWlsKHZpZXdXIC8gem9vbSkgKyA2NDtcbiAgICAgIGNvbnN0IHdvcmxkVmlld0ggPSBNYXRoLmNlaWwodmlld0ggLyB6b29tKSArIDY0O1xuICAgICAgdGhpcy5iZ1RpbGUuc2V0UG9zaXRpb24odmlld1cgLyAyLCB2aWV3SCAvIDIpO1xuICAgICAgdGhpcy5iZ1RpbGUuc2V0U2l6ZSh3b3JsZFZpZXdXLCB3b3JsZFZpZXdIKTtcbiAgICAgIGNvbnN0IGJnVGV4ID0gdGhpcy50ZXh0dXJlcy5nZXQodGhpcy5zdGFnZUNmZy5iZ0tleSk7XG4gICAgICBjb25zdCBiZ1NyYyA9IGJnVGV4Py5nZXRTb3VyY2VJbWFnZSgpIGFzIEhUTUxJbWFnZUVsZW1lbnQgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoYmdTcmMgJiYgYmdTcmMuaGVpZ2h0ID4gMCkge1xuICAgICAgICBjb25zdCBiZ1NjYWxlID0gd29ybGRWaWV3SCAvIGJnU3JjLmhlaWdodDtcbiAgICAgICAgdGhpcy5iZ1RpbGUuc2V0VGlsZVNjYWxlKGJnU2NhbGUsIGJnU2NhbGUpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGh1ZC5zZXRTY3JlZW4odGhpcy5zY3JlZW5TdGF0ZSk7XG4gIH1cblxuICBwcml2YXRlIGdldEFuaW1NZXRhKGFuaW1LZXk6IHN0cmluZyk6IEFuaW1NZXRhIHtcbiAgICBjb25zdCBjYWNoZWQgPSB0aGlzLmFuaW1NZXRhQ2FjaGUuZ2V0KGFuaW1LZXkpO1xuICAgIGlmIChjYWNoZWQpIHJldHVybiBjYWNoZWQ7XG5cbiAgICBjb25zdCBqc29uID0gdGhpcy5jYWNoZS5qc29uLmdldChgJHthbmltS2V5fV9fYW5pbXNgKSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB8IHVuZGVmaW5lZDtcbiAgICBjb25zdCBtZXRhOiBBbmltTWV0YSA9IHtcbiAgICAgIG9yaWdpbjogQXJyYXkuaXNBcnJheShqc29uPy5vcmlnaW4pICYmIGpzb24ub3JpZ2luLmxlbmd0aCA+PSAyXG4gICAgICAgID8gW051bWJlcihqc29uLm9yaWdpblswXSksIE51bWJlcihqc29uLm9yaWdpblsxXSldXG4gICAgICAgIDogWzAuNSwgMS4wXSxcbiAgICAgIHRleHR1cmVTaXplOiBBcnJheS5pc0FycmF5KGpzb24/LnRleHR1cmVTaXplKSAmJiBqc29uLnRleHR1cmVTaXplLmxlbmd0aCA+PSAyXG4gICAgICAgID8gW051bWJlcihqc29uLnRleHR1cmVTaXplWzBdKSwgTnVtYmVyKGpzb24udGV4dHVyZVNpemVbMV0pXVxuICAgICAgICA6IFsxMjgsIDEyOF0sXG4gICAgICBjeWNsZVNlY29uZHM6IHR5cGVvZiBqc29uPy5jeWNsZVNlY29uZHMgPT09ICdudW1iZXInID8ganNvbi5jeWNsZVNlY29uZHMgOiB1bmRlZmluZWQsXG4gICAgICBzdHJpZGVIZWlnaHRzOiB0eXBlb2YganNvbj8uc3RyaWRlSGVpZ2h0cyA9PT0gJ251bWJlcicgPyBqc29uLnN0cmlkZUhlaWdodHMgOiB1bmRlZmluZWQsXG4gICAgfTtcbiAgICB0aGlzLmFuaW1NZXRhQ2FjaGUuc2V0KGFuaW1LZXksIG1ldGEpO1xuICAgIHJldHVybiBtZXRhO1xuICB9XG5cbiAgcHJpdmF0ZSBoYXNBbmltKGFuaW1LZXk6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLmFuaW1zLmV4aXN0cyhhbmltS2V5KSAmJiB0aGlzLnRleHR1cmVzLmV4aXN0cyhgJHthbmltS2V5fV9fZjAwMGApO1xuICB9XG5cbiAgcHJpdmF0ZSBzeW5jQW5pbWF0ZWRCb2R5T2Zmc2V0KFxuICAgIHNwcml0ZTogUGhhc2VyLlBoeXNpY3MuQXJjYWRlLlNwcml0ZSxcbiAgICBhbmltS2V5OiBzdHJpbmcsXG4gICAgYm9keVc6IG51bWJlcixcbiAgICBib2R5SDogbnVtYmVyLFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBib2R5ID0gc3ByaXRlLmJvZHkgYXMgUGhhc2VyLlBoeXNpY3MuQXJjYWRlLkJvZHkgfCBudWxsO1xuICAgIGlmICghYm9keSkgcmV0dXJuO1xuICAgIGNvbnN0IG1ldGEgPSB0aGlzLmdldEFuaW1NZXRhKGFuaW1LZXkpO1xuICAgIHNwcml0ZS5zZXRPcmlnaW4obWV0YS5vcmlnaW5bMF0sIG1ldGEub3JpZ2luWzFdKTtcbiAgICBjb25zdCBmcmFtZVcgPSBzcHJpdGUuZnJhbWU/LndpZHRoIHx8IG1ldGEudGV4dHVyZVNpemVbMF0gfHwgc3ByaXRlLndpZHRoO1xuICAgIGNvbnN0IGZyYW1lSCA9IHNwcml0ZS5mcmFtZT8uaGVpZ2h0IHx8IG1ldGEudGV4dHVyZVNpemVbMV0gfHwgc3ByaXRlLmhlaWdodDtcbiAgICBib2R5LnNldFNpemUoYm9keVcsIGJvZHlILCBmYWxzZSk7XG4gICAgYm9keS5zZXRPZmZzZXQoKGZyYW1lVyAtIGJvZHlXKSAvIDIsIG1ldGEub3JpZ2luWzFdICogZnJhbWVIIC0gYm9keUgpO1xuICB9XG5cbiAgcHJpdmF0ZSBwbGF5UGxheWVyQW5pbShhbmltS2V5OiBzdHJpbmcsIGZvcmNlID0gZmFsc2UpOiB2b2lkIHtcbiAgICBpZiAoIWZvcmNlICYmIHRoaXMuY3VycmVudFBsYXllckFuaW0gPT09IGFuaW1LZXkpIHJldHVybjtcbiAgICB0aGlzLmN1cnJlbnRQbGF5ZXJBbmltID0gYW5pbUtleTtcblxuICAgIGlmICh0aGlzLmhhc0FuaW0oYW5pbUtleSkpIHtcbiAgICAgIHRoaXMucGxheWVyLnBsYXkoYW5pbUtleSwgdHJ1ZSk7XG4gICAgICB0aGlzLnN5bmNBbmltYXRlZEJvZHlPZmZzZXQodGhpcy5wbGF5ZXIsIGFuaW1LZXksIFBMQVlFUl9CT0RZX1csIFBMQVlFUl9CT0RZX0gpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLnBsYXllci5zZXRUZXh0dXJlKCdwcm9mZXNzb3JfaWRsZV9mYWxsYmFjaycpO1xuICAgICAgdGhpcy5wbGF5ZXIuc2V0T3JpZ2luKDAuNSwgMS4wKTtcbiAgICAgIGNvbnN0IGJvZHkgPSB0aGlzLnBsYXllci5ib2R5IGFzIFBoYXNlci5QaHlzaWNzLkFyY2FkZS5Cb2R5O1xuICAgICAgYm9keS5zZXRTaXplKFBMQVlFUl9CT0RZX1csIFBMQVlFUl9CT0RZX0gsIGZhbHNlKTtcbiAgICAgIGJvZHkuc2V0T2Zmc2V0KCh0aGlzLnBsYXllci53aWR0aCAtIFBMQVlFUl9CT0RZX1cpIC8gMiwgdGhpcy5wbGF5ZXIuaGVpZ2h0IC0gUExBWUVSX0JPRFlfSCk7XG4gICAgfVxuXG4gICAgaWYgKGFuaW1LZXkgIT09ICdwcm9mX3dhbGsnICYmIGFuaW1LZXkgIT09ICdwcm9mX3J1bicpIHtcbiAgICAgIHRoaXMucGxheWVyLmFuaW1zLnRpbWVTY2FsZSA9IDE7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBidWlsZEdyb3VuZEFuZFBsYXRmb3JtcyhjZmc6IFN0YWdlQ29uZmlnKTogdm9pZCB7XG4gICAgY29uc3QgZ3JvdW5kSCA9IGNmZy53b3JsZEhlaWdodCAtIGNmZy5ncm91bmRZO1xuXG4gICAgLy8gVmlzdWFsIHN0eWxlZCBmbG9vciBzdHJpcFxuICAgIGNvbnN0IGZsb29yR2Z4ID0gdGhpcy5hZGQuZ3JhcGhpY3MoKS5zZXREZXB0aCgyKTtcbiAgICBmbG9vckdmeC5maWxsU3R5bGUoY2ZnLmZsb29yQm9keUNvbG9yLCAxKTtcbiAgICBmbG9vckdmeC5maWxsUmVjdCgwLCBjZmcuZ3JvdW5kWSwgY2ZnLndvcmxkV2lkdGgsIGdyb3VuZEgpO1xuICAgIGZsb29yR2Z4LmZpbGxTdHlsZShjZmcuZmxvb3JUb3BDb2xvciwgMSk7XG4gICAgZmxvb3JHZnguZmlsbFJlY3QoMCwgY2ZnLmdyb3VuZFksIGNmZy53b3JsZFdpZHRoLCAyMCk7XG4gICAgZmxvb3JHZnguZmlsbFN0eWxlKGNmZy5mbG9vckFjY2VudENvbG9yLCAxKTtcbiAgICBmbG9vckdmeC5maWxsUmVjdCgwLCBjZmcuZ3JvdW5kWSArIDMsIGNmZy53b3JsZFdpZHRoLCA2KTtcbiAgICBmbG9vckdmeC5saW5lU3R5bGUoNCwgMHgyNDE5MTIsIDEpO1xuICAgIGZsb29yR2Z4LmJlZ2luUGF0aCgpO1xuICAgIGZsb29yR2Z4Lm1vdmVUbygwLCBjZmcuZ3JvdW5kWSk7XG4gICAgZmxvb3JHZngubGluZVRvKGNmZy53b3JsZFdpZHRoLCBjZmcuZ3JvdW5kWSk7XG4gICAgZmxvb3JHZnguc3Ryb2tlUGF0aCgpO1xuXG4gICAgLy8gRGVjb3JhdGl2ZSBmbG9vciB0aWxlcyAvIGdyYXNzIHR1ZnRzIGV2ZXJ5IDE0MHB4XG4gICAgZm9yIChsZXQgeCA9IDQwOyB4IDwgY2ZnLndvcmxkV2lkdGg7IHggKz0gMTQwKSB7XG4gICAgICBmbG9vckdmeC5maWxsU3R5bGUoMHhmZmZmZmYsIDAuMDgpO1xuICAgICAgZmxvb3JHZnguZmlsbFJvdW5kZWRSZWN0KHgsIGNmZy5ncm91bmRZICsgMjgsIDk2LCAxNiwgNik7XG4gICAgfVxuXG4gICAgLy8gU29saWQgZ3JvdW5kIHBoeXNpY3MgY29sbGlkZXJcbiAgICBjb25zdCBncm91bmRab25lID0gdGhpcy5hZGQucmVjdGFuZ2xlKFxuICAgICAgY2ZnLndvcmxkV2lkdGggLyAyLFxuICAgICAgY2ZnLmdyb3VuZFkgKyBncm91bmRIIC8gMixcbiAgICAgIGNmZy53b3JsZFdpZHRoLFxuICAgICAgZ3JvdW5kSCxcbiAgICAgIDB4MDAwMDAwLFxuICAgICAgMCxcbiAgICApO1xuICAgIHRoaXMucGxhdGZvcm1zLmFkZChncm91bmRab25lKTtcbiAgICAoZ3JvdW5kWm9uZS5ib2R5IGFzIFBoYXNlci5QaHlzaWNzLkFyY2FkZS5TdGF0aWNCb2R5KS51cGRhdGVGcm9tR2FtZU9iamVjdCgpO1xuXG4gICAgLy8gUGxhdGZvcm1zICYgT2JzdGFjbGVzXG4gICAgZm9yIChjb25zdCBwIG9mIGNmZy5wbGF0Zm9ybXMpIHtcbiAgICAgIGlmIChwLmtpbmQgPT09ICdsZWRnZScpIHtcbiAgICAgICAgY29uc3QgZyA9IHRoaXMuYWRkLmdyYXBoaWNzKCkuc2V0RGVwdGgoNCk7XG4gICAgICAgIGcuZmlsbFN0eWxlKGNmZy5sZWRnZUJvZHlDb2xvciwgMSk7XG4gICAgICAgIGcuZmlsbFJvdW5kZWRSZWN0KHAueCAtIHAudyAvIDIsIHAueSwgcC53LCBwLmgsIDkpO1xuICAgICAgICBnLmZpbGxTdHlsZShjZmcubGVkZ2VUb3BDb2xvciwgMSk7XG4gICAgICAgIGcuZmlsbFJvdW5kZWRSZWN0KHAueCAtIHAudyAvIDIsIHAueSwgcC53LCAxMSwgeyB0bDogOSwgdHI6IDksIGJsOiAyLCBicjogMiB9KTtcbiAgICAgICAgZy5saW5lU3R5bGUoMywgMHgyNDE5MTIsIDEpO1xuICAgICAgICBnLnN0cm9rZVJvdW5kZWRSZWN0KHAueCAtIHAudyAvIDIsIHAueSwgcC53LCBwLmgsIDkpO1xuXG4gICAgICAgIGNvbnN0IGNvbGxpZGVyID0gdGhpcy5hZGQucmVjdGFuZ2xlKHAueCwgcC55ICsgcC5oIC8gMiwgcC53LCBwLmgsIDB4MDAwMDAwLCAwKTtcbiAgICAgICAgdGhpcy5wbGF0Zm9ybXMuYWRkKGNvbGxpZGVyKTtcbiAgICAgICAgKGNvbGxpZGVyLmJvZHkgYXMgUGhhc2VyLlBoeXNpY3MuQXJjYWRlLlN0YXRpY0JvZHkpLnVwZGF0ZUZyb21HYW1lT2JqZWN0KCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCB0ZXhLZXkgPVxuICAgICAgICAgIHAua2luZCA9PT0gJ2NyYXRlJ1xuICAgICAgICAgICAgPyAncHJvcF9jcmF0ZSdcbiAgICAgICAgICAgIDogcC5raW5kID09PSAnYmVuY2gnXG4gICAgICAgICAgICAgID8gJ3Byb3BfYmVuY2gnXG4gICAgICAgICAgICAgIDogJ3Byb3BfbG9ja2VyJztcbiAgICAgICAgY29uc3QgaW1nID0gdGhpcy5hZGQuaW1hZ2UocC54LCBwLnksIHRleEtleSkuc2V0T3JpZ2luKDAuNSwgMSkuc2V0RGVwdGgoNCk7XG4gICAgICAgIGNvbnN0IHNjYWxlID0gTWF0aC5taW4ocC53IC8gaW1nLndpZHRoLCBwLmggLyBpbWcuaGVpZ2h0KSAqIDEuMTI7XG4gICAgICAgIGltZy5zZXRTY2FsZShzY2FsZSk7XG5cbiAgICAgICAgLy8gVGlnaHQgQUFCQiBjb2xsaWRlciBtYXRjaGluZyB2aXN1YWwgb2JzdGFjbGVcbiAgICAgICAgY29uc3QgY29sVyA9IHAudyAqIDAuODg7XG4gICAgICAgIGNvbnN0IGNvbEggPSBwLmggKiAwLjg4O1xuICAgICAgICBjb25zdCBjb2xsaWRlciA9IHRoaXMuYWRkLnJlY3RhbmdsZShwLngsIHAueSAtIGNvbEggLyAyLCBjb2xXLCBjb2xILCAweDAwMDAwMCwgMCk7XG4gICAgICAgIHRoaXMucGxhdGZvcm1zLmFkZChjb2xsaWRlcik7XG4gICAgICAgIChjb2xsaWRlci5ib2R5IGFzIFBoYXNlci5QaHlzaWNzLkFyY2FkZS5TdGF0aWNCb2R5KS51cGRhdGVGcm9tR2FtZU9iamVjdCgpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRHb2FsKGNmZzogU3RhZ2VDb25maWcpOiB2b2lkIHtcbiAgICBjb25zdCBpc0Rvb3IgPSBjZmcuZ29hbFByb3BLZXkgIT09ICdwcm9wX2NvbXBvc3Rlcic7XG4gICAgdGhpcy5nb2FsU3ByaXRlID0gdGhpcy5hZGRcbiAgICAgIC5pbWFnZShjZmcuZ29hbFgsIGNmZy5ncm91bmRZICsgMiwgY2ZnLmdvYWxQcm9wS2V5KVxuICAgICAgLnNldE9yaWdpbigwLjUsIDEpXG4gICAgICAuc2V0RGVwdGgoNSk7XG4gICAgY29uc3QgdGFyZ2V0SCA9IGlzRG9vciA/IDE3NiA6IDEyNDtcbiAgICBjb25zdCBzY2FsZSA9IHRhcmdldEggLyB0aGlzLmdvYWxTcHJpdGUuaGVpZ2h0O1xuICAgIHRoaXMuZ29hbFNwcml0ZS5zZXRTY2FsZShzY2FsZSk7XG5cbiAgICAvLyBHb2FsIHNpZ24gbGFiZWxcbiAgICBjb25zdCBsYWJlbFkgPSBjZmcuZ3JvdW5kWSAtIHRhcmdldEggLSAyMjtcbiAgICB0aGlzLmFkZFxuICAgICAgLnRleHQoY2ZnLmdvYWxYLCBsYWJlbFksIGNmZy5nb2FsTGFiZWwsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ0xpbGl0YU9uZSwgc2Fucy1zZXJpZicsXG4gICAgICAgIGZvbnRTaXplOiAnMThweCcsXG4gICAgICAgIGNvbG9yOiAnI2ZmZmZmZicsXG4gICAgICAgIGJhY2tncm91bmRDb2xvcjogJyMyYjFkMTQnLFxuICAgICAgICBwYWRkaW5nOiB7IHg6IDEwLCB5OiA0IH0sXG4gICAgICB9KVxuICAgICAgLnNldE9yaWdpbigwLjUpXG4gICAgICAuc2V0RGVwdGgoNik7XG5cbiAgICAvLyBGbG9hdGluZyBkaXJlY3Rpb25hbCBiZWFjb24gYXJyb3dcbiAgICB0aGlzLmdvYWxBcnJvdyA9IHRoaXMuYWRkXG4gICAgICAudGV4dChjZmcuZ29hbFgsIGxhYmVsWSAtIDMwLCAnXHUyQjA3Jywge1xuICAgICAgICBmb250RmFtaWx5OiAnTGlsaXRhT25lLCBzYW5zLXNlcmlmJyxcbiAgICAgICAgZm9udFNpemU6ICcyOHB4JyxcbiAgICAgICAgY29sb3I6ICcjZmZkNTRmJyxcbiAgICAgICAgc3Ryb2tlOiAnIzJiMWQxNCcsXG4gICAgICAgIHN0cm9rZVRoaWNrbmVzczogNSxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDAuNSlcbiAgICAgIC5zZXREZXB0aCg3KVxuICAgICAgLnNldFZpc2libGUodGhpcy5taXNzaW9uQ29tcGxldGUpO1xuXG4gICAgdGhpcy50d2VlbnMuYWRkKHtcbiAgICAgIHRhcmdldHM6IHRoaXMuZ29hbEFycm93LFxuICAgICAgeTogbGFiZWxZIC0gMTgsXG4gICAgICBkdXJhdGlvbjogNTUwLFxuICAgICAgeW95bzogdHJ1ZSxcbiAgICAgIHJlcGVhdDogLTEsXG4gICAgICBlYXNlOiAnU2luZS5lYXNlSW5PdXQnLFxuICAgIH0pO1xuXG4gICAgaWYgKGNmZy5yZXF1aXJlc0FsbEl0ZW1zKSB7XG4gICAgICB0aGlzLmdvYWxMb2NrQmFkZ2UgPSB0aGlzLmFkZFxuICAgICAgICAudGV4dChjZmcuZ29hbFgsIGNmZy5ncm91bmRZIC0gdGFyZ2V0SCAqIDAuNTIsICdcdUQ4M0RcdUREMTInLCB7XG4gICAgICAgICAgZm9udFNpemU6ICczNHB4JyxcbiAgICAgICAgfSlcbiAgICAgICAgLnNldE9yaWdpbigwLjUpXG4gICAgICAgIC5zZXREZXB0aCg4KTtcbiAgICB9XG5cbiAgICB0aGlzLmdvYWxab25lID0gdGhpcy5hZGQuem9uZShjZmcuZ29hbFgsIGNmZy5ncm91bmRZIC0gdGFyZ2V0SCAvIDIsIDEwMCwgdGFyZ2V0SCk7XG4gICAgdGhpcy5waHlzaWNzLmFkZC5leGlzdGluZyh0aGlzLmdvYWxab25lLCB0cnVlKTtcbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRDb2xsZWN0aWJsZXMoY2ZnOiBTdGFnZUNvbmZpZyk6IHZvaWQge1xuICAgIGZvciAoY29uc3QgZGVmIG9mIGNmZy5jb2xsZWN0aWJsZXMpIHtcbiAgICAgIGNvbnN0IHRleCA9IENPTExFQ1RJQkxFX1RFWFRVUkVTW2RlZi5raW5kXSA/PyAnaXRlbV9sZWF2ZXMnO1xuICAgICAgY29uc3QgaXRlbSA9IHRoaXMucGh5c2ljcy5hZGQuc3ByaXRlKGRlZi54LCBkZWYueSwgdGV4KS5zZXREZXB0aCg3KTtcbiAgICAgIHRoaXMuY29sbGVjdGlibGVzR3JvdXAuYWRkKGl0ZW0pO1xuICAgICAgY29uc3QgYm9keSA9IGl0ZW0uYm9keSBhcyBQaGFzZXIuUGh5c2ljcy5BcmNhZGUuQm9keTtcbiAgICAgIGJvZHkuc2V0QWxsb3dHcmF2aXR5KGZhbHNlKTtcbiAgICAgIGJvZHkuc2V0SW1tb3ZhYmxlKHRydWUpO1xuXG4gICAgICBjb25zdCB0YXJnZXRTaXplID0gZGVmLmtpbmQuc3RhcnRzV2l0aCgncGhvdG9fJykgPyA1NCA6IDUwO1xuICAgICAgY29uc3Qgc2NhbGUgPSB0YXJnZXRTaXplIC8gTWF0aC5tYXgoaXRlbS53aWR0aCwgaXRlbS5oZWlnaHQpO1xuICAgICAgaXRlbS5zZXRTY2FsZShzY2FsZSk7XG4gICAgICBib2R5LnNldFNpemUoaXRlbS53aWR0aCAqIDAuOCwgaXRlbS5oZWlnaHQgKiAwLjgsIHRydWUpO1xuICAgICAgaXRlbS5zZXREYXRhKCdkZWYnLCBkZWYpO1xuICAgICAgaXRlbS5zZXREYXRhKCdjb2xsZWN0ZWQnLCBmYWxzZSk7XG5cbiAgICAgIC8vIEdlbnRsZSBib2JiaW5nIGFuaW1hdGlvblxuICAgICAgdGhpcy50d2VlbnMuYWRkKHtcbiAgICAgICAgdGFyZ2V0czogaXRlbSxcbiAgICAgICAgeTogZGVmLnkgLSA4LFxuICAgICAgICBkdXJhdGlvbjogODUwICsgKGRlZi54ICUgMzAwKSxcbiAgICAgICAgeW95bzogdHJ1ZSxcbiAgICAgICAgcmVwZWF0OiAtMSxcbiAgICAgICAgZWFzZTogJ1NpbmUuZWFzZUluT3V0JyxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgYnVpbGRNb25zdGVycyhjZmc6IFN0YWdlQ29uZmlnKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBkZWYgb2YgY2ZnLm1vbnN0ZXJzKSB7XG4gICAgICBjb25zdCBpbml0aWFsQW5pbSA9XG4gICAgICAgIGRlZi5raW5kID09PSAncGF0cm9sJ1xuICAgICAgICAgID8gJ3BhdHJvbF93YWxrJ1xuICAgICAgICAgIDogZGVmLmtpbmQgPT09ICdjaGFzZXInXG4gICAgICAgICAgICA/ICdjaGFzZXJfZmx5J1xuICAgICAgICAgICAgOiAndHVycmV0X2lkbGUnO1xuICAgICAgY29uc3QgZmFsbGJhY2tUZXggPVxuICAgICAgICBkZWYua2luZCA9PT0gJ3BhdHJvbCdcbiAgICAgICAgICA/ICdtb25zdGVyX3BhdHJvbF9mYWxsYmFjaydcbiAgICAgICAgICA6IGRlZi5raW5kID09PSAnY2hhc2VyJ1xuICAgICAgICAgICAgPyAnbW9uc3Rlcl9jaGFzZXJfZmFsbGJhY2snXG4gICAgICAgICAgICA6ICdtb25zdGVyX3R1cnJldF9mYWxsYmFjayc7XG5cbiAgICAgIGNvbnN0IHN0YXJ0VGV4ID0gdGhpcy5oYXNBbmltKGluaXRpYWxBbmltKSA/IGAke2luaXRpYWxBbmltfV9fZjAwMGAgOiBmYWxsYmFja1RleDtcbiAgICAgIGNvbnN0IHNwcml0ZSA9IHRoaXMucGh5c2ljcy5hZGQuc3ByaXRlKGRlZi54LCBkZWYueSwgc3RhcnRUZXgpLnNldERlcHRoKDkpO1xuICAgICAgdGhpcy5tb25zdGVyc0dyb3VwLmFkZChzcHJpdGUpO1xuXG4gICAgICBjb25zdCBib2R5ID0gc3ByaXRlLmJvZHkgYXMgUGhhc2VyLlBoeXNpY3MuQXJjYWRlLkJvZHk7XG4gICAgICBib2R5LnNldENvbGxpZGVXb3JsZEJvdW5kcyh0cnVlKTtcblxuICAgICAgY29uc3QgYm9keVcgPSBkZWYua2luZCA9PT0gJ3BhdHJvbCcgPyA0NiA6IGRlZi5raW5kID09PSAnY2hhc2VyJyA/IDU2IDogNTg7XG4gICAgICBjb25zdCBib2R5SCA9IGRlZi5raW5kID09PSAncGF0cm9sJyA/IDg0IDogZGVmLmtpbmQgPT09ICdjaGFzZXInID8gNjggOiA2NjtcblxuICAgICAgaWYgKGRlZi5raW5kID09PSAnY2hhc2VyJykge1xuICAgICAgICBib2R5LnNldEFsbG93R3Jhdml0eShmYWxzZSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBib2R5LnNldEFsbG93R3Jhdml0eSh0cnVlKTtcbiAgICAgIH1cblxuICAgICAgaWYgKHRoaXMuaGFzQW5pbShpbml0aWFsQW5pbSkpIHtcbiAgICAgICAgc3ByaXRlLnBsYXkoaW5pdGlhbEFuaW0pO1xuICAgICAgICB0aGlzLnN5bmNBbmltYXRlZEJvZHlPZmZzZXQoc3ByaXRlLCBpbml0aWFsQW5pbSwgYm9keVcsIGJvZHlIKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHNwcml0ZS5zZXRPcmlnaW4oMC41LCAxLjApO1xuICAgICAgICBib2R5LnNldFNpemUoYm9keVcsIGJvZHlILCBmYWxzZSk7XG4gICAgICAgIGJvZHkuc2V0T2Zmc2V0KChzcHJpdGUud2lkdGggLSBib2R5VykgLyAyLCBzcHJpdGUuaGVpZ2h0IC0gYm9keUgpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBydW50aW1lOiBNb25zdGVyUnVudGltZSA9IHtcbiAgICAgICAgZGVmLFxuICAgICAgICBzcHJpdGUsXG4gICAgICAgIGRpcjogZGVmLmtpbmQgPT09ICdwYXRyb2wnID8gMSA6IC0xLFxuICAgICAgICBob21lWDogZGVmLngsXG4gICAgICAgIGhvbWVZOiBkZWYueSxcbiAgICAgICAgYXR0YWNrQ29vbGRvd246IDAsXG4gICAgICAgIGF0dGFja2luZ1RpbWVyOiAwLFxuICAgICAgICBjdXJyZW50QW5pbTogaW5pdGlhbEFuaW0sXG4gICAgICB9O1xuICAgICAgc3ByaXRlLnNldERhdGEoJ21vbnN0ZXInLCBydW50aW1lKTtcbiAgICAgIHRoaXMubW9uc3RlcnMucHVzaChydW50aW1lKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkUGxheWVyKGNmZzogU3RhZ2VDb25maWcpOiB2b2lkIHtcbiAgICBjb25zdCBzdGFydFRleCA9IHRoaXMuaGFzQW5pbSgncHJvZl9pZGxlJykgPyAncHJvZl9pZGxlX19mMDAwJyA6ICdwcm9mZXNzb3JfaWRsZV9mYWxsYmFjayc7XG4gICAgdGhpcy5wbGF5ZXIgPSB0aGlzLnBoeXNpY3MuYWRkLnNwcml0ZShjZmcucGxheWVyU3RhcnRYLCBjZmcuZ3JvdW5kWSwgc3RhcnRUZXgpLnNldERlcHRoKDEwKTtcbiAgICBjb25zdCBib2R5ID0gdGhpcy5wbGF5ZXIuYm9keSBhcyBQaGFzZXIuUGh5c2ljcy5BcmNhZGUuQm9keTtcbiAgICBib2R5LnNldENvbGxpZGVXb3JsZEJvdW5kcyh0cnVlKTtcbiAgICBib2R5LnNldE1heFZlbG9jaXR5KDQyMCwgOTgwKTtcblxuICAgIHRoaXMucGxheVBsYXllckFuaW0oJ3Byb2ZfaWRsZScsIHRydWUpO1xuICAgIGNvbnN0IHN5bmNQbGF5ZXJCb2R5ID0gKCkgPT4ge1xuICAgICAgaWYgKHRoaXMuY3VycmVudFBsYXllckFuaW0gJiYgdGhpcy5oYXNBbmltKHRoaXMuY3VycmVudFBsYXllckFuaW0pKSB7XG4gICAgICAgIHRoaXMuc3luY0FuaW1hdGVkQm9keU9mZnNldCh0aGlzLnBsYXllciwgdGhpcy5jdXJyZW50UGxheWVyQW5pbSwgUExBWUVSX0JPRFlfVywgUExBWUVSX0JPRFlfSCk7XG4gICAgICB9XG4gICAgfTtcbiAgICB0aGlzLnBsYXllci5vbignYW5pbWF0aW9uc3RhcnQnLCBzeW5jUGxheWVyQm9keSk7XG4gICAgdGhpcy5wbGF5ZXIub24oJ2FuaW1hdGlvbnVwZGF0ZScsIHN5bmNQbGF5ZXJCb2R5KTtcbiAgfVxuXG4gIHByaXZhdGUgc2V0dXBLZXlib2FyZCgpOiB2b2lkIHtcbiAgICBjb25zdCBrYiA9IHRoaXMuaW5wdXQua2V5Ym9hcmQ7XG4gICAgaWYgKCFrYikgcmV0dXJuO1xuICAgIHRoaXMua2V5cyA9IHtcbiAgICAgIGxlZnQ6IGtiLmFkZEtleShQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5Q29kZXMuTEVGVCksXG4gICAgICByaWdodDoga2IuYWRkS2V5KFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXlDb2Rlcy5SSUdIVCksXG4gICAgICBhOiBrYi5hZGRLZXkoUGhhc2VyLklucHV0LktleWJvYXJkLktleUNvZGVzLkEpLFxuICAgICAgZDoga2IuYWRkS2V5KFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXlDb2Rlcy5EKSxcbiAgICAgIHc6IGtiLmFkZEtleShQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5Q29kZXMuVyksXG4gICAgICB1cDoga2IuYWRkS2V5KFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXlDb2Rlcy5VUCksXG4gICAgICBzcGFjZToga2IuYWRkS2V5KFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXlDb2Rlcy5TUEFDRSksXG4gICAgICBzaGlmdDoga2IuYWRkS2V5KFBoYXNlci5JbnB1dC5LZXlib2FyZC5LZXlDb2Rlcy5TSElGVCksXG4gICAgICByOiBrYi5hZGRLZXkoUGhhc2VyLklucHV0LktleWJvYXJkLktleUNvZGVzLlIpLFxuICAgICAgZW50ZXI6IGtiLmFkZEtleShQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuS2V5Q29kZXMuRU5URVIpLFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHN0YXJ0R2FtZXBsYXlGcm9tVGl0bGUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuc2NyZWVuU3RhdGUgIT09ICd0aXRsZScpIHJldHVybjtcbiAgICB0aGlzLnNjcmVlblN0YXRlID0gJ3BsYXlpbmcnO1xuICAgIGh1ZC5zZXRTY3JlZW4oJ3BsYXlpbmcnKTtcbiAgICBnYW1lQXVkaW8udW5sb2NrKCk7XG4gICAgZ2FtZUF1ZGlvLnBsYXlCZ20odGhpcy5zdGFnZUNmZy5iZ21LZXkpO1xuICAgIGh1ZC5zaG93VG9hc3QodGhpcy5zdGFnZUNmZy5zaG9ydE9iamVjdGl2ZSwgJ29rJywgMzIwMCk7XG4gICAgdGhpcy5zeW5jSHVkKCk7XG4gIH1cblxuICBwcml2YXRlIHJlc3RhcnRDdXJyZW50U3RhZ2UoKTogdm9pZCB7XG4gICAgdGhpcy5zY2VuZS5zdGFydCgnR2FtZVNjZW5lJywge1xuICAgICAgc3RhZ2VJZDogdGhpcy5zdGFnZUlkLFxuICAgICAgbW9kZTogJ3BsYXlpbmcnLFxuICAgICAgc2NvcmU6IE1hdGgubWF4KDAsIHRoaXMuc2NvcmUgLSB0aGlzLmNvbGxlY3RlZENvdW50ICogMTAwKSxcbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgYWR2YW5jZVRvTmV4dFN0YWdlKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnN0YWdlSWQgPCAzKSB7XG4gICAgICBjb25zdCBuZXh0ID0gKHRoaXMuc3RhZ2VJZCArIDEpIGFzIFN0YWdlSWQ7XG4gICAgICB0aGlzLnNjZW5lLnN0YXJ0KCdHYW1lU2NlbmUnLCB7XG4gICAgICAgIHN0YWdlSWQ6IG5leHQsXG4gICAgICAgIG1vZGU6ICdwbGF5aW5nJyxcbiAgICAgICAgc2NvcmU6IHRoaXMuc2NvcmUsXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGhhbmRsZUNvbGxlY3RJdGVtKFxuICAgIF9wbGF5ZXJPYmo6IFBoYXNlci5HYW1lT2JqZWN0cy5HYW1lT2JqZWN0LFxuICAgIGl0ZW1PYmo6IFBoYXNlci5HYW1lT2JqZWN0cy5HYW1lT2JqZWN0LFxuICApOiB2b2lkIHtcbiAgICBpZiAodGhpcy5zY3JlZW5TdGF0ZSAhPT0gJ3BsYXlpbmcnKSByZXR1cm47XG4gICAgY29uc3QgaXRlbSA9IGl0ZW1PYmogYXMgUGhhc2VyLlBoeXNpY3MuQXJjYWRlLlNwcml0ZTtcbiAgICBpZiAoIWl0ZW0uYWN0aXZlIHx8IGl0ZW0uZ2V0RGF0YSgnY29sbGVjdGVkJykpIHJldHVybjtcblxuICAgIGNvbnN0IGRlZiA9IGl0ZW0uZ2V0RGF0YSgnZGVmJykgYXMgQ29sbGVjdGlibGVEZWY7XG4gICAgaXRlbS5zZXREYXRhKCdjb2xsZWN0ZWQnLCB0cnVlKTtcbiAgICBjb25zdCBpeCA9IGl0ZW0ueDtcbiAgICBjb25zdCBpeSA9IGl0ZW0ueTtcbiAgICBpdGVtLmRlc3Ryb3koKTtcblxuICAgIHRoaXMuY29sbGVjdGVkQ291bnQgKz0gMTtcbiAgICB0aGlzLnNjb3JlICs9IGRlZi5wb2ludHM7XG4gICAgdGhpcy5lbmVyZ3kgPSBNYXRoLm1pbigxMDAsIHRoaXMuZW5lcmd5ICsgMTgpO1xuXG4gICAgY29uc3QgaXNQaG90byA9IGRlZi5raW5kLnN0YXJ0c1dpdGgoJ3Bob3RvXycpO1xuICAgIGdhbWVBdWRpby5wbGF5U2Z4KGlzUGhvdG8gPyAnc2Z4X3Bob3RvJyA6ICdzZnhfY29sbGVjdCcpO1xuICAgIG5hdmlnYXRvci52aWJyYXRlPy4oMTIpO1xuXG4gICAgLy8gUGxheSBicmllZiBjb2xsZWN0IGFuaW1hdGlvbiB3aGVuIG9uIGdyb3VuZFxuICAgIGNvbnN0IGJvZHkgPSB0aGlzLnBsYXllci5ib2R5IGFzIFBoYXNlci5QaHlzaWNzLkFyY2FkZS5Cb2R5O1xuICAgIGlmIChib2R5LmJsb2NrZWQuZG93biAmJiB0aGlzLmh1cnRBbmltVGltZXIgPD0gMCkge1xuICAgICAgdGhpcy5jb2xsZWN0QW5pbVRpbWVyID0gMC4zNDtcbiAgICAgIHRoaXMucGxheVBsYXllckFuaW0oJ3Byb2ZfY29sbGVjdCcsIHRydWUpO1xuICAgIH1cblxuICAgIC8vIFZpc3VhbCBwaWNrdXAgYnVyc3QgJiBmbG9hdGluZyBsYWJlbFxuICAgIHRoaXMuc3Bhd25TcGFya2xlcyhpeCwgaXksIGlzUGhvdG8gPyAweGZmZDU0ZiA6IDB4N2VmMjlkLCAxMCk7XG4gICAgY29uc3QgcG9wVGV4dCA9IHRoaXMuYWRkXG4gICAgICAudGV4dChpeCwgaXkgLSAxNiwgYCR7aXNQaG90byA/ICdcdUQ4M0RcdURDRjggJyA6ICdcdUQ4M0NcdURGM0YgJ30ke2RlZi5sYWJlbH0gKyR7ZGVmLnBvaW50c31gLCB7XG4gICAgICAgIGZvbnRGYW1pbHk6ICdMaWxpdGFPbmUsIHNhbnMtc2VyaWYnLFxuICAgICAgICBmb250U2l6ZTogJzE4cHgnLFxuICAgICAgICBjb2xvcjogaXNQaG90byA/ICcjZmZmM2IwJyA6ICcjYjdmZmNiJyxcbiAgICAgICAgc3Ryb2tlOiAnIzJiMWQxNCcsXG4gICAgICAgIHN0cm9rZVRoaWNrbmVzczogNSxcbiAgICAgIH0pXG4gICAgICAuc2V0T3JpZ2luKDAuNSlcbiAgICAgIC5zZXREZXB0aCgyMCk7XG4gICAgdGhpcy50d2VlbnMuYWRkKHtcbiAgICAgIHRhcmdldHM6IHBvcFRleHQsXG4gICAgICB5OiBpeSAtIDY4LFxuICAgICAgYWxwaGE6IDAsXG4gICAgICBkdXJhdGlvbjogOTUwLFxuICAgICAgZWFzZTogJ0N1YmljLmVhc2VPdXQnLFxuICAgICAgb25Db21wbGV0ZTogKCkgPT4gcG9wVGV4dC5kZXN0cm95KCksXG4gICAgfSk7XG5cbiAgICAvLyBDaGVjayBtaXNzaW9uIGNvbXBsZXRpb24gZm9yIFN0YWdlcyAxICYgMlxuICAgIGlmICh0aGlzLnN0YWdlQ2ZnLnJlcXVpcmVzQWxsSXRlbXMgJiYgdGhpcy5jb2xsZWN0ZWRDb3VudCA+PSB0aGlzLnJlcXVpcmVkQ291bnQgJiYgIXRoaXMubWlzc2lvbkNvbXBsZXRlKSB7XG4gICAgICB0aGlzLm1pc3Npb25Db21wbGV0ZSA9IHRydWU7XG4gICAgICB0aGlzLmdvYWxBcnJvdy5zZXRWaXNpYmxlKHRydWUpO1xuICAgICAgdGhpcy5nb2FsTG9ja0JhZGdlPy5kZXN0cm95KCk7XG4gICAgICB0aGlzLmdvYWxMb2NrQmFkZ2UgPSB1bmRlZmluZWQ7XG4gICAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X3N0YWdlX2NsZWFyJyk7XG5cbiAgICAgIGNvbnN0IG1zZyA9XG4gICAgICAgIHRoaXMuc3RhZ2VJZCA9PT0gMVxuICAgICAgICAgID8gJ01pc3NcdTAwRTNvIENvbmNsdVx1MDBFRGRhISBMZXZlIHR1ZG8gYXRcdTAwRTkgYSBjb21wb3N0ZWlyYSBcdTI3OUMnXG4gICAgICAgICAgOiAnVG9kYXMgYXMgZm90b2dyYWZpYXMgc2FsdmFzISBTaWdhIHBhcmEgYSBlc2NhZGEgXHUyNzlDJztcbiAgICAgIGh1ZC5zaG93VG9hc3QobXNnLCAnb2snLCA0MjAwKTtcbiAgICB9XG5cbiAgICB0aGlzLnN5bmNIdWQoKTtcbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlTW9uc3RlckhpdChcbiAgICBfcGxheWVyT2JqOiBQaGFzZXIuR2FtZU9iamVjdHMuR2FtZU9iamVjdCxcbiAgICBtb25zdGVyT2JqOiBQaGFzZXIuR2FtZU9iamVjdHMuR2FtZU9iamVjdCxcbiAgKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuc2NyZWVuU3RhdGUgIT09ICdwbGF5aW5nJyB8fCB0aGlzLmludnVsblRpbWVyID4gMCkgcmV0dXJuO1xuXG4gICAgY29uc3QgbW9uc3RlclNwcml0ZSA9IG1vbnN0ZXJPYmogYXMgUGhhc2VyLlBoeXNpY3MuQXJjYWRlLlNwcml0ZTtcbiAgICB0aGlzLmxpdmVzID0gTWF0aC5tYXgoMCwgdGhpcy5saXZlcyAtIDEpO1xuICAgIHRoaXMuZW5lcmd5ID0gTWF0aC5tYXgoMTAsIHRoaXMuZW5lcmd5IC0gMzApO1xuICAgIHRoaXMuaW52dWxuVGltZXIgPSAxLjQ1O1xuICAgIHRoaXMuaHVydEFuaW1UaW1lciA9IDAuNDI7XG5cbiAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X2h1cnQnKTtcbiAgICBuYXZpZ2F0b3IudmlicmF0ZT8uKDM1KTtcbiAgICB0aGlzLmNhbWVyYXMubWFpbi5zaGFrZSgxODAsIDAuMDA4KTtcblxuICAgIC8vIFBoYXNlciA0IGZpbGwgdGludCBmbGFzaFxuICAgIHRoaXMucGxheWVyLnNldFRpbnQoMHhmZjRkNGQpLnNldFRpbnRNb2RlKFBoYXNlci5UaW50TW9kZXMuRklMTCk7XG4gICAgdGhpcy50aW1lLmRlbGF5ZWRDYWxsKDE1MCwgKCkgPT4ge1xuICAgICAgaWYgKHRoaXMucGxheWVyPy5hY3RpdmUpIHtcbiAgICAgICAgdGhpcy5wbGF5ZXIuY2xlYXJUaW50KCkuc2V0VGludE1vZGUoUGhhc2VyLlRpbnRNb2Rlcy5NVUxUSVBMWSk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBLbm9ja2JhY2sgYXdheSBmcm9tIG1vbnN0ZXJcbiAgICBjb25zdCBib2R5ID0gdGhpcy5wbGF5ZXIuYm9keSBhcyBQaGFzZXIuUGh5c2ljcy5BcmNhZGUuQm9keTtcbiAgICBjb25zdCBwdXNoRGlyID0gdGhpcy5wbGF5ZXIueCA8IG1vbnN0ZXJTcHJpdGUueCA/IC0xIDogMTtcbiAgICBib2R5LnNldFZlbG9jaXR5KHB1c2hEaXIgKiAyNDAsIC0zNDApO1xuICAgIHRoaXMucGxheVBsYXllckFuaW0oJ3Byb2ZfaHVydCcsIHRydWUpO1xuXG4gICAgdGhpcy5zeW5jSHVkKCk7XG5cbiAgICBpZiAodGhpcy5saXZlcyA8PSAwKSB7XG4gICAgICB0aGlzLnRyaWdnZXJHYW1lT3ZlcigpO1xuICAgIH0gZWxzZSB7XG4gICAgICBodWQuc2hvd1RvYXN0KCdDdWlkYWRvIGNvbSBvcyBtb25zdHJvcyEnLCAnd2FybicsIDE1MDApO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlUmVhY2hHb2FsKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnNjcmVlblN0YXRlICE9PSAncGxheWluZycpIHJldHVybjtcblxuICAgIGlmICh0aGlzLnN0YWdlQ2ZnLnJlcXVpcmVzQWxsSXRlbXMgJiYgIXRoaXMubWlzc2lvbkNvbXBsZXRlKSB7XG4gICAgICBjb25zdCByZW0gPSB0aGlzLnJlcXVpcmVkQ291bnQgLSB0aGlzLmNvbGxlY3RlZENvdW50O1xuICAgICAgaHVkLnNob3dUb2FzdChgRmFsdGFtICR7cmVtfSAke3RoaXMuc3RhZ2VJZCA9PT0gMSA/ICdpdGVucyBvcmdcdTAwRTJuaWNvcycgOiAnZm90b2dyYWZpYXMnfSFgLCAnd2FybicsIDE2MDApO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGJvZHkgPSB0aGlzLnBsYXllci5ib2R5IGFzIFBoYXNlci5QaHlzaWNzLkFyY2FkZS5Cb2R5O1xuICAgIGJvZHkuc2V0VmVsb2NpdHkoMCwgMCk7XG5cbiAgICBpZiAodGhpcy5zdGFnZUlkIDwgMykge1xuICAgICAgdGhpcy5zY3JlZW5TdGF0ZSA9ICdzdGFnZWNsZWFyJztcbiAgICAgIHRoaXMuc2NvcmUgKz0gMzAwO1xuICAgICAgdGhpcy5wbGF5UGxheWVyQW5pbSgncHJvZl92aWN0b3J5JywgdHJ1ZSk7XG4gICAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X3N0YWdlX2NsZWFyJyk7XG4gICAgICB0aGlzLnNwYXduU3BhcmtsZXModGhpcy5nb2FsU3ByaXRlLngsIHRoaXMuZ29hbFNwcml0ZS55IC0gNjAsIDB4ZmZkNTRmLCAyMik7XG4gICAgICB0aGlzLnN5bmNIdWQoKTtcbiAgICAgIGh1ZC5zaG93U3RhZ2VDbGVhcih0aGlzLnN0YWdlQ2ZnLCB0aGlzLmNvbGxlY3RlZENvdW50LCB0aGlzLnJlcXVpcmVkQ291bnQsIHRoaXMuc2NvcmUpO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLnNjcmVlblN0YXRlID0gJ3ZpY3RvcnknO1xuICAgICAgdGhpcy5zY29yZSArPSA1MDAgKyB0aGlzLmxpdmVzICogMjAwO1xuICAgICAgdGhpcy5wbGF5UGxheWVyQW5pbSgncHJvZl92aWN0b3J5JywgdHJ1ZSk7XG4gICAgICBnYW1lQXVkaW8uc3RvcEJnbSgpO1xuICAgICAgZ2FtZUF1ZGlvLnBsYXlTZngoJ3NmeF92aWN0b3J5Jyk7XG4gICAgICB0aGlzLnNwYXduU3BhcmtsZXModGhpcy5wbGF5ZXIueCwgdGhpcy5wbGF5ZXIueSAtIDYwLCAweGZmZDU0ZiwgMzApO1xuICAgICAgdGhpcy5zcGF3blNwYXJrbGVzKHRoaXMuZ29hbFNwcml0ZS54LCB0aGlzLmdvYWxTcHJpdGUueSAtIDgwLCAweDdlZjI5ZCwgMjYpO1xuICAgICAgdGhpcy5zeW5jSHVkKCk7XG4gICAgICBodWQuc2hvd1ZpY3RvcnkodGhpcy5zY29yZSwgdGhpcy5saXZlcywgdGhpcy5tYXhMaXZlcyk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB0cmlnZ2VyR2FtZU92ZXIoKTogdm9pZCB7XG4gICAgdGhpcy5zY3JlZW5TdGF0ZSA9ICdnYW1lb3Zlcic7XG4gICAgY29uc3QgYm9keSA9IHRoaXMucGxheWVyLmJvZHkgYXMgUGhhc2VyLlBoeXNpY3MuQXJjYWRlLkJvZHk7XG4gICAgYm9keS5zZXRWZWxvY2l0eSgwLCAwKTtcbiAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X2dhbWVvdmVyJyk7XG4gICAgaHVkLnNob3dHYW1lT3Zlcih0aGlzLnNjb3JlKTtcbiAgfVxuXG4gIHByaXZhdGUgc3Bhd25TcGFya2xlcyh4OiBudW1iZXIsIHk6IG51bWJlciwgdGludDogbnVtYmVyLCBjb3VudDogbnVtYmVyKTogdm9pZCB7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBjb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBwID0gdGhpcy5hZGQuaW1hZ2UoeCwgeSwgJ2Z4X3NwYXJrJykuc2V0VGludCh0aW50KS5zZXREZXB0aCgxOCkuc2V0U2NhbGUoMC42NSk7XG4gICAgICBjb25zdCBhbmdsZSA9IChNYXRoLlBJICogMiAqIGkpIC8gY291bnQgKyBNYXRoLnJhbmRvbSgpICogMC40O1xuICAgICAgY29uc3QgZGlzdCA9IDM2ICsgTWF0aC5yYW5kb20oKSAqIDU4O1xuICAgICAgdGhpcy50d2VlbnMuYWRkKHtcbiAgICAgICAgdGFyZ2V0czogcCxcbiAgICAgICAgeDogeCArIE1hdGguY29zKGFuZ2xlKSAqIGRpc3QsXG4gICAgICAgIHk6IHkgKyBNYXRoLnNpbihhbmdsZSkgKiBkaXN0IC0gMTQsXG4gICAgICAgIHNjYWxlOiAwLFxuICAgICAgICBhbHBoYTogMCxcbiAgICAgICAgZHVyYXRpb246IDQyMCArIE1hdGgucmFuZG9tKCkgKiAyNDAsXG4gICAgICAgIGVhc2U6ICdDdWJpYy5lYXNlT3V0JyxcbiAgICAgICAgb25Db21wbGV0ZTogKCkgPT4gcC5kZXN0cm95KCksXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHJlYWRHYW1lcGFkKCk6IHsgbGVmdDogYm9vbGVhbjsgcmlnaHQ6IGJvb2xlYW47IGp1bXBEb3duOiBib29sZWFuOyBqdW1wSnVzdFByZXNzZWQ6IGJvb2xlYW4gfSB7XG4gICAgY29uc3QgcGFkcyA9IG5hdmlnYXRvci5nZXRHYW1lcGFkcz8uKCkgPz8gW107XG4gICAgZm9yIChjb25zdCBwYWQgb2YgcGFkcykge1xuICAgICAgaWYgKCFwYWQpIGNvbnRpbnVlO1xuICAgICAgY29uc3QgYXhpc1ggPSBwYWQuYXhlc1swXSA/PyAwO1xuICAgICAgY29uc3QgbGVmdCA9IGF4aXNYIDwgLTAuMzUgfHwgQm9vbGVhbihwYWQuYnV0dG9uc1sxNF0/LnByZXNzZWQpO1xuICAgICAgY29uc3QgcmlnaHQgPSBheGlzWCA+IDAuMzUgfHwgQm9vbGVhbihwYWQuYnV0dG9uc1sxNV0/LnByZXNzZWQpO1xuICAgICAgY29uc3QganVtcERvd24gPSBCb29sZWFuKHBhZC5idXR0b25zWzBdPy5wcmVzc2VkIHx8IHBhZC5idXR0b25zWzFdPy5wcmVzc2VkKTtcbiAgICAgIGNvbnN0IGp1bXBKdXN0UHJlc3NlZCA9IGp1bXBEb3duICYmICF0aGlzLnByZXZHYW1lcGFkSnVtcDtcbiAgICAgIHRoaXMucHJldkdhbWVwYWRKdW1wID0ganVtcERvd247XG4gICAgICByZXR1cm4geyBsZWZ0LCByaWdodCwganVtcERvd24sIGp1bXBKdXN0UHJlc3NlZCB9O1xuICAgIH1cbiAgICB0aGlzLnByZXZHYW1lcGFkSnVtcCA9IGZhbHNlO1xuICAgIHJldHVybiB7IGxlZnQ6IGZhbHNlLCByaWdodDogZmFsc2UsIGp1bXBEb3duOiBmYWxzZSwganVtcEp1c3RQcmVzc2VkOiBmYWxzZSB9O1xuICB9XG5cbiAgdXBkYXRlKF90aW1lOiBudW1iZXIsIGRlbHRhTXM6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGR0ID0gTWF0aC5taW4oZGVsdGFNcyAvIDEwMDAsIDAuMDUpO1xuXG4gICAgLy8gUXVpY2sga2V5Ym9hcmQgc2hvcnRjdXRzIG9uIG1vZGFsIHNjcmVlbnNcbiAgICBpZiAodGhpcy5rZXlzKSB7XG4gICAgICBpZiAodGhpcy5zY3JlZW5TdGF0ZSA9PT0gJ3RpdGxlJyAmJiAoUGhhc2VyLklucHV0LktleWJvYXJkLkp1c3REb3duKHRoaXMua2V5cy5lbnRlcikgfHwgUGhhc2VyLklucHV0LktleWJvYXJkLkp1c3REb3duKHRoaXMua2V5cy5zcGFjZSkpKSB7XG4gICAgICAgIHRoaXMuc3RhcnRHYW1lcGxheUZyb21UaXRsZSgpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAodGhpcy5zY3JlZW5TdGF0ZSA9PT0gJ3N0YWdlY2xlYXInICYmIChQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuSnVzdERvd24odGhpcy5rZXlzLmVudGVyKSB8fCBQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuSnVzdERvd24odGhpcy5rZXlzLnNwYWNlKSkpIHtcbiAgICAgICAgdGhpcy5hZHZhbmNlVG9OZXh0U3RhZ2UoKTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgICAgaWYgKHRoaXMuc2NyZWVuU3RhdGUgPT09ICdnYW1lb3ZlcicgJiYgKFBoYXNlci5JbnB1dC5LZXlib2FyZC5KdXN0RG93bih0aGlzLmtleXMucikgfHwgUGhhc2VyLklucHV0LktleWJvYXJkLkp1c3REb3duKHRoaXMua2V5cy5lbnRlcikpKSB7XG4gICAgICAgIHRoaXMucmVzdGFydEN1cnJlbnRTdGFnZSgpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHRoaXMuc2NyZWVuU3RhdGUgIT09ICdwbGF5aW5nJykge1xuICAgICAgLy8gR2VudGxlIGlkbGUgYW5pbWF0aW9uIG9uIHRpdGxlIHNjcmVlblxuICAgICAgaWYgKHRoaXMuc2NyZWVuU3RhdGUgPT09ICd0aXRsZScpIHtcbiAgICAgICAgdGhpcy5iZ1RpbGUudGlsZVBvc2l0aW9uWCArPSBkdCAqIDE0O1xuICAgICAgfVxuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmICh0aGlzLmtleXMgJiYgUGhhc2VyLklucHV0LktleWJvYXJkLkp1c3REb3duKHRoaXMua2V5cy5yKSkge1xuICAgICAgdGhpcy5yZXN0YXJ0Q3VycmVudFN0YWdlKCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgdGhpcy5zdGVwUGxheWVyKGR0LCBkZWx0YU1zKTtcbiAgICB0aGlzLnN0ZXBNb25zdGVycyhkdCk7XG4gICAgaWYgKHRoaXMuYmdUaWxlKSB7XG4gICAgICB0aGlzLmJnVGlsZS50aWxlUG9zaXRpb25YID0gdGhpcy5jYW1lcmFzLm1haW4uc2Nyb2xsWCAqIDAuNDI7XG4gICAgfVxuICAgIHRoaXMuc3luY0h1ZCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGVwUGxheWVyKGR0OiBudW1iZXIsIGRlbHRhTXM6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IGJvZHkgPSB0aGlzLnBsYXllci5ib2R5IGFzIFBoYXNlci5QaHlzaWNzLkFyY2FkZS5Cb2R5O1xuICAgIGNvbnN0IGdwID0gdGhpcy5yZWFkR2FtZXBhZCgpO1xuXG4gICAgY29uc3QgbW92ZUxlZnQgPSBCb29sZWFuKHRoaXMua2V5cz8ubGVmdC5pc0Rvd24gfHwgdGhpcy5rZXlzPy5hLmlzRG93biB8fCBodWQudG91Y2gubGVmdCB8fCBncC5sZWZ0KTtcbiAgICBjb25zdCBtb3ZlUmlnaHQgPSBCb29sZWFuKHRoaXMua2V5cz8ucmlnaHQuaXNEb3duIHx8IHRoaXMua2V5cz8uZC5pc0Rvd24gfHwgaHVkLnRvdWNoLnJpZ2h0IHx8IGdwLnJpZ2h0KTtcbiAgICBjb25zdCBqdW1wRG93biA9IEJvb2xlYW4oXG4gICAgICB0aGlzLmtleXM/LnNwYWNlLmlzRG93biB8fCB0aGlzLmtleXM/LncuaXNEb3duIHx8IHRoaXMua2V5cz8udXAuaXNEb3duIHx8IGh1ZC50b3VjaC5qdW1wIHx8IGdwLmp1bXBEb3duLFxuICAgICk7XG4gICAgY29uc3QganVtcEp1c3RQcmVzc2VkID1cbiAgICAgIEJvb2xlYW4oXG4gICAgICAgICh0aGlzLmtleXMgJiYgUGhhc2VyLklucHV0LktleWJvYXJkLkp1c3REb3duKHRoaXMua2V5cy5zcGFjZSkpIHx8XG4gICAgICAgICAgKHRoaXMua2V5cyAmJiBQaGFzZXIuSW5wdXQuS2V5Ym9hcmQuSnVzdERvd24odGhpcy5rZXlzLncpKSB8fFxuICAgICAgICAgICh0aGlzLmtleXMgJiYgUGhhc2VyLklucHV0LktleWJvYXJkLkp1c3REb3duKHRoaXMua2V5cy51cCkpIHx8XG4gICAgICAgICAgaHVkLnRvdWNoLmp1bXBKdXN0UHJlc3NlZCB8fFxuICAgICAgICAgIGdwLmp1bXBKdXN0UHJlc3NlZCxcbiAgICAgICk7XG4gICAgaHVkLnRvdWNoLmp1bXBKdXN0UHJlc3NlZCA9IGZhbHNlO1xuXG4gICAgY29uc3Qgb25Hcm91bmQgPSBib2R5LmJsb2NrZWQuZG93bjtcblxuICAgIC8vIExhbmQgc291bmQgJiBkdXN0IHB1ZmZcbiAgICBpZiAob25Hcm91bmQgJiYgIXRoaXMud2FzT25Hcm91bmQgJiYgYm9keS52ZWxvY2l0eS55ID49IDApIHtcbiAgICAgIGdhbWVBdWRpby5wbGF5U2Z4KCdzZnhfbGFuZCcsIDAuNDUpO1xuICAgICAgdGhpcy5zcGF3blNwYXJrbGVzKHRoaXMucGxheWVyLngsIHRoaXMucGxheWVyLnkgLSA0LCAweGZmZmZmZiwgNCk7XG4gICAgfVxuICAgIHRoaXMud2FzT25Hcm91bmQgPSBvbkdyb3VuZDtcblxuICAgIC8vIFRpbWVyc1xuICAgIGlmIChvbkdyb3VuZCkge1xuICAgICAgdGhpcy5jb3lvdGVUaW1lciA9IENPWU9URV9NUztcbiAgICAgIHRoaXMuYWlyRGVib3VuY2UgPSAwO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLmNveW90ZVRpbWVyID0gTWF0aC5tYXgoMCwgdGhpcy5jb3lvdGVUaW1lciAtIGRlbHRhTXMpO1xuICAgICAgdGhpcy5haXJEZWJvdW5jZSArPSAxO1xuICAgIH1cblxuICAgIGlmIChqdW1wSnVzdFByZXNzZWQpIHtcbiAgICAgIHRoaXMuanVtcEJ1ZmZlclRpbWVyID0gSlVNUF9CVUZGRVJfTVM7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuanVtcEJ1ZmZlclRpbWVyID0gTWF0aC5tYXgoMCwgdGhpcy5qdW1wQnVmZmVyVGltZXIgLSBkZWx0YU1zKTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5jb2xsZWN0QW5pbVRpbWVyID4gMCkgdGhpcy5jb2xsZWN0QW5pbVRpbWVyID0gTWF0aC5tYXgoMCwgdGhpcy5jb2xsZWN0QW5pbVRpbWVyIC0gZHQpO1xuICAgIGlmICh0aGlzLmh1cnRBbmltVGltZXIgPiAwKSB0aGlzLmh1cnRBbmltVGltZXIgPSBNYXRoLm1heCgwLCB0aGlzLmh1cnRBbmltVGltZXIgLSBkdCk7XG4gICAgaWYgKHRoaXMuaW52dWxuVGltZXIgPiAwKSB7XG4gICAgICB0aGlzLmludnVsblRpbWVyID0gTWF0aC5tYXgoMCwgdGhpcy5pbnZ1bG5UaW1lciAtIGR0KTtcbiAgICAgIHRoaXMucGxheWVyLnNldEFscGhhKE1hdGguZmxvb3IodGhpcy5pbnZ1bG5UaW1lciAqIDE2KSAlIDIgPT09IDAgPyAwLjQ1IDogMSk7XG4gICAgICBpZiAodGhpcy5pbnZ1bG5UaW1lciA9PT0gMCkgdGhpcy5wbGF5ZXIuc2V0QWxwaGEoMSk7XG4gICAgfVxuXG4gICAgLy8gSG9yaXpvbnRhbCBtb3ZlbWVudCB3aXRoIHNtb290aCB3YWxrIC0+IHJ1biBhY2NlbGVyYXRpb25cbiAgICBjb25zdCBtb3ZlRGlyID0gKG1vdmVSaWdodCA/IDEgOiAwKSAtIChtb3ZlTGVmdCA/IDEgOiAwKTtcbiAgICBpZiAodGhpcy5odXJ0QW5pbVRpbWVyIDw9IDAuMTUpIHtcbiAgICAgIGlmIChtb3ZlRGlyICE9PSAwKSB7XG4gICAgICAgIHRoaXMucnVuSG9sZFRpbWUgKz0gZHQ7XG4gICAgICAgIGNvbnN0IHdhbnRzUnVuID0gdGhpcy5ydW5Ib2xkVGltZSA+IDAuNDIgfHwgQm9vbGVhbih0aGlzLmtleXM/LnNoaWZ0LmlzRG93bik7XG4gICAgICAgIGNvbnN0IGNhblJ1biA9IHdhbnRzUnVuICYmIHRoaXMuZW5lcmd5ID4gODtcbiAgICAgICAgY29uc3Qgc3BlZWQgPSBjYW5SdW4gPyBSVU5fU1BFRUQgOiBXQUxLX1NQRUVEO1xuICAgICAgICBib2R5LnNldFZlbG9jaXR5WChtb3ZlRGlyICogc3BlZWQpO1xuICAgICAgICB0aGlzLnBsYXllci5zZXRGbGlwWChtb3ZlRGlyIDwgMCk7XG5cbiAgICAgICAgaWYgKGNhblJ1biAmJiBvbkdyb3VuZCkge1xuICAgICAgICAgIHRoaXMuZW5lcmd5ID0gTWF0aC5tYXgoMCwgdGhpcy5lbmVyZ3kgLSBkdCAqIDE2KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICB0aGlzLmVuZXJneSA9IE1hdGgubWluKDEwMCwgdGhpcy5lbmVyZ3kgKyBkdCAqIDE4KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhpcy5ydW5Ib2xkVGltZSA9IDA7XG4gICAgICAgIGJvZHkuc2V0VmVsb2NpdHlYKGJvZHkudmVsb2NpdHkueCAqIDAuNzIpO1xuICAgICAgICBpZiAoTWF0aC5hYnMoYm9keS52ZWxvY2l0eS54KSA8IDEyKSBib2R5LnNldFZlbG9jaXR5WCgwKTtcbiAgICAgICAgdGhpcy5lbmVyZ3kgPSBNYXRoLm1pbigxMDAsIHRoaXMuZW5lcmd5ICsgZHQgKiAyOCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gVmFyaWFibGUtaGVpZ2h0IGp1bXAgd2l0aCBjb3lvdGUgdGltZSAmIGp1bXAgYnVmZmVyXG4gICAgaWYgKHRoaXMuanVtcEJ1ZmZlclRpbWVyID4gMCAmJiB0aGlzLmNveW90ZVRpbWVyID4gMCkge1xuICAgICAgYm9keS5zZXRWZWxvY2l0eVkoSlVNUF9WRUxPQ0lUWSk7XG4gICAgICB0aGlzLmNveW90ZVRpbWVyID0gMDtcbiAgICAgIHRoaXMuanVtcEJ1ZmZlclRpbWVyID0gMDtcbiAgICAgIHRoaXMuZW5lcmd5ID0gTWF0aC5tYXgoMCwgdGhpcy5lbmVyZ3kgLSA4KTtcbiAgICAgIGdhbWVBdWRpby5wbGF5U2Z4KCdzZnhfanVtcCcsIDAuNjUpO1xuICAgICAgdGhpcy5wbGF5UGxheWVyQW5pbSgncHJvZl9qdW1wJywgdHJ1ZSk7XG4gICAgfVxuXG4gICAgLy8gU2hvcnQtaG9wIHZhcmlhYmxlIGp1bXAgY3V0IHdoZW4gcmVsZWFzaW5nIGp1bXAgYnV0dG9uIGVhcmx5XG4gICAgaWYgKCFqdW1wRG93biAmJiBib2R5LnZlbG9jaXR5LnkgPCAtMjIwKSB7XG4gICAgICBib2R5LnNldFZlbG9jaXR5WShib2R5LnZlbG9jaXR5LnkgKiAwLjU2KTtcbiAgICB9XG5cbiAgICAvLyBDaG9vc2UgYW5pbWF0aW9uIHN0YXRlIGNsZWFubHlcbiAgICBpZiAodGhpcy5odXJ0QW5pbVRpbWVyID4gMCkge1xuICAgICAgdGhpcy5wbGF5UGxheWVyQW5pbSgncHJvZl9odXJ0Jyk7XG4gICAgfSBlbHNlIGlmICghb25Hcm91bmQgJiYgdGhpcy5haXJEZWJvdW5jZSA+IDIpIHtcbiAgICAgIGlmIChib2R5LnZlbG9jaXR5LnkgPCAzMCkge1xuICAgICAgICB0aGlzLnBsYXlQbGF5ZXJBbmltKCdwcm9mX2p1bXAnKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMucGxheVBsYXllckFuaW0oJ3Byb2ZfZmFsbCcpO1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAodGhpcy5jb2xsZWN0QW5pbVRpbWVyID4gMCkge1xuICAgICAgdGhpcy5wbGF5UGxheWVyQW5pbSgncHJvZl9jb2xsZWN0Jyk7XG4gICAgfSBlbHNlIGlmIChNYXRoLmFicyhib2R5LnZlbG9jaXR5LngpID4gMjUpIHtcbiAgICAgIGNvbnN0IHNwZWVkID0gTWF0aC5hYnMoYm9keS52ZWxvY2l0eS54KTtcbiAgICAgIGNvbnN0IGFuaW1LZXkgPSBzcGVlZCA+IDI5MCA/ICdwcm9mX3J1bicgOiAncHJvZl93YWxrJztcbiAgICAgIHRoaXMucGxheVBsYXllckFuaW0oYW5pbUtleSk7XG4gICAgICBjb25zdCBtZXRhID0gdGhpcy5nZXRBbmltTWV0YShhbmltS2V5KTtcbiAgICAgIGNvbnN0IHN0cmlkZSA9IG1ldGEuc3RyaWRlSGVpZ2h0cyA/PyAoYW5pbUtleSA9PT0gJ3Byb2ZfcnVuJyA/IDEuOCA6IDAuOSk7XG4gICAgICBjb25zdCBjeWNsZSA9IG1ldGEuY3ljbGVTZWNvbmRzID8/IChhbmltS2V5ID09PSAncHJvZl9ydW4nID8gMC42NSA6IDAuODUpO1xuICAgICAgY29uc3QgcmF0ZSA9IFBoYXNlci5NYXRoLkNsYW1wKChzcGVlZCAqIGN5Y2xlKSAvIChzdHJpZGUgKiBQTEFZRVJfRElTUExBWV9IKSwgMC43LCAxLjg1KTtcbiAgICAgIHRoaXMucGxheWVyLmFuaW1zLnRpbWVTY2FsZSA9IHJhdGU7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMucGxheVBsYXllckFuaW0oJ3Byb2ZfaWRsZScpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RlcE1vbnN0ZXJzKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBweCA9IHRoaXMucGxheWVyLng7XG4gICAgY29uc3QgcHkgPSB0aGlzLnBsYXllci55O1xuXG4gICAgZm9yIChjb25zdCBtIG9mIHRoaXMubW9uc3RlcnMpIHtcbiAgICAgIGNvbnN0IGJvZHkgPSBtLnNwcml0ZS5ib2R5IGFzIFBoYXNlci5QaHlzaWNzLkFyY2FkZS5Cb2R5O1xuICAgICAgY29uc3QgZHggPSBweCAtIG0uc3ByaXRlLng7XG4gICAgICBjb25zdCBkeSA9IHB5IC0gbS5zcHJpdGUueTtcbiAgICAgIGNvbnN0IGRpc3QgPSBNYXRoLmh5cG90KGR4LCBkeSk7XG5cbiAgICAgIGlmIChtLmRlZi5raW5kID09PSAncGF0cm9sJykge1xuICAgICAgICBjb25zdCBzcGVlZCA9IG0uZGVmLnNwZWVkID8/IDExMDtcbiAgICAgICAgY29uc3QgbWluWCA9IG0uZGVmLm1pblggPz8gbS5ob21lWCAtIDE1MDtcbiAgICAgICAgY29uc3QgbWF4WCA9IG0uZGVmLm1heFggPz8gbS5ob21lWCArIDE1MDtcbiAgICAgICAgaWYgKG0uc3ByaXRlLnggPD0gbWluWCkgbS5kaXIgPSAxO1xuICAgICAgICBlbHNlIGlmIChtLnNwcml0ZS54ID49IG1heFgpIG0uZGlyID0gLTE7XG4gICAgICAgIGJvZHkuc2V0VmVsb2NpdHlYKG0uZGlyICogc3BlZWQpO1xuICAgICAgICBtLnNwcml0ZS5zZXRGbGlwWChtLmRpciA8IDApO1xuICAgICAgfSBlbHNlIGlmIChtLmRlZi5raW5kID09PSAnY2hhc2VyJykge1xuICAgICAgICBjb25zdCByYW5nZSA9IG0uZGVmLmRldGVjdFJhbmdlID8/IDM0MDtcbiAgICAgICAgY29uc3Qgc3BlZWQgPSBtLmRlZi5zcGVlZCA/PyAxMzA7XG4gICAgICAgIGlmIChkaXN0IDwgcmFuZ2UpIHtcbiAgICAgICAgICBjb25zdCBhbmdsZSA9IE1hdGguYXRhbjIoZHkgLSAyNCwgZHgpO1xuICAgICAgICAgIGJvZHkuc2V0VmVsb2NpdHkoTWF0aC5jb3MoYW5nbGUpICogc3BlZWQsIE1hdGguc2luKGFuZ2xlKSAqIHNwZWVkKTtcbiAgICAgICAgICBtLnNwcml0ZS5zZXRGbGlwWChkeCA8IDApO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIC8vIEdlbnRseSBkcmlmdCBiYWNrIHRvd2FyZCBob21lIGhvdmVyIHBvaW50XG4gICAgICAgICAgY29uc3QgaGR4ID0gbS5ob21lWCAtIG0uc3ByaXRlLng7XG4gICAgICAgICAgY29uc3QgaGR5ID0gbS5ob21lWSAtIG0uc3ByaXRlLnk7XG4gICAgICAgICAgY29uc3QgaGRpc3QgPSBNYXRoLmh5cG90KGhkeCwgaGR5KTtcbiAgICAgICAgICBpZiAoaGRpc3QgPiA4KSB7XG4gICAgICAgICAgICBib2R5LnNldFZlbG9jaXR5KChoZHggLyBoZGlzdCkgKiA4MCwgKGhkeSAvIGhkaXN0KSAqIDgwKTtcbiAgICAgICAgICAgIG0uc3ByaXRlLnNldEZsaXBYKGhkeCA8IDApO1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBib2R5LnNldFZlbG9jaXR5KDAsIE1hdGguc2luKHRoaXMudGltZS5ub3cgKiAwLjAwNCkgKiAyOCk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKG0uZGVmLmtpbmQgPT09ICd0dXJyZXQnKSB7XG4gICAgICAgIG0uYXR0YWNrQ29vbGRvd24gPSBNYXRoLm1heCgwLCBtLmF0dGFja0Nvb2xkb3duIC0gZHQpO1xuICAgICAgICBtLmF0dGFja2luZ1RpbWVyID0gTWF0aC5tYXgoMCwgbS5hdHRhY2tpbmdUaW1lciAtIGR0KTtcbiAgICAgICAgY29uc3QgcmFuZ2UgPSBtLmRlZi5kZXRlY3RSYW5nZSA/PyAyMTU7XG5cbiAgICAgICAgaWYgKG0uYXR0YWNraW5nVGltZXIgPiAwKSB7XG4gICAgICAgICAgLy8gTHVuZ2luZyBwaGFzZVxuICAgICAgICAgIGJvZHkuc2V0VmVsb2NpdHlYKG0uZGlyICogMTY1KTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBib2R5LnNldFZlbG9jaXR5WCgwKTtcbiAgICAgICAgICBtLnNwcml0ZS5zZXRGbGlwWChkeCA8IDApO1xuICAgICAgICAgIGlmIChkaXN0IDwgcmFuZ2UgJiYgbS5hdHRhY2tDb29sZG93biA8PSAwKSB7XG4gICAgICAgICAgICBtLmRpciA9IGR4IDwgMCA/IC0xIDogMTtcbiAgICAgICAgICAgIG0uYXR0YWNraW5nVGltZXIgPSAwLjM2O1xuICAgICAgICAgICAgbS5hdHRhY2tDb29sZG93biA9IDEuNjU7XG4gICAgICAgICAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X2x1bmdlJywgMC41NSk7XG4gICAgICAgICAgICBpZiAodGhpcy5oYXNBbmltKCd0dXJyZXRfYXR0YWNrJykpIHtcbiAgICAgICAgICAgICAgbS5zcHJpdGUucGxheSgndHVycmV0X2F0dGFjaycsIHRydWUpO1xuICAgICAgICAgICAgICB0aGlzLnN5bmNBbmltYXRlZEJvZHlPZmZzZXQobS5zcHJpdGUsICd0dXJyZXRfYXR0YWNrJywgNjIsIDY2KTtcbiAgICAgICAgICAgICAgbS5jdXJyZW50QW5pbSA9ICd0dXJyZXRfYXR0YWNrJztcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9IGVsc2UgaWYgKG0uY3VycmVudEFuaW0gIT09ICd0dXJyZXRfaWRsZScgJiYgbS5hdHRhY2tpbmdUaW1lciA8PSAwKSB7XG4gICAgICAgICAgICBpZiAodGhpcy5oYXNBbmltKCd0dXJyZXRfaWRsZScpKSB7XG4gICAgICAgICAgICAgIG0uc3ByaXRlLnBsYXkoJ3R1cnJldF9pZGxlJywgdHJ1ZSk7XG4gICAgICAgICAgICAgIHRoaXMuc3luY0FuaW1hdGVkQm9keU9mZnNldChtLnNwcml0ZSwgJ3R1cnJldF9pZGxlJywgNTgsIDY2KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIG0uY3VycmVudEFuaW0gPSAndHVycmV0X2lkbGUnO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3luY0h1ZCgpOiB2b2lkIHtcbiAgICBodWQudXBkYXRlU3RhdHMoXG4gICAgICB0aGlzLmxpdmVzLFxuICAgICAgdGhpcy5tYXhMaXZlcyxcbiAgICAgIHRoaXMuZW5lcmd5LFxuICAgICAgdGhpcy5jb2xsZWN0ZWRDb3VudCxcbiAgICAgIHRoaXMucmVxdWlyZWRDb3VudCxcbiAgICAgIHRoaXMuc2NvcmUsXG4gICAgICB0aGlzLnN0YWdlQ2ZnLnJlcXVpcmVzQWxsSXRlbXMsXG4gICAgKTtcbiAgICB0aGlzLnVwZGF0ZVdpbmRvd0dhbWVTdGF0ZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXRTbmFwc2hvdCgpOiBHYW1lU3RhdGVTbmFwc2hvdCB7XG4gICAgY29uc3QgYm9keSA9IHRoaXMucGxheWVyPy5ib2R5IGFzIFBoYXNlci5QaHlzaWNzLkFyY2FkZS5Cb2R5IHwgdW5kZWZpbmVkO1xuICAgIHJldHVybiB7XG4gICAgICBzY3JlZW46IHRoaXMuc2NyZWVuU3RhdGUsXG4gICAgICBzdGFnZTogdGhpcy5zdGFnZUlkLFxuICAgICAgc2NvcmU6IHRoaXMuc2NvcmUsXG4gICAgICBsaXZlczogdGhpcy5saXZlcyxcbiAgICAgIG1heExpdmVzOiB0aGlzLm1heExpdmVzLFxuICAgICAgZW5lcmd5OiBNYXRoLnJvdW5kKHRoaXMuZW5lcmd5KSxcbiAgICAgIGNvbGxlY3RlZDogdGhpcy5jb2xsZWN0ZWRDb3VudCxcbiAgICAgIHJlcXVpcmVkOiB0aGlzLnJlcXVpcmVkQ291bnQsXG4gICAgICBtaXNzaW9uQ29tcGxldGU6IHRoaXMubWlzc2lvbkNvbXBsZXRlLFxuICAgICAgcGxheWVyOiB7XG4gICAgICAgIHg6IE1hdGgucm91bmQodGhpcy5wbGF5ZXI/LnggPz8gMCksXG4gICAgICAgIHk6IE1hdGgucm91bmQodGhpcy5wbGF5ZXI/LnkgPz8gMCksXG4gICAgICAgIHZ4OiBNYXRoLnJvdW5kKGJvZHk/LnZlbG9jaXR5LnggPz8gMCksXG4gICAgICAgIHZ5OiBNYXRoLnJvdW5kKGJvZHk/LnZlbG9jaXR5LnkgPz8gMCksXG4gICAgICAgIG9uR3JvdW5kOiBCb29sZWFuKGJvZHk/LmJsb2NrZWQuZG93biksXG4gICAgICAgIGFuaW06IHRoaXMuY3VycmVudFBsYXllckFuaW0sXG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZVdpbmRvd0dhbWVTdGF0ZSgpOiB2b2lkIHtcbiAgICBpZiAod2luZG93LmdhbWUpIHtcbiAgICAgIHdpbmRvdy5nYW1lLnN0YXRlID0gdGhpcy5nZXRTbmFwc2hvdCgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcmVnaXN0ZXJXaW5kb3dHYW1lSGFuZGxlKCk6IHZvaWQge1xuICAgIHdpbmRvdy5nYW1lID0ge1xuICAgICAgc3RhdGU6IHRoaXMuZ2V0U25hcHNob3QoKSxcbiAgICAgIHNpbTogKHNlY29uZHM6IG51bWJlcikgPT4ge1xuICAgICAgICBjb25zdCBzdGVwcyA9IE1hdGgubWF4KDEsIE1hdGgucm91bmQoc2Vjb25kcyAqIDYwKSk7XG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgc3RlcHM7IGkrKykge1xuICAgICAgICAgIHRoaXMucGh5c2ljcy53b3JsZC5zdGVwKDEgLyA2MCk7XG4gICAgICAgICAgdGhpcy51cGRhdGUodGhpcy50aW1lLm5vdywgMTAwMCAvIDYwKTtcbiAgICAgICAgfVxuICAgICAgICB0aGlzLnVwZGF0ZVdpbmRvd0dhbWVTdGF0ZSgpO1xuICAgICAgfSxcbiAgICAgIHBhdXNlOiAoKSA9PiB0aGlzLnNjZW5lLnBhdXNlKCksXG4gICAgICByZXN1bWU6ICgpID0+IHRoaXMuc2NlbmUucmVzdW1lKCksXG4gICAgICBzdGFydFN0YWdlOiAoc3RhZ2U6IFN0YWdlSWQpID0+IHtcbiAgICAgICAgdGhpcy5zY2VuZS5zdGFydCgnR2FtZVNjZW5lJywgeyBzdGFnZUlkOiBzdGFnZSwgbW9kZTogJ3BsYXlpbmcnLCBzY29yZTogdGhpcy5zY29yZSB9KTtcbiAgICAgIH0sXG4gICAgfTtcbiAgfVxufVxuIiwgImltcG9ydCB0eXBlIHsgU3RhZ2VDb25maWcsIFN0YWdlSWQgfSBmcm9tICcuL3R5cGVzJztcblxuZXhwb3J0IGNvbnN0IENPTExFQ1RJQkxFX1RFWFRVUkVTOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+ID0ge1xuICBsZWF2ZXM6ICdpdGVtX2xlYXZlcycsXG4gIGJhbmFuYTogJ2l0ZW1fYmFuYW5hJyxcbiAgZnJ1aXQ6ICdpdGVtX2ZydWl0JyxcbiAgdHdpZ3M6ICdpdGVtX3R3aWdzJyxcbiAgcGhvdG9fb2xkOiAncGhvdG9fb2xkJyxcbiAgcGhvdG9fZXZlbnQ6ICdwaG90b19ldmVudCcsXG4gIHBob3RvX3BvcnRyYWl0OiAncGhvdG9fcG9ydHJhaXQnLFxuICBwaG90b19zcGVjaWFsOiAncGhvdG9fc3BlY2lhbCcsXG59O1xuXG5leHBvcnQgY29uc3QgU1RBR0VTOiBSZWNvcmQ8U3RhZ2VJZCwgU3RhZ2VDb25maWc+ID0ge1xuICAxOiB7XG4gICAgaWQ6IDEsXG4gICAgYmFkZ2U6ICdGQVNFIDEgXHUyMDIyIFRcdTAwQzlSUkVPJyxcbiAgICBtaXNzaW9uTmFtZTogJ01pc3NcdTAwRTNvIENvbXBvc3RhZ2VtJyxcbiAgICBzaG9ydE9iamVjdGl2ZTogJ0NvbGV0ZSBvcyA4IG1hdGVyaWFpcyBvcmdcdTAwRTJuaWNvcyBlIGxldmUgYXRcdTAwRTkgYSBjb21wb3N0ZWlyYSEnLFxuICAgIHdvcmxkV2lkdGg6IDI4MDAsXG4gICAgd29ybGRIZWlnaHQ6IDcyMCxcbiAgICBncm91bmRZOiA2MDQsXG4gICAgYmdLZXk6ICdzdGFnZTFfYmcnLFxuICAgIGJnbUtleTogJ2JnbV9zY2hvb2wnLFxuICAgIGZsb29yVG9wQ29sb3I6IDB4NTJiNzQ4LFxuICAgIGZsb29yQm9keUNvbG9yOiAweDdjNTQzMyxcbiAgICBmbG9vckFjY2VudENvbG9yOiAweDhiZTA2NyxcbiAgICBsZWRnZVRvcENvbG9yOiAweDY2Yzc1NCxcbiAgICBsZWRnZUJvZHlDb2xvcjogMHg5YjZiM2YsXG4gICAgcGxheWVyU3RhcnRYOiAxMjAsXG4gICAgZ29hbFg6IDI2MTAsXG4gICAgZ29hbFByb3BLZXk6ICdwcm9wX2NvbXBvc3RlcicsXG4gICAgZ29hbExhYmVsOiAnQ09NUE9TVEVJUkEnLFxuICAgIHJlcXVpcmVzQWxsSXRlbXM6IHRydWUsXG4gICAgaW52ZW50b3J5SWNvbnM6IFtcbiAgICAgICdhc3NldHMvc3ByaXRlcy9pdGVtX2xlYXZlcy5wbmcnLFxuICAgICAgJ2Fzc2V0cy9zcHJpdGVzL2l0ZW1fYmFuYW5hLnBuZycsXG4gICAgICAnYXNzZXRzL3Nwcml0ZXMvaXRlbV9mcnVpdC5wbmcnLFxuICAgICAgJ2Fzc2V0cy9zcHJpdGVzL2l0ZW1fdHdpZ3MucG5nJyxcbiAgICBdLFxuICAgIHBsYXRmb3JtczogW1xuICAgICAgLy8gR2FyZGVuIGJlbmNoZXMsIGNyYXRlcywgYW5kIG5hdHVyYWwgd29vZGVuIGxlZGdlcyAoYWxsIGp1bXAgc3RlcHMgPD0gMTEwcHgpXG4gICAgICB7IHg6IDQzMCwgeTogNjA0LCB3OiAxMzYsIGg6IDY0LCBraW5kOiAnYmVuY2gnIH0sXG4gICAgICB7IHg6IDY0MCwgeTogNDg2LCB3OiAxODAsIGg6IDI4LCBraW5kOiAnbGVkZ2UnIH0sXG4gICAgICB7IHg6IDkwMCwgeTogNjA0LCB3OiA3MiwgaDogNzIsIGtpbmQ6ICdjcmF0ZScgfSxcbiAgICAgIHsgeDogMTA5MCwgeTogNTAwLCB3OiAyMDAsIGg6IDI4LCBraW5kOiAnbGVkZ2UnIH0sXG4gICAgICB7IHg6IDEzMjAsIHk6IDQwNSwgdzogMTgwLCBoOiAyOCwga2luZDogJ2xlZGdlJyB9LFxuICAgICAgeyB4OiAxNTgwLCB5OiA2MDQsIHc6IDEzNiwgaDogNjQsIGtpbmQ6ICdiZW5jaCcgfSxcbiAgICAgIHsgeDogMTc5MCwgeTogNjA0LCB3OiA3MiwgaDogNzIsIGtpbmQ6ICdjcmF0ZScgfSxcbiAgICAgIHsgeDogMTk2MCwgeTogNDk1LCB3OiAyMTAsIGg6IDI4LCBraW5kOiAnbGVkZ2UnIH0sXG4gICAgICB7IHg6IDIyMjAsIHk6IDQwMCwgdzogMTkwLCBoOiAyOCwga2luZDogJ2xlZGdlJyB9LFxuICAgICAgeyB4OiAyMzgwLCB5OiA2MDQsIHc6IDcyLCBoOiA3Miwga2luZDogJ2NyYXRlJyB9LFxuICAgIF0sXG4gICAgY29sbGVjdGlibGVzOiBbXG4gICAgICB7IGlkOiAnczFfMScsIHg6IDMxMCwgeTogNTYyLCBraW5kOiAnbGVhdmVzJywgbGFiZWw6ICdGb2xoYXMgU2VjYXMnLCBwb2ludHM6IDEwMCB9LFxuICAgICAgeyBpZDogJ3MxXzInLCB4OiA2NDAsIHk6IDQzOCwga2luZDogJ2JhbmFuYScsIGxhYmVsOiAnQ2FzY2EgZGUgQmFuYW5hJywgcG9pbnRzOiAxMDAgfSxcbiAgICAgIHsgaWQ6ICdzMV8zJywgeDogOTAwLCB5OiA0ODQsIGtpbmQ6ICd0d2lncycsIGxhYmVsOiAnUGVxdWVub3MgR2FsaG9zJywgcG9pbnRzOiAxMDAgfSxcbiAgICAgIHsgaWQ6ICdzMV80JywgeDogMTMyMCwgeTogMzU1LCBraW5kOiAnZnJ1aXQnLCBsYWJlbDogJ1Jlc3RvcyBkZSBGcnV0YXMnLCBwb2ludHM6IDE1MCB9LFxuICAgICAgeyBpZDogJ3MxXzUnLCB4OiAxNTgwLCB5OiA0OTYsIGtpbmQ6ICdsZWF2ZXMnLCBsYWJlbDogJ0ZvbGhhcyBTZWNhcycsIHBvaW50czogMTAwIH0sXG4gICAgICB7IGlkOiAnczFfNicsIHg6IDE5NjAsIHk6IDQ0Niwga2luZDogJ2JhbmFuYScsIGxhYmVsOiAnQ2FzY2EgZGUgQmFuYW5hJywgcG9pbnRzOiAxMDAgfSxcbiAgICAgIHsgaWQ6ICdzMV83JywgeDogMjIyMCwgeTogMzUwLCBraW5kOiAnZnJ1aXQnLCBsYWJlbDogJ1Jlc3RvcyBkZSBGcnV0YXMnLCBwb2ludHM6IDE1MCB9LFxuICAgICAgeyBpZDogJ3MxXzgnLCB4OiAyMzgwLCB5OiA0ODYsIGtpbmQ6ICd0d2lncycsIGxhYmVsOiAnUGVxdWVub3MgR2FsaG9zJywgcG9pbnRzOiAxMDAgfSxcbiAgICBdLFxuICAgIG1vbnN0ZXJzOiBbXSxcbiAgfSxcblxuICAyOiB7XG4gICAgaWQ6IDIsXG4gICAgYmFkZ2U6ICdGQVNFIDIgXHUyMDIyIDJcdTAwQkEgQU5EQVInLFxuICAgIG1pc3Npb25OYW1lOiAnRm90b2dyYWZpYXMgUGVyZGlkYXMnLFxuICAgIHNob3J0T2JqZWN0aXZlOiAnUmVjdXBlcmUgYXMgOCBmb3RvZ3JhZmlhcyBoaXN0XHUwMEYzcmljYXMgcGFyYSBsaWJlcmFyIGEgZXNjYWRhIScsXG4gICAgd29ybGRXaWR0aDogMzAwMCxcbiAgICB3b3JsZEhlaWdodDogNzIwLFxuICAgIGdyb3VuZFk6IDYwNCxcbiAgICBiZ0tleTogJ3N0YWdlMl9iZycsXG4gICAgYmdtS2V5OiAnYmdtX3NjaG9vbCcsXG4gICAgZmxvb3JUb3BDb2xvcjogMHhlOGE4NDgsXG4gICAgZmxvb3JCb2R5Q29sb3I6IDB4M2I2ZTljLFxuICAgIGZsb29yQWNjZW50Q29sb3I6IDB4ZmZjZjc3LFxuICAgIGxlZGdlVG9wQ29sb3I6IDB4ZjM5YzEyLFxuICAgIGxlZGdlQm9keUNvbG9yOiAweDJjNWM4YSxcbiAgICBwbGF5ZXJTdGFydFg6IDEyMCxcbiAgICBnb2FsWDogMjgxMCxcbiAgICBnb2FsUHJvcEtleTogJ3Byb3BfZG9vcl9zdGFpcnMnLFxuICAgIGdvYWxMYWJlbDogJ0VTQ0FEQSAzXHUwMEJBIEFOREFSJyxcbiAgICByZXF1aXJlc0FsbEl0ZW1zOiB0cnVlLFxuICAgIGludmVudG9yeUljb25zOiBbXG4gICAgICAnYXNzZXRzL3Nwcml0ZXMvcGhvdG9fb2xkLnBuZycsXG4gICAgICAnYXNzZXRzL3Nwcml0ZXMvcGhvdG9fZXZlbnQucG5nJyxcbiAgICAgICdhc3NldHMvc3ByaXRlcy9waG90b19wb3J0cmFpdC5wbmcnLFxuICAgICAgJ2Fzc2V0cy9zcHJpdGVzL3Bob3RvX3NwZWNpYWwucG5nJyxcbiAgICBdLFxuICAgIHBsYXRmb3JtczogW1xuICAgICAgLy8gQ2xpbWJhYmxlIGxvY2tlcnMsIHN1cHBseSBjcmF0ZXMsIGFuZCBoaWdoIGhhbGx3YXkgc2hlbHZlcyAoYWx0ZXJuYXRlIHVwcGVyL2xvd2VyIHJvdXRlcylcbiAgICAgIHsgeDogNDAwLCB5OiA2MDQsIHc6IDEyMCwgaDogMTAyLCBraW5kOiAnbG9ja2VyJyB9LFxuICAgICAgeyB4OiA2MTAsIHk6IDQzMCwgdzogMTkwLCBoOiAyNiwga2luZDogJ2xlZGdlJyB9LFxuICAgICAgeyB4OiA4NjAsIHk6IDMzNSwgdzogMTgwLCBoOiAyNiwga2luZDogJ2xlZGdlJyB9LFxuICAgICAgeyB4OiA5NjAsIHk6IDYwNCwgdzogNzIsIGg6IDcyLCBraW5kOiAnY3JhdGUnIH0sXG4gICAgICB7IHg6IDExODAsIHk6IDUwMiwgdzogMjAwLCBoOiAyNiwga2luZDogJ2xlZGdlJyB9LFxuICAgICAgeyB4OiAxNDUwLCB5OiA2MDQsIHc6IDEyMCwgaDogMTAyLCBraW5kOiAnbG9ja2VyJyB9LFxuICAgICAgeyB4OiAxNjgwLCB5OiA0MzAsIHc6IDIwMCwgaDogMjYsIGtpbmQ6ICdsZWRnZScgfSxcbiAgICAgIHsgeDogMTk0MCwgeTogMzM1LCB3OiAxOTAsIGg6IDI2LCBraW5kOiAnbGVkZ2UnIH0sXG4gICAgICB7IHg6IDIxODAsIHk6IDQ4NiwgdzogMTkwLCBoOiAyNiwga2luZDogJ2xlZGdlJyB9LFxuICAgICAgeyB4OiAyNDEwLCB5OiA2MDQsIHc6IDEyMCwgaDogMTAyLCBraW5kOiAnbG9ja2VyJyB9LFxuICAgICAgeyB4OiAyNjAwLCB5OiA0MzUsIHc6IDE2MCwgaDogMjYsIGtpbmQ6ICdsZWRnZScgfSxcbiAgICBdLFxuICAgIGNvbGxlY3RpYmxlczogW1xuICAgICAgeyBpZDogJ3MyXzEnLCB4OiA0MDAsIHk6IDQ1NCwga2luZDogJ3Bob3RvX29sZCcsIGxhYmVsOiAnRm90b2dyYWZpYSBBbnRpZ2EnLCBwb2ludHM6IDE1MCB9LFxuICAgICAgeyBpZDogJ3MyXzInLCB4OiA4NjAsIHk6IDI4Miwga2luZDogJ3Bob3RvX3NwZWNpYWwnLCBsYWJlbDogJ0ZvdG9ncmFmaWEgRXNwZWNpYWwhJywgcG9pbnRzOiAyNTAgfSxcbiAgICAgIHsgaWQ6ICdzMl8zJywgeDogOTYwLCB5OiA0ODYsIGtpbmQ6ICdwaG90b19ldmVudCcsIGxhYmVsOiAnRXZlbnRvIEVzY29sYXInLCBwb2ludHM6IDE1MCB9LFxuICAgICAgeyBpZDogJ3MyXzQnLCB4OiAxMTgwLCB5OiA0NTAsIGtpbmQ6ICdwaG90b19wb3J0cmFpdCcsIGxhYmVsOiAnUmV0cmF0byBIaXN0XHUwMEYzcmljbycsIHBvaW50czogMTUwIH0sXG4gICAgICB7IGlkOiAnczJfNScsIHg6IDE2ODAsIHk6IDM3OCwga2luZDogJ3Bob3RvX29sZCcsIGxhYmVsOiAnRm90b2dyYWZpYSBBbnRpZ2EnLCBwb2ludHM6IDE1MCB9LFxuICAgICAgeyBpZDogJ3MyXzYnLCB4OiAxOTQwLCB5OiAyODIsIGtpbmQ6ICdwaG90b19zcGVjaWFsJywgbGFiZWw6ICdGb3RvZ3JhZmlhIEVzcGVjaWFsIScsIHBvaW50czogMjUwIH0sXG4gICAgICB7IGlkOiAnczJfNycsIHg6IDIxODAsIHk6IDQzNCwga2luZDogJ3Bob3RvX2V2ZW50JywgbGFiZWw6ICdFdmVudG8gRXNjb2xhcicsIHBvaW50czogMTUwIH0sXG4gICAgICB7IGlkOiAnczJfOCcsIHg6IDI2MDAsIHk6IDM4Miwga2luZDogJ3Bob3RvX3BvcnRyYWl0JywgbGFiZWw6ICdSZXRyYXRvIEhpc3RcdTAwRjNyaWNvJywgcG9pbnRzOiAxNTAgfSxcbiAgICBdLFxuICAgIG1vbnN0ZXJzOiBbXSxcbiAgfSxcblxuICAzOiB7XG4gICAgaWQ6IDMsXG4gICAgYmFkZ2U6ICdGQVNFIDMgXHUyMDIyIDNcdTAwQkEgQU5EQVInLFxuICAgIG1pc3Npb25OYW1lOiAnRnVnYSBkb3MgTW9uc3Ryb3MnLFxuICAgIHNob3J0T2JqZWN0aXZlOiAnRGVzdmllIGRvcyBtb25zdHJvcyBlIGNoZWd1ZSBcdTAwRTAgU2FsYSBkb3MgUHJvZmVzc29yZXMhJyxcbiAgICB3b3JsZFdpZHRoOiAzMjAwLFxuICAgIHdvcmxkSGVpZ2h0OiA3MjAsXG4gICAgZ3JvdW5kWTogNjA0LFxuICAgIGJnS2V5OiAnc3RhZ2UzX2JnJyxcbiAgICBiZ21LZXk6ICdiZ21fc3Bvb2t5JyxcbiAgICBmbG9vclRvcENvbG9yOiAweDdkNGNkYixcbiAgICBmbG9vckJvZHlDb2xvcjogMHgyNDE5M2QsXG4gICAgZmxvb3JBY2NlbnRDb2xvcjogMHhiMDg0ZjUsXG4gICAgbGVkZ2VUb3BDb2xvcjogMHg5YjU5YjYsXG4gICAgbGVkZ2VCb2R5Q29sb3I6IDB4MmMxZDRhLFxuICAgIHBsYXllclN0YXJ0WDogMTEwLFxuICAgIGdvYWxYOiAzMDEwLFxuICAgIGdvYWxQcm9wS2V5OiAncHJvcF9kb29yX3N0YWZmJyxcbiAgICBnb2FsTGFiZWw6ICdTQUxBIERPUyBQUk9GRVNTT1JFUycsXG4gICAgcmVxdWlyZXNBbGxJdGVtczogZmFsc2UsXG4gICAgaW52ZW50b3J5SWNvbnM6IFsnYXNzZXRzL3Nwcml0ZXMvcGhvdG9fc3BlY2lhbC5wbmcnXSxcbiAgICBwbGF0Zm9ybXM6IFtcbiAgICAgIC8vIEVzY2FwZSBwbGF0Zm9ybXMsIGNyYXRlcywgYW5kIGxvY2tlcnMgdG8gbGVhcCBvdmVyIHBhdHJvbGxpbmcvY2hhc2luZy9hbWJ1c2ggbW9uc3RlcnNcbiAgICAgIHsgeDogNDIwLCB5OiA2MDQsIHc6IDcyLCBoOiA3Miwga2luZDogJ2NyYXRlJyB9LFxuICAgICAgeyB4OiA2NDAsIHk6IDQ5MiwgdzogMjAwLCBoOiAyNiwga2luZDogJ2xlZGdlJyB9LFxuICAgICAgeyB4OiA5NjAsIHk6IDYwNCwgdzogMTIwLCBoOiAxMDIsIGtpbmQ6ICdsb2NrZXInIH0sXG4gICAgICB7IHg6IDEyMTAsIHk6IDQ0MCwgdzogMjEwLCBoOiAyNiwga2luZDogJ2xlZGdlJyB9LFxuICAgICAgeyB4OiAxNTQwLCB5OiA2MDQsIHc6IDcyLCBoOiA3Miwga2luZDogJ2NyYXRlJyB9LFxuICAgICAgeyB4OiAxNzUwLCB5OiA0OTIsIHc6IDIxMCwgaDogMjYsIGtpbmQ6ICdsZWRnZScgfSxcbiAgICAgIHsgeDogMjAyMCwgeTogMzkyLCB3OiAxOTAsIGg6IDI2LCBraW5kOiAnbGVkZ2UnIH0sXG4gICAgICB7IHg6IDIzMDAsIHk6IDYwNCwgdzogMTIwLCBoOiAxMDIsIGtpbmQ6ICdsb2NrZXInIH0sXG4gICAgICB7IHg6IDI1NjAsIHk6IDQ3MiwgdzogMjIwLCBoOiAyNiwga2luZDogJ2xlZGdlJyB9LFxuICAgIF0sXG4gICAgY29sbGVjdGlibGVzOiBbXG4gICAgICAvLyBPcHRpb25hbCBib251cyBzcGVjaWFsIHBob3RvcyBhbG9uZyBoaWdoIGVzY2FwZSBwYXRoc1xuICAgICAgeyBpZDogJ3MzXzEnLCB4OiA2NDAsIHk6IDQzOCwga2luZDogJ3Bob3RvX3NwZWNpYWwnLCBsYWJlbDogJ0ZvdG8gQlx1MDBGNG51cyEnLCBwb2ludHM6IDIwMCB9LFxuICAgICAgeyBpZDogJ3MzXzInLCB4OiAxMjEwLCB5OiAzODYsIGtpbmQ6ICdwaG90b19zcGVjaWFsJywgbGFiZWw6ICdGb3RvIEJcdTAwRjRudXMhJywgcG9pbnRzOiAyMDAgfSxcbiAgICAgIHsgaWQ6ICdzM18zJywgeDogMjAyMCwgeTogMzM4LCBraW5kOiAncGhvdG9fc3BlY2lhbCcsIGxhYmVsOiAnRm90byBCXHUwMEY0bnVzIScsIHBvaW50czogMjAwIH0sXG4gICAgICB7IGlkOiAnczNfNCcsIHg6IDI1NjAsIHk6IDQxOCwga2luZDogJ3Bob3RvX3NwZWNpYWwnLCBsYWJlbDogJ0ZvdG8gQlx1MDBGNG51cyEnLCBwb2ludHM6IDIwMCB9LFxuICAgIF0sXG4gICAgbW9uc3RlcnM6IFtcbiAgICAgIC8vIFBhdHJvbCBjb3JyaWRvciBnb2JsaW4gMVxuICAgICAgeyBpZDogJ20xJywga2luZDogJ3BhdHJvbCcsIHg6IDY1MCwgeTogNjA0LCBtaW5YOiA1MDAsIG1heFg6IDg0MCwgc3BlZWQ6IDEwNSB9LFxuICAgICAgLy8gQW1idXNoIHRleHRib29rIG1vbnN0ZXIgbmVhciBsb2NrZXJcbiAgICAgIHsgaWQ6ICdtMicsIGtpbmQ6ICd0dXJyZXQnLCB4OiAxMTIwLCB5OiA2MDQsIGRldGVjdFJhbmdlOiAyMjAgfSxcbiAgICAgIC8vIEZsb2F0aW5nIGNoYXNlciBwaGFudG9tIGluIG1pZCBjb3JyaWRvclxuICAgICAgeyBpZDogJ20zJywga2luZDogJ2NoYXNlcicsIHg6IDE0NTAsIHk6IDQzMCwgc3BlZWQ6IDEyOCwgZGV0ZWN0UmFuZ2U6IDM0MCB9LFxuICAgICAgLy8gUGF0cm9sIGNvcnJpZG9yIGdvYmxpbiAyXG4gICAgICB7IGlkOiAnbTQnLCBraW5kOiAncGF0cm9sJywgeDogMTg1MCwgeTogNjA0LCBtaW5YOiAxNjQwLCBtYXhYOiAyMTQwLCBzcGVlZDogMTI1IH0sXG4gICAgICAvLyBBbWJ1c2ggdGV4dGJvb2sgbW9uc3RlciBvbiBoaWdoIHNoZWxmXG4gICAgICB7IGlkOiAnbTUnLCBraW5kOiAndHVycmV0JywgeDogMjE5MCwgeTogNjA0LCBkZXRlY3RSYW5nZTogMjEwIH0sXG4gICAgICAvLyBTZWNvbmQgY2hhc2VyIHBoYW50b20gZ3VhcmRpbmcgZmluYWwgc3RyZXRjaFxuICAgICAgeyBpZDogJ202Jywga2luZDogJ2NoYXNlcicsIHg6IDI1NTAsIHk6IDM2MCwgc3BlZWQ6IDEzOCwgZGV0ZWN0UmFuZ2U6IDM2MCB9LFxuICAgICAgLy8gRmluYWwgcGF0cm9sIGdvYmxpbiBiZWZvcmUgU3RhZmYgUm9vbSBkb29yXG4gICAgICB7IGlkOiAnbTcnLCBraW5kOiAncGF0cm9sJywgeDogMjc0MCwgeTogNjA0LCBtaW5YOiAyNDQwLCBtYXhYOiAyODgwLCBzcGVlZDogMTMwIH0sXG4gICAgXSxcbiAgfSxcbn07XG4iLCAiaW1wb3J0IHR5cGUgeyBTY3JlZW5TdGF0ZSwgU3RhZ2VDb25maWcsIFRvdWNoSW5wdXRTdGF0ZSB9IGZyb20gJy4vdHlwZXMnO1xuaW1wb3J0IHsgZ2FtZUF1ZGlvIH0gZnJvbSAnLi9hdWRpbyc7XG5cbmV4cG9ydCBpbnRlcmZhY2UgSHVkQ2FsbGJhY2tzIHtcbiAgb25QbGF5OiAoKSA9PiB2b2lkO1xuICBvbk5leHRTdGFnZTogKCkgPT4gdm9pZDtcbiAgb25SZXRyeVN0YWdlOiAoKSA9PiB2b2lkO1xuICBvblJldHVyblRpdGxlOiAoKSA9PiB2b2lkO1xuICBvblBsYXlBZ2FpbjogKCkgPT4gdm9pZDtcbiAgb25SZXN0YXJ0U3RhZ2U6ICgpID0+IHZvaWQ7XG59XG5cbmV4cG9ydCBjbGFzcyBIdWRDb250cm9sbGVyIHtcbiAgcHVibGljIHJlYWRvbmx5IHRvdWNoOiBUb3VjaElucHV0U3RhdGUgPSB7XG4gICAgbGVmdDogZmFsc2UsXG4gICAgcmlnaHQ6IGZhbHNlLFxuICAgIGp1bXA6IGZhbHNlLFxuICAgIGp1bXBKdXN0UHJlc3NlZDogZmFsc2UsXG4gIH07XG5cbiAgcHJpdmF0ZSBodWRUb3AgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLXRvcCcpIGFzIEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGh1ZEhlYXJ0cyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdodWQtaGVhcnRzJykgYXMgSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgaHVkRW5lcmd5RmlsbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdodWQtZW5lcmd5LWZpbGwnKSBhcyBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBodWRTdGFnZUJhZGdlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1zdGFnZS1iYWRnZScpIGFzIEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGh1ZE1pc3Npb25OYW1lID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1taXNzaW9uLW5hbWUnKSBhcyBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBodWRJbnZJY29ucyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdodWQtaW52LWljb25zJykgYXMgSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgaHVkSXRlbUNvdW50ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1pdGVtLWNvdW50JykgYXMgSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgaHVkU2NvcmUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLXNjb3JlJykgYXMgSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgaHVkVG9hc3QgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLXRvYXN0JykgYXMgSFRNTEVsZW1lbnQ7XG5cbiAgcHJpdmF0ZSB0aXRsZVNjcmVlbiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd0aXRsZS1zY3JlZW4nKSBhcyBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBzdGFnZUNsZWFyU2NyZWVuID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3N0YWdlLWNsZWFyLXNjcmVlbicpIGFzIEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGdhbWVvdmVyU2NyZWVuID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dhbWVvdmVyLXNjcmVlbicpIGFzIEhUTUxFbGVtZW50O1xuICBwcml2YXRlIHZpY3RvcnlTY3JlZW4gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndmljdG9yeS1zY3JlZW4nKSBhcyBIVE1MRWxlbWVudDtcblxuICBwcml2YXRlIGJ0blBsYXkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXBsYXknKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBidG5OZXh0U3RhZ2UgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLW5leHQtc3RhZ2UnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBidG5SZXRyeSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tcmV0cnknKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBidG5HYW1lb3Zlck1lbnUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWdhbWVvdmVyLW1lbnUnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBidG5QbGF5QWdhaW4gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXBsYXktYWdhaW4nKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBidG5SZXN0YXJ0U3RhZ2UgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXJlc3RhcnQtc3RhZ2UnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBidG5NdXRlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1tdXRlJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG5cbiAgcHJpdmF0ZSBjbGVhclRpdGxlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2NsZWFyLXRpdGxlJykgYXMgSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgY2xlYXJTdWJ0aXRsZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdjbGVhci1zdWJ0aXRsZScpIGFzIEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGNsZWFySXRlbXMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnY2xlYXItaXRlbXMnKSBhcyBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBjbGVhclNjb3JlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2NsZWFyLXNjb3JlJykgYXMgSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZ2FtZW92ZXJTY29yZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdnYW1lb3Zlci1zY29yZScpIGFzIEhUTUxFbGVtZW50O1xuICBwcml2YXRlIHZpY3RvcnlTY29yZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd2aWN0b3J5LXNjb3JlJykgYXMgSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgdmljdG9yeUhlYXJ0cyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd2aWN0b3J5LWhlYXJ0cycpIGFzIEhUTUxFbGVtZW50O1xuICBwcml2YXRlIHRpdGxlQ29udHJvbHNIaW50ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3RpdGxlLWNvbnRyb2xzLWhpbnQnKSBhcyBIVE1MRWxlbWVudDtcblxuICBwcml2YXRlIHRvdWNoQ29udHJvbHMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndG91Y2gtY29udHJvbHMnKSBhcyBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSB0b3VjaExlZnQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndG91Y2gtbGVmdCcpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIHRvdWNoUmlnaHQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndG91Y2gtcmlnaHQnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSB0b3VjaEp1bXAgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndG91Y2gtanVtcCcpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuXG4gIHByaXZhdGUgdG9hc3RUaW1lcjogbnVtYmVyIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgY2FsbGJhY2tzOiBIdWRDYWxsYmFja3MgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBpc1RvdWNoRGV2aWNlID0gZmFsc2U7XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgdGhpcy5kZXRlY3RUb3VjaERldmljZSgpO1xuICAgIHRoaXMuYmluZFRvdWNoQnV0dG9ucygpO1xuICAgIHRoaXMudXBkYXRlTXV0ZUljb24oKTtcbiAgfVxuXG4gIHByaXZhdGUgZGV0ZWN0VG91Y2hEZXZpY2UoKTogdm9pZCB7XG4gICAgY29uc3QgY29hcnNlID0gd2luZG93Lm1hdGNoTWVkaWE/LignKHBvaW50ZXI6IGNvYXJzZSknKT8ubWF0Y2hlcyA/PyBmYWxzZTtcbiAgICBjb25zdCBoYXNUb3VjaCA9ICdvbnRvdWNoc3RhcnQnIGluIHdpbmRvdyB8fCBuYXZpZ2F0b3IubWF4VG91Y2hQb2ludHMgPiAwO1xuICAgIHRoaXMuaXNUb3VjaERldmljZSA9IGNvYXJzZSB8fCBoYXNUb3VjaDtcbiAgICBpZiAodGhpcy5pc1RvdWNoRGV2aWNlICYmIHRoaXMudGl0bGVDb250cm9sc0hpbnQpIHtcbiAgICAgIHRoaXMudGl0bGVDb250cm9sc0hpbnQuaW5uZXJIVE1MID1cbiAgICAgICAgJzxzdHJvbmc+Q29udHJvbGVzIFRvdWNoOjwvc3Ryb25nPiBVc2UgXHUyNUMwIFx1MjVCNiBwYXJhIGFuZGFyIGUgPHN0cm9uZz5QVUxBUjwvc3Ryb25nPiBwYXJhIHNhbHRhciEnO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBiaW5kQ2FsbGJhY2tzKGNiOiBIdWRDYWxsYmFja3MpOiB2b2lkIHtcbiAgICB0aGlzLmNhbGxiYWNrcyA9IGNiO1xuXG4gICAgdGhpcy5idG5QbGF5Lm9uY2xpY2sgPSAoKSA9PiB7XG4gICAgICBnYW1lQXVkaW8udW5sb2NrKCk7XG4gICAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X2NsaWNrJyk7XG4gICAgICB0aGlzLmNhbGxiYWNrcz8ub25QbGF5KCk7XG4gICAgfTtcbiAgICB0aGlzLmJ0bk5leHRTdGFnZS5vbmNsaWNrID0gKCkgPT4ge1xuICAgICAgZ2FtZUF1ZGlvLnVubG9jaygpO1xuICAgICAgZ2FtZUF1ZGlvLnBsYXlTZngoJ3NmeF9jbGljaycpO1xuICAgICAgdGhpcy5jYWxsYmFja3M/Lm9uTmV4dFN0YWdlKCk7XG4gICAgfTtcbiAgICB0aGlzLmJ0blJldHJ5Lm9uY2xpY2sgPSAoKSA9PiB7XG4gICAgICBnYW1lQXVkaW8udW5sb2NrKCk7XG4gICAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X2NsaWNrJyk7XG4gICAgICB0aGlzLmNhbGxiYWNrcz8ub25SZXRyeVN0YWdlKCk7XG4gICAgfTtcbiAgICB0aGlzLmJ0bkdhbWVvdmVyTWVudS5vbmNsaWNrID0gKCkgPT4ge1xuICAgICAgZ2FtZUF1ZGlvLnVubG9jaygpO1xuICAgICAgZ2FtZUF1ZGlvLnBsYXlTZngoJ3NmeF9jbGljaycpO1xuICAgICAgdGhpcy5jYWxsYmFja3M/Lm9uUmV0dXJuVGl0bGUoKTtcbiAgICB9O1xuICAgIHRoaXMuYnRuUGxheUFnYWluLm9uY2xpY2sgPSAoKSA9PiB7XG4gICAgICBnYW1lQXVkaW8udW5sb2NrKCk7XG4gICAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X2NsaWNrJyk7XG4gICAgICB0aGlzLmNhbGxiYWNrcz8ub25QbGF5QWdhaW4oKTtcbiAgICB9O1xuICAgIHRoaXMuYnRuUmVzdGFydFN0YWdlLm9uY2xpY2sgPSAoKSA9PiB7XG4gICAgICBnYW1lQXVkaW8udW5sb2NrKCk7XG4gICAgICBnYW1lQXVkaW8ucGxheVNmeCgnc2Z4X2NsaWNrJyk7XG4gICAgICB0aGlzLmNhbGxiYWNrcz8ub25SZXN0YXJ0U3RhZ2UoKTtcbiAgICB9O1xuICAgIHRoaXMuYnRuTXV0ZS5vbmNsaWNrID0gKCkgPT4ge1xuICAgICAgZ2FtZUF1ZGlvLnVubG9jaygpO1xuICAgICAgZ2FtZUF1ZGlvLnRvZ2dsZU11dGUoKTtcbiAgICAgIHRoaXMudXBkYXRlTXV0ZUljb24oKTtcbiAgICB9O1xuICB9XG5cbiAgcHVibGljIHNldFJlYWR5VG9QbGF5KCk6IHZvaWQge1xuICAgIHRoaXMuYnRuUGxheS5kaXNhYmxlZCA9IGZhbHNlO1xuICAgIHRoaXMuYnRuUGxheS50ZXh0Q29udGVudCA9ICdKT0dBUic7XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZU11dGVJY29uKCk6IHZvaWQge1xuICAgIHRoaXMuYnRuTXV0ZS50ZXh0Q29udGVudCA9IGdhbWVBdWRpby5pc011dGVkKCkgPyAnXHVEODNEXHVERDA3JyA6ICdcdUQ4M0RcdUREMEEnO1xuICB9XG5cbiAgcHJpdmF0ZSBiaW5kVG91Y2hCdXR0b25zKCk6IHZvaWQge1xuICAgIGNvbnN0IGJpbmRIb2xkID0gKFxuICAgICAgZWw6IEhUTUxCdXR0b25FbGVtZW50LFxuICAgICAgb25DaGFuZ2U6IChkb3duOiBib29sZWFuKSA9PiB2b2lkLFxuICAgICAgaXNKdW1wID0gZmFsc2UsXG4gICAgKSA9PiB7XG4gICAgICBjb25zdCBzdGFydCA9IChlOiBFdmVudCkgPT4ge1xuICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgIGdhbWVBdWRpby51bmxvY2soKTtcbiAgICAgICAgZWwuY2xhc3NMaXN0LmFkZCgncHJlc3NlZCcpO1xuICAgICAgICBvbkNoYW5nZSh0cnVlKTtcbiAgICAgICAgaWYgKGlzSnVtcCkgdGhpcy50b3VjaC5qdW1wSnVzdFByZXNzZWQgPSB0cnVlO1xuICAgICAgfTtcbiAgICAgIGNvbnN0IGVuZCA9IChlOiBFdmVudCkgPT4ge1xuICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgIGVsLmNsYXNzTGlzdC5yZW1vdmUoJ3ByZXNzZWQnKTtcbiAgICAgICAgb25DaGFuZ2UoZmFsc2UpO1xuICAgICAgfTtcbiAgICAgIGVsLmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgc3RhcnQpO1xuICAgICAgZWwuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcnVwJywgZW5kKTtcbiAgICAgIGVsLmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJjYW5jZWwnLCBlbmQpO1xuICAgICAgZWwuYWRkRXZlbnRMaXN0ZW5lcigncG9pbnRlcmxlYXZlJywgZW5kKTtcbiAgICB9O1xuXG4gICAgYmluZEhvbGQodGhpcy50b3VjaExlZnQsIChkKSA9PiB7XG4gICAgICB0aGlzLnRvdWNoLmxlZnQgPSBkO1xuICAgIH0pO1xuICAgIGJpbmRIb2xkKHRoaXMudG91Y2hSaWdodCwgKGQpID0+IHtcbiAgICAgIHRoaXMudG91Y2gucmlnaHQgPSBkO1xuICAgIH0pO1xuICAgIGJpbmRIb2xkKFxuICAgICAgdGhpcy50b3VjaEp1bXAsXG4gICAgICAoZCkgPT4ge1xuICAgICAgICB0aGlzLnRvdWNoLmp1bXAgPSBkO1xuICAgICAgfSxcbiAgICAgIHRydWUsXG4gICAgKTtcbiAgfVxuXG4gIHB1YmxpYyBzZXRTY3JlZW4oc2NyZWVuOiBTY3JlZW5TdGF0ZSk6IHZvaWQge1xuICAgIHRoaXMudGl0bGVTY3JlZW4uY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgc2NyZWVuICE9PSAndGl0bGUnKTtcbiAgICB0aGlzLnN0YWdlQ2xlYXJTY3JlZW4uY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgc2NyZWVuICE9PSAnc3RhZ2VjbGVhcicpO1xuICAgIHRoaXMuZ2FtZW92ZXJTY3JlZW4uY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgc2NyZWVuICE9PSAnZ2FtZW92ZXInKTtcbiAgICB0aGlzLnZpY3RvcnlTY3JlZW4uY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgc2NyZWVuICE9PSAndmljdG9yeScpO1xuICAgIHRoaXMuaHVkVG9wLmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsIHNjcmVlbiA9PT0gJ3RpdGxlJyk7XG5cbiAgICBjb25zdCBzaG93VG91Y2ggPVxuICAgICAgc2NyZWVuID09PSAncGxheWluZycgJiYgKHRoaXMuaXNUb3VjaERldmljZSB8fCB3aW5kb3cuaW5uZXJXaWR0aCA8PSA5MDApO1xuICAgIHRoaXMudG91Y2hDb250cm9scy5jbGFzc0xpc3QudG9nZ2xlKCdhY3RpdmUnLCBzaG93VG91Y2gpO1xuXG4gICAgaWYgKHNjcmVlbiAhPT0gJ3BsYXlpbmcnKSB7XG4gICAgICB0aGlzLnRvdWNoLmxlZnQgPSBmYWxzZTtcbiAgICAgIHRoaXMudG91Y2gucmlnaHQgPSBmYWxzZTtcbiAgICAgIHRoaXMudG91Y2guanVtcCA9IGZhbHNlO1xuICAgICAgdGhpcy50b3VjaC5qdW1wSnVzdFByZXNzZWQgPSBmYWxzZTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlU3RhZ2VJbmZvKHN0YWdlOiBTdGFnZUNvbmZpZyk6IHZvaWQge1xuICAgIHRoaXMuaHVkU3RhZ2VCYWRnZS50ZXh0Q29udGVudCA9IHN0YWdlLmJhZGdlO1xuICAgIHRoaXMuaHVkTWlzc2lvbk5hbWUudGV4dENvbnRlbnQgPSBzdGFnZS5taXNzaW9uTmFtZTtcbiAgICB0aGlzLmh1ZEludkljb25zLmlubmVySFRNTCA9ICcnO1xuICAgIGZvciAoY29uc3Qgc3JjIG9mIHN0YWdlLmludmVudG9yeUljb25zKSB7XG4gICAgICBjb25zdCBpbWcgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdpbWcnKTtcbiAgICAgIGltZy5zcmMgPSBzcmM7XG4gICAgICBpbWcuY2xhc3NOYW1lID0gJ2ludi1taW5pLWljb24nO1xuICAgICAgaW1nLmFsdCA9ICcnO1xuICAgICAgdGhpcy5odWRJbnZJY29ucy5hcHBlbmRDaGlsZChpbWcpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGVTdGF0cyhcbiAgICBsaXZlczogbnVtYmVyLFxuICAgIG1heExpdmVzOiBudW1iZXIsXG4gICAgZW5lcmd5OiBudW1iZXIsXG4gICAgY29sbGVjdGVkOiBudW1iZXIsXG4gICAgcmVxdWlyZWQ6IG51bWJlcixcbiAgICBzY29yZTogbnVtYmVyLFxuICAgIHJlcXVpcmVzQWxsOiBib29sZWFuLFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBoZWFydFNwYW5zID0gdGhpcy5odWRIZWFydHMucXVlcnlTZWxlY3RvckFsbCgnLmhlYXJ0LWljb24nKTtcbiAgICBoZWFydFNwYW5zLmZvckVhY2goKHNwYW4sIGlkeCkgPT4ge1xuICAgICAgc3Bhbi5jbGFzc0xpc3QudG9nZ2xlKCdlbXB0eScsIGlkeCA+PSBsaXZlcyk7XG4gICAgfSk7XG5cbiAgICBjb25zdCBwY3QgPSBNYXRoLm1heCgwLCBNYXRoLm1pbigxMDAsIE1hdGgucm91bmQoZW5lcmd5KSkpO1xuICAgIHRoaXMuaHVkRW5lcmd5RmlsbC5zdHlsZS53aWR0aCA9IGAke3BjdH0lYDtcbiAgICBpZiAocGN0IDwgMzApIHtcbiAgICAgIHRoaXMuaHVkRW5lcmd5RmlsbC5zdHlsZS5iYWNrZ3JvdW5kID0gJ2xpbmVhci1ncmFkaWVudCg5MGRlZywgI2ZmNmI2YiAwJSwgI2YzOWMxMiAxMDAlKSc7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuaHVkRW5lcmd5RmlsbC5zdHlsZS5iYWNrZ3JvdW5kID0gJ2xpbmVhci1ncmFkaWVudCg5MGRlZywgIzM1ZDA3ZiAwJSwgIzdlZjI5ZCAxMDAlKSc7XG4gICAgfVxuXG4gICAgaWYgKHJlcXVpcmVzQWxsKSB7XG4gICAgICB0aGlzLmh1ZEl0ZW1Db3VudC50ZXh0Q29udGVudCA9IGAke2NvbGxlY3RlZH0vJHtyZXF1aXJlZH1gO1xuICAgICAgdGhpcy5odWRJdGVtQ291bnQuc3R5bGUuY29sb3IgPSBjb2xsZWN0ZWQgPj0gcmVxdWlyZWQgPyAnI2ZmZDU0ZicgOiAnIzdlZjI5ZCc7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuaHVkSXRlbUNvdW50LnRleHRDb250ZW50ID0gY29sbGVjdGVkID4gMCA/IGBcdTI2MDUgJHtjb2xsZWN0ZWR9LyR7cmVxdWlyZWR9YCA6ICdTQUxBIFx1Mjc5Qyc7XG4gICAgICB0aGlzLmh1ZEl0ZW1Db3VudC5zdHlsZS5jb2xvciA9ICcjZmZkNTRmJztcbiAgICB9XG5cbiAgICB0aGlzLmh1ZFNjb3JlLnRleHRDb250ZW50ID0gYCR7c2NvcmV9IFBUU2A7XG4gICAgdm9pZCBtYXhMaXZlcztcbiAgfVxuXG4gIHB1YmxpYyBzaG93VG9hc3QobWVzc2FnZTogc3RyaW5nLCBzdHlsZTogJ29rJyB8ICd3YXJuJyB8ICdzcG9va3knID0gJ29rJywgZHVyYXRpb25NcyA9IDI4MDApOiB2b2lkIHtcbiAgICB0aGlzLmh1ZFRvYXN0LnRleHRDb250ZW50ID0gbWVzc2FnZTtcbiAgICB0aGlzLmh1ZFRvYXN0LmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicsICd3YXJuJywgJ3Nwb29reScpO1xuICAgIGlmIChzdHlsZSAhPT0gJ29rJykgdGhpcy5odWRUb2FzdC5jbGFzc0xpc3QuYWRkKHN0eWxlKTtcblxuICAgIGlmICh0aGlzLnRvYXN0VGltZXIgIT09IG51bGwpIHtcbiAgICAgIHdpbmRvdy5jbGVhclRpbWVvdXQodGhpcy50b2FzdFRpbWVyKTtcbiAgICB9XG4gICAgdGhpcy50b2FzdFRpbWVyID0gd2luZG93LnNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgdGhpcy5odWRUb2FzdC5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICAgIHRoaXMudG9hc3RUaW1lciA9IG51bGw7XG4gICAgfSwgZHVyYXRpb25Ncyk7XG4gIH1cblxuICBwdWJsaWMgc2hvd1N0YWdlQ2xlYXIoc3RhZ2U6IFN0YWdlQ29uZmlnLCBjb2xsZWN0ZWQ6IG51bWJlciwgcmVxdWlyZWQ6IG51bWJlciwgc2NvcmU6IG51bWJlcik6IHZvaWQge1xuICAgIGlmIChzdGFnZS5pZCA9PT0gMSkge1xuICAgICAgdGhpcy5jbGVhclRpdGxlLnRleHRDb250ZW50ID0gJ01JU1NcdTAwQzNPIENPTkNMVVx1MDBDRERBISc7XG4gICAgICB0aGlzLmNsZWFyU3VidGl0bGUudGV4dENvbnRlbnQgPSAnQ29tcG9zdGVpcmEgYWJhc3RlY2lkYSEgSG9yYSBkZSBzdWJpciBhbyAyXHUwMEJBIEFuZGFyLic7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuY2xlYXJUaXRsZS50ZXh0Q29udGVudCA9ICdGT1RPR1JBRklBUyBTQUxWQVMhJztcbiAgICAgIHRoaXMuY2xlYXJTdWJ0aXRsZS50ZXh0Q29udGVudCA9ICdBIGVzY2FkYSBwYXJhIG8gbWlzdGVyaW9zbyAzXHUwMEJBIEFuZGFyIGZvaSBsaWJlcmFkYSEnO1xuICAgIH1cbiAgICB0aGlzLmNsZWFySXRlbXMudGV4dENvbnRlbnQgPSBgJHtjb2xsZWN0ZWR9LyR7cmVxdWlyZWR9YDtcbiAgICB0aGlzLmNsZWFyU2NvcmUudGV4dENvbnRlbnQgPSBTdHJpbmcoc2NvcmUpO1xuICAgIHRoaXMuc2V0U2NyZWVuKCdzdGFnZWNsZWFyJyk7XG4gIH1cblxuICBwdWJsaWMgc2hvd0dhbWVPdmVyKHNjb3JlOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLmdhbWVvdmVyU2NvcmUudGV4dENvbnRlbnQgPSBTdHJpbmcoc2NvcmUpO1xuICAgIHRoaXMuc2V0U2NyZWVuKCdnYW1lb3ZlcicpO1xuICB9XG5cbiAgcHVibGljIHNob3dWaWN0b3J5KHNjb3JlOiBudW1iZXIsIGxpdmVzOiBudW1iZXIsIG1heExpdmVzOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLnZpY3RvcnlTY29yZS50ZXh0Q29udGVudCA9IFN0cmluZyhzY29yZSk7XG4gICAgdGhpcy52aWN0b3J5SGVhcnRzLnRleHRDb250ZW50ID0gYCR7bGl2ZXN9LyR7bWF4TGl2ZXN9IFx1Mjc2NFx1RkUwRmA7XG4gICAgdGhpcy5zZXRTY3JlZW4oJ3ZpY3RvcnknKTtcbiAgfVxufVxuXG5leHBvcnQgY29uc3QgaHVkID0gbmV3IEh1ZENvbnRyb2xsZXIoKTtcbiJdLAogICJtYXBwaW5ncyI6ICI7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0FBQUE7QUFBQTtBQUFBLGFBQU8sVUFBVSxXQUFXO0FBQUE7QUFBQTs7O0FDQTVCLE1BQUFBLGlCQUFtQjs7O0FDQW5CLHNCQUFtQjs7O0FDNERuQixNQUFNLDBCQUEwQjtBQUdoQyxNQUFNLG1CQUFtQixvQkFBSSxRQUEyQjtBQUV4RCxXQUFTLGdCQUE4QztBQUNyRCxXQUFRLFdBQStDO0FBQUEsRUFDekQ7QUFFQSxXQUFTLGdCQUNQLFNBQ0EsSUFDWTtBQUNaLFFBQUksaUJBQWlCLElBQUksT0FBTyxHQUFHO0FBQ2pDLGFBQU8sUUFBUSxPQUFPLElBQUksTUFBTSx3QkFBd0IsQ0FBQztBQUFBLElBQzNEO0FBQ0EsV0FBTyxJQUFJLFFBQVcsQ0FBQyxTQUFTLFdBQVc7QUFDekMsVUFBSSxVQUFVO0FBQ2QsWUFBTSxRQUFRLFdBQVcsTUFBTTtBQUM3QixZQUFJLFFBQVM7QUFDYixrQkFBVTtBQUNWLHlCQUFpQixJQUFJLE9BQU87QUFDNUIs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RUFBRSxDQUFDO0FBQ2QsVUFBRSxDQUFDLElBQUksSUFBSSxFQUFFLENBQUM7QUFDZCxVQUFFLENBQUMsSUFBSSxJQUFJLEVBQUUsQ0FBQztBQUNkLFVBQUUsQ0FBQyxJQUFJLElBQUksRUFBRSxDQUFDO0FBQUEsTUFDaEI7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUVBLFdBQVMsT0FBYTtBQUNwQixVQUFNLFNBQXVDO0FBQUEsTUFDM0MsTUFBTSxlQUFBQSxRQUFPO0FBQUEsTUFDYixRQUFRO0FBQUEsTUFDUixPQUFPLE9BQU87QUFBQSxNQUNkLFFBQVEsT0FBTztBQUFBLE1BQ2YsaUJBQWlCO0FBQUEsTUFDakIsT0FBTztBQUFBLFFBQ0wsTUFBTSxlQUFBQSxRQUFPLE1BQU07QUFBQSxRQUNuQixZQUFZLGVBQUFBLFFBQU8sTUFBTTtBQUFBLE1BQzNCO0FBQUEsTUFDQSxRQUFRO0FBQUEsUUFDTixXQUFXO0FBQUEsUUFDWCxjQUFjO0FBQUEsTUFDaEI7QUFBQSxNQUNBLFNBQVM7QUFBQSxRQUNQLFNBQVM7QUFBQSxRQUNULFFBQVE7QUFBQSxVQUNOLFNBQVMsRUFBRSxHQUFHLEdBQUcsR0FBRyxLQUFLO0FBQUEsVUFDekIsT0FBTztBQUFBLFFBQ1Q7QUFBQSxNQUNGO0FBQUEsTUFDQSxXQUFXO0FBQUEsUUFDVCxVQUFVO0FBQUEsTUFDWjtBQUFBLE1BQ0EsT0FBTyxDQUFDLFdBQVcsU0FBUztBQUFBLElBQzlCO0FBRUEsVUFBTSxPQUFPLElBQUksZUFBQUEsUUFBTyxLQUFLLE1BQU07QUFHbkMsU0FBSyxRQUFRLGlCQUFpQixvQkFBb0IsQ0FBQyxNQUFNO0FBQ3ZELFFBQUUsZUFBZTtBQUFBLElBQ25CLENBQUM7QUFBQSxFQUNIO0FBRUEsT0FBSyxLQUFLOyIsCiAgIm5hbWVzIjogWyJpbXBvcnRfcGhhc2VyIiwgIlBoYXNlciIsICJpbXBvcnRfcGhhc2VyIiwgIlBoYXNlciIsICJQaGFzZXIiXQp9Cg==
