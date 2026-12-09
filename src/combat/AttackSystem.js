// Combat/AttackSystem — ammo, reload and the three attack stages:
// windup (preparation) → burst (execution: projectiles or melee slashes) → recovery.
// The view syncs the attack animation to 'attackStart' / 'shot', so damage timing and animation agree.
import { applyDamage } from './Damage.js';

export const FIRE_BUFFER = 0.16; // s — a click slightly before the attack is ready is not lost

export function canAct(f) {
  return f.alive && f.status.stun <= 0 && !f.motion;
}

export function tryStartAttack(sim, f, dirX, dirZ) {
  const atk = f.def.attack;
  if (!atk || !canAct(f)) return false;
  if (f.attack.phase !== 'idle' || f.special.phase !== 'idle') return false;
  if (f.ammo < 1) { sim.events.emit('noAmmo', { fighter: f }); return false; }
  const len = Math.hypot(dirX, dirZ);
  if (len < 1e-6) return false;
  f.ammo -= 1;
  f.attack.phase = 'windup';
  f.attack.timer = atk.windup;
  f.attack.shots = 0;
  f.attack.dirX = dirX / len;
  f.attack.dirZ = dirZ / len;
  f.attack.dist = f.aimDist ?? atk.range;
  f.lastAimTime = sim.time;
  f.lastCombatTime = sim.time;
  f.status.invis = 0;                               // attacking breaks invisibility
  f.status.reveal = Math.max(f.status.reveal, 1.1); // and reveals in bushes
  sim.events.emit('attackStart', { fighter: f, dirX: f.attack.dirX, dirZ: f.attack.dirZ });
  return true;
}

export function updateAttack(sim, f, dt) {
  const atk = f.def.attack;
  if (!atk) return;
  const maxAmmo = f.def.ammo.max;
  if (f.alive && f.ammo < maxAmmo) {
    f.reloadTimer += dt;
    if (f.reloadTimer >= f.def.ammo.reloadTime) {
      f.ammo += 1;
      f.reloadTimer = f.ammo < maxAmmo ? f.reloadTimer - f.def.ammo.reloadTime : 0;
      sim.events.emit('reloaded', { fighter: f, ammo: f.ammo });
    }
  }
  if (!f.alive) return;
  const a = f.attack;
  if (a.phase === 'idle') return;
  f.lastAimTime = sim.time;
  if (f.status.stun > 0) { a.phase = 'idle'; return; }

  if (a.phase === 'windup') {
    a.timer -= dt;
    if (a.timer > 0) return;
    a.phase = 'burst';
  } else if (a.phase === 'burst') {
    a.timer -= dt;
  }
  if (a.phase === 'burst') {
    const n = atk.kind === 'melee' ? atk.slashes : atk.projectiles;
    while (a.timer <= 0 && a.shots < n) {
      if (atk.kind === 'melee') meleeSlash(sim, f, a.shots);
      else fireShell(sim, f, a.shots);
      a.shots++;
      a.timer += atk.burstInterval;
    }
    if (a.shots >= n) { a.phase = 'recovery'; a.timer = atk.recovery; }
    return;
  }
  if (a.phase === 'recovery') {
    a.timer -= dt;
    if (a.timer <= 0) { a.phase = 'idle'; a.timer = 0; }
  }
}

/** Projectile parameters shared by attacks, specials and summoned turrets. */
export function projectileParams(f, d, dx, dz, kind, extra = {}) {
  return {
    owner: f, x: f.pos.x, z: f.pos.z, dx, dz,
    speed: d.speed, range: d.range, damage: d.damage, radius: d.radius ?? 0.2,
    splashRadius: d.splashRadius ?? 0, splashFactor: d.splashFactor ?? 0,
    pierce: !!d.pierce, style: d.style ?? 'shell', kind,
    knockback: d.knockback ?? 0, destroyRadius: d.destroyRadius ?? 0,
    chain: d.chain ?? null, slow: d.slow ?? null, burn: d.burn ?? null, root: d.root ?? 0,
    lob: !!d.lob, ...extra,
  };
}

function fireShell(sim, f, index) {
  const atk = f.def.attack;
  const n = atk.projectiles;
  const off = (index - (n - 1) / 2) * (atk.spread ?? 0);
  const c = Math.cos(off), s = Math.sin(off);
  const dx = f.attack.dirX * c + f.attack.dirZ * s;
  const dz = -f.attack.dirX * s + f.attack.dirZ * c;
  const extra = atk.lob ? { range: Math.max(1.5, Math.min(atk.range, f.attack.dist ?? atk.range)) } : {};
  const p = sim.projectiles.spawn(projectileParams(f, atk, dx, dz, 'direct', extra));
  f.stats.shots++;
  sim.events.emit('shot', { fighter: f, index, projectile: p, dirX: dx, dirZ: dz });
}

function meleeSlash(sim, f, index) {
  const atk = f.def.attack;
  const dx = f.attack.dirX, dz = f.attack.dirZ;
  // short lunge on the first slash
  if (index === 0 && atk.lunge) { f.vel.x += dx * atk.lunge * 4; f.vel.z += dz * atk.lunge * 4; }
  const hits = [];
  for (const t of sim.fighters) {
    if (!t.alive || t.team === f.team || t.airborne) continue;
    const ox = t.pos.x - f.pos.x, oz = t.pos.z - f.pos.z;
    const d = Math.hypot(ox, oz);
    if (d > atk.range + t.radius) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, (ox * dx + oz * dz) / (d || 1))));
    if (d > t.radius && ang > atk.arc / 2) continue;
    if (!sim.world.lineClear(f.pos.x, f.pos.z, t.pos.x, t.pos.z)) continue;
    hits.push(t);
  }
  for (const t of hits) applyDamage(sim, t, atk.damage, f, 'direct');
  f.stats.shots++;
  sim.events.emit('slash', { fighter: f, index, dirX: dx, dirZ: dz, hits: hits.length });
  sim.events.emit('shot', { fighter: f, index, projectile: null, dirX: dx, dirZ: dz, melee: true });
}
