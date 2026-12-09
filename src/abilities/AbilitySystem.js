// Abilities/AbilitySystem — special (Space, charged by damage), ultimate (Q, cooldown, unlockable)
// and secondary (E, cooldown). Specials/ultimates follow preparation → execution → recovery.
import { Fighter } from '../characters/Fighter.js';
import { getDef } from '../characters/CharacterDefs.js';
import { applyDamage, applyStun } from '../combat/Damage.js';
import { projectileParams, canAct } from '../combat/AttackSystem.js';
import { createZone } from './Zones.js';

// ------------------------------------------------------------------ start
export function tryStartSpecial(sim, f, dirX, dirZ, dist) {
  if (!f.def.special || f.superCharge < 1) return false;
  if (!startAbility(sim, f, f.def.special, 'special', dirX, dirZ, dist)) return false;
  f.superCharge = 0;
  return true;
}

export function tryStartUltimate(sim, f, dirX, dirZ, dist) {
  const u = f.def.ultimate;
  if (!u) return false;
  if (!f.ultUnlocked) { sim.events.emit('ultLocked', { fighter: f }); return false; }
  if (f.ultCooldown > 0) { sim.events.emit('ultNotReady', { fighter: f, remaining: f.ultCooldown }); return false; }
  if (!startAbility(sim, f, u, 'ultimate', dirX, dirZ, dist)) return false;
  f.ultCooldown = u.cooldown;
  return true;
}

function startAbility(sim, f, cfg, tag, dirX, dirZ, dist) {
  if (!canAct(f)) return false;
  if (f.special.phase !== 'idle') return false;
  if (f.attack.phase === 'windup' || f.attack.phase === 'burst') return false;
  const len = Math.hypot(dirX, dirZ);
  if (len < 1e-6) return false;
  const s = f.special;
  f.attack.phase = 'idle';
  s.phase = 'windup';
  s.timer = cfg.windup;
  s.dirX = dirX / len; s.dirZ = dirZ / len;
  const d = Math.min(cfg.aimRange ?? 6, Math.max(1, dist ?? cfg.aimRange ?? 6));
  s.tx = f.pos.x + s.dirX * d; s.tz = f.pos.z + s.dirZ * d;
  s.ability = cfg; s.tag = tag; s.step = 0;
  f.lastAimTime = sim.time;
  f.lastCombatTime = sim.time;
  f.status.invis = 0;
  f.status.reveal = Math.max(f.status.reveal, 1.1);
  sim.events.emit('specialStart', { fighter: f, ability: cfg, tag, dirX: s.dirX, dirZ: s.dirZ, tx: s.tx, tz: s.tz });
  return true;
}

// ------------------------------------------------------------------ update
export function updateSpecial(sim, f, dt) {
  const s = f.special;
  if (s.phase === 'idle' || !f.alive) return;
  const cfg = s.ability;
  f.lastAimTime = sim.time;
  if (f.status.stun > 0 && s.phase === 'windup') { s.phase = 'idle'; return; }
  s.timer -= dt;
  if (s.phase === 'windup' && s.timer <= 0) {
    s.phase = 'execute';
    s.timer = 0;
    sim.events.emit('specialFire', { fighter: f, ability: cfg, tag: s.tag, dirX: s.dirX, dirZ: s.dirZ, tx: s.tx, tz: s.tz });
    EXECUTE[cfg.kind](sim, f, cfg, s);
    return;
  }
  if (s.phase === 'execute') {
    if (cfg.kind === 'projectile' && s.step < (cfg.count ?? 1)) {
      while (s.timer <= 0 && s.step < (cfg.count ?? 1)) { fireAbilityProjectile(sim, f, cfg, s, s.step); s.step++; s.timer += cfg.interval ?? 0.08; }
      if (s.step < (cfg.count ?? 1)) return;
    }
    if (cfg.kind === 'dashChain' && !s.done) return; // waits for the dash sequence
    s.phase = 'recovery';
    s.timer = cfg.recovery;
    return;
  }
  if (s.phase === 'recovery' && s.timer <= 0) { s.phase = 'idle'; s.timer = 0; s.ability = null; }
}

/** Movement multiplier while a special is being prepared or recovered from. */
export function specialMoveFactor(f) {
  return f.special.phase !== 'idle' && f.special.ability ? (f.special.ability.moveFactor ?? 0.5) : 1;
}

const EXECUTE = {
  projectile(sim, f, cfg, s) {
    s.timer = 0;
    s.step = 0;
    fireAbilityProjectile(sim, f, cfg, s, 0);
    s.step = 1;
    s.timer = cfg.interval ?? 0.08;
  },
  zone(sim, f, cfg, s) {
    createZone(sim, f, s.tx, s.tz, cfg.zone, s.tag);
  },
  meteor(sim, f, cfg, s) {
    const n = cfg.count ?? 1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.4;
      const r = n > 1 ? cfg.scatter ?? 2 : 0;
      const x = s.tx + Math.cos(a) * r * (i === 0 && n > 1 ? 0 : 1), z = s.tz + Math.sin(a) * r * (i === 0 && n > 1 ? 0 : 1);
      const delay = cfg.delay + i * 0.25;
      sim.events.emit('meteorWarn', { x, z, radius: cfg.radius, delay, owner: f });
      sim.schedule(delay, () => meteorImpact(sim, f, cfg, x, z, s.tag));
    }
  },
  leap(sim, f, cfg, s) {
    const tx = s.tx, tz = s.tz;
    f.airborne = true;
    f.motion = {
      fx: f.pos.x, fz: f.pos.z, tx, tz, t: 0, dur: cfg.airTime, ignoreWalls: true, arc: 2.2,
      onEnd: () => {
        f.airborne = false;
        for (const t of sim.fighters) {
          if (!t.alive || t.team === f.team) continue;
          const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.hypot(dx, dz);
          if (d > cfg.radius + t.radius) continue;
          applyDamage(sim, t, cfg.damage, f, s.tag);
          if (cfg.stun) applyStun(sim, t, cfg.stun);
          if (!t.def.structure && t.def.id !== 'boss' && cfg.knockback) { const k = cfg.knockback; t.vel.x += (dx / (d || 1)) * k; t.vel.z += (dz / (d || 1)) * k; }
        }
        if (cfg.destroyRadius) {
          const removed = sim.world.destroyInRadius(f.pos.x, f.pos.z, cfg.destroyRadius);
          if (removed.length) sim.events.emit('obstaclesDestroyed', { colliders: removed, x: f.pos.x, z: f.pos.z, by: f });
        }
        sim.events.emit('quake', { fighter: f, x: f.pos.x, z: f.pos.z, radius: cfg.radius });
      },
    };
  },
  dashChain(sim, f, cfg, s) {
    s.done = false;
    const hitIds = new Set();
    const next = (left) => {
      if (!f.alive) { s.done = true; return; }
      let best = null, bestScore = Infinity;
      for (const t of sim.fighters) {
        if (!t.alive || t.team === f.team || hitIds.has(t.id) || t.airborne) continue;
        const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.hypot(dx, dz);
        if (d > cfg.searchRange || !sim.canSee(f.team, t) || !sim.world.lineClear(f.pos.x, f.pos.z, t.pos.x, t.pos.z)) continue;
        const facing = hitIds.size === 0 ? (dx * s.dirX + dz * s.dirZ) / (d || 1) : 0;
        const score = d - facing * 2.5;
        if (score < bestScore) { bestScore = score; best = t; }
      }
      if (!best || left <= 0) {
        if (hitIds.size === 0) { // nothing to hit: a plain forward dash
          f.motion = { fx: f.pos.x, fz: f.pos.z, tx: f.pos.x + s.dirX * 3, tz: f.pos.z + s.dirZ * 3, t: 0, dur: cfg.dashTime * 1.5, ignoreWalls: false, onEnd: () => { f.airborne = false; s.done = true; } };
          f.airborne = true;
          hitIds.add('none');
          return;
        }
        f.airborne = false; s.done = true; return;
      }
      hitIds.add(best.id);
      const dx = best.pos.x - f.pos.x, dz = best.pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1;
      const stop = Math.max(0, d - (best.radius + f.radius) * 0.9);
      f.airborne = true;
      f.motion = {
        fx: f.pos.x, fz: f.pos.z, tx: f.pos.x + (dx / d) * stop, tz: f.pos.z + (dz / d) * stop, t: 0, dur: cfg.dashTime, ignoreWalls: false,
        onEnd: () => {
          if (best.alive) applyDamage(sim, best, cfg.damage, f, s.tag);
          sim.events.emit('dashHit', { fighter: f, target: best, x: best.pos.x, z: best.pos.z });
          f.yaw = Math.atan2(dx, dz);
          next(left - 1);
        },
      };
    };
    next(cfg.targets);
  },
};

function fireAbilityProjectile(sim, f, cfg, s, index) {
  const n = cfg.count ?? 1;
  const off = (index - (n - 1) / 2) * (cfg.spread ?? 0);
  const c = Math.cos(off), sn = Math.sin(off);
  const dx = s.dirX * c + s.dirZ * sn, dz = -s.dirX * sn + s.dirZ * c;
  const p = sim.projectiles.spawn(projectileParams(f, cfg, dx, dz, s.tag));
  sim.events.emit('abilityShot', { fighter: f, projectile: p, dirX: dx, dirZ: dz, ability: cfg, index });
}

function meteorImpact(sim, f, cfg, x, z, tag) {
  for (const t of sim.fighters) {
    if (!t.alive || t.team === f.team || t.airborne) continue;
    if (Math.hypot(t.pos.x - x, t.pos.z - z) <= cfg.radius + t.radius) applyDamage(sim, t, cfg.damage, f, tag);
  }
  const removed = sim.world.destroyInRadius(x, z, 1.2);
  if (removed.length) sim.events.emit('obstaclesDestroyed', { colliders: removed, x, z, by: f });
  if (cfg.burnZone) createZone(sim, f, x, z, cfg.burnZone, tag);
  sim.events.emit('meteorImpact', { x, z, radius: cfg.radius, owner: f });
}

// ------------------------------------------------------------------ secondary (E)
export function tryStartSecondary(sim, f) {
  const sc = f.def.secondary;
  if (!sc || !canAct(f)) return false;
  if (f.secondaryCooldown > 0) { sim.events.emit('secondaryNotReady', { fighter: f, remaining: f.secondaryCooldown }); return false; }
  const SEC = {
    shield: () => { f.shield.hp = sc.absorb; f.shield.timer = sc.duration; },
    invisibility: () => { f.status.invis = sc.duration; f.status.reveal = 0; },
    harden: () => { f.status.harden = sc.duration; f.status.hardenReduction = sc.reduction; },
    turret: () => spawnTurret(sim, f, sc),
    dash: () => {
      const sign = sc.direction === 'back' ? -1 : 1;
      const dx = f.aim.x * sign, dz = f.aim.z * sign;
      const fx = f.pos.x, fz = f.pos.z;
      f.motion = { fx, fz, tx: fx + dx * sc.distance, tz: fz + dz * sc.distance, t: 0, dur: sc.time, ignoreWalls: false, arc: sign < 0 ? 0.6 : 0,
        onEnd: () => {
          if (sc.trail) {
            const len = Math.hypot(f.pos.x - fx, f.pos.z - fz), n = Math.max(1, Math.round(len / 1.1));
            for (let i = 0; i <= n; i++) createZone(sim, f, fx + (f.pos.x - fx) * (i / n), fz + (f.pos.z - fz) * (i / n), sc.trail, 'trail');
          }
        } };
    },
    projectile: () => {
      const p = sim.projectiles.spawn(projectileParams(f, sc, f.aim.x, f.aim.z, 'direct'));
      sim.events.emit('abilityShot', { fighter: f, projectile: p, dirX: f.aim.x, dirZ: f.aim.z, ability: sc, index: 0 });
    },
    iceWall: () => {
      // a chain of circles perpendicular to the aim, so walls can stand at any angle
      const cx = f.pos.x + f.aim.x * sc.distance, cz = f.pos.z + f.aim.z * sc.distance;
      const px = -f.aim.z, pz = f.aim.x;
      const ids = [];
      const n = Math.round(sc.length / 0.5);
      for (let i = 0; i <= n; i++) {
        const u = -sc.length / 2 + (i / n) * sc.length;
        const id = `icewall-${f.id}-${sim.time.toFixed(2)}-${i}`;
        sim.world.addCircle(cx + px * u, cz + pz * u, 0.34, { id });
        ids.push(id);
      }
      // anyone standing inside is pushed out next step by normal collision
      sim.events.emit('iceWall', { fighter: f, x: cx, z: cz, px, pz, length: sc.length, duration: sc.duration });
      sim.schedule(sc.duration, () => { sim.world.removeIds(ids); sim.events.emit('iceWallEnd', { fighter: f, x: cx, z: cz }); });
    },
  };
  if (!SEC[sc.kind]) throw new Error(`Secondary "${sc.kind}" not implemented`);
  SEC[sc.kind]();
  f.secondaryCooldown = sc.cooldown;
  f.lastAimTime = sim.time;
  if (sc.kind !== 'invisibility') f.status.invis = 0;
  sim.events.emit('secondaryUsed', { fighter: f, ability: sc });
  if (sc.kind === 'shield') sim.events.emit('shieldUp', { fighter: f });
  return true;
}

function spawnTurret(sim, f, sc) {
  const x = f.pos.x + f.aim.x * 1.3, z = f.pos.z + f.aim.z * 1.3;
  const t = new Fighter({ ...getDef('turret'), maxHp: sc.hp, attack: { ...getDef('turret').attack, damage: sc.damage, range: sc.range } }, { team: f.team, x, z, name: 'Torre Tesla' });
  t.owner = f;
  t.expires = sc.duration;
  t.canRespawn = false;
  t.fireRate = sc.rate;
  t.fireCd = 0.3;
  t.damageMul = f.damageMul;
  sim.world.resolveCircle(t.pos, t.radius);
  t.prev.x = t.pos.x; t.prev.z = t.pos.z;
  sim.addFighter(t);
}

export function updateSecondary(sim, f, dt) {
  if (f.secondaryCooldown > 0) f.secondaryCooldown = Math.max(0, f.secondaryCooldown - dt);
  if (f.ultCooldown > 0) f.ultCooldown = Math.max(0, f.ultCooldown - dt);
  if (f.shield.timer > 0) {
    f.shield.timer -= dt;
    if (f.shield.timer <= 0 || f.shield.hp <= 0) {
      const wasUp = f.shield.hp > 0;
      f.shield.timer = 0; f.shield.hp = 0;
      if (wasUp) sim.events.emit('shieldDown', { fighter: f, broken: false });
    }
  }
}

/** Summoned turrets: shoot the nearest visible enemy in range. */
export function updateTurret(sim, t, dt) {
  t.fireCd -= dt;
  if (t.fireCd > 0) return;
  const atk = t.def.attack;
  let best = null, bd = atk.range;
  for (const e of sim.fighters) {
    if (!e.alive || e.team === t.team || e.airborne) continue;
    const d = Math.hypot(e.pos.x - t.pos.x, e.pos.z - t.pos.z);
    if (d < bd && sim.canSee(t.team, e) && sim.world.lineClear(t.pos.x, t.pos.z, e.pos.x, e.pos.z)) { bd = d; best = e; }
  }
  if (!best) { t.fireCd = 0.15; return; }
  const dx = best.pos.x - t.pos.x, dz = best.pos.z - t.pos.z, l = Math.hypot(dx, dz) || 1;
  t.yaw = Math.atan2(dx, dz);
  const p = sim.projectiles.spawn(projectileParams(t, atk, dx / l, dz / l, 'direct'));
  sim.events.emit('shot', { fighter: t, index: 0, projectile: p, dirX: dx / l, dirZ: dz / l });
  t.fireCd = t.fireRate;
}
