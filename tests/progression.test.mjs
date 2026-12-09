// Progression and save: rewards, upgrades, purchases (no duplication), challenges, pass, save validation/migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveSystem, validateSave } from '../src/save/SaveSystem.js';
import { Profile, computeRewards, UPGRADE_COST, playerLevelFromXp } from '../src/progression/Profile.js';

class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } }
const fresh = () => { const st = new Mem(); const s = new SaveSystem(st); return { st, s, p: new Profile(s) }; };

test('progress survives a reload', () => {
  const { st, s, p } = fresh();
  p.data.coins = 5000; p.upgrade('brutus'); p.unlockCharacter('luna'); p.buySkin('brutus', 'c_ninja'); p.equipSkin('brutus', 'c_ninja');
  const p2 = new Profile(new SaveSystem(st));
  assert.equal(p2.char('brutus').level, 2);
  assert.equal(p2.char('luna').unlocked, true);
  assert.equal(p2.char('brutus').skin, 'c_ninja');
  assert.equal(p2.data.coins, 5000 - UPGRADE_COST[1] - 1800 - 900);
});

test('purchases cannot overspend or duplicate', () => {
  const { p } = fresh();
  p.data.coins = 950;
  assert.equal(p.buySkin('brutus', 'c_ninja').ok, true);
  assert.equal(p.buySkin('brutus', 'c_ninja').ok, false, 'second purchase refused');
  assert.equal(p.data.coins, 50);
  assert.equal(p.buySkin('blaze', 'c_pirate').ok, false, 'not enough coins');
  assert.equal(p.data.coins, 50);
  p.data.gems = 10;
  assert.equal(p.buySkin('brutus', 'c_dino').ok, false);
  assert.equal(p.data.gems, 10);
  assert.equal(p.char('brutus').skins.filter((x) => x === 'c_ninja').length, 1);
});

test('levels 1..11 with increasing costs, ultimate at 7', () => {
  const { p } = fresh();
  p.data.coins = 1e6;
  let prev = 0, ult = false;
  for (let l = 1; l < 11; l++) { const c = p.upgradeCost('brutus'); assert.ok(c > prev); prev = c; const r = p.upgrade('brutus'); ult = ult || r.ultUnlocked; }
  assert.equal(p.char('brutus').level, 11);
  assert.equal(p.upgrade('brutus').ok, false);
  assert.ok(ult);
});

test('rewards: placements, wins, beginner protection, boss gems', () => {
  assert.equal(computeRewards({ mode: 'showdown', placement: 1 }, 100).trophies, 10);
  assert.equal(computeRewards({ mode: 'showdown', placement: 10 }, 100).trophies, -4);
  assert.equal(computeRewards({ mode: 'showdown', placement: 10 }, 5).trophies, 0);
  assert.equal(computeRewards({ mode: 'domination', won: true }, 0).trophies, 8);
  assert.ok(computeRewards({ mode: 'boss', won: true }).gems > 0);
  const { p } = fresh();
  p.char('brutus').trophies = 2;
  p.applyMatch({ mode: 'showdown', placement: 10 }, 'brutus', {});
  assert.equal(p.char('brutus').trophies, 2, 'never negative / protected');
});

test('challenges progress and pay once; pass tiers pay once', () => {
  const { p } = fresh();
  const list = p.ensureChallenges(new Date(2026, 11, 8));
  assert.equal(list.length, 3);
  for (let k = 0; k < 10; k++) p.applyMatch({ mode: 'domination', won: true }, 'brutus', { damageDealt: 20000, kills: 5, obstacles: 5, healing: 3000, specials: 3 });
  const c = p.data.challenges.list[0];
  assert.equal(c.progress, c.goal);
  const coins = p.data.coins, gems = p.data.gems;
  assert.equal(p.claimChallenge(c.id), true);
  assert.equal(p.claimChallenge(c.id), false);
  assert.ok(p.data.coins + p.data.gems > coins + gems);
  assert.ok(p.passTier() >= 1);
  assert.equal(p.claimPass(1), true);
  assert.equal(p.claimPass(1), false);
});

test('invalid and old saves are repaired, never trusted', () => {
  const bad = validateSave({ version: 2, settings: { quality: 'ultra', sfxVolume: 7 }, profile: { coins: -50, gems: 'lots', xp: 10, chars: { brutus: { level: 99, skins: ['default', 'hacked'] } } } });
  assert.equal(bad.data.settings.quality, 'medium');
  assert.equal(bad.data.profile.coins, 300);
  assert.equal(bad.data.profile.chars.brutus.level, 1);
  assert.deepEqual(bad.data.profile.chars.brutus.skins, ['default']);
  assert.ok(bad.problems.length >= 4);
  const v1 = validateSave({ version: 1, settings: { quality: 'high', shadows: false } });
  assert.equal(v1.data.settings.quality, 'high');
  assert.equal(v1.data.profile.coins, 300);
  const future = validateSave({ version: 9 });
  assert.ok(future.problems[0].includes('incompatible'));
  const st = new Mem(); st.setItem('rebulico.save', '{not json');
  const s = new SaveSystem(st);
  assert.equal(s.data.version, 2);
});

test('player level curve', () => {
  assert.equal(playerLevelFromXp(0).level, 1);
  assert.equal(playerLevelFromXp(100).level, 2);
  assert.equal(playerLevelFromXp(250).level, 3);
});
