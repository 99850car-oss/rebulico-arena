// Logic tests for the simulation layer (no rendering). Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/physics/Collision.js';
import { CombatSimulation, SIM_DT } from '../src/combat/CombatSimulation.js';
import { Fighter } from '../src/characters/Fighter.js';
import { getDef } from '../src/characters/CharacterDefs.js';
import { TRAINING_GROUND, buildCollisionWorld } from '../src/maps/TrainingGroundData.js';
import { applyDamage } from '../src/combat/Damage.js';

const run = (sim, seconds) => { const n = Math.round(seconds / SIM_DT); for (let i = 0; i < n; i++) sim.step(); };

function arena() {
  const world = new CollisionWorld({ minX: -20, maxX: 20, minZ: -20, maxZ: 20 });
  const sim = new CombatSimulation(world);
  const rex = sim.addFighter(new Fighter(getDef('rex'), { team: 'p', x: 0, z: 0, isPlayer: true }));
  return { world, sim, rex };
}

test('resolveCircle pushes a circle out of a box, a circle and the bounds', () => {
  const w = new CollisionWorld({ minX: -5, maxX: 5, minZ: -5, maxZ: 5 });
  w.addBox(-1, 1, -1, 1);
  w.addCircle(3, 3, 0.5);
  const p = { x: 0.9, z: 0 }; w.resolveCircle(p, 0.5);
  assert.ok(p.x >= 1.5 - 1e-9, `box push x=${p.x}`);
  const q = { x: 3.1, z: 3 }; w.resolveCircle(q, 0.5);
  assert.ok(Math.hypot(q.x - 3, q.z - 3) >= 1 - 1e-9);
  const r = { x: 9, z: -9 }; w.resolveCircle(r, 0.5);
  assert.equal(r.x, 4.5); assert.equal(r.z, -4.5);
});

test('walking into a wall for 4 s never lets the body overlap it (incl. diagonal sliding)', () => {
  const world = buildCollisionWorld(TRAINING_GROUND);
  const sim = new CombatSimulation(world);
  const f = sim.addFighter(new Fighter(getDef('rex'), { team: 'p', x: 0, z: 4 }));
  const wall = world.boxes[0]; // central stone wall
  let minGap = Infinity;
  for (const dir of [[0, -1], [0.7, -0.7], [-0.7, -0.7]]) {
    f.pos.x = 0; f.pos.z = 4; f.vel.x = f.vel.z = 0;
    sim.setCommand(f.id, { moveX: dir[0], moveZ: dir[1] });
    for (let i = 0; i < 240; i++) {
      sim.step();
      const cx = Math.max(wall.minX, Math.min(f.pos.x, wall.maxX));
      const cz = Math.max(wall.minZ, Math.min(f.pos.z, wall.maxZ));
      minGap = Math.min(minGap, Math.hypot(f.pos.x - cx, f.pos.z - cz) - f.radius);
    }
  }
  assert.ok(minGap > -1e-6, `overlap detected: ${minGap}`);
});

test('movement accelerates smoothly and decelerates in a controlled way', () => {
  const { sim, rex } = arena();
  sim.setCommand(rex.id, { moveX: 1, moveZ: 0 });
  sim.step();
  assert.ok(rex.speed > 0 && rex.speed < rex.def.speed, 'first step is partial speed');
  run(sim, 0.3);
  assert.ok(Math.abs(rex.speed - rex.def.speed) < 1e-6, 'reaches max speed');
  sim.setCommand(rex.id, { moveX: 0, moveZ: 0 });
  sim.step();
  assert.ok(rex.speed > 0, 'does not stop instantly');
  run(sim, 0.2);
  assert.equal(rex.speed, 0);
});

test('three ammo charges, refusal when empty, automatic reload', () => {
  const { sim, rex } = arena();
  let noAmmo = 0; sim.events.on('noAmmo', () => noAmmo++);
  for (let i = 0; i < 3; i++) {
    sim.setCommand(rex.id, { fire: true, aimX: 1, aimZ: 0 });
    run(sim, 0.6);
  }
  assert.equal(rex.stats.shots, 9);
  const ammoNow = rex.ammo;
  assert.ok(ammoNow <= 1, `ammo after 3 attacks: ${ammoNow}`);
  run(sim, 3 * rex.def.ammo.reloadTime + 0.1);
  assert.equal(rex.ammo, 3);
  // empty → refused
  rex.ammo = 0; rex.reloadTimer = 0;
  sim.setCommand(rex.id, { fire: true });
  run(sim, 0.3);
  assert.ok(noAmmo >= 1);
  assert.equal(rex.stats.shots, 9);
});

test('attack stages: shells fire at windup, then every burstInterval, then recovery', () => {
  const { sim, rex } = arena();
  const times = [];
  sim.events.on('shot', () => times.push(sim.time));
  sim.setCommand(rex.id, { fire: true, aimX: 0, aimZ: 1 });
  const t0 = sim.time;
  run(sim, 0.6);
  const a = rex.def.attack;
  assert.equal(times.length, 3);
  assert.ok(Math.abs(times[0] - t0 - SIM_DT - a.windup) <= SIM_DT + 1e-9, `first shell at ${times[0] - t0}`);
  assert.ok(Math.abs(times[1] - times[0] - a.burstInterval) <= SIM_DT + 1e-9);
  assert.equal(rex.attack.phase, 'idle');
});

test('a projectile never damages the same target twice; splash does not stack with direct hit', () => {
  const { sim, rex } = arena();
  const dummy = sim.addFighter(new Fighter(getDef('dummy'), { team: 'd', x: 0, z: 4 }));
  const perProjectile = new Map();
  sim.events.on('damage', (e) => {
    const k = `${e.target.id}`;
    perProjectile.set(k, (perProjectile.get(k) ?? 0) + 1);
  });
  const hitsByUid = new Map();
  sim.events.on('damage', (e) => { hitsByUid.set(sim.time, e.kind); });
  sim.setCommand(rex.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, 1.2);
  const a = rex.def.attack;
  assert.equal(perProjectile.get(dummy.id), 3, 'exactly one damage event per shell');
  assert.equal(dummy.maxHp - dummy.hp <= 3 * a.damage, true);
  assert.equal(dummy.maxHp - dummy.hp, 3 * a.damage, 'all three shells hit directly');
});

test('walls block projectiles (target behind wall takes no damage)', () => {
  const world = new CollisionWorld({ minX: -20, maxX: 20, minZ: -20, maxZ: 20 });
  world.addBox(-2, 2, 2, 2.4); // thin wall
  const sim = new CombatSimulation(world);
  const rex = sim.addFighter(new Fighter(getDef('rex'), { team: 'p', x: 0, z: 0 }));
  const dummy = sim.addFighter(new Fighter(getDef('dummy'), { team: 'd', x: 0, z: 5 }));
  const ends = [];
  sim.events.on('projectileEnd', (e) => ends.push(e.reason));
  sim.setCommand(rex.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, 1.5);
  assert.equal(dummy.hp, dummy.maxHp);
  assert.deepEqual(ends, ['wall', 'wall', 'wall']);
});

test('fast projectiles do not tunnel through a 5 cm wall', () => {
  const world = new CollisionWorld({ minX: -50, maxX: 50, minZ: -50, maxZ: 50 });
  world.addBox(-3, 3, 3, 3.05);
  const sim = new CombatSimulation(world);
  const rex = sim.addFighter(new Fighter(getDef('rex'), { team: 'p' }));
  const owner = rex;
  const p = sim.projectiles.spawn({ owner, x: 0, z: 0, dx: 0, dz: 1, speed: 400, range: 20, damage: 1, radius: 0.1 });
  let reason = null; sim.events.on('projectileEnd', (e) => { reason = e.reason; });
  run(sim, 0.2);
  assert.equal(reason, 'wall');
  assert.equal(p.active, false);
});

test('a dead fighter cannot keep attacking and respawns with immunity', () => {
  const { sim, rex } = arena();
  const dummy = sim.addFighter(new Fighter(getDef('dummy'), { team: 'd', x: 0, z: 5 }));
  let shots = 0; sim.events.on('shot', () => shots++);
  sim.setCommand(rex.id, { fire: true, aimX: 0, aimZ: 1 });
  run(sim, rex.def.attack.windup + 0.02); // first shell out, burst in progress
  assert.equal(shots, 1);
  applyDamage(sim, rex, 99999, dummy);
  assert.equal(rex.alive, false);
  sim.setCommand(rex.id, { fire: true });
  run(sim, 0.5);
  assert.equal(shots, 1, 'no shells after death');
  run(sim, rex.def.respawn.delay);
  assert.equal(rex.alive, true);
  assert.equal(rex.hp, rex.maxHp);
  assert.ok(rex.invulnTimer > 0);
  assert.equal(applyDamage(sim, rex, 500, dummy), 0, 'immune after respawn');
  run(sim, rex.def.respawn.immunity + 0.05);
  assert.equal(applyDamage(sim, rex, 500, dummy), 500);
});

test('out-of-combat regeneration starts only after the delay', () => {
  const { sim, rex } = arena();
  const other = sim.addFighter(new Fighter(getDef('dummy'), { team: 'd', x: 10, z: 10 }));
  applyDamage(sim, rex, 3000, other);
  const hp0 = rex.hp;
  run(sim, rex.def.regen.delay - 0.2);
  assert.equal(rex.hp, hp0);
  run(sim, 1.0);
  assert.ok(rex.hp > hp0);
});

test('projectile pool returns to zero active after many attacks (no leaks)', () => {
  const { sim, rex } = arena();
  for (let i = 0; i < 40; i++) {
    rex.ammo = 3;
    sim.setCommand(rex.id, { fire: true, aimX: Math.cos(i), aimZ: Math.sin(i) });
    run(sim, 0.45);
  }
  run(sim, 2);
  assert.equal(sim.projectiles.activeCount(), 0);
  assert.equal(sim.projectiles.dropped, 0);
});
