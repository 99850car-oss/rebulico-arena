// Stage 5 logic tests: super charge, special missile, destructible obstacles, knockback, shield.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/physics/Collision.js';
import { CombatSimulation, SIM_DT } from '../src/combat/CombatSimulation.js';
import { Fighter } from '../src/characters/Fighter.js';
import { getDef } from '../src/characters/CharacterDefs.js';
import { applyDamage } from '../src/combat/Damage.js';
import { TRAINING_GROUND, buildCollisionWorld } from '../src/maps/TrainingGroundData.js';

const run = (sim, s) => { for (let i = 0; i < Math.round(s / SIM_DT); i++) sim.step(); };
function setup(world = new CollisionWorld({ minX: -30, maxX: 30, minZ: -30, maxZ: 30 })) {
  const sim = new CombatSimulation(world);
  const rex = sim.addFighter(new Fighter(getDef('rex'), { team: 'p', x: 0, z: 0 }));
  return { sim, rex, world };
}

test('special charges only from valid damage and is refused until full', () => {
  const { sim, rex } = setup();
  const d = sim.addFighter(new Fighter(getDef('dummy'), { team: 'd', x: 0, z: 4 }));
  d.maxHp = d.hp = 1e6;
  let notReady = 0; sim.events.on('specialNotReady', () => notReady++);
  sim.setCommand(rex.id, { special: true, aimX: 0, aimZ: 1 });
  run(sim, 0.3);
  assert.equal(notReady, 1);
  assert.equal(rex.special.phase, 'idle');
  sim.setCommand(rex.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, 1);
  const expected = (3 * rex.def.attack.damage) / rex.def.superCharge.damageToFill;
  assert.ok(Math.abs(rex.superCharge - expected) < 1e-9, `charge ${rex.superCharge}`);
  let ready = 0; sim.events.on('superReady', () => ready++);
  for (let i = 0; i < 3; i++) { rex.ammo = 3; sim.setCommand(rex.id, { fire: true }); run(sim, 0.8); }
  assert.equal(rex.superCharge, 1);
  assert.equal(ready, 1, 'superReady fires once');
});

test('missile: preparation, launch, damage, knockback, no self-charge', () => {
  const { sim, rex } = setup();
  const d = sim.addFighter(new Fighter(getDef('dummy'), { team: 'd', x: 0, z: 6 }));
  d.maxHp = d.hp = 1e6;
  rex.superCharge = 1;
  const order = [];
  for (const e of ['specialStart', 'specialFire', 'knockback', 'projectileEnd']) sim.events.on(e, () => order.push(e));
  sim.setCommand(rex.id, { special: true, aimX: 0, aimZ: 1 });
  sim.step();
  assert.equal(rex.special.phase, 'windup');
  assert.equal(rex.superCharge, 0);
  // basic attack blocked during the special
  sim.setCommand(rex.id, { fire: true });
  run(sim, 1.2);
  assert.equal(rex.stats.shots, 0, 'no basic shells during special');
  assert.deepEqual(order, ['specialStart', 'specialFire', 'knockback', 'projectileEnd']);
  assert.equal(d.maxHp - d.hp, rex.def.special.damage);
  assert.equal(rex.superCharge, 0, 'special damage does not recharge the special');
  assert.ok(d.pos.z > 6, `dummy pushed back (z=${d.pos.z.toFixed(2)})`);
});

test('missile destroys crates/barrels in radius but never stone walls', () => {
  const world = buildCollisionWorld(TRAINING_GROUND);
  const { sim, rex } = setup(world);
  // stand south of the crate cluster at (-8.5..-7.5, 3..4) and fire north
  rex.pos.x = rex.prev.x = -8; rex.pos.z = rex.prev.z = 8;
  const before = world.boxes.length;
  const stones = world.boxes.filter((b) => !b.destructible).length;
  const destroyed = [];
  sim.events.on('obstaclesDestroyed', (e) => destroyed.push(...e.colliders.map((c) => c.id)));
  rex.superCharge = 1;
  sim.setCommand(rex.id, { special: true, aimX: 0, aimZ: -1 });
  run(sim, 2);
  assert.ok(destroyed.length >= 2, `destroyed: ${destroyed}`);
  assert.ok(destroyed.every((id) => id.startsWith('crate') || id.startsWith('barrel')));
  assert.equal(world.boxes.length, before - destroyed.filter((id) => id.startsWith('crate')).length);
  assert.equal(world.boxes.filter((b) => !b.destructible).length, stones, 'stone walls intact');
  // the path is now open: a basic shell passes where the crate was
  assert.equal(world.lineClear(-8, 6, -8, 2.6), true);
});

test('shield absorbs damage, expires, and respects its cooldown', () => {
  const { sim, rex } = setup();
  const other = sim.addFighter(new Fighter(getDef('dummy'), { team: 'd', x: 10, z: 10 }));
  let refused = 0; sim.events.on('secondaryNotReady', () => refused++);
  sim.setCommand(rex.id, { secondary: true });
  sim.step();
  assert.equal(rex.shield.hp, rex.def.secondary.absorb);
  applyDamage(sim, rex, 1000, other);
  assert.equal(rex.hp, rex.maxHp, 'fully absorbed');
  applyDamage(sim, rex, 1000, other);
  assert.equal(rex.hp, rex.maxHp - (2000 - rex.def.secondary.absorb), 'overflow reaches health');
  assert.equal(rex.shield.hp, 0);
  sim.setCommand(rex.id, { secondary: true });
  sim.step();
  assert.equal(refused, 1, 'cooldown blocks reuse');
  run(sim, rex.def.secondary.cooldown);
  sim.setCommand(rex.id, { secondary: true });
  sim.step();
  assert.equal(rex.shield.hp, rex.def.secondary.absorb);
  let down = 0; sim.events.on('shieldDown', () => down++);
  run(sim, rex.def.secondary.duration + 0.1);
  assert.equal(rex.shield.hp, 0);
  assert.equal(down, 1, 'expires once');
});

test('death cancels a special in preparation and clears the shield', () => {
  const { sim, rex } = setup();
  const other = sim.addFighter(new Fighter(getDef('dummy'), { team: 'd', x: 10, z: 10 }));
  rex.superCharge = 1;
  sim.setCommand(rex.id, { special: true, secondary: true, aimX: 1, aimZ: 0 });
  sim.step();
  let fired = 0; sim.events.on('specialFire', () => fired++);
  applyDamage(sim, rex, 1e6, other);
  run(sim, 1);
  assert.equal(fired, 0);
  assert.equal(rex.shield.hp, 0);
});
