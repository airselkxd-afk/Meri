import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioEngine } from './audioEngine';
import {
  HELM_BREAKER_VY,
  LAUNCH_ENEMY_VY,
  LAUNCH_PLAYER_HOLD_VY,
  RESONANCE_DAMAGE_MULT,
  RESONANCE_DURATION_SECONDS,
  RESONANCE_HP_REGEN_PER_SEC,
  RESONANCE_SPEED_MULT,
  StyleState,
  STYLE_TIERS,
  applyAirStall,
  applyLaunchImpulse,
  applyStyleDamagePenalty,
  calculateFinalStyleRank,
  canAcquireAttackToken,
  canActivateResonance,
  createInitialStyleState,
  getMaxResonance,
  getStyleProgressInTier,
  isEnemyExecutable,
  isWithinParryWindow,
  registerStyleMove,
  stepVerticalPhysics,
  tickStyleDecay,
} from './combatRules';
import { EnemyAnim, MaraAnim, SpriteBank, createSpriteBank } from './spriteAtlas';
import { StageHandle, buildZoneStage } from './stageBuilder';
import {
  DialogueLine,
  EnemyArchetype,
  FloatingCallout,
  GameSettings,
  GameShellState,
  HudSnapshot,
  MinimapActor,
  MoveKind,
  RELICS,
  RelicInfo,
  RunSummary,
  TargetHudInfo,
  WeaponMode,
  WorldPrompt,
  ZONES,
  ZONE_DIALOGUES,
  ZoneId,
} from './types';

interface EnemyEntity {
  id: string;
  archetype: EnemyArchetype;
  name: string;
  subtitle?: string;
  isBoss: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  airStallTimer: number;
  grounded: boolean;
  facing: number; // 1 right, -1 left
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  radius: number;
  height: number;
  spriteScale: number;
  aiState: 'idle' | 'move' | 'telegraph' | 'attack' | 'recover' | 'hurt' | 'stagger' | 'dying';
  stateTimer: number;
  attackCooldown: number;
  telegraphDuration: number;
  parryable: boolean;
  parryWindowStart: number;
  parryWindowEnd: number;
  hitFlashTimer: number;
  dyingTimer: number;
  hasAttackToken: boolean;
  bossPatternIdx: number;
  mesh: THREE.Sprite;
  shadow: THREE.Mesh;
  telegraphRing: THREE.Mesh;
}

interface BloodParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  isGib: boolean;
  rotSpeed: number;
  mesh: THREE.Sprite;
}

interface AfterimageGhost {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Sprite;
}

interface SlashVfx {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Sprite;
}

interface ProjectileEntity {
  active: boolean;
  fromPlayer: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  homing: boolean;
  mesh: THREE.Mesh;
}

interface FractureHazard {
  active: boolean;
  x: number;
  z: number;
  angle: number;
  length: number;
  width: number;
  timer: number;
  detonated: boolean;
  mesh: THREE.Mesh;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunEnd: (summary: RunSummary) => void;
  onRelicUnlocked: (relicId: 'astrolabe' | 'sextant') => void;
  onZoneReached: (zoneId: ZoneId) => void;
}

const _projVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio: AudioEngine;
  private sprites: SpriteBank;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private stage: StageHandle | null = null;
  private resizeObserver: ResizeObserver;

  private frameId = 0;
  private lastPerfTime = 0;
  private elapsedReal = 0;
  private runElapsed = 0;
  private disposed = false;

  // Shell & Settings
  private shellState: GameShellState = 'title';
  private settings: GameSettings = {
    musicVolume: 0.45,
    sfxVolume: 0.72,
    screenShake: true,
    goreIntensity: 'maximum',
  };

  // Player state
  private player = {
    x: 0,
    y: 0,
    z: 2.2,
    vx: 0,
    vy: 0,
    vz: 0,
    airStallTimer: 0,
    grounded: true,
    facing: 1,
    hp: 100,
    maxHp: 100,
    ghostHp: 100,
    resonance: 240,
    resonanceActive: false,
    resonanceTimer: 0,
    weaponMode: 'blade' as WeaponMode,
    comboStep: 0,
    comboResetTimer: 0,
    attackTimer: 0,
    attackCooldown: 0,
    gunCooldown: 0,
    dashCooldown: 0,
    invulnTimer: 0,
    hurtTimer: 0,
    anim: 'idle' as MaraAnim,
    animTimer: 0,
    walkDist: 0,
    squashX: 1,
    squashY: 1,
    launchHoldTimer: 0,
    launchHeldTriggered: false,
    helmBreaking: false,
    hasAstrolabe: false,
    hasSextant: false,
    mesh: null as unknown as THREE.Sprite,
    shadow: null as unknown as THREE.Mesh,
    actionLight: null as unknown as THREE.PointLight,
  };

  // Static NPCs
  private eliSprite: THREE.Sprite | null = null;
  private eliShadow: THREE.Mesh | null = null;

  // Entities & Pools
  private enemies: EnemyEntity[] = [];
  private particles: BloodParticle[] = [];
  private ghosts: AfterimageGhost[] = [];
  private slashes: SlashVfx[] = [];
  private projectiles: ProjectileEntity[] = [];
  private decals: THREE.Mesh[] = [];
  private decalCursor = 0;
  private fractureHazards: FractureHazard[] = [];

  // Zone & Wave progression
  private currentZone: ZoneId = 1;
  private waveIndex = 0;
  private zoneCleared = false;
  private relicClaimedInZone = false;
  private bossPhase2Triggered = false;
  private victoryTriggered = false;
  private defeatTriggered = false;
  private defeatDelayTimer = 0;

  // Style, Combat Juice & Cinematics
  private style: StyleState = createInitialStyleState();
  private executionsCount = 0;
  private parriesCount = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private camZoomOffset = 0;
  private execCinematicTimer = 0;
  private execTarget: EnemyEntity | null = null;
  private execClimaxPending = false;
  private calloutIdSeq = 1;
  private callouts: Array<FloatingCallout & { worldX: number; worldY: number; worldZ: number; ttl: number }> = [];

  // Dialogue & Relic banner
  private dialogueQueue: DialogueLine[] = [];
  private relicBanner: RelicInfo | null = null;
  private relicBannerTimer = 0;

  // Input State (Edge-triggered + held)
  private keysHeld = new Set<string>();
  private attackBufferTimer = 0;
  private launchBufferTimer = 0;
  private dashBufferTimer = 0;
  private hudEmitAccum = 0;
  private dirtyHud = true;

  // Shared Geometries & Materials
  private shadowGeo = new THREE.CircleGeometry(0.72, 16);
  private shadowMat = new THREE.MeshBasicMaterial({
    color: 0x05060a,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  private ringGeo = new THREE.RingGeometry(0.9, 1.15, 24);
  private decalGeo = new THREE.PlaneGeometry(1.75, 1.75);
  private projGeo = new THREE.SphereGeometry(0.22, 8, 8);

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new AudioEngine();
    this.sprites = createSpriteBank();
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer configured cleanly per Three.js skill (including software-WebGL guard)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rect = this.container.getBoundingClientRect();
    const w = Math.max(rect.width || window.innerWidth, 320);
    const h = Math.max(rect.height || window.innerHeight, 240);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0d14);
    this.scene.fog = new THREE.FogExp2(0x0d111c, 0.017);

    // Mandatory studio environment reflection map (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool 3-point diorama lighting rig
    const hemi = new THREE.HemisphereLight(0x5288a8, 0x261420, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffdfb0, 1.35);
    keyLight.position.set(10, 18, 12);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -16;
      keyLight.shadow.camera.right = 16;
      keyLight.shadow.camera.top = 16;
      keyLight.shadow.camera.bottom = -16;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9a36ff, 0.6);
    rimLight.position.set(-12, 9, -14);
    this.scene.add(rimLight);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 220);
    this.camera.position.set(0, 11.5, 16.5);
    this.camera.lookAt(0, 1.2, 0);

    this.initPlayerMeshes();
    this.initPools();
    this.loadZone(1, false);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastPerfTime = performance.now();
    this.tick();
  }

  public getPortraits() {
    return this.sprites.portraits;
  }

  public setSettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.audio.setVolumes(settings.musicVolume, settings.sfxVolume);
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public setShellState(state: GameShellState): void {
    this.shellState = state;
    this.audio.setPaused(state === 'paused');
    if (state === 'playing') {
      this.keysHeld.clear();
      this.audio.unlock();
      this.audio.startMusic();
    } else if (state === 'title') {
      this.audio.stopMusic();
      this.loadZone(1, false);
    }
    this.dirtyHud = true;
    this.emitHud();
  }

  public startNewGame(startZone: ZoneId = 1, unlockedRelics: Array<'astrolabe' | 'sextant'> = []): void {
    this.audio.unlock();
    this.audio.startMusic();
    this.keysHeld.clear();
    this.runElapsed = 0;
    this.executionsCount = 0;
    this.parriesCount = 0;
    this.victoryTriggered = false;
    this.defeatTriggered = false;
    this.defeatDelayTimer = 0;
    this.style = createInitialStyleState();

    this.player.hp = this.player.maxHp;
    this.player.ghostHp = this.player.maxHp;
    this.player.resonance = 300; // Start with 3 segments ready so player can experience Resonance early
    this.player.resonanceActive = false;
    this.player.resonanceTimer = 0;
    this.player.weaponMode = 'blade';
    this.player.hasAstrolabe = unlockedRelics.includes('astrolabe') || startZone >= 3;
    this.player.hasSextant = unlockedRelics.includes('sextant') || startZone >= 4;

    this.shellState = 'playing';
    this.loadZone(startZone, true);
    this.dirtyHud = true;
    this.emitHud();
  }

  public retryCurrentZone(): void {
    this.audio.unlock();
    this.audio.startMusic();
    this.keysHeld.clear();
    this.defeatTriggered = false;
    this.defeatDelayTimer = 0;
    this.victoryTriggered = false;
    this.player.hp = this.player.maxHp;
    this.player.ghostHp = this.player.maxHp;
    this.player.resonance = Math.max(this.player.resonance, 300);
    this.player.resonanceActive = false;
    this.player.resonanceTimer = 0;
    this.style = createInitialStyleState();
    this.shellState = 'playing';
    this.loadZone(this.currentZone, false);
    this.dirtyHud = true;
    this.emitHud();
  }

  public warpToZone(zoneId: ZoneId): void {
    this.audio.unlock();
    this.player.hp = this.player.maxHp;
    this.player.ghostHp = this.player.maxHp;
    if (zoneId >= 3) this.player.hasAstrolabe = true;
    if (zoneId >= 4) this.player.hasSextant = true;
    this.loadZone(zoneId, true);
    this.dirtyHud = true;
    this.emitHud();
  }

  public advanceDialogue(): void {
    if (this.dialogueQueue.length === 0) return;
    this.audio.playUiClick();
    this.dialogueQueue.shift();
    this.dirtyHud = true;
    this.emitHud();
  }

  public toggleWeaponMode(forceMode?: WeaponMode): void {
    const next: WeaponMode = forceMode ?? (this.player.weaponMode === 'blade' ? 'revolver' : 'blade');
    if (next !== this.player.weaponMode) {
      this.player.weaponMode = next;
      this.audio.playUiClick();
      this.dirtyHud = true;
      this.emitHud();
    }
  }

  private initPlayerMeshes(): void {
    const mat = new THREE.SpriteMaterial({
      map: this.sprites.mara.idle,
      transparent: true,
      alphaTest: 0.1,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.85, 2.85, 1);
    sprite.center.set(0.5, 0.08);
    this.scene.add(sprite);
    this.player.mesh = sprite;

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.rotation.x = -Math.PI * 0.5;
    shadow.position.y = 0.015;
    this.scene.add(shadow);
    this.player.shadow = shadow;

    // Dynamic muzzle flash / Resonance aura PointLight
    const actionLight = new THREE.PointLight(0xffb347, 0, 10, 1.8);
    this.scene.add(actionLight);
    this.player.actionLight = actionLight;
  }

  private initPools(): void {
    const maxParticles = this.isSoftwareGl ? 56 : 110;
    for (let i = 0; i < maxParticles; i++) {
      const isGib = i >= maxParticles - 24;
      const mat = isGib
        ? new THREE.SpriteMaterial({
            map: this.sprites.gibTextures[i % 3],
            color: 0xffffff,
            transparent: true,
            opacity: 1,
          })
        : new THREE.SpriteMaterial({
            color: i % 3 === 0 ? 0xff222a : 0x990e14,
            transparent: true,
            opacity: 1,
          });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        isGib,
        rotSpeed: 0,
        mesh: sp,
      });
    }

    for (let i = 0; i < 12; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.sprites.mara.dash,
        color: 0x2ee6d6,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(2.85, 2.85, 1);
      sp.center.set(0.5, 0.08);
      sp.visible = false;
      this.scene.add(sp);
      this.ghosts.push({ active: false, life: 0, maxLife: 0.25, mesh: sp });
    }

    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.sprites.slashCrimson,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.slashes.push({ active: false, life: 0, maxLife: 0.16, mesh: sp });
    }

    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
      const m = new THREE.Mesh(this.projGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        damage: 10,
        homing: false,
        mesh: m,
      });
    }

    // Persistent dark-red blood splatter decals on 3D planks/stone (low roughness reflects amber lanterns!)
    const maxDecals = 40;
    for (let i = 0; i < maxDecals; i++) {
      const mat = new THREE.MeshStandardMaterial({
        map: this.sprites.bloodDecals[i % this.sprites.bloodDecals.length],
        transparent: true,
        opacity: 0.92,
        roughness: 0.14,
        metalness: 0.1,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const m = new THREE.Mesh(this.decalGeo, mat);
      m.rotation.x = -Math.PI * 0.5;
      m.visible = false;
      this.scene.add(m);
      this.decals.push(m);
    }

    // Phase 2 Boss Fracture Cut hazard strips
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff2e38,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 1.3), mat);
      m.rotation.x = -Math.PI * 0.5;
      m.position.y = 0.06;
      m.visible = false;
      this.scene.add(m);
      this.fractureHazards.push({
        active: false,
        x: 0,
        z: 0,
        angle: 0,
        length: 24,
        width: 1.3,
        timer: 0,
        detonated: false,
        mesh: m,
      });
    }
  }

  private clearZoneEntities(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.mesh);
      this.scene.remove(e.shadow);
      this.scene.remove(e.telegraphRing);
      e.mesh.material.dispose();
      (e.telegraphRing.material as THREE.Material).dispose();
    }
    this.enemies = [];

    if (this.eliSprite) {
      this.scene.remove(this.eliSprite);
      this.eliSprite.material.dispose();
      this.eliSprite = null;
    }
    if (this.eliShadow) {
      this.scene.remove(this.eliShadow);
      this.eliShadow = null;
    }

    for (const d of this.decals) d.visible = false;
    this.decalCursor = 0;
    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const f of this.fractureHazards) {
      f.active = false;
      f.mesh.visible = false;
    }
    this.callouts = [];
  }

  private loadZone(zoneId: ZoneId, playIntroDialogue: boolean): void {
    this.currentZone = zoneId;
    this.callbacks.onZoneReached(zoneId);
    this.clearZoneEntities();

    if (this.stage) {
      this.scene.remove(this.stage.group);
      this.stage.dispose();
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.stage = buildZoneStage(zoneId, maxAniso, this.isSoftwareGl);
    this.scene.add(this.stage.group);

    // Spawn Mara on an open path facing right (+1)
    this.player.x = zoneId === 4 ? -5.8 : -4.5;
    this.player.y = 0;
    this.player.z = 2.0;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.grounded = true;
    this.player.facing = 1;
    this.player.anim = 'idle';
    this.player.helmBreaking = false;
    this.execCinematicTimer = 0;
    this.execTarget = null;
    this.execClimaxPending = false;
    this.bossPhase2Triggered = false;

    this.waveIndex = 0;
    this.zoneCleared = zoneId === 1;
    this.relicClaimedInZone = false;
    this.dialogueQueue = [];

    if (zoneId === 1) {
      // Eli Vance NPC + Practice Dummy
      const eliMat = new THREE.SpriteMaterial({ map: this.sprites.eli, transparent: true, alphaTest: 0.1 });
      this.eliSprite = new THREE.Sprite(eliMat);
      this.eliSprite.scale.set(2.7, 2.7, 1);
      this.eliSprite.center.set(0.5, 0.08);
      this.eliSprite.position.set(-2.2, 0, -2.2);
      this.scene.add(this.eliSprite);

      this.eliShadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      this.eliShadow.rotation.x = -Math.PI * 0.5;
      this.eliShadow.position.set(-2.2, 0.015, -2.2);
      this.scene.add(this.eliShadow);

      this.spawnEnemy('dummy', 2.4, -0.5);
      if (playIntroDialogue) {
        this.dialogueQueue = [...ZONE_DIALOGUES.haven_intro];
      }
    } else if (zoneId === 2) {
      this.spawnZone2Wave(0);
      if (playIntroDialogue) {
        this.dialogueQueue = [...ZONE_DIALOGUES.sanctum_intro];
      }
    } else if (zoneId === 3) {
      this.spawnZone3Wave(0);
      if (playIntroDialogue) {
        this.dialogueQueue = [...ZONE_DIALOGUES.deck_intro];
      }
    } else if (zoneId === 4) {
      this.spawnEnemy('vaelis', 4.8, -0.5);
      if (playIntroDialogue) {
        this.dialogueQueue = [...ZONE_DIALOGUES.boss_intro];
      }
    }

    this.syncPlayerSprite();
  }

  private spawnZone2Wave(wave: number): void {
    this.waveIndex = wave;
    if (wave === 0) {
      this.spawnEnemy('sailor', 3.5, -1.8);
      this.spawnEnemy('sailor', 5.2, 2.4);
      this.spawnEnemy('cultist', 6.8, -2.8);
    } else {
      this.spawnEnemy('sailor', -6.0, -3.0);
      this.spawnEnemy('sailor', 5.5, 2.8);
      this.spawnEnemy('cultist', 7.2, -2.4);
      this.spawnEnemy('cultist', -6.8, 3.2);
    }
  }

  private spawnZone3Wave(wave: number): void {
    this.waveIndex = wave;
    if (wave === 0) {
      this.spawnEnemy('sailor', 2.6, -2.2);
      this.spawnEnemy('sailor', 5.4, 2.8);
      this.spawnEnemy('cultist', 7.4, -3.2);
      this.spawnEnemy('sailor', -1.8, -4.4);
    } else {
      this.spawnEnemy('tormentor', 5.2, -0.8);
      this.spawnEnemy('sailor', 2.4, 3.5);
      this.spawnEnemy('cultist', 8.0, -3.8);
    }
  }

  private spawnEnemy(archetype: EnemyArchetype, x: number, z: number): void {
    const id = `${archetype}_${Math.random().toString(36).slice(2, 7)}`;
    let name = 'UNBOUND SAILOR';
    let subtitle: string | undefined;
    let maxHp = 190;
    let radius = 0.85;
    let height = 2.4;
    let spriteScale = 2.85;
    let isBoss = false;
    let tex = this.sprites.sailor.idle;

    if (archetype === 'dummy') {
      name = 'TRAINING SPAR DUMMY';
      maxHp = 9999;
      tex = this.sprites.dummy;
    } else if (archetype === 'cultist') {
      name = 'VOID CULTIST';
      maxHp = 165;
      tex = this.sprites.cultist.idle;
    } else if (archetype === 'tormentor') {
      name = 'UNBOUND TORMENTOR';
      subtitle = 'ANCHOR EXECUTIONER';
      maxHp = 620;
      radius = 1.25;
      height = 3.5;
      spriteScale = 4.0;
      tex = this.sprites.tormentor.idle;
    } else if (archetype === 'vaelis') {
      name = 'LORD VAELIS';
      subtitle = 'THE FRACTURE SOVEREIGN';
      maxHp = 1280;
      radius = 1.2;
      height = 3.6;
      spriteScale = 4.2;
      isBoss = true;
      tex = this.sprites.vaelis.idle;
    }

    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.1 });
    const mesh = new THREE.Sprite(mat);
    mesh.scale.set(spriteScale, spriteScale, 1);
    mesh.center.set(0.5, 0.08);
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.rotation.x = -Math.PI * 0.5;
    const sScale = isBoss || archetype === 'tormentor' ? 1.55 : 1.0;
    shadow.scale.set(sScale, sScale, 1);
    shadow.position.set(x, 0.015, z);
    this.scene.add(shadow);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2e38,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const telegraphRing = new THREE.Mesh(this.ringGeo, ringMat);
    telegraphRing.rotation.x = -Math.PI * 0.5;
    telegraphRing.position.set(x, 0.04, z);
    telegraphRing.visible = false;
    this.scene.add(telegraphRing);

    this.enemies.push({
      id,
      archetype,
      name,
      subtitle,
      isBoss,
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      airStallTimer: 0,
      grounded: true,
      facing: -1,
      hp: maxHp,
      maxHp,
      phase: 1,
      radius,
      height,
      spriteScale,
      aiState: 'idle',
      stateTimer: 0.6,
      attackCooldown: archetype === 'vaelis' ? 1.1 : 0.8 + Math.random() * 0.9,
      telegraphDuration: 0.5,
      parryable: false,
      parryWindowStart: 0.18,
      parryWindowEnd: 0.48,
      hitFlashTimer: 0,
      dyingTimer: 0,
      hasAttackToken: false,
      bossPatternIdx: 0,
      mesh,
      shadow,
      telegraphRing,
    });
  }

  // --- Input Handling ---
  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
      if (this.shellState === 'playing') e.preventDefault();
    }

    if (this.shellState !== 'playing') return;

    // Advance dialogue on Space / Enter / E
    if (this.dialogueQueue.length > 0) {
      if (!e.repeat && (code === 'Space' || code === 'Enter' || code === 'KeyE')) {
        this.advanceDialogue();
      }
      return;
    }

    const wasHeld = this.keysHeld.has(code);
    this.keysHeld.add(code);
    if (wasHeld) return;

    this.audio.unlock();

    if (code === 'KeyJ') {
      this.attackBufferTimer = 0.14;
    } else if (code === 'KeyK') {
      this.launchBufferTimer = 0.14;
      this.player.launchHoldTimer = 0;
      this.player.launchHeldTriggered = false;
    } else if (code === 'KeyL') {
      this.tryFireRevolver();
    } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.dashBufferTimer = 0.14;
    } else if (code === 'KeyQ') {
      this.tryActivateResonance();
    } else if (code === 'KeyE') {
      this.tryInteractOrExecute();
    } else if (code === 'Tab') {
      this.toggleWeaponMode();
    } else if (code === 'Digit1') {
      this.toggleWeaponMode('blade');
    } else if (code === 'Digit2') {
      this.toggleWeaponMode('revolver');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.shellState !== 'playing') return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, [data-ui-control="true"]')) return;

    this.audio.unlock();
    if (this.dialogueQueue.length > 0) {
      this.advanceDialogue();
      return;
    }
    if (e.button === 0) {
      if (this.player.weaponMode === 'revolver') {
        this.tryFireRevolver();
      } else {
        this.attackBufferTimer = 0.14;
      }
    } else if (e.button === 2) {
      this.keysHeld.add('MouseRight');
      this.launchBufferTimer = 0.14;
      this.player.launchHoldTimer = 0;
      this.player.launchHeldTriggered = false;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 2) {
      this.keysHeld.delete('MouseRight');
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.shellState === 'playing') {
      e.preventDefault();
    }
  };

  private onWindowBlur = () => {
    this.keysHeld.clear();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.keysHeld.clear();
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(rect.width || window.innerWidth, 320);
    const h = Math.max(rect.height || window.innerHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  // --- Combat Actions ---
  private findPrimaryTarget(maxRange = 16): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      if (e.aiState === 'dying') continue;
      const dx = e.x - this.player.x;
      const dz = e.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxRange) continue;
      // Prefer airborne or boss targets slightly
      const score = dist - (e.y > 0.4 ? 2.4 : 0) - (e.isBoss ? 1.5 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private performBladeAttack(): void {
    const p = this.player;
    const isAir = !p.grounded && p.y > 0.18;
    p.weaponMode = 'blade';

    // Face nearest target if close
    const nearest = this.findPrimaryTarget(5.2);
    if (nearest) {
      p.facing = nearest.x >= p.x ? 1 : -1;
    }

    // Check Boss / Tormentor Parry Clash first!
    for (const e of this.enemies) {
      if (e.aiState !== 'telegraph' || !e.parryable) continue;
      const dist = Math.hypot(e.x - p.x, e.z - p.z);
      if (dist <= 4.8 && isWithinParryWindow(e.stateTimer, e.parryWindowStart, e.parryWindowEnd)) {
        this.triggerParrySuccess(e);
        return;
      }
    }

    const comboIdx = p.comboStep;
    p.comboStep = (p.comboStep + 1) % (isAir ? 3 : 4);
    p.comboResetTimer = 0.72;
    p.attackTimer = 0.2;
    p.attackCooldown = isAir ? 0.17 : 0.16;
    p.anim = isAir ? 'airRave' : comboIdx % 2 === 0 ? 'slash1' : 'slash2';
    p.animTimer = 0.22;

    const dmgMult = p.resonanceActive ? RESONANCE_DAMAGE_MULT : 1.0;
    const isFinisherHit = (!isAir && comboIdx === 3) || (isAir && comboIdx === 2);
    const baseDmg = isAir ? 36 : [28, 32, 38, 56][comboIdx];
    const moveKind: MoveKind = isAir
      ? 'aerial_rave'
      : (['slash_1', 'slash_2', 'slash_3', 'slash_4'][comboIdx] as MoveKind);

    // Slight forward lunge
    p.vx += p.facing * (isAir ? 2.4 : 4.8);
    if (isAir) {
      const stalled = applyAirStall(p, 2.8);
      p.vy = stalled.vy;
      p.airStallTimer = stalled.airStallTimer;
    }

    this.audio.playSlash(comboIdx, isFinisherHit);
    this.spawnSlashVfx(p.x + p.facing * 1.4, p.y + 1.15, p.z, p.facing, false, isFinisherHit ? 3.5 : 2.8);

    // Hit detection
    let hitAny = false;
    for (const e of this.enemies) {
      if (e.aiState === 'dying') continue;
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const dy = Math.abs(e.y - p.y);
      const horiz = Math.hypot(dx, dz);
      const inFront = dx * p.facing >= -1.1;
      if (horiz <= 3.15 + e.radius && dy <= 2.7 && inFront) {
        hitAny = true;
        const crit = isFinisherHit || p.resonanceActive;
        const dmg = Math.round(baseDmg * dmgMult * (crit ? 1.25 : 1.0));
        this.damageEnemy(e, dmg, moveKind, {
          crit,
          knockX: p.facing * (isFinisherHit ? 6.2 : 2.6),
          airStall: isAir || e.y > 0.25,
          heavy: isFinisherHit,
        });
      }
    }

    if (hitAny && isAir) {
      const stalled = applyAirStall(p, 3.0);
      p.vy = stalled.vy;
      p.airStallTimer = stalled.airStallTimer;
    }
  }

  private performLaunchOrHelmBreaker(): void {
    const p = this.player;
    p.weaponMode = 'blade';
    const isAir = !p.grounded && p.y > 0.35;
    const sextantMult = p.hasSextant ? 1.35 : 1.0;
    const resMult = p.resonanceActive ? RESONANCE_DAMAGE_MULT : 1.0;

    if (isAir) {
      // Mid-Air HELM BREAKER slam!
      p.helmBreaking = true;
      p.vy = HELM_BREAKER_VY;
      p.airStallTimer = 0;
      p.anim = 'helmBreaker';
      p.animTimer = 0.45;
      p.attackCooldown = 0.3;
      this.audio.playSlash(3, true);
      this.spawnSlashVfx(p.x + p.facing * 0.8, p.y + 0.6, p.z, p.facing, false, 3.6);
      return;
    }

    // Ground PROPELLER LAUNCH / SEXTANT CLEAVE
    const nearest = this.findPrimaryTarget(5.4);
    if (nearest) p.facing = nearest.x >= p.x ? 1 : -1;

    p.attackTimer = 0.26;
    p.attackCooldown = 0.28;
    p.anim = 'launch';
    p.animTimer = 0.28;
    this.audio.playLaunch();
    this.spawnSlashVfx(p.x + p.facing * 1.2, 1.5, p.z, p.facing, false, 3.7);

    const dmg = Math.round(48 * sextantMult * resMult);
    for (const e of this.enemies) {
      if (e.aiState === 'dying') continue;
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz <= 3.5 + e.radius && dx * p.facing >= -1.0) {
        const launchPower = e.isBoss ? LAUNCH_ENEMY_VY * 0.45 : e.archetype === 'tormentor' ? LAUNCH_ENEMY_VY * 0.72 : LAUNCH_ENEMY_VY;
        const launched = applyLaunchImpulse(e, launchPower);
        e.y = launched.y;
        e.vy = launched.vy;
        e.airStallTimer = launched.airStallTimer;
        e.grounded = launched.grounded;
        this.damageEnemy(e, dmg, 'launch', {
          crit: p.hasSextant,
          knockX: p.facing * 2.2,
          airStall: true,
          heavy: true,
        });
      }
    }
  }

  private onHelmBreakerImpact(): void {
    const p = this.player;
    p.helmBreaking = false;
    p.squashX = 1.3;
    p.squashY = 0.72;
    this.audio.playHelmBreaker();
    this.addTrauma(0.65);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.06);

    const sextantMult = p.hasSextant ? 1.35 : 1.0;
    const resMult = p.resonanceActive ? RESONANCE_DAMAGE_MULT : 1.0;
    const radius = p.hasSextant ? 5.4 : 4.2;
    const dmg = Math.round(78 * sextantMult * resMult);

    this.spawnSlashVfx(p.x, 0.6, p.z, p.facing, false, 4.4);
    this.spawnBloodBurst(p.x, 0.3, p.z, 12, false);

    for (const e of this.enemies) {
      if (e.aiState === 'dying') continue;
      const dist = Math.hypot(e.x - p.x, e.z - p.z);
      if (dist <= radius + e.radius) {
        e.y = 0;
        e.vy = 0;
        e.grounded = true;
        this.damageEnemy(e, dmg, 'helm_breaker', {
          crit: true,
          knockX: (e.x >= p.x ? 1 : -1) * 5.2,
          airStall: false,
          heavy: true,
        });
        this.placeBloodDecal(e.x, e.z, 1.35);
      }
    }
  }

  private tryFireRevolver(): void {
    const p = this.player;
    if (p.gunCooldown > 0 || this.execCinematicTimer > 0) return;

    p.gunCooldown = p.resonanceActive ? 0.11 : 0.15;
    p.anim = 'shoot';
    p.animTimer = 0.16;
    this.audio.playRevolver();

    const target = this.findPrimaryTarget(17);
    let dirX = p.facing;
    let dirZ = 0;
    if (target) {
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      dirX = dx / len;
      dirZ = dz / len;
      p.facing = dx >= 0 ? 1 : -1;
    }

    // Muzzle flash PointLight
    p.actionLight.color.setHex(0xffb347);
    p.actionLight.intensity = 9.5;
    p.actionLight.position.set(p.x + p.facing * 1.1, p.y + 1.35, p.z);

    // Mid-air revolver recoil stalls Mara in the air!
    if (!p.grounded && p.y > 0.15) {
      const stalled = applyAirStall(p, 1.8);
      p.vy = stalled.vy;
      p.airStallTimer = stalled.airStallTimer;
    }

    const dmg = Math.round((p.weaponMode === 'revolver' ? 18 : 13) * (p.resonanceActive ? RESONANCE_DAMAGE_MULT : 1));
    this.spawnProjectile(
      true,
      p.x + p.facing * 0.9,
      p.y + 1.25,
      p.z,
      dirX * 34,
      target ? ((target.y - p.y) / Math.max(0.25, Math.hypot(target.x - p.x, target.z - p.z) / 34)) : 0,
      dirZ * 34,
      dmg,
      false,
    );
  }

  private performAirTrick(): void {
    const p = this.player;
    const isAir = !p.grounded && p.y > 0.2;
    p.dashCooldown = p.hasAstrolabe ? 0.32 : 0.44;
    p.invulnTimer = p.hasAstrolabe ? 0.36 : 0.26;
    // Instant dash-cancel recovery!
    p.attackTimer = 0;
    p.attackCooldown = 0.05;
    p.anim = 'dash';
    p.animTimer = 0.22;

    this.audio.playAirTrick();
    this.spawnAfterimage(p.x, p.y, p.z, p.facing, 0x2ee6d6);

    p.actionLight.color.setHex(0x2ee6d6);
    p.actionLight.intensity = 10;

    if (isAir) {
      // Mid-air AIR TRICK: instant warp directly next to nearest airborne / locked-on enemy!
      const target = this.findPrimaryTarget(p.hasAstrolabe ? 14 : 10);
      if (target) {
        const side = p.x <= target.x ? -1 : 1;
        p.x = target.x + side * 1.45;
        p.z = target.z;
        p.y = Math.max(target.y, 1.4);
        p.facing = -side;
        const stalled = applyAirStall(p, 2.6);
        p.vy = stalled.vy;
        p.airStallTimer = stalled.airStallTimer;
        this.spawnAfterimage(p.x, p.y, p.z, p.facing, 0x2ee6d6);
        this.spawnSlashVfx(p.x, p.y + 1.1, p.z, p.facing, true, 2.4);
        this.style = registerStyleMove(this.style, 'air_trick', { airborne: true, incrementHit: false }).next;
        this.addCallout(p.x, p.y + 2.4, p.z, 'AIR TRICK!', 'juggle');
        this.dirtyHud = true;
        return;
      }
    }

    // Ground Chrono-Dash in movement direction
    let ix = 0;
    let iz = 0;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) ix -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) ix += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) iz -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) iz += 1;
    if (ix === 0 && iz === 0) ix = p.facing;
    const len = Math.hypot(ix, iz) || 1;
    const dist = p.hasAstrolabe ? 4.4 : 3.4;
    p.x += (ix / len) * dist;
    p.z += (iz / len) * dist;
    if (ix !== 0) p.facing = ix > 0 ? 1 : -1;
    this.clampToStageBounds(p);
    this.spawnAfterimage(p.x, p.y, p.z, p.facing, 0x2ee6d6);
  }

  private tryActivateResonance(): void {
    const p = this.player;
    if (!canActivateResonance(p.resonance, p.resonanceActive)) return;

    p.resonanceActive = true;
    p.resonanceTimer = RESONANCE_DURATION_SECONDS;
    p.invulnTimer = Math.max(p.invulnTimer, 0.55);
    this.audio.playResonance();
    this.addTrauma(0.55);
    this.hitstopTimer = 0.06;

    p.actionLight.color.setHex(0xb44cff);
    p.actionLight.intensity = 15;
    this.spawnSlashVfx(p.x, p.y + 1.2, p.z, p.facing, true, 5.0);
    this.addCallout(p.x, p.y + 2.8, p.z, 'RESONANCE TRIGGER!!', 'parry');

    // Shockwave blast pushes & damages nearby enemies
    for (const e of this.enemies) {
      if (e.aiState === 'dying' || e.archetype === 'dummy') continue;
      const dist = Math.hypot(e.x - p.x, e.z - p.z);
      if (dist <= 5.8) {
        const launched = applyLaunchImpulse(e, e.isBoss ? 3.5 : 8.5);
        e.y = launched.y;
        e.vy = launched.vy;
        e.grounded = launched.grounded;
        this.damageEnemy(e, 45, 'resonance_burst', { crit: true, knockX: (e.x >= p.x ? 1 : -1) * 5, airStall: true, heavy: true });
      }
    }
    this.dirtyHud = true;
  }

  private tryInteractOrExecute(): void {
    const p = this.player;
    if (this.execCinematicTimer > 0) return;

    // 1. Check executable enemy first
    for (const e of this.enemies) {
      if (e.aiState === 'dying' || e.archetype === 'dummy') continue;
      if (isEnemyExecutable(e.hp, e.maxHp, e.isBoss)) {
        const dist = Math.hypot(e.x - p.x, e.z - p.z);
        if (dist <= 6.2) {
          this.triggerExecution(e);
          return;
        }
      }
    }

    // 2. Check Relic Pedestal
    if (this.stage?.relicPedestalPos && this.zoneCleared && !this.relicClaimedInZone) {
      const dist = Math.hypot(this.stage.relicPedestalPos.x - p.x, this.stage.relicPedestalPos.z - p.z);
      if (dist <= 3.6) {
        this.claimZoneRelic();
        return;
      }
    }

    // 3. Check Zone Portal
    if (this.stage?.portalPos && this.stage.portalMesh?.visible) {
      const dist = Math.hypot(this.stage.portalPos.x - p.x, this.stage.portalPos.z - p.z);
      if (dist <= 3.8) {
        const nextZone = Math.min(4, this.currentZone + 1) as ZoneId;
        this.audio.playAirTrick();
        this.loadZone(nextZone, true);
        this.dirtyHud = true;
        this.emitHud();
      }
    }
  }

  private claimZoneRelic(): void {
    this.relicClaimedInZone = true;
    this.audio.playRelicFanfare();
    if (this.stage?.relicMesh) this.stage.relicMesh.visible = false;
    if (this.stage?.portalMesh) this.stage.portalMesh.visible = true;

    if (this.currentZone === 2) {
      this.player.hasAstrolabe = true;
      this.player.resonance = Math.min(getMaxResonance(true), this.player.resonance + 250);
      this.relicBanner = RELICS.astrolabe;
      this.relicBannerTimer = 5.2;
      this.callbacks.onRelicUnlocked('astrolabe');
    } else if (this.currentZone === 3) {
      this.player.hasSextant = true;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
      this.relicBanner = RELICS.sextant;
      this.relicBannerTimer = 5.2;
      this.callbacks.onRelicUnlocked('sextant');
    }
    this.dirtyHud = true;
    this.emitHud();
  }

  private triggerParrySuccess(enemy: EnemyEntity): void {
    this.parriesCount++;
    enemy.parryable = false;
    enemy.aiState = 'stagger';
    enemy.stateTimer = 2.4;
    enemy.telegraphRing.visible = false;

    this.hitstopTimer = 0.07;
    this.addTrauma(0.65);
    this.audio.playParry();
    this.player.invulnTimer = 0.6;
    this.player.resonance = Math.min(getMaxResonance(this.player.hasAstrolabe), this.player.resonance + 120);

    this.style = registerStyleMove(this.style, 'parry', { incrementHit: true }).next;
    this.spawnSlashVfx(enemy.x, enemy.y + 1.5, enemy.z, this.player.facing, true, 4.4);
    this.addCallout(enemy.x, enemy.y + 2.8, enemy.z, 'PARRY CLASH!!', 'parry');
    this.dirtyHud = true;
  }

  private triggerExecution(enemy: EnemyEntity): void {
    const p = this.player;
    this.executionsCount++;
    this.execTarget = enemy;
    this.execCinematicTimer = enemy.isBoss ? 1.35 : 0.68;
    this.execClimaxPending = enemy.isBoss;
    this.camZoomOffset = enemy.isBoss ? -5.6 : -4.2;

    // Warp Mara right beside victim
    p.x = enemy.x - (enemy.x >= p.x ? 1.25 : -1.25);
    p.z = enemy.z + 0.25;
    p.y = enemy.isBoss ? 2.4 : 0;
    p.facing = enemy.x >= p.x ? 1 : -1;
    p.anim = 'execute';
    p.animTimer = this.execCinematicTimer;
    p.invulnTimer = this.execCinematicTimer + 0.5;

    if (enemy.isBoss) {
      // Launch Vaelis into the rift for slow-mo Resonance Severance!
      enemy.y = 2.8;
      enemy.vy = 0;
    }

    this.audio.playExecute();
    this.hitstopTimer = 0.07;
    this.addTrauma(0.85);

    this.spawnSlashVfx(enemy.x, enemy.y + 1.4, enemy.z, p.facing, false, 4.6);
    this.spawnSlashVfx(enemy.x, enemy.y + 1.4, enemy.z, -p.facing, true, 4.0);
    this.spawnBloodBurst(enemy.x, enemy.y + 1.4, enemy.z, 26, true);
    for (let i = 0; i < 4; i++) {
      this.placeBloodDecal(enemy.x + (Math.random() - 0.5) * 3.0, enemy.z + (Math.random() - 0.5) * 2.4, 1.4);
    }

    const res = registerStyleMove(this.style, 'execute', { airborne: enemy.y > 0.3, isKill: true });
    this.style = res.next;
    p.resonance = Math.min(getMaxResonance(p.hasAstrolabe), p.resonance + 180);
    p.hp = Math.min(p.maxHp, p.hp + 14);

    this.addCallout(
      enemy.x,
      enemy.y + 3.0,
      enemy.z,
      enemy.isBoss ? 'RESONANCE SEVERANCE!!' : 'EXECUTED!!',
      'execute',
    );
    this.dirtyHud = true;
  }

  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    move: MoveKind,
    opts: { crit: boolean; knockX: number; airStall: boolean; heavy: boolean },
  ): void {
    const isAirborne = e.y > 0.25;
    e.hitFlashTimer = 0.075;

    if (e.archetype !== 'dummy') {
      e.hp = Math.max(0, e.hp - dmg);
    }

    // Resonance charge gain
    if (!this.player.resonanceActive) {
      this.player.resonance = Math.min(
        getMaxResonance(this.player.hasAstrolabe),
        this.player.resonance + (opts.heavy ? 22 : 11),
      );
    }

    // Air stall keeps airborne enemies aloft!
    if (opts.airStall && e.y > 0.15) {
      const stalled = applyAirStall(e, move === 'revolver' ? 2.1 : 2.9);
      e.vy = stalled.vy;
      e.airStallTimer = stalled.airStallTimer;
      e.grounded = false;
    }

    // Knockback & flinch (boss has poise unless staggered)
    if (!e.isBoss || e.aiState === 'stagger') {
      e.vx += opts.knockX;
      if (e.aiState !== 'stagger' && e.archetype !== 'dummy') {
        e.aiState = 'hurt';
        e.stateTimer = 0.26;
        e.telegraphRing.visible = false;
      }
    }

    // Blood spray & decals
    const goreCount = this.settings.goreIntensity === 'maximum' ? (opts.heavy ? 14 : 7) : opts.heavy ? 7 : 3;
    if (e.archetype !== 'dummy') {
      this.spawnBloodBurst(e.x, e.y + 1.15, e.z, goreCount, opts.heavy && this.style.rankIndex >= 5);
      if (opts.heavy || Math.random() < 0.45) {
        this.placeBloodDecal(e.x + (Math.random() - 0.5) * 1.2, e.z + (Math.random() - 0.5) * 1.2, opts.heavy ? 1.15 : 0.8);
      }
      this.audio.playBloodSplatter(opts.heavy);
    }

    // Hitstop & screen shake
    if (opts.heavy) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.052);
      this.addTrauma(0.38);
    } else {
      this.addTrauma(0.14);
    }

    const isKill = e.archetype !== 'dummy' && !e.isBoss && e.hp <= 0;
    const styleRes = registerStyleMove(this.style, move, { airborne: isAirborne, isKill });
    this.style = styleRes.next;

    // Floating pixel damage numbers & callouts
    const label = opts.crit ? `CRIT ${dmg}` : `${dmg}`;
    this.addCallout(e.x + (Math.random() - 0.5) * 0.6, e.y + e.height * 0.85, e.z, label, opts.crit ? 'crit' : 'normal');
    if (isAirborne && move !== 'revolver' && Math.random() < 0.55) {
      this.addCallout(e.x, e.y + e.height + 0.55, e.z, 'AIR JUGGLE!', 'juggle');
    }

    // Boss Phase 2 transition (<50% HP)
    if (e.isBoss && !this.bossPhase2Triggered && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      this.bossPhase2Triggered = true;
      e.phase = 2;
      e.aiState = 'recover';
      e.stateTimer = 0.8;
      e.telegraphRing.visible = false;
      this.addTrauma(0.8);
      this.audio.playResonance();
      this.dialogueQueue.push(...ZONE_DIALOGUES.boss_phase2);
      this.addCallout(e.x, e.y + 3.4, e.z, 'PHASE II — FRACTURE!!', 'execute');
    }

    // Boss climax stagger at 0% HP -> requires [E] EXECUTE!
    if (e.isBoss && e.hp <= 0) {
      e.hp = 0;
      e.aiState = 'stagger';
      e.stateTimer = 999;
      e.telegraphRing.visible = false;
      this.addCallout(e.x, e.y + 3.2, e.z, 'PRESS [E] TO SEVER!', 'execute');
      this.dirtyHud = true;
      return;
    }

    // Regular enemy death with KO topple & explosive dismemberment on SSS/Resonance
    if (isKill) {
      e.aiState = 'dying';
      e.dyingTimer = 0.42;
      e.telegraphRing.visible = false;
      this.spawnBloodBurst(e.x, e.y + 1.1, e.z, 20, this.player.resonanceActive || this.style.rankIndex >= 5 || opts.heavy);
      this.placeBloodDecal(e.x, e.z, 1.35);
    }

    this.dirtyHud = true;
  }

  private damagePlayer(dmg: number, knockDirX: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.execCinematicTimer > 0 || this.victoryTriggered || this.defeatTriggered) return;

    const finalDmg = p.resonanceActive ? Math.round(dmg * 0.55) : dmg;
    p.hp = Math.max(0, p.hp - finalDmg);
    p.invulnTimer = 0.72;
    if (!p.resonanceActive) {
      // Super armor during Resonance Trigger!
      p.hurtTimer = 0.25;
      p.anim = 'hurt';
      p.animTimer = 0.25;
      p.vx += knockDirX * 6.5;
    }

    this.style = applyStyleDamagePenalty(this.style);
    this.audio.playPlayerHurt();
    this.addTrauma(0.6);
    this.hitstopTimer = 0.045;
    this.spawnBloodBurst(p.x, p.y + 1.1, p.z, 10, false);
    this.addCallout(p.x, p.y + 2.4, p.z, `-${finalDmg}`, 'player_hurt');

    if (p.hp <= 0) {
      this.defeatTriggered = true;
      this.defeatDelayTimer = 0.55;
    }
    this.dirtyHud = true;
  }

  // --- Pooled VFX Spawners ---
  private spawnBloodBurst(x: number, y: number, z: number, count: number, includeGibs: boolean): void {
    let spawned = 0;
    for (const pt of this.particles) {
      if (pt.active) continue;
      if (pt.isGib && !includeGibs) continue;
      pt.active = true;
      pt.x = x + (Math.random() - 0.5) * 0.4;
      pt.y = Math.max(0.2, y + (Math.random() - 0.5) * 0.4);
      pt.z = z + (Math.random() - 0.5) * 0.4;
      const ang = Math.random() * Math.PI * 2;
      const spd = pt.isGib ? 4.5 + Math.random() * 5.5 : 3.0 + Math.random() * 6.5;
      pt.vx = Math.cos(ang) * spd;
      pt.vz = Math.sin(ang) * spd;
      pt.vy = pt.isGib ? 6.5 + Math.random() * 5.0 : 2.5 + Math.random() * 5.5;
      pt.maxLife = pt.isGib ? 1.45 : 0.48 + Math.random() * 0.35;
      pt.life = pt.maxLife;
      pt.rotSpeed = (Math.random() - 0.5) * 14;
      pt.mesh.visible = true;
      const sc = pt.isGib ? 0.55 : 0.16 + Math.random() * 0.18;
      pt.mesh.scale.set(sc, sc, 1);
      pt.mesh.material.opacity = 1;
      pt.mesh.position.set(pt.x, pt.y, pt.z);
      spawned++;
      if (spawned >= count) break;
    }
  }

  private placeBloodDecal(x: number, z: number, scale = 1.0): void {
    const d = this.decals[this.decalCursor % this.decals.length];
    this.decalCursor++;
    d.visible = true;
    d.position.set(x, 0.02 + (this.decalCursor % 20) * 0.0008, z);
    d.rotation.z = Math.random() * Math.PI * 2;
    const s = scale * (0.85 + Math.random() * 0.45);
    d.scale.set(s, s, 1);
  }

  private spawnAfterimage(x: number, y: number, z: number, facing: number, colorHex: number): void {
    for (const g of this.ghosts) {
      if (g.active) continue;
      g.active = true;
      g.maxLife = 0.28;
      g.life = 0.28;
      g.mesh.material.color.setHex(colorHex);
      g.mesh.material.opacity = 0.72;
      g.mesh.position.set(x, y, z);
      g.mesh.scale.set(2.85 * facing, 2.85, 1);
      g.mesh.visible = true;
      return;
    }
  }

  private spawnSlashVfx(x: number, y: number, z: number, facing: number, cyan: boolean, scale: number): void {
    for (const s of this.slashes) {
      if (s.active) continue;
      s.active = true;
      s.maxLife = 0.16;
      s.life = 0.16;
      s.mesh.material.map = cyan ? this.sprites.slashCyan : this.sprites.slashCrimson;
      s.mesh.material.opacity = 0.95;
      s.mesh.position.set(x, y, z + 0.15);
      s.mesh.scale.set(scale * facing, scale, 1);
      s.mesh.visible = true;
      return;
    }
  }

  private spawnProjectile(
    fromPlayer: boolean,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    damage: number,
    homing: boolean,
  ): void {
    for (const pr of this.projectiles) {
      if (pr.active) continue;
      pr.active = true;
      pr.fromPlayer = fromPlayer;
      pr.x = x;
      pr.y = y;
      pr.z = z;
      pr.vx = vx;
      pr.vy = vy;
      pr.vz = vz;
      pr.damage = damage;
      pr.homing = homing;
      pr.life = fromPlayer ? 0.65 : 3.2;
      (pr.mesh.material as THREE.MeshBasicMaterial).color.setHex(fromPlayer ? 0xffd26a : 0xff2e38);
      const sc = fromPlayer ? 0.6 : 1.35;
      pr.mesh.scale.set(sc, sc, sc);
      pr.mesh.position.set(x, y, z);
      pr.mesh.visible = true;
      return;
    }
  }

  private spawnFractureCutGrid(): void {
    this.audio.playFractureCut();
    const p = this.player;
    const angles = [0, Math.PI * 0.5, Math.PI * 0.25, -Math.PI * 0.25];
    let spawned = 0;
    for (const fh of this.fractureHazards) {
      if (fh.active) continue;
      fh.active = true;
      fh.x = p.x + (spawned === 0 ? 0 : (Math.random() - 0.5) * 6);
      fh.z = p.z + (spawned === 0 ? 0 : (Math.random() - 0.5) * 5);
      fh.angle = angles[spawned % angles.length];
      fh.timer = 0.95; // Clear visual telegraph before crimson reality detonation
      fh.detonated = false;
      fh.mesh.visible = true;
      fh.mesh.position.set(fh.x, 0.06, fh.z);
      fh.mesh.rotation.z = fh.angle;
      (fh.mesh.material as THREE.MeshBasicMaterial).color.setHex(0xff2e38);
      (fh.mesh.material as THREE.MeshBasicMaterial).opacity = 0.32;
      spawned++;
      if (spawned >= 3) break;
    }
  }

  private addCallout(
    worldX: number,
    worldY: number,
    worldZ: number,
    text: string,
    kind: FloatingCallout['kind'],
  ): void {
    this.callouts.push({
      id: this.calloutIdSeq++,
      text,
      kind,
      worldX,
      worldY,
      worldZ,
      screenX: 0,
      screenY: 0,
      ttl: 0.78,
    });
    if (this.callouts.length > 16) this.callouts.shift();
  }

  private addTrauma(amount: number): void {
    if (!this.settings.screenShake) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private clampToStageBounds(entity: { x: number; z: number }): void {
    const meta = ZONES[this.currentZone];
    entity.x = THREE.MathUtils.clamp(entity.x, -meta.boundsX, meta.boundsX);
    entity.z = THREE.MathUtils.clamp(entity.z, -meta.boundsZ, meta.boundsZ);
  }

  // --- Main Simulation Tick ---
  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastPerfTime) / 1000;
    this.lastPerfTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedReal += dt;

    if (this.shellState === 'title') {
      this.updateTitleShowcase(dt);
    } else if (this.shellState === 'playing') {
      this.updatePlaying(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private updateTitleShowcase(dt: number): void {
    this.updateStageAnimations(dt);
    const t = this.elapsedReal * 0.22;
    this.camera.position.set(Math.sin(t) * 8.5, 9.8 + Math.sin(t * 1.4) * 1.1, 17.5 + Math.cos(t) * 2.2);
    this.camera.lookAt(0, 2.2, -3.5);
    this.player.mesh.position.set(-4.5, 0, 2.0);
    this.player.shadow.position.set(-4.5, 0.015, 2.0);
  }

  private updateStageAnimations(dt: number): void {
    if (!this.stage) return;
    this.stage.skyUniforms.uTime.value = this.elapsedReal;

    for (const l of this.stage.lanterns) {
      l.pivot.rotation.z = Math.sin(this.elapsedReal * 1.9 + l.phase) * 0.14;
      l.light.intensity = l.baseIntensity + Math.sin(this.elapsedReal * 9.0 + l.phase) * 0.9;
    }

    for (const sp of this.stage.animatedSpinners) {
      sp.obj.rotation[sp.axis] += sp.speed * dt;
    }

    if (this.stage.rainLines) {
      const pos = this.stage.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 2) {
        let y = pos.getY(i) - 24 * dt;
        let x = pos.getX(i) - 4 * dt;
        if (y < 0) {
          y = 13 + Math.random() * 3;
          x = (Math.random() - 0.5) * 32;
        }
        pos.setXY(i, x, y);
        pos.setXY(i + 1, x - 0.25, y - 1.1);
      }
      pos.needsUpdate = true;
    }
  }

  private updatePlaying(dt: number): void {
    this.updateStageAnimations(dt);

    // Real-time decay of camera shake, hitstop, and relic banner
    this.trauma = Math.max(0, this.trauma - dt * 1.75);
    if (this.relicBannerTimer > 0) {
      this.relicBannerTimer -= dt;
      if (this.relicBannerTimer <= 0) {
        this.relicBanner = null;
        this.dirtyHud = true;
      }
    }

    // Delayed trailing damage ghost bar
    if (this.player.ghostHp > this.player.hp) {
      this.player.ghostHp = Math.max(this.player.hp, this.player.ghostHp - 38 * dt);
    } else {
      this.player.ghostHp = this.player.hp;
    }

    // Defeat beat before triggering Game Over modal
    if (this.defeatTriggered) {
      this.defeatDelayTimer -= dt;
      this.updateCamera(dt);
      if (this.defeatDelayTimer <= 0) {
        this.finishRun(false);
      }
      return;
    }

    // Freeze gameplay physics during Dialogue or Hitstop freeze frames
    if (this.dialogueQueue.length > 0) {
      this.updateCamera(dt);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    this.runElapsed += dt;

    // Execution Cinematic slow-mo handling
    if (this.execCinematicTimer > 0) {
      this.execCinematicTimer -= dt;
      if (this.execCinematicTimer <= 0 && this.execTarget) {
        const victim = this.execTarget;
        this.execTarget = null;
        this.camZoomOffset = 0;
        victim.hp = 0;
        victim.aiState = 'dying';
        victim.dyingTimer = 0.35;
        this.spawnBloodBurst(victim.x, victim.y + 1.2, victim.z, 26, true);
        if (this.execClimaxPending) {
          this.execClimaxPending = false;
          this.victoryTriggered = true;
          this.finishRun(true);
          return;
        }
      }
      this.updateParticlesAndVfx(dt * 0.45);
      this.updateCamera(dt);
      this.emitHudThrottled(dt);
      return;
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateFractureHazards(dt);
    this.updateParticlesAndVfx(dt);
    this.checkZoneProgression();

    // Update Style Decay & Dynamic Combat Music Intensity
    const prevRank = this.style.rankIndex;
    this.style = tickStyleDecay(this.style, dt);
    if (this.style.rankIndex !== prevRank) this.dirtyHud = true;
    this.audio.setCombatIntensity(this.style.rankIndex, this.currentZone === 4);

    // Update floating callout TTLs
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].ttl -= dt;
      if (this.callouts[i].ttl <= 0) this.callouts.splice(i, 1);
    }

    this.updateCamera(dt);
    this.emitHudThrottled(dt);
  }

  private updatePlayer(dt: number): void {
    const p = this.player;

    p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.gunCooldown = Math.max(0, p.gunCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    p.animTimer = Math.max(0, p.animTimer - dt);
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer <= 0) p.comboStep = 0;

    // Action light fade
    if (p.resonanceActive) {
      p.actionLight.color.setHex(0xb44cff);
      p.actionLight.intensity = 6.5 + Math.sin(this.elapsedReal * 14) * 1.5;
      p.actionLight.position.set(p.x, p.y + 1.5, p.z + 0.5);
    } else if (p.actionLight.intensity > 0.1) {
      p.actionLight.intensity = Math.max(0, p.actionLight.intensity - 42 * dt);
    }

    // Resonance Trigger active tick
    if (p.resonanceActive) {
      p.resonanceTimer -= dt;
      p.hp = Math.min(p.maxHp, p.hp + RESONANCE_HP_REGEN_PER_SEC * dt);
      const maxRes = getMaxResonance(p.hasAstrolabe);
      p.resonance = Math.max(0, (p.resonanceTimer / RESONANCE_DURATION_SECONDS) * Math.min(maxRes, 450));
      if (Math.random() < 0.25) {
        this.spawnAfterimage(p.x, p.y, p.z, p.facing, 0xb44cff);
      }
      if (p.resonanceTimer <= 0) {
        p.resonanceActive = false;
        p.resonance = 0;
        this.dirtyHud = true;
      }
    }

    // Input Buffers
    this.attackBufferTimer = Math.max(0, this.attackBufferTimer - dt);
    this.launchBufferTimer = Math.max(0, this.launchBufferTimer - dt);
    this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);

    if (this.dashBufferTimer > 0 && p.dashCooldown <= 0 && p.hurtTimer <= 0) {
      this.dashBufferTimer = 0;
      this.performAirTrick();
    } else if (this.launchBufferTimer > 0 && p.attackCooldown <= 0 && p.hurtTimer <= 0) {
      this.launchBufferTimer = 0;
      this.performLaunchOrHelmBreaker();
    } else if (this.attackBufferTimer > 0 && p.attackCooldown <= 0 && p.hurtTimer <= 0) {
      this.attackBufferTimer = 0;
      this.performBladeAttack();
    }

    // Hold K (or Right-Click) follow-up launches Mara upward with the launched enemy!
    if ((this.keysHeld.has('KeyK') || this.keysHeld.has('MouseRight')) && p.anim === 'launch' && !p.launchHeldTriggered) {
      p.launchHoldTimer += dt;
      if (p.launchHoldTimer >= 0.14 && p.grounded) {
        p.launchHeldTriggered = true;
        const launched = applyLaunchImpulse(p, LAUNCH_PLAYER_HOLD_VY);
        p.y = launched.y;
        p.vy = launched.vy;
        p.airStallTimer = launched.airStallTimer;
        p.grounded = false;
        p.squashX = 0.84;
        p.squashY = 1.22;
        this.spawnAfterimage(p.x, p.y, p.z, p.facing, 0x2ee6d6);
      }
    }

    // 8-Directional Movement (WASD / Arrows)
    let mx = 0;
    let mz = 0;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) mx -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) mx += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) mz -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) mz += 1;

    const moveSpeed = 9.2 * (p.resonanceActive ? RESONANCE_SPEED_MULT : 1.0) * (p.attackTimer > 0 ? 0.35 : 1.0);
    if ((mx !== 0 || mz !== 0) && p.hurtTimer <= 0) {
      const len = Math.hypot(mx, mz);
      const nx = mx / len;
      const nz = mz / len;
      p.x += nx * moveSpeed * dt;
      p.z += nz * moveSpeed * dt;
      if (mx !== 0 && p.attackTimer <= 0) p.facing = mx > 0 ? 1 : -1;
      p.walkDist += moveSpeed * dt;
      if (p.animTimer <= 0 && p.grounded) {
        p.anim = Math.floor(p.walkDist * 2.6) % 2 === 0 ? 'run1' : 'run2';
      }
    } else if (p.animTimer <= 0) {
      p.anim = 'idle';
    }

    // Apply momentum damping
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const damp = Math.exp(-12 * dt);
    p.vx *= damp;
    p.vz *= damp;

    // 3D Vertical Juggle Physics
    const wasGrounded = p.grounded;
    const nextV = stepVerticalPhysics(p, dt);
    p.y = nextV.y;
    p.vy = nextV.vy;
    p.airStallTimer = nextV.airStallTimer;
    p.grounded = nextV.grounded;

    if (!wasGrounded && p.grounded) {
      if (p.helmBreaking) {
        this.onHelmBreakerImpact();
      } else {
        p.squashX = 1.22;
        p.squashY = 0.78;
      }
    }

    // Squash & stretch recovery
    const sqDamp = 1 - Math.exp(-14 * dt);
    p.squashX += (1 - p.squashX) * sqDamp;
    p.squashY += (1 - p.squashY) * sqDamp;

    this.clampToStageBounds(p);
    this.syncPlayerSprite();
  }

  private syncPlayerSprite(): void {
    const p = this.player;
    const bank = p.resonanceActive ? this.sprites.maraResonance : this.sprites.mara;
    p.mesh.material.map = bank[p.anim] || bank.idle;
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.scale.set(2.85 * p.squashX * p.facing, 2.85 * p.squashY, 1);

    // Contact shadow stays flush on deck and shrinks softly as altitude rises
    const shadowScale = Math.max(0.45, 1 - p.y * 0.12);
    p.shadow.position.set(p.x, 0.015, p.z);
    p.shadow.scale.set(shadowScale, shadowScale, 1);
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const activeAttackers = this.enemies.filter((e) => e.hasAttackToken).length;
    const maxConcurrent = this.currentZone >= 3 ? 3 : 2;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      // KO dissolve transition
      if (e.aiState === 'dying') {
        e.dyingTimer -= dt;
        e.mesh.material.opacity = Math.max(0, e.dyingTimer / 0.42);
        e.mesh.position.y = Math.max(0, e.y - (0.42 - e.dyingTimer) * 1.2);
        if (e.dyingTimer <= 0) {
          this.scene.remove(e.mesh);
          this.scene.remove(e.shadow);
          this.scene.remove(e.telegraphRing);
          e.mesh.material.dispose();
          (e.telegraphRing.material as THREE.Material).dispose();
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Vertical juggle physics & knockback
      const nextV = stepVerticalPhysics(e, dt);
      e.y = nextV.y;
      e.vy = nextV.vy;
      e.airStallTimer = nextV.airStallTimer;
      e.grounded = nextV.grounded;

      e.x += e.vx * dt;
      e.z += e.vz * dt;
      const damp = Math.exp(-9 * dt);
      e.vx *= damp;
      e.vz *= damp;
      this.clampToStageBounds(e);

      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      if (e.archetype === 'dummy') {
        e.mesh.position.set(e.x, e.y, e.z);
        e.shadow.position.set(e.x, 0.015, e.z);
        e.mesh.material.color.setHex(e.hitFlashTimer > 0 ? 0xffaaaa : 0xffffff);
        continue;
      }

      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const dist = Math.hypot(dx, dz) || 0.01;
      if (e.aiState !== 'attack' && e.aiState !== 'stagger') {
        e.facing = dx >= 0 ? 1 : -1;
      }

      // Airborne enemies cannot attack
      if (!e.grounded && e.y > 0.35) {
        e.hasAttackToken = false;
        e.telegraphRing.visible = false;
        this.syncEnemyVisuals(e, 'hurt');
        continue;
      }

      // Executable non-boss enemies below 25% HP stagger briefly to invite [E] EXECUTE
      const execReady = isEnemyExecutable(e.hp, e.maxHp, e.isBoss);

      if (e.aiState === 'hurt') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.aiState = execReady && !e.isBoss ? 'stagger' : 'idle';
          e.stateTimer = execReady ? 1.8 : 0.25;
        }
      } else if (e.aiState === 'stagger') {
        e.hasAttackToken = false;
        e.telegraphRing.visible = false;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0 && !(e.isBoss && e.hp <= 0)) {
          e.aiState = 'idle';
          e.attackCooldown = 0.7;
        }
      } else if (e.aiState === 'telegraph') {
        e.stateTimer += dt;
        e.telegraphRing.visible = true;
        e.telegraphRing.position.set(e.x, 0.04, e.z);
        const prog = Math.min(1, e.stateTimer / e.telegraphDuration);
        e.telegraphRing.scale.setScalar(0.8 + prog * 1.6);
        const mat = e.telegraphRing.material as THREE.MeshBasicMaterial;
        const inParry = e.parryable && isWithinParryWindow(e.stateTimer, e.parryWindowStart, e.parryWindowEnd);
        mat.color.setHex(inParry ? 0xffe888 : 0xff2e38);
        mat.opacity = 0.35 + prog * 0.55;

        if (e.stateTimer >= e.telegraphDuration) {
          e.aiState = 'attack';
          e.stateTimer = 0.28;
          e.telegraphRing.visible = false;
          this.executeEnemyAttack(e, dx, dz, dist);
        }
      } else if (e.aiState === 'attack') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.aiState = 'recover';
          e.stateTimer = e.isBoss ? (e.phase === 2 ? 0.45 : 0.72) : 0.65;
          e.hasAttackToken = false;
          e.parryable = false;
        }
      } else if (e.aiState === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.aiState = 'move';
        }
      } else {
        // Distinct Movement Policies per Archetype!
        if (e.archetype === 'sailor') {
          // Policy 1: Aggressive Melee Chaser
          if (dist > 2.2) {
            e.x += (dx / dist) * 3.9 * dt;
            e.z += (dz / dist) * 3.4 * dt;
            e.aiState = 'move';
          } else if (e.attackCooldown <= 0 && canAcquireAttackToken(activeAttackers, maxConcurrent)) {
            e.hasAttackToken = true;
            e.aiState = 'telegraph';
            e.stateTimer = 0;
            e.telegraphDuration = 0.52;
            e.parryable = false;
            e.attackCooldown = 1.65;
          }
        } else if (e.archetype === 'cultist') {
          // Policy 2: Ranged Kiter/Orbiter keeping 5.5-8m distance
          if (dist < 4.8) {
            e.x -= (dx / dist) * 3.4 * dt;
            e.z -= (dz / dist) * 3.0 * dt;
            e.aiState = 'move';
          } else if (dist > 8.6) {
            e.x += (dx / dist) * 3.1 * dt;
            e.z += (dz / dist) * 2.8 * dt;
            e.aiState = 'move';
          } else {
            // Orbit laterally
            e.x += (-dz / dist) * 2.0 * dt;
            e.z += (dx / dist) * 2.0 * dt;
            e.aiState = 'move';
            if (e.attackCooldown <= 0 && canAcquireAttackToken(activeAttackers, maxConcurrent)) {
              e.hasAttackToken = true;
              e.aiState = 'telegraph';
              e.stateTimer = 0;
              e.telegraphDuration = 0.68;
              e.parryable = false;
              e.attackCooldown = 2.6;
            }
          }
        } else if (e.archetype === 'tormentor') {
          // Policy 3: Heavy Relentless Charger / Anchor Slammer
          if (dist > 3.1) {
            e.x += (dx / dist) * 3.0 * dt;
            e.z += (dz / dist) * 2.7 * dt;
            e.aiState = 'move';
          } else if (e.attackCooldown <= 0) {
            e.hasAttackToken = true;
            e.aiState = 'telegraph';
            e.stateTimer = 0;
            e.telegraphDuration = 0.72;
            e.parryable = true;
            e.parryWindowStart = 0.3;
            e.parryWindowEnd = 0.68;
            e.attackCooldown = 2.2;
          }
        } else if (e.archetype === 'vaelis') {
          // Policy 4: Lord Vaelis 2-Phase Rival Boss (Teleport Greatsword, Parryable Lunge, Homing Orbs, Phase 2 Fracture Cuts)
          const strideSpeed = e.phase === 2 ? 5.2 : 4.0;
          if (e.attackCooldown <= 0) {
            const pattern = e.bossPatternIdx % (e.phase === 2 ? 4 : 3);
            e.bossPatternIdx++;

            if (pattern === 0) {
              // Teleport near Mara + Parriable Crimson Greatsword Clash!
              this.spawnAfterimage(e.x, e.y, e.z, e.facing, 0xff2e38);
              const side = p.x >= 0 ? -1 : 1;
              e.x = THREE.MathUtils.clamp(p.x + side * 3.2, -12, 12);
              e.z = THREE.MathUtils.clamp(p.z, -8, 8);
              e.facing = p.x >= e.x ? 1 : -1;
              e.aiState = 'telegraph';
              e.stateTimer = 0;
              e.telegraphDuration = e.phase === 2 ? 0.62 : 0.74;
              e.parryable = true;
              e.parryWindowStart = 0.22;
              e.parryWindowEnd = e.telegraphDuration - 0.04;
              e.attackCooldown = e.phase === 2 ? 1.55 : 2.1;
              this.audio.playAirTrick();
            } else if (pattern === 1) {
              // Homing Void Projectiles volley
              e.aiState = 'telegraph';
              e.stateTimer = 0;
              e.telegraphDuration = 0.58;
              e.parryable = false;
              e.attackCooldown = e.phase === 2 ? 1.7 : 2.3;
            } else if (pattern === 2) {
              // Rapid Dark-Static Lunge Cleave
              e.aiState = 'telegraph';
              e.stateTimer = 0;
              e.telegraphDuration = 0.55;
              e.parryable = true;
              e.parryWindowStart = 0.18;
              e.parryWindowEnd = 0.52;
              e.attackCooldown = e.phase === 2 ? 1.45 : 2.0;
            } else {
              // Phase 2 Signature: Screen-wide crimson FRACTURE CUTS reality slash grid!
              this.spawnFractureCutGrid();
              e.aiState = 'recover';
              e.stateTimer = 0.65;
              e.attackCooldown = 2.4;
              this.addCallout(e.x, e.y + 3.4, e.z, 'FRACTURE CUTS!', 'execute');
            }
          } else if (dist > 4.2) {
            e.x += (dx / dist) * strideSpeed * dt;
            e.z += (dz / dist) * (strideSpeed * 0.85) * dt;
            e.aiState = 'move';
          }
        }
      }

      const anim: EnemyAnim =
        e.aiState === 'telegraph'
          ? 'telegraph'
          : e.aiState === 'attack'
            ? 'attack'
            : e.aiState === 'hurt'
              ? 'hurt'
              : e.aiState === 'stagger' || (execReady && !e.isBoss && e.aiState !== 'move')
                ? 'stagger'
                : e.aiState === 'move'
                  ? 'walk'
                  : 'idle';

      this.syncEnemyVisuals(e, anim);
    }
  }

  private executeEnemyAttack(e: EnemyEntity, dx: number, dz: number, dist: number): void {
    const p = this.player;
    if (e.archetype === 'cultist') {
      const spd = 11.5;
      this.spawnProjectile(false, e.x, e.y + 1.4, e.z, (dx / dist) * spd, 0, (dz / dist) * spd, 14, false);
      this.audio.playFractureCut();
      return;
    }

    if (e.archetype === 'vaelis' && !e.parryable) {
      // Homing void projectiles
      for (const offset of [-0.35, 0, 0.35]) {
        const ang = Math.atan2(dz, dx) + offset;
        this.spawnProjectile(false, e.x, e.y + 1.8, e.z, Math.cos(ang) * 10, 0, Math.sin(ang) * 10, 15, true);
      }
      this.audio.playFractureCut();
      return;
    }

    // Melee lunge / slam
    const lungeForce = e.isBoss ? 12 : e.archetype === 'tormentor' ? 7 : 5.5;
    e.vx += (dx / dist) * lungeForce;
    e.vz += (dz / dist) * (lungeForce * 0.6);
    this.audio.playSlash(2, e.isBoss || e.archetype === 'tormentor');
    this.spawnSlashVfx(e.x + e.facing * 1.4, e.y + 1.3, e.z, e.facing, false, e.isBoss ? 4.2 : 2.6);

    const reach = e.isBoss ? 4.3 : e.archetype === 'tormentor' ? 3.8 : 2.6;
    if (dist <= reach && Math.abs(p.y - e.y) <= 2.3) {
      const dmg = e.isBoss ? (e.phase === 2 ? 22 : 18) : e.archetype === 'tormentor' ? 20 : 12;
      this.damagePlayer(dmg, dx >= 0 ? 1 : -1);
    }
  }

  private syncEnemyVisuals(e: EnemyEntity, anim: EnemyAnim): void {
    const bank =
      e.archetype === 'sailor'
        ? this.sprites.sailor
        : e.archetype === 'cultist'
          ? this.sprites.cultist
          : e.archetype === 'tormentor'
            ? this.sprites.tormentor
            : this.sprites.vaelis;

    e.mesh.material.map = bank[anim] || bank.idle;
    e.mesh.material.color.setHex(e.hitFlashTimer > 0 ? 0xff9999 : 0xffffff);
    e.mesh.position.set(e.x, e.y, e.z);
    e.mesh.scale.set(e.spriteScale * e.facing, e.spriteScale, 1);

    const shScale = Math.max(0.45, (e.isBoss || e.archetype === 'tormentor' ? 1.5 : 1.0) * (1 - e.y * 0.1));
    e.shadow.position.set(e.x, 0.015, e.z);
    e.shadow.scale.set(shScale, shScale, 1);
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (!pr.active) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.active = false;
        pr.mesh.visible = false;
        continue;
      }

      if (!pr.fromPlayer && pr.homing) {
        const dx = p.x - pr.x;
        const dz = p.z - pr.z;
        const len = Math.hypot(dx, dz) || 1;
        pr.vx += (dx / len) * 14 * dt;
        pr.vz += (dz / len) * 14 * dt;
        const spd = Math.hypot(pr.vx, pr.vz);
        if (spd > 11) {
          pr.vx = (pr.vx / spd) * 11;
          pr.vz = (pr.vz / spd) * 11;
        }
      }

      pr.x += pr.vx * dt;
      pr.y = Math.max(0.2, pr.y + pr.vy * dt);
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);

      if (pr.fromPlayer) {
        for (const e of this.enemies) {
          if (e.aiState === 'dying') continue;
          const d = Math.hypot(e.x - pr.x, e.z - pr.z);
          if (d <= e.radius + 0.65 && Math.abs(e.y + 1.1 - pr.y) <= 2.2) {
            pr.active = false;
            pr.mesh.visible = false;
            this.damageEnemy(e, pr.damage, 'revolver', {
              crit: false,
              knockX: (pr.vx >= 0 ? 1 : -1) * 0.8,
              airStall: true,
              heavy: false,
            });
            break;
          }
        }
      } else {
        const d = Math.hypot(p.x - pr.x, p.z - pr.z);
        if (d <= 0.95 && Math.abs(p.y + 1.0 - pr.y) <= 1.8) {
          pr.active = false;
          pr.mesh.visible = false;
          this.damagePlayer(pr.damage, pr.vx >= 0 ? 1 : -1);
        }
      }
    }
  }

  private updateFractureHazards(dt: number): void {
    const p = this.player;
    for (const fh of this.fractureHazards) {
      if (!fh.active) continue;
      fh.timer -= dt;
      const mat = fh.mesh.material as THREE.MeshBasicMaterial;

      if (!fh.detonated && fh.timer <= 0.25) {
        fh.detonated = true;
        this.audio.playFractureCut();
        this.addTrauma(0.5);
        mat.color.setHex(0xffffff);
        mat.opacity = 0.95;

        // Distance from player to oriented slash line
        const relX = p.x - fh.x;
        const relZ = p.z - fh.z;
        const cos = Math.cos(-fh.angle);
        const sin = Math.sin(-fh.angle);
        const localZ = Math.abs(relX * sin + relZ * cos);
        if (localZ <= fh.width * 0.65 && p.y < 1.8) {
          this.damagePlayer(20, relX >= 0 ? 1 : -1);
        }
      } else if (!fh.detonated) {
        mat.opacity = 0.25 + Math.sin(this.elapsedReal * 24) * 0.15;
      } else {
        mat.opacity = Math.max(0, fh.timer * 3.8);
      }

      if (fh.timer <= 0) {
        fh.active = false;
        fh.mesh.visible = false;
      }
    }
  }

  private updateParticlesAndVfx(dt: number): void {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      pt.vy -= 22 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      if (pt.y <= 0.08) {
        pt.y = 0.08;
        pt.vy = Math.abs(pt.vy) * (pt.isGib ? 0.45 : 0.22);
        pt.vx *= 0.72;
        pt.vz *= 0.72;
      }
      pt.mesh.position.set(pt.x, pt.y, pt.z);
      if (pt.isGib) {
        pt.mesh.material.rotation += pt.rotSpeed * dt;
      }
      pt.mesh.material.opacity = Math.min(1, (pt.life / pt.maxLife) * 1.4);
    }

    for (const g of this.ghosts) {
      if (!g.active) continue;
      g.life -= dt;
      if (g.life <= 0) {
        g.active = false;
        g.mesh.visible = false;
      } else {
        g.mesh.material.opacity = (g.life / g.maxLife) * 0.68;
      }
    }

    for (const s of this.slashes) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        s.mesh.material.opacity = s.life / s.maxLife;
      }
    }
  }

  private checkZoneProgression(): void {
    if (this.currentZone === 1 || this.currentZone === 4 || this.zoneCleared) return;

    const living = this.enemies.filter((e) => e.aiState !== 'dying' && e.archetype !== 'dummy');
    if (living.length > 0) return;

    if (this.waveIndex === 0) {
      if (this.currentZone === 2) this.spawnZone2Wave(1);
      else if (this.currentZone === 3) this.spawnZone3Wave(1);
      this.addCallout(this.player.x, this.player.y + 3.0, this.player.z, 'INCURSION WAVE II!', 'parry');
      this.dirtyHud = true;
    } else {
      this.zoneCleared = true;
      if (this.currentZone === 3) {
        const ped = this.stage?.group.getObjectByName('sextantPedestal');
        if (ped) ped.visible = true;
      }
      this.addCallout(0, 2.8, -3.2, 'RELIC UNSEALED — PRESS [E]!', 'parry');
      this.audio.playRelicFanfare();
      this.dirtyHud = true;
    }
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    const focusX = this.execTarget ? (p.x + this.execTarget.x) * 0.5 : p.x * 0.68;
    const focusY = this.execTarget ? Math.max(1.2, this.execTarget.y + 0.8) : 1.15 + p.y * 0.35;
    const focusZ = this.execTarget ? (p.z + this.execTarget.z) * 0.5 : p.z * 0.45;

    _camTarget.set(focusX, focusY, focusZ);
    const zoom = this.camZoomOffset;
    _camDesired.set(focusX, 9.6 + zoom * 0.32, focusZ + 14.2 + zoom);

    const k = 1 - Math.exp(-6.5 * dt);
    this.camera.position.lerp(_camDesired, k);

    // Trauma * trauma directional screen shake
    const shake = this.trauma * this.trauma;
    if (shake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * shake * 1.1;
      this.camera.position.y += (Math.random() - 0.5) * shake * 0.85;
    }

    this.camera.lookAt(_camTarget);
  }

  private finishRun(victory: boolean): void {
    this.shellState = 'gameover';
    this.audio.stopMusic();
    const boss = this.enemies.find((e) => e.isBoss);
    const bossHpPercentRemaining = victory ? 0 : boss ? Math.round((boss.hp / boss.maxHp) * 100) : 100;

    const summary: RunSummary = {
      victory,
      totalStyleRank: calculateFinalStyleRank(
        this.style.totalStyleScore,
        this.style.maxCombo,
        this.executionsCount,
        this.parriesCount,
      ),
      styleScore: Math.round(this.style.totalStyleScore),
      maxCombo: this.style.maxCombo,
      executions: this.executionsCount,
      parries: this.parriesCount,
      elapsedSeconds: Math.round(this.runElapsed),
      zoneReached: this.currentZone,
      bossHpPercentRemaining,
    };
    this.callbacks.onRunEnd(summary);
  }

  private projectWorld(wx: number, wy: number, wz: number): { x: number; y: number; visible: boolean } {
    _projVec.set(wx, wy, wz);
    _projVec.project(this.camera);
    const visible = _projVec.z >= -1 && _projVec.z <= 1;
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: (_projVec.x * 0.5 + 0.5) * rect.width,
      y: (-_projVec.y * 0.5 + 0.5) * rect.height,
      visible,
    };
  }

  private emitHudThrottled(dt: number): void {
    this.hudEmitAccum += dt;
    if (this.dirtyHud || this.hudEmitAccum >= 0.085) {
      this.hudEmitAccum = 0;
      this.dirtyHud = false;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const p = this.player;
    const zMeta = ZONES[this.currentZone];
    const tier = STYLE_TIERS[this.style.rankIndex] ?? STYLE_TIERS[0];

    // Determine primary target HUD info
    let targetHud: TargetHudInfo | null = null;
    const boss = this.enemies.find((e) => e.isBoss && e.aiState !== 'dying');
    const primary = boss || this.findPrimaryTarget(16);
    if (primary) {
      const prj = this.projectWorld(primary.x, primary.y + primary.height * 0.55, primary.z);
      targetHud = {
        id: primary.id,
        name: primary.name,
        subtitle: primary.subtitle,
        hp: Math.ceil(primary.hp),
        maxHp: primary.maxHp,
        isBoss: primary.isBoss,
        phase: primary.phase,
        staggered: primary.aiState === 'stagger' || isEnemyExecutable(primary.hp, primary.maxHp, primary.isBoss),
        screenX: prj.x,
        screenY: prj.y,
        onScreen: prj.visible,
      };
    }

    // World prompts ([E] EXECUTE, [E] CLAIM RELIC, [E] ENTER MERIDIAN RIFT)
    const prompts: WorldPrompt[] = [];
    for (const e of this.enemies) {
      if (e.aiState === 'dying' || e.archetype === 'dummy') continue;
      if (isEnemyExecutable(e.hp, e.maxHp, e.isBoss)) {
        const prj = this.projectWorld(e.x, e.y + e.height + 0.45, e.z);
        if (prj.visible) {
          prompts.push({
            id: `exec_${e.id}`,
            label: e.isBoss ? 'SEVER VAELIS' : 'EXECUTE',
            keyHint: 'E',
            screenX: prj.x,
            screenY: prj.y,
            kind: 'execute',
          });
        }
      }
    }
    if (this.stage?.relicPedestalPos && this.zoneCleared && !this.relicClaimedInZone) {
      const prj = this.projectWorld(this.stage.relicPedestalPos.x, 3.3, this.stage.relicPedestalPos.z);
      if (prj.visible) {
        prompts.push({
          id: 'relic_claim',
          label: this.currentZone === 2 ? 'CLAIM ASTROLABE' : 'CLAIM SEXTANT',
          keyHint: 'E',
          screenX: prj.x,
          screenY: prj.y,
          kind: 'relic',
        });
      }
    }
    if (this.stage?.portalPos && this.stage.portalMesh?.visible) {
      const prj = this.projectWorld(this.stage.portalPos.x, 3.6, this.stage.portalPos.z);
      if (prj.visible) {
        const nextZone = Math.min(4, this.currentZone + 1) as ZoneId;
        prompts.push({
          id: 'portal_enter',
          label: `ENTER ${ZONES[nextZone].name}`,
          keyHint: 'E',
          screenX: prj.x,
          screenY: prj.y,
          kind: 'portal',
        });
      }
    }

    // Project callouts
    const projectedCallouts: FloatingCallout[] = [];
    for (const c of this.callouts) {
      const prj = this.projectWorld(c.worldX, c.worldY, c.worldZ);
      if (prj.visible) {
        projectedCallouts.push({
          id: c.id,
          text: c.text,
          kind: c.kind,
          screenX: prj.x,
          screenY: prj.y,
        });
      }
    }

    // Minimap actors for Boss Arena
    const minimapActors: MinimapActor[] = [];
    if (this.currentZone === 4) {
      minimapActors.push({ x: p.x / zMeta.boundsX, z: p.z / zMeta.boundsZ, kind: 'player' });
      for (const e of this.enemies) {
        if (e.aiState !== 'dying') {
          minimapActors.push({ x: e.x / zMeta.boundsX, z: e.z / zMeta.boundsZ, kind: e.isBoss ? 'boss' : 'enemy' });
        }
      }
      for (const fh of this.fractureHazards) {
        if (fh.active) {
          minimapActors.push({ x: fh.x / zMeta.boundsX, z: fh.z / zMeta.boundsZ, kind: 'hazard' });
        }
      }
    }

    let objectiveText = zMeta.ambientHint;
    if (this.currentZone === 2 || this.currentZone === 3) {
      if (!this.zoneCleared) {
        const rem = this.enemies.filter((e) => e.aiState !== 'dying').length;
        objectiveText = `WAVE ${this.waveIndex + 1}/2 · ${rem} UNBOUND REMAINING`;
      } else if (!this.relicClaimedInZone) {
        objectiveText = 'CLAIM THE RELIC AT THE PEDESTAL [E]';
      } else {
        objectiveText = 'ENTER THE MERIDIAN RIFT PORTAL [E]';
      }
    }

    const snapshot: HudSnapshot = {
      zoneId: this.currentZone,
      zoneName: zMeta.name,
      zoneSubtitle: zMeta.subtitle,
      objectiveText,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      ghostHp: Math.round(p.ghostHp),
      resonance: Math.round(p.resonance),
      maxResonance: getMaxResonance(p.hasAstrolabe),
      resonanceActive: p.resonanceActive,
      resonanceTimeLeft: Number(p.resonanceTimer.toFixed(1)),
      weaponMode: p.weaponMode,
      hasAstrolabe: p.hasAstrolabe,
      hasSextant: p.hasSextant,
      styleRank: tier.rank,
      styleTitle: tier.title,
      styleMeter: getStyleProgressInTier(this.style.points, this.style.rankIndex),
      styleDecayRatio: Math.min(1, this.style.decayHoldTimer / 2.2),
      hitCount: this.style.hitCount,
      styleScore: Math.round(this.style.totalStyleScore),
      target: targetHud,
      activeDialogue: this.dialogueQueue[0] ?? null,
      relicBanner: this.relicBanner,
      callouts: projectedCallouts,
      prompts,
      minimapActors,
      showBossMinimap: this.currentZone === 4,
      executionCinematic: this.execCinematicTimer > 0,
      lowHpVignette: p.hp > 0 && p.hp <= p.maxHp * 0.28,
      bossWaveLabel:
        this.currentZone === 4
          ? boss?.phase === 2
            ? 'PHASE II · FRACTURE REALM'
            : 'PHASE I · SOVEREIGN DUEL'
          : `ZONE ${this.currentZone}/4`,
      isPlayerAirborne: !p.grounded && p.y > 0.2,
    };

    this.callbacks.onHudUpdate(snapshot);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    this.clearZoneEntities();
    if (this.stage) this.stage.dispose();
    this.sprites.dispose();
    this.audio.dispose();

    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.ringGeo.dispose();
    this.decalGeo.dispose();
    this.projGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
