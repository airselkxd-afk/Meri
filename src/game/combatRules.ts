import { MoveKind, StyleRankLetter } from './types';

// --- 3D Juggle Physics Constants ---
export const BASE_GRAVITY = 28.0; // units / s^2
export const JUGGLE_GRAVITY_MULTIPLIER = 0.15;
export const JUGGLE_STALL_DURATION = 0.35; // 350ms air stall per mid-air hit/shot
export const LAUNCH_ENEMY_VY = 10.6;
export const LAUNCH_PLAYER_HOLD_VY = 9.8;
export const HELM_BREAKER_VY = -20.5;
export const EXECUTE_HP_THRESHOLD = 0.25;

// --- Resonance Trigger Constants ---
export const RESONANCE_SEGMENT_COST = 100;
export const RESONANCE_MIN_SEGMENTS_TO_ACTIVATE = 3;
export const RESONANCE_DURATION_SECONDS = 10.0;
export const RESONANCE_DAMAGE_MULT = 1.4;
export const RESONANCE_SPEED_MULT = 1.4;
export const RESONANCE_HP_REGEN_PER_SEC = 10.5;

export interface VerticalBody {
  y: number;
  vy: number;
  airStallTimer: number;
  grounded: boolean;
}

/**
 * Steps vertical 3D altitude (y) with DMC air-stall gravity dampening.
 * While airStallTimer > 0, gravity is reduced to 15% so air combos suspend naturally.
 */
export function stepVerticalPhysics(body: VerticalBody, dt: number): VerticalBody {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  let { y, vy, airStallTimer, grounded } = body;

  if (airStallTimer > 0) {
    airStallTimer = Math.max(0, airStallTimer - clampedDt);
  }

  const effGravity = airStallTimer > 0 ? BASE_GRAVITY * JUGGLE_GRAVITY_MULTIPLIER : BASE_GRAVITY;

  if (!grounded || vy > 0 || y > 0) {
    vy -= effGravity * clampedDt;
    y += vy * clampedDt;
    if (y <= 0) {
      y = 0;
      vy = 0;
      grounded = true;
      airStallTimer = 0;
    } else {
      grounded = false;
    }
  }

  return { y, vy, airStallTimer, grounded };
}

/**
 * Applies mid-air hit stall/pop to keep an airborne target or player aloft during combos.
 */
export function applyAirStall(body: VerticalBody, popVy = 2.6): VerticalBody {
  if (body.y <= 0.01 && body.grounded) {
    return body;
  }
  return {
    y: Math.max(body.y, 0.15),
    vy: Math.max(body.vy * 0.25, popVy),
    airStallTimer: JUGGLE_STALL_DURATION,
    grounded: false,
  };
}

/**
 * Launches a vertical body upward (Propeller Launch).
 */
export function applyLaunchImpulse(body: VerticalBody, launchVy: number): VerticalBody {
  return {
    y: Math.max(body.y, 0.08),
    vy: launchVy,
    airStallTimer: 0.12,
    grounded: false,
  };
}

// --- Style Rank System ---
export interface StyleTierSpec {
  rank: StyleRankLetter;
  title: string;
  threshold: number;
  decayPerSec: number;
}

export const STYLE_TIERS: StyleTierSpec[] = [
  { rank: 'NONE', title: '', threshold: 0, decayPerSec: 0 },
  { rank: 'D', title: 'DROWNED', threshold: 1, decayPerSec: 12 },
  { rank: 'C', title: 'CUTTHROAT', threshold: 100, decayPerSec: 16 },
  { rank: 'B', title: 'BRUTAL', threshold: 230, decayPerSec: 20 },
  { rank: 'A', title: 'ABYSSAL', threshold: 390, decayPerSec: 25 },
  { rank: 'S', title: 'SAVAGE', threshold: 580, decayPerSec: 30 },
  { rank: 'SS', title: 'SHATTERING', threshold: 800, decayPerSec: 36 },
  { rank: 'SSS', title: "SMOKIN' SICK STYLE!!", threshold: 1060, decayPerSec: 42 },
];

export const MAX_STYLE_POINTS = 1320;

export interface StyleState {
  points: number;
  hitCount: number;
  maxCombo: number;
  totalStyleScore: number;
  recentMoves: MoveKind[];
  decayHoldTimer: number; // prevents decay right after hit / gun shot
  rankIndex: number; // index into STYLE_TIERS
}

export function createInitialStyleState(): StyleState {
  return {
    points: 0,
    hitCount: 0,
    maxCombo: 0,
    totalStyleScore: 0,
    recentMoves: [],
    decayHoldTimer: 0,
    rankIndex: 0,
  };
}

export function getRankIndexForPoints(points: number): number {
  let idx = 0;
  for (let i = 1; i < STYLE_TIERS.length; i++) {
    if (points >= STYLE_TIERS[i].threshold) {
      idx = i;
    }
  }
  return idx;
}

export function getStyleProgressInTier(points: number, rankIndex: number): number {
  if (rankIndex <= 0) return 0;
  if (rankIndex >= STYLE_TIERS.length - 1) {
    const base = STYLE_TIERS[rankIndex].threshold;
    return Math.min(1, Math.max(0, (points - base) / (MAX_STYLE_POINTS - base)));
  }
  const cur = STYLE_TIERS[rankIndex].threshold;
  const next = STYLE_TIERS[rankIndex + 1].threshold;
  return Math.min(1, Math.max(0, (points - cur) / (next - cur)));
}

const BASE_MOVE_STYLE: Record<MoveKind, number> = {
  slash_1: 28,
  slash_2: 32,
  slash_3: 36,
  slash_4: 54,
  aerial_rave: 52,
  launch: 62,
  helm_breaker: 78,
  revolver: 18,
  air_trick: 45,
  parry: 150,
  execute: 210,
  resonance_burst: 120,
};

/**
 * Registers a combat move with DMC Anti-Spam Variety Rule:
 * - Repeating the exact same move in the recent 4-move window gives diminishing returns (0.35x -> 0.15x).
 * - Alternating distinct move categories gives a variety bonus (1.25x to 1.65x).
 * - Airborne juggles add an extra 1.25x bonus.
 */
export function registerStyleMove(
  state: StyleState,
  move: MoveKind,
  opts: { airborne?: boolean; isKill?: boolean; incrementHit?: boolean } = {},
): { next: StyleState; gained: number; varietyMultiplier: number } {
  const base = BASE_MOVE_STYLE[move] ?? 25;
  const window = state.recentMoves.slice(-5);

  const sameCount = window.filter((m) => m === move).length;
  const lastMove = window[window.length - 1];
  const uniqueCount = new Set([...window, move]).size;

  let varietyMultiplier = 1.0;
  if (move === 'execute' || move === 'parry') {
    varietyMultiplier = 1.45;
  } else if (lastMove === move) {
    // Immediate repeat spam penalty
    varietyMultiplier = sameCount >= 2 ? 0.15 : 0.35;
  } else if (sameCount >= 2) {
    varietyMultiplier = 0.45;
  } else if (uniqueCount >= 4) {
    varietyMultiplier = 1.55;
  } else if (uniqueCount === 3) {
    varietyMultiplier = 1.3;
  } else if (uniqueCount === 2) {
    varietyMultiplier = 1.12;
  }

  let bonus = 1.0;
  if (opts.airborne) bonus *= 1.25;
  if (opts.isKill) bonus *= 1.2;

  const gained = Math.round(base * varietyMultiplier * bonus);
  const nextPoints = Math.min(MAX_STYLE_POINTS, state.points + gained);
  const nextRankIndex = getRankIndexForPoints(nextPoints);
  const incHit = opts.incrementHit !== false;
  const nextHits = incHit ? state.hitCount + 1 : state.hitCount;
  const nextMaxCombo = Math.max(state.maxCombo, nextHits);

  // Revolver shots refresh decay timer strongly to keep combos alive across space
  const holdDuration = move === 'revolver' ? 2.4 : move === 'execute' ? 3.5 : 2.1;

  return {
    next: {
      points: nextPoints,
      hitCount: nextHits,
      maxCombo: nextMaxCombo,
      totalStyleScore: state.totalStyleScore + gained * (1 + nextRankIndex * 0.25),
      recentMoves: [...state.recentMoves.slice(-7), move],
      decayHoldTimer: Math.max(state.decayHoldTimer, holdDuration),
      rankIndex: nextRankIndex,
    },
    gained,
    varietyMultiplier,
  };
}

/**
 * Decays Style meter over time once decayHoldTimer elapses.
 */
export function tickStyleDecay(state: StyleState, dt: number): StyleState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  if (state.points <= 0) {
    return state;
  }

  if (state.decayHoldTimer > 0) {
    return {
      ...state,
      decayHoldTimer: Math.max(0, state.decayHoldTimer - clampedDt),
    };
  }

  const tier = STYLE_TIERS[state.rankIndex] ?? STYLE_TIERS[1];
  const nextPoints = Math.max(0, state.points - tier.decayPerSec * clampedDt);
  const nextRankIndex = getRankIndexForPoints(nextPoints);

  return {
    ...state,
    points: nextPoints,
    rankIndex: nextRankIndex,
    hitCount: nextPoints <= 0 ? 0 : state.hitCount,
    recentMoves: nextPoints <= 0 ? [] : state.recentMoves,
  };
}

/**
 * Taking damage drops Style Rank by 2 full tiers and resets current hit streak.
 */
export function applyStyleDamagePenalty(state: StyleState): StyleState {
  const targetRankIdx = Math.max(0, state.rankIndex - 2);
  const targetPoints = targetRankIdx === 0 ? 0 : STYLE_TIERS[targetRankIdx].threshold + 10;
  return {
    ...state,
    points: targetPoints,
    rankIndex: targetRankIdx,
    hitCount: 0,
    decayHoldTimer: 1.0,
    recentMoves: [],
  };
}

// --- Resonance Trigger Helpers ---
export function canActivateResonance(resonance: number, isActive: boolean): boolean {
  return !isActive && resonance >= RESONANCE_SEGMENT_COST * RESONANCE_MIN_SEGMENTS_TO_ACTIVATE;
}

export function getMaxResonance(hasAstrolabe: boolean): number {
  return hasAstrolabe ? 800 : 600;
}

// --- Execution & Parry Checks ---
export function isEnemyExecutable(hp: number, maxHp: number, isBoss: boolean): boolean {
  if (maxHp <= 0) return false;
  if (isBoss) {
    return hp <= 0; // Boss climax execute triggers at 0% HP
  }
  return hp > 0 && hp / maxHp <= EXECUTE_HP_THRESHOLD;
}

export function isWithinParryWindow(telegraphTimer: number, parryWindowStart: number, parryWindowEnd: number): boolean {
  return telegraphTimer >= parryWindowStart && telegraphTimer <= parryWindowEnd;
}

// --- Final Run Rank Calculator ---
export function calculateFinalStyleRank(
  totalStyleScore: number,
  maxCombo: number,
  executions: number,
  parries: number,
): StyleRankLetter {
  const composite = totalStyleScore + maxCombo * 35 + executions * 180 + parries * 220;
  if (composite >= 8500) return 'SSS';
  if (composite >= 6200) return 'SS';
  if (composite >= 4500) return 'S';
  if (composite >= 3100) return 'A';
  if (composite >= 2000) return 'B';
  if (composite >= 1100) return 'C';
  return 'D';
}

// --- Attack Token Pool (prevents unfair crowd dogpiling) ---
export function canAcquireAttackToken(activeAttackerCount: number, maxConcurrent: number): boolean {
  return activeAttackerCount < maxConcurrent;
}
