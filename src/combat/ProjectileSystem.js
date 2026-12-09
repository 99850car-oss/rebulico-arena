// Combat/ProjectileSystem — pooled projectiles with swept collision (no tunneling through thin walls).
// Each projectile keeps a set of fighters it already damaged, so it never hits the same target twice.
// Options: splash, pierce, chain lightning, slow, burn, root, knockback, obstacle destruction, lobbed (arcs over walls).
import { segmentCircle } from '../physics/Collision.js';
import { applyDamage, applySlow, applyBurn, applyRoot } from './Damage.js';

export class ProjectileSystem {
  constructor(capacity = 160) {
    this.pool = [];
    for (let i = 0; i < capacity; i++) this.pool.push({ active: false, uid: 0, hit: new Set() });
    this.seq = 0;
    this.dropped = 0;
  }

  spawn(params) {
    const p = this.pool.find((q) => !q.active);
    if (!p) {
      this.dropped++;
      console.warn('[ProjectileSystem] pool exhausted — projectile not spawned');
      return null;
    }
    Object.assign(p, {
      active: true, uid: ++this.seq, owner: params.owner, team: params.owner.team,
      x: params.x, z: params.z, px: params.x, pz: params.z, dx: params.dx, dz: params.dz,
      speed: params.speed, range: params.range, traveled: 0, damage: params.damage, radius: params.radius,
      splashRadius: params.splashRadius ?? 0, splashFactor: params.splashFactor ?? 0, pierce: !!params.pierce,
      style: params.style ?? 'shell', kind: params.kind ?? 'direct', knockback: params.knockback ?? 0,
      destroyRadius: params.destroyRadius ?? 0, chain: params.chain ?? null, slow: params.slow ?? null,
      burn: params.burn ?? null, root: params.root ?? 0, lob: !!params.lob,
    });
    p.hit.clear();
    return p;
  }

  activeCount() { return this.pool.reduce((n, p) => n + (p.active ? 1 : 0), 0); }

  clear() { for (const p of this.pool) { p.active = false; p.hit.clear(); } }

  update(dt, sim) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.px = p.x; p.pz = p.z;
      const step = Math.min(p.speed * dt, p.range - p.traveled);
      const mx = p.dx * step, mz = p.dz * step;

      if (p.lob) { // flies over everything, explodes where it lands
        p.x += mx; p.z += mz; p.traveled += step;
        if (p.traveled >= p.range - 1e-6) this.finish(p, sim, p.x, p.z, 'landed');
        continue;
      }

      let tWall = sim.world.sweep(p.x, p.z, p.x + mx, p.z + mz, p.radius * 0.5);
      let tHit = null, hitF = null;
      for (const f of sim.fighters) {
        if (!f.alive || f.airborne || f.team === p.team || p.hit.has(f.id)) continue;
        const t = segmentCircle(p.x, p.z, mx, mz, f.pos.x, f.pos.z, f.radius + p.radius);
        if (t !== null && (tHit === null || t < tHit)) { tHit = t; hitF = f; }
      }

      if (hitF && (tWall === null || tHit <= tWall)) {
        const hx = p.x + mx * tHit, hz = p.z + mz * tHit;
        p.hit.add(hitF.id);
        this.hitTarget(p, sim, hitF);
        if (p.pierce) {
          sim.events.emit('projectileHit', { p, x: hx, z: hz, target: hitF });
          // continue from the hit point this same step (other targets further along are checked next step)
          p.x = hx; p.z = hz; p.traveled += step * tHit;
          continue;
        }
        this.finish(p, sim, hx, hz, 'fighter');
        continue;
      }
      if (tWall !== null) { this.finish(p, sim, p.x + mx * tWall, p.z + mz * tWall, 'wall'); continue; }
      p.x += mx; p.z += mz; p.traveled += step;
      if (p.traveled >= p.range - 1e-6) this.finish(p, sim, p.x, p.z, 'range');
    }
  }

  hitTarget(p, sim, f) {
    applyDamage(sim, f, p.damage, p.owner, p.kind);
    if (p.slow) applySlow(sim, f, p.slow.factor, p.slow.duration);
    if (p.burn) applyBurn(sim, f, p.burn.dps, p.burn.duration, p.owner);
    if (p.root) applyRoot(sim, f, p.root);
    if (p.chain) this.chainFrom(p, sim, f);
  }

  /** Lightning jumps to the nearest visible enemies that were not hit yet. */
  chainFrom(p, sim, first) {
    let from = first;
    for (let i = 0; i < p.chain.count; i++) {
      let best = null, bd = p.chain.range;
      for (const f of sim.fighters) {
        if (!f.alive || f.airborne || f.team === p.team || p.hit.has(f.id)) continue;
        const d = Math.hypot(f.pos.x - from.pos.x, f.pos.z - from.pos.z);
        if (d < bd && sim.world.lineClear(from.pos.x, from.pos.z, f.pos.x, f.pos.z)) { bd = d; best = f; }
      }
      if (!best) break;
      p.hit.add(best.id);
      applyDamage(sim, best, p.damage * p.chain.factor, p.owner, p.kind);
      sim.events.emit('chain', { from: { x: from.pos.x, z: from.pos.z }, to: { x: best.pos.x, z: best.pos.z }, owner: p.owner });
      from = best;
    }
  }

  finish(p, sim, x, z, reason) {
    if (p.splashRadius > 0) {
      for (const f of sim.fighters) {
        if (!f.alive || f.airborne || f.team === p.team || p.hit.has(f.id)) continue;
        const d = Math.hypot(f.pos.x - x, f.pos.z - z);
        if (d <= p.splashRadius + f.radius) {
          if (!p.lob && !sim.world.lineClear(x - p.dx * 0.05, z - p.dz * 0.05, f.pos.x, f.pos.z)) continue; // walls shelter
          p.hit.add(f.id);
          const k = p.lob ? 1 : p.splashFactor;
          applyDamage(sim, f, p.damage * k, p.owner, p.kind === 'direct' ? 'splash' : p.kind);
          if (p.burn) applyBurn(sim, f, p.burn.dps, p.burn.duration, p.owner);
        }
      }
    }
    if (p.knockback > 0) {
      for (const f of sim.fighters) {
        if (!f.alive || f.team === p.team || f.def.structure || f.def.id === 'boss') continue;
        const dx = f.pos.x - x, dz = f.pos.z - z, d = Math.hypot(dx, dz);
        if (d > p.splashRadius + f.radius) continue;
        const nx = d > 1e-4 ? dx / d : p.dx, nz = d > 1e-4 ? dz / d : p.dz;
        const k = p.knockback * (1 - 0.5 * Math.min(1, d / (p.splashRadius + f.radius)));
        f.vel.x += nx * k; f.vel.z += nz * k;
        sim.events.emit('knockback', { target: f, x: nx, z: nz });
      }
    }
    if (p.destroyRadius > 0) {
      const removed = sim.world.destroyInRadius(x, z, p.destroyRadius);
      if (removed.length) sim.events.emit('obstaclesDestroyed', { colliders: removed, x, z, by: p.owner });
    }
    sim.events.emit('projectileEnd', { p, x, z, reason, style: p.style, splashRadius: p.splashRadius });
    p.active = false;
  }
}
