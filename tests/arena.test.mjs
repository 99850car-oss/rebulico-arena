// Arena Infinita (roguelike waves): waves advance, upgrades apply and stack, the boss comes every 5th
// wave, fallen enemies are removed, the world waits during a choice, and the run gives rewards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MatchLogic } from '../src/core/MatchLogic.js';
import { PERKS } from '../src/modes/ArenaMode.js';
import { computeRewards } from '../src/progression/Profile.js';

const run = (opts, maxSeconds) => {
  const m = new MatchLogic({ mode: 'arena', theme: 'forest', character: 'rex', level: 7, difficulty: 'normal', ...opts });
  let steps = 0;
  while (!m.result && steps < 60 * maxSeconds) { m.fixedStep(); steps++; }
  return m;
};

test('a bot-played run goes through waves and upgrades and ends when the hero falls', () => {
  const waves = [], perks = [];
  const m = new MatchLogic({ mode: 'arena', theme: 'desert', character: 'brutus', level: 9, difficulty: 'easy', playerIsBot: true, seed: 7 });
  m.events.on('waveStart', (e) => waves.push(e.wave));
  m.events.on('perkChosen', (e) => perks.push(e.perk));
  let steps = 0;
  while (!m.result && steps < 60 * 900) { m.fixedStep(); steps++; }
  console.log(`  arena: ${JSON.stringify(m.result)} perks ${perks.join(',')}`);
  assert.ok(m.result, 'run must end');
  assert.equal(m.result.won, false);
  assert.ok(waves.length >= 2, 'reached at least wave 2');
  assert.deepEqual(waves, waves.map((_, i) => i + 1), 'waves are consecutive');
  assert.equal(perks.length, m.result.cleared, 'one upgrade per cleared wave');
  assert.ok(m.sim.fighters.length <= 10, 'fallen enemies are removed from the world');
});

test('the world is frozen while the upgrade cards are on screen, and resumes after picking', () => {
  const m = run({}, 0);
  const mode = m.mode;
  for (let i = 0; i < 60 * 4; i++) m.fixedStep();            // countdown → wave 1
  assert.equal(mode.wave, 1);
  for (const f of mode.enemies) f.hp = 0, f.alive = false;      // clear the wave
  for (let i = 0; i < 60 * 3; i++) m.fixedStep();
  assert.ok(mode.awaitingChoice, 'cards offered');
  assert.equal(mode.choice.length, 3);
  const t = mode.time;
  for (let i = 0; i < 120; i++) m.fixedStep();
  assert.equal(mode.time, t, 'no time passes while choosing');
  const hp0 = m.player.maxHp;
  const pick = mode.choice.findIndex((c) => c.id === 'hp');
  mode.choosePerk(pick >= 0 ? pick : 0);
  assert.ok(!mode.awaitingChoice);
  if (pick >= 0) assert.equal(m.player.maxHp, hp0 + Math.round(hp0 * 0.2), 'Couraça adds 20% max health');
  for (let i = 0; i < 60 * 3; i++) m.fixedStep();
  assert.equal(mode.wave, 2, 'next wave starts after the countdown');
});

test('every upgrade applies to a private copy of the hero definition', () => {
  const m = run({}, 0);
  const shared = m.player.def;
  const before = { speed: shared.speed, reload: shared.ammo.reloadTime, range: shared.attack.range };
  for (const p of PERKS) { m.player.def = { ...m.player.def }; p.apply(m.player); }
  const fresh = new MatchLogic({ mode: 'arena', character: 'rex', level: 7 }).player.def;
  assert.equal(fresh.speed, before.speed, 'other matches are not affected');
  assert.equal(fresh.ammo.reloadTime, before.reload);
  assert.equal(fresh.attack.range, before.range);
  assert.ok(m.player.def.speed > before.speed && m.player.def.ammo.reloadTime < before.reload && m.player.def.attack.range > before.range);
});

test('wave 5 brings the boss, and beating it counts', () => {
  const m = run({}, 0);
  const mode = m.mode;
  mode.wave = 4;
  mode.spawnWave();
  assert.ok(mode.boss && mode.boss.alive, 'boss spawned');
  assert.ok(m.bossBrain, 'boss has its brain');
  for (const f of mode.enemies) f.hp = 0, f.alive = false;
  for (let i = 0; i < 60 * 2; i++) m.fixedStep();
  assert.equal(mode.bossKills, 1);
  assert.equal(m.bossBrain, null);
  assert.ok(!m.sim.fighters.some((f) => f.def.id === 'boss'), 'boss removed after the knock-out');
});

test('rewards grow with the waves cleared', () => {
  const a = computeRewards({ mode: 'arena', cleared: 1 }), b = computeRewards({ mode: 'arena', cleared: 12, bossKills: 2 });
  assert.ok(b.coins > a.coins && b.xp > a.xp && b.trophies > a.trophies);
  assert.equal(b.gems, 6);
});

test('arena enemies never recover health (no regeneration, no healing abilities)', async () => {
  const { heal } = await import('../src/combat/Damage.js');
  const m = run({}, 0);
  for (let i = 0; i < 60 * 4; i++) m.fixedStep();
  const e = m.mode.enemies[0];
  e.hp = e.maxHp * 0.5; e.lastCombatTime = -99;
  const hp = e.hp;
  for (let i = 0; i < 60 * 3; i++) { m.fixedStep(); e.lastCombatTime = -99; }
  assert.ok(e.hp <= hp, 'no regeneration');
  assert.equal(heal(m.sim, e, 1000), 0, 'heals are blocked');
  m.player.hp = m.player.maxHp * 0.5;
  assert.ok(heal(m.sim, m.player, 1000) > 0, 'the hero can still heal');
});
