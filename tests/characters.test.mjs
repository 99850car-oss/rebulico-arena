// Mechanics of every character, statuses, zones, bushes and pickups (simulation only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/physics/Collision.js';
import { CombatSimulation, SIM_DT } from '../src/combat/CombatSimulation.js';
import { Fighter } from '../src/characters/Fighter.js';
import { getDef, makeDef, PLAYABLE } from '../src/characters/CharacterDefs.js';
import { applyDamage } from '../src/combat/Damage.js';

const run = (sim, s) => { for (let i = 0; i < Math.round(s / SIM_DT); i++) sim.step(); };
function arena(id, opts = {}) {
  const world = new CollisionWorld({ minX: -30, maxX: 30, minZ: -30, maxZ: 30 });
  const sim = new CombatSimulation(world, undefined, opts.map ?? null);
  const me = sim.addFighter(new Fighter(getDef(id), { team: 'a', x: 0, z: 0 }));
  return { sim, me, world };
}
const target = (sim, x, z, team = 'b', id = 'dummy') => { const f = sim.addFighter(new Fighter(getDef(id), { team, x, z })); f.maxHp = f.hp = 1e6; f.def = { ...f.def, regen: { delay: 999, perSecond: 0 } }; return f; };

test('the 5 playable characters have complete definitions', () => {
  assert.deepEqual(PLAYABLE, ['brutus', 'blaze', 'vex', 'luna', 'boomix']);
  for (const id of PLAYABLE) {
    const d = getDef(id);
    for (const k of ['attack', 'special', 'secondary', 'ultimate', 'style', 'maxHp', 'speed', 'role', 'rarity']) assert.ok(d[k] !== undefined, `${id}.${k}`);
  }
  assert.equal(makeDef('rex', 11).maxHp, Math.round(6800 * 1.5));
});

test('NYX melee: one hit per slash, only inside the arc, never through walls', () => {
  const { sim, me, world } = arena('nyx');
  const front = target(sim, 0, 1.4), back = target(sim, 0, -1.4), walled = target(sim, 1.6, 0.2);
  world.addBox(0.6, 0.9, -1, 1.2);
  let hits = 0; sim.events.on('damage', (e) => { if (e.target === front) hits++; });
  sim.setCommand(me.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, 0.6);
  assert.equal(hits, me.def.attack.slashes);
  assert.equal(back.hp, back.maxHp);
  assert.equal(walled.hp, walled.maxHp);
});

test('NYX special dashes through up to 3 visible enemies once each; invisibility hides her', () => {
  const { sim, me } = arena('nyx');
  const ts = [target(sim, 0, 2.5), target(sim, 1.5, 4), target(sim, -1.5, 5), target(sim, 0, 8)];
  me.superCharge = 1;
  sim.setCommand(me.id, { special: true, aimX: 0, aimZ: 1 });
  run(sim, 1.5);
  const hit = ts.filter((t) => t.hp < t.maxHp).length;
  assert.equal(hit, 3);
  assert.ok(ts.every((t) => t.maxHp - t.hp <= me.def.special.damage));
  sim.setCommand(me.id, { secondary: true }); sim.step();
  const far = ts[3];
  me.pos.x = far.pos.x; me.pos.z = far.pos.z + 3;
  assert.equal(sim.canSee('b', me), false, 'invisible at 3 m');
  me.pos.z = far.pos.z + 1.2;
  assert.equal(sim.canSee('b', me), true, 'revealed when very close');
});

test('VOLT chain lightning jumps to 2 extra targets; storm damages and slows; turret shoots', () => {
  const { sim, me } = arena('volt');
  const a = target(sim, 0, 3), b = target(sim, 1.5, 4.2), c = target(sim, 3, 5.5), far = target(sim, 12, 12);
  sim.setCommand(me.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, 1);
  assert.ok(a.hp < a.maxHp && b.hp < b.maxHp && c.hp < c.maxHp, 'all chained');
  assert.equal(far.hp, far.maxHp);
  me.superCharge = 1;
  const hpB = b.hp;
  sim.setCommand(me.id, { special: true, aimX: 0.3, aimZ: 1 }); // aim distance ~1 → clamped to 1 m... use explicit point
  sim.setCommand(me.id, { aimX: 1.5, aimZ: 4.2 });
  sim.setCommand(me.id, { special: true });
  run(sim, 1);
  assert.ok(b.hp < hpB, 'storm ticks');
  assert.ok(b.status.slowTimer > 0, 'storm slows');
  run(sim, 4);
  assert.equal(sim.zones.length, 0, 'zone expires');
  const before = far.hp;
  me.pos.x = 10; me.pos.z = 9; me.aim.x = 0.5; me.aim.z = 0.8;
  sim.setCommand(me.id, { secondary: true, aimX: 0.5, aimZ: 0.8 });
  run(sim, 2.5);
  assert.ok(sim.fighters.some((f) => f.def.id === 'turret'), 'turret exists');
  assert.ok(far.hp < before, 'turret hit the target');
  run(sim, 8);
  assert.ok(!sim.fighters.some((f) => f.def.id === 'turret'), 'turret expires');
});

test('BRUTUS piercing wave hits several in a line; leap stuns; hardening reduces damage', () => {
  const { sim, me } = arena('brutus');
  const a = target(sim, 0, 1.5), b = target(sim, 0, 2.7);
  sim.setCommand(me.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, 1);
  assert.ok(a.hp < a.maxHp && b.hp < b.maxHp, 'pierced both');
  const c = target(sim, 4, 4);
  me.superCharge = 1;
  sim.setCommand(me.id, { special: true, aimX: 4, aimZ: 4 });
  sim.step();
  run(sim, 0.4);
  assert.equal(me.airborne, true, 'in the air');
  run(sim, 0.5);
  assert.equal(me.airborne, false);
  assert.ok(c.hp < c.maxHp && c.status.stun > 0, 'landing damaged and stunned');
  sim.setCommand(me.id, { secondary: true }); sim.step();
  const hp = me.hp;
  applyDamage(sim, me, 1000, c);
  assert.equal(hp - me.hp, 400);
});

test('PIX piercing burst; back jump moves away from the aim', () => {
  const { sim, me } = arena('pix');
  const a = target(sim, 0, 3), b = target(sim, 0, 6);
  me.superCharge = 1;
  let hitsA = 0; sim.events.on('damage', (e) => { if (e.target === a) hitsA++; });
  sim.setCommand(me.id, { special: true, aimX: 0, aimZ: 1 });
  run(sim, 1.2);
  assert.equal(hitsA, 4, '4 piercing shots, each hits once');
  assert.ok(b.hp < b.maxHp);
  sim.setCommand(me.id, { secondary: true, aimX: 0, aimZ: 1 });
  run(sim, 0.5);
  assert.ok(me.pos.z < -3.5, `jumped back to z=${me.pos.z.toFixed(2)}`);
});

test('EMBER fireball burns; meteor lands after its warning and leaves fire', () => {
  const { sim, me } = arena('ember');
  const a = target(sim, 0, 3);
  sim.setCommand(me.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, 0.6);
  assert.ok(a.status.burnTimer > 0);
  const hp1 = a.hp; run(sim, 1.2);
  assert.ok(a.hp < hp1, 'burn ticks');
  me.superCharge = 1;
  let warned = 0, impact = 0;
  sim.events.on('meteorWarn', () => warned++); sim.events.on('meteorImpact', () => impact++);
  sim.setCommand(me.id, { special: true, aimX: 0, aimZ: 3 });
  run(sim, 0.5);
  assert.equal(warned, 1); assert.equal(impact, 0, 'not instant');
  run(sim, 1.0);
  assert.equal(impact, 1);
  assert.ok(sim.zones.some((z) => z.type === 'fire'));
});

test('BLOOM seeds fly over walls; healing garden heals allies only; roots immobilize', () => {
  const { sim, me, world } = arena('bloom');
  world.addBox(-2, 2, 1.5, 2);
  const a = target(sim, 0, 4);
  sim.setCommand(me.id, { fire: true, aimX: 0, aimZ: 4 });
  run(sim, 1.2);
  assert.ok(a.hp < a.maxHp, 'lobbed over the wall');
  const ally = sim.addFighter(new Fighter(getDef('rex'), { team: 'a', x: 1, z: -2 }));
  ally.hp = 2000;
  me.superCharge = 1;
  const enemyHp = a.hp;
  sim.setCommand(me.id, { special: true, aimX: 1, aimZ: -2 });
  run(sim, 1.5);
  assert.ok(ally.hp > 2000, 'ally healed');
  assert.equal(a.hp, enemyHp, 'enemy not healed');
  const b = target(sim, 4, 0);
  sim.setCommand(me.id, { secondary: true, aimX: 1, aimZ: 0 });
  run(sim, 0.6);
  assert.ok(b.status.root > 0, 'rooted');
});

test('FROST arrows slow; ice wall blocks movement and shots, then melts', () => {
  const { sim, me } = arena('frost');
  const a = target(sim, 0, 4);
  sim.setCommand(me.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, 0.6);
  assert.ok(a.status.slowTimer > 0 && a.status.slowFactor > 0.3);
  sim.setCommand(me.id, { secondary: true, aimX: 0, aimZ: 1 });
  sim.step();
  assert.equal(sim.world.lineClear(0, 0, 0, 4), false, 'wall blocks line');
  run(sim, me.def.secondary.duration + 0.1);
  assert.equal(sim.world.lineClear(0, 0, 0, 4), true, 'wall melted');
});

test('ultimate is locked until unlocked, then works on cooldown', () => {
  const { sim, me } = arena('rex');
  target(sim, 0, 5);
  let locked = 0; sim.events.on('ultLocked', () => locked++);
  sim.setCommand(me.id, { ultimate: true, aimX: 0, aimZ: 1 }); sim.step();
  assert.equal(locked, 1);
  me.ultUnlocked = true;
  let shots = 0; sim.events.on('abilityShot', () => shots++);
  sim.setCommand(me.id, { ultimate: true }); run(sim, 1.5);
  assert.equal(shots, 3, '3 missiles');
  assert.ok(me.ultCooldown > 0);
});

test('bushes hide fighters from enemies outside the reveal range; attacking reveals', () => {
  const bush = { isBush: (x, z) => x > 4 && x < 6 && z > -1 && z < 1 };
  const { sim, me } = arena('rex', { map: bush });
  const hider = target(sim, 5, 0);
  assert.equal(sim.canSee('a', hider), false);
  me.pos.x = 3.2;
  assert.equal(sim.canSee('a', hider), true, 'close enough');
  me.pos.x = 0;
  applyDamage(sim, hider, 10, me);
  assert.equal(sim.canSee('a', hider), true, 'revealed after being hit');
  run(sim, 1.3);
  assert.equal(sim.canSee('a', hider), false, 'hidden again');
});

test('power crystals increase health and damage', () => {
  const { sim, me } = arena('rex');
  sim.addPickup('power', 0, 0.3);
  run(sim, 0.5);
  assert.equal(me.power, 1);
  assert.equal(me.maxHp, Math.round(6800 * 1.1));
  const t = target(sim, 5, 5);
  applyDamage(sim, t, 1000, me);
  assert.equal(t.maxHp - t.hp, 1100);
});

test('every hero builds with every skin and costume (block style, within the triangle budget)', async () => {
  const { buildCharacterModel } = await import('../src/characters/Models.js');
  const { SKINS, skinFxTheme } = await import('../src/characters/Skins.js');
  const { PLAYABLE } = await import('../src/characters/CharacterDefs.js');
  let n = 0, maxTris = 0;
  for (const id of PLAYABLE) for (const s of SKINS[id]) {
    const m = buildCharacterModel(id, s.id);
    assert.ok(m.group && m.muzzle && m.bones.handR, `${id}/${s.id} built`);
    let tris = 0;
    m.group.traverse((o) => { if (o.isMesh && o.geometry) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    maxTris = Math.max(maxTris, tris);
    if (s.costume) assert.ok(skinFxTheme(id, s.id), `${id}/${s.id} has an effects theme`);
    n++;
  }
  console.log(`  ${n} hero/skin models, max ${Math.round(maxTris)} triangles (incl. outline)`);
  assert.equal(n, PLAYABLE.reduce((a, id) => a + SKINS[id].length, 0));
  assert.ok(maxTris < 40000, 'phone-friendly models');
});
