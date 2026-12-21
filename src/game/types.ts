export type GameShellState = 'title' | 'playing' | 'paused' | 'gameover';

export type ZoneId = 1 | 2 | 3 | 4;

export type WeaponMode = 'blade' | 'revolver';

export type StyleRankLetter = 'NONE' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';

export type MoveKind =
  | 'slash_1'
  | 'slash_2'
  | 'slash_3'
  | 'slash_4'
  | 'aerial_rave'
  | 'launch'
  | 'helm_breaker'
  | 'revolver'
  | 'air_trick'
  | 'parry'
  | 'execute'
  | 'resonance_burst';

export type EnemyArchetype = 'dummy' | 'sailor' | 'cultist' | 'tormentor' | 'vaelis';

export type PortraitId = 'mara' | 'eli' | 'vaelis';

export interface DialogueLine {
  speaker: string;
  title: string;
  portrait: PortraitId;
  text: string;
}

export interface RelicInfo {
  id: 'astrolabe' | 'sextant';
  name: string;
  subtitle: string;
  zoneFound: string;
  description: string;
  gameplayEffect: string;
}

export const RELICS: Record<'astrolabe' | 'sextant', RelicInfo> = {
  astrolabe: {
    id: 'astrolabe',
    name: 'CHRONO-MERIDIAN ASTROLABE',
    subtitle: 'RELIC OF LOST TIME',
    zoneFound: 'Zone 2 — The Artifact Sanctum',
    description:
      'A corroded brass celestial ring pulled from the wreckage of an uncharted 16th-century caravel. Its inner dial spins backward against the Coreworld tide.',
    gameplayEffect:
      'Upgrades Air Trick warp distance & i-frames, and expands Resonance capacity to 8 segments.',
  },
  sextant: {
    id: 'sextant',
    name: 'SEXTANT OF SEVERANCE',
    subtitle: 'RELIC OF THE FRACTURED DECK',
    zoneFound: 'Zone 3 — Shattered Flight Deck',
    description:
      'Forged from Spanish galleon keel-iron and Flight 19 fuselage alloy. Its crimson sightline cleaves bone and void-static alike.',
    gameplayEffect:
      'Empowers Propeller Launch & Helm Breaker with +35% heavy cleave damage and wider shockwave blood bursts.',
  },
};

export interface ZoneMeta {
  id: ZoneId;
  name: string;
  subtitle: string;
  boundsX: number;
  boundsZ: number;
  ambientHint: string;
}

export const ZONES: Record<ZoneId, ZoneMeta> = {
  1: {
    id: 1,
    name: 'COREWORLD HAVEN',
    subtitle: 'THE FLOATING WRECKAGE DOCK',
    boundsX: 11,
    boundsZ: 8,
    ambientHint: 'Test your blade on the mast dummy, then step into the Meridian Rift.',
  },
  2: {
    id: 2,
    name: 'THE ARTIFACT SANCTUM',
    subtitle: 'REALM OF LOST TIME',
    boundsX: 12.5,
    boundsZ: 9,
    ambientHint: 'Purge the Unbound and claim the Chrono-Meridian Astrolabe.',
  },
  3: {
    id: 3,
    name: 'SHATTERED FLIGHT DECK',
    subtitle: 'GALLEON & FLIGHT 19 COLLISION',
    boundsX: 13.5,
    boundsZ: 9.5,
    ambientHint: 'Survive the Incursion gauntlet and slay the Unbound Tormentor.',
  },
  4: {
    id: 4,
    name: 'THE HEART OF THE FRACTURE',
    subtitle: 'OBSIDIAN ALTAR OF LORD VAELIS',
    boundsX: 14,
    boundsZ: 10.5,
    ambientHint: 'Parry Vaelis on his blade flash [J] and sever the Fracture Sovereign.',
  },
};

export const ZONE_DIALOGUES: Record<string, DialogueLine[]> = {
  haven_intro: [
    {
      speaker: 'ELI VANCE',
      title: 'HAVEN QUARTERMASTER',
      portrait: 'eli',
      text: "Look up, Mara. The crimson cracks are bleeding right over the drydock. Three Flight 19 mechanics didn't make it back from the outer keel.",
    },
    {
      speaker: 'CAPT. MARA VANCE',
      title: 'MERIDIAN CORSAIR',
      portrait: 'mara',
      text: "Vaelis is tearing the Core wide open. If those bastard Unbound cross our moorings, Haven sinks into nothing. I'm going after the Astrolabe first.",
    },
    {
      speaker: 'ELI VANCE',
      title: 'HAVEN QUARTERMASTER',
      portrait: 'eli',
      text: "Check your steel on the spar dummy if you need to warm up. When you're ready, hit the Meridian Rift at the end of the pier—and come back in one piece.",
    },
  ],
  sanctum_intro: [
    {
      speaker: 'CAPT. MARA VANCE',
      title: 'MERIDIAN CORSAIR',
      portrait: 'mara',
      text: "Clockwork ruins drifting over the abyss... and Vaelis's rot-soaked cultists already crawling over the Sanctum. Pop 'em in the air and carve 'em up.",
    },
  ],
  deck_intro: [
    {
      speaker: 'CAPT. MARA VANCE',
      title: 'MERIDIAN CORSAIR',
      portrait: 'mara',
      text: "A 17th-century Spanish galleon smashed clean through a Navy Avenger wing. Rain's slick with void-ash—and something huge is dragging chains up the quarterdeck.",
    },
  ],
  boss_intro: [
    {
      speaker: 'LORD VAELIS',
      title: 'THE FRACTURE SOVEREIGN',
      portrait: 'vaelis',
      text: 'Your little haven was never meant to survive. Centuries of drowned fools clinging to rotted timber... watch the sea bleed into the void.',
    },
    {
      speaker: 'CAPT. MARA VANCE',
      title: 'MERIDIAN CORSAIR',
      portrait: 'mara',
      text: "Save the sermon, Vaelis. You're just another gilded corpse hiding behind a stolen rift. Draw that oversized cleaver and let's see if gods bleed.",
    },
  ],
  boss_phase2: [
    {
      speaker: 'LORD VAELIS',
      title: 'THE FRACTURE SOVEREIGN',
      portrait: 'vaelis',
      text: 'Insolent wretch! I will carve this dimension into ribbons—kneel before the Fracture!',
    },
  ],
};

export interface FloatingCallout {
  id: number;
  text: string;
  screenX: number;
  screenY: number;
  kind: 'normal' | 'crit' | 'juggle' | 'parry' | 'execute' | 'player_hurt';
}

export interface WorldPrompt {
  id: string;
  label: string;
  keyHint: string;
  screenX: number;
  screenY: number;
  kind: 'execute' | 'portal' | 'relic';
}

export interface MinimapActor {
  x: number; // -1..1 normalized
  z: number; // -1..1 normalized
  kind: 'player' | 'boss' | 'enemy' | 'hazard';
}

export interface TargetHudInfo {
  id: string;
  name: string;
  subtitle?: string;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  phase?: 1 | 2;
  staggered: boolean;
  screenX: number;
  screenY: number;
  onScreen: boolean;
}

export interface RunSummary {
  victory: boolean;
  totalStyleRank: StyleRankLetter;
  styleScore: number;
  maxCombo: number;
  executions: number;
  parries: number;
  elapsedSeconds: number;
  zoneReached: ZoneId;
  bossHpPercentRemaining: number;
}

export interface HudSnapshot {
  zoneId: ZoneId;
  zoneName: string;
  zoneSubtitle: string;
  objectiveText: string;
  hp: number;
  maxHp: number;
  ghostHp: number;
  resonance: number; // 0..maxResonance (each segment = 100)
  maxResonance: number; // 600 base, 800 with astrolabe
  resonanceActive: boolean;
  resonanceTimeLeft: number;
  weaponMode: WeaponMode;
  hasAstrolabe: boolean;
  hasSextant: boolean;
  styleRank: StyleRankLetter;
  styleTitle: string;
  styleMeter: number; // 0..1 within current rank
  styleDecayRatio: number; // 0..1 remaining before decay
  hitCount: number;
  styleScore: number;
  target: TargetHudInfo | null;
  activeDialogue: DialogueLine | null;
  relicBanner: RelicInfo | null;
  callouts: FloatingCallout[];
  prompts: WorldPrompt[];
  minimapActors: MinimapActor[];
  showBossMinimap: boolean;
  executionCinematic: boolean;
  lowHpVignette: boolean;
  bossWaveLabel: string;
  isPlayerAirborne: boolean;
}

export interface GameSettings {
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  screenShake: boolean;
  goreIntensity: 'maximum' | 'standard';
}

export interface SavedProgress {
  bestStyleScore: number;
  bestRank: StyleRankLetter;
  bestCombo: number;
  unlockedRelics: Array<'astrolabe' | 'sextant'>;
  highestZone: ZoneId;
  settings: GameSettings;
}
