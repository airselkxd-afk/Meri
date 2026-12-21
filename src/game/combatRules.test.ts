import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_GRAVITY,
  JUGGLE_GRAVITY_MULTIPLIER,
  JUGGLE_STALL_DURATION,
  LAUNCH_ENEMY_VY,
  applyAirStall,
  applyLaunchImpulse,
  applyStyleDamagePenalty,
  calculateFinalStyleRank,
  canAcquireAttackToken,
  canActivateResonance,
  createInitialStyleState,
  getMaxResonance,
  isEnemyExecutable,
  isWithinParryWindow,
  registerStyleMove,
  stepVerticalPhysics,
  tickStyleDecay,
} from './combatRules';

test('3D juggle physics dampens gravity to 15% during air stall', () => {
  const launched = applyLaunchImpulse({ y: 0, vy: 0, airStallTimer: 0, grounded: true }, LAUNCH_ENEMY_VY);
  assert.equal(launched.grounded, false);
  assert.equal(launched.vy, LAUNCH_ENEMY_VY);

  // Mid-air hit activates 350ms air stall
  const stalled = applyAirStall({ y: 2.5, vy: -4.0, airStallTimer: 0, grounded: false }, 2.6);
  assert.equal(stalled.airStallTimer, JUGGLE_STALL_DURATION);
  assert.equal(stalled.vy, 2.6);

  const dt = 0.05;
  const afterStallStep = stepVerticalPhysics(stalled, dt);
  const expectedVy = 2.6 - BASE_GRAVITY * JUGGLE_GRAVITY_MULTIPLIER * dt;
  assert.ok(Math.abs(afterStallStep.vy - expectedVy) < 1e-6);
  assert.ok(afterStallStep.y > 2.5);
});

test('vertical body lands cleanly on floor y=0', () => {
  const falling = { y: 0.1, vy: -12, airStallTimer: 0, grounded: false };
  const landed = stepVerticalPhysics(falling, 0.05);
  assert.equal(landed.y, 0);
  assert.equal(landed.vy, 0);
  assert.equal(landed.grounded, true);
});

test('anti-spam variety rule rewards alternating moves and penalizes repeats', () => {
  let style = createInitialStyleState();
  const r1 = registerStyleMove(style, 'slash_1');
  style = r1.next;

  // Repeating slash_1 immediately incurs diminishing return
  const rRepeat = registerStyleMove(style, 'slash_1');
  assert.ok(rRepeat.varietyMultiplier < 0.5, 'Immediate repeat should penalize variety');

  // Alternating moves boosts variety
  let varied = r1.next;
  varied = registerStyleMove(varied, 'launch', { airborne: true }).next;
  varied = registerStyleMove(varied, 'revolver', { airborne: true }).next;
  const rVaried = registerStyleMove(varied, 'aerial_rave', { airborne: true });
  assert.ok(rVaried.varietyMultiplier >= 1.5, 'Alternating 4 distinct moves should multiply style');
  assert.ok(rVaried.gained > rRepeat.gained * 4);
});

test('taking damage drops Style Rank by 2 tiers and resets hit streak', () => {
  let style = createInitialStyleState();
  // Climb to S rank (threshold 580 -> index 5)
  style = { ...style, points: 620, rankIndex: 5, hitCount: 34, maxCombo: 34 };
  const penalized = applyStyleDamagePenalty(style);
  assert.equal(penalized.rankIndex, 3); // Dropped from S (5) -> B (3)
  assert.equal(penalized.hitCount, 0);
  assert.equal(penalized.maxCombo, 34); // Max combo preserved
});

test('style decay holds while decayHoldTimer > 0 then decays', () => {
  let style = registerStyleMove(createInitialStyleState(), 'launch').next;
  const initialPoints = style.points;
  // During hold window, points stay intact
  style = tickStyleDecay(style, 0.05);
  assert.equal(style.points, initialPoints);

  // Force hold timer to 0 and tick decay
  style = { ...style, decayHoldTimer: 0 };
  const decayed = tickStyleDecay(style, 0.05);
  assert.ok(decayed.points < initialPoints);
});

test('Resonance Trigger requires 3 segments and astrolabe expands max capacity', () => {
  assert.equal(canActivateResonance(299, false), false);
  assert.equal(canActivateResonance(300, false), true);
  assert.equal(canActivateResonance(400, true), false);
  assert.equal(getMaxResonance(false), 600);
  assert.equal(getMaxResonance(true), 800);
});

test('Execution eligibility, parry window, attack tokens, and final style rank work accurately', () => {
  assert.equal(isEnemyExecutable(25, 100, false), true);
  assert.equal(isEnemyExecutable(26, 100, false), false);
  assert.equal(isEnemyExecutable(1, 1000, true), false);
  assert.equal(isEnemyExecutable(0, 1000, true), true);

  assert.equal(isWithinParryWindow(0.35, 0.25, 0.52), true);
  assert.equal(isWithinParryWindow(0.1, 0.25, 0.52), false);

  assert.equal(canAcquireAttackToken(2, 3), true);
  assert.equal(canAcquireAttackToken(3, 3), false);

  assert.equal(calculateFinalStyleRank(7500, 40, 5, 4), 'SSS');
  assert.equal(calculateFinalStyleRank(500, 4, 0, 0), 'D');
});
