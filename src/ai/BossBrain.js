// ArtificialIntelligence/BossBrain — TROMBAZORD. Three phases (by health), every heavy attack is
// telegraphed on the ground before it lands, and the boss gets faster and meaner each phase.
import { applyDamage, applyStun } from '../combat/Damage.js';
import { tryStartAttack } from '../combat/AttackSystem.js';

const ATTACKS = {
  1: ['fan', 'fan', 'slam'],
  2: ['fan', 'slam', 'charge', 'shockwave'],
  3: ['fan', 'slam', 'charge', 'shockwave', 'meteors', 'meteors'],
};

export class BossBrain {
  constructor(sim, boss, difficulty = 'normal') {
    this.sim = sim; this.boss = boss;
    this.diff = { easy: 1.35, normal: 1, hard: 0.75 }[difficulty] ?? 1;
    this.cooldown = 2.5;
    this.phase = 1;
    this.busy = 0;
    this.rand = (() => { let s = 1234567; return () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); })();
  }

  heroes() { return this.sim.fighters.filter((f) => f.alive && f.team !== this.boss.team && !f.def.structure); }

  nearestHero() {
    let best = null, bd = Infinity;
    for (const h of this.heroes()) { const d = dist(h.pos, this.boss.pos); if (d < bd) { bd = d; best = h; } }
    return best;
  }

  update(dt) {
    const b = this.boss, sim = this.sim;
    if (!b.alive) return;
    const frac = b.hp / b.maxHp;
    const phase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (phase !== this.phase) {
      this.phase = phase;
      b.invulnTimer = 1.6;
      this.busy = 1.6;
      if (phase === 3) b.def = { ...b.def, speed: b.def.speed * 1.25 };
      sim.events.emit('bossPhase', { boss: b, phase });
    }
    const target = this.nearestHero();
    const cmd = { moveX: 0, moveZ: 0 };
    if (target) {
      const dx = target.pos.x - b.pos.x, dz = target.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 1;
      cmd.aimX = dx; cmd.aimZ = dz;
      if (this.busy <= 0 && !b.motion) {
        if (d > 6) { cmd.moveX = dx / d; cmd.moveZ = dz / d; }
        else if (d < 3.5) { cmd.moveX = -dx / d; cmd.moveZ = -dz / d; }
      }
    }
    sim.setCommand(b.id, cmd);

    this.busy -= dt;
    this.cooldown -= dt;
    if (this.cooldown > 0 || this.busy > 0 || !target || b.motion) return;
    const list = ATTACKS[this.phase];
    const kind = list[Math.floor(this.rand() * list.length)];
    this[kind](target);
    const base = { fan: 1.6, slam: 2.6, charge: 3.0, shockwave: 2.8, meteors: 3.2 }[kind];
    this.cooldown = base * this.diff * (this.phase === 3 ? 0.7 : this.phase === 2 ? 0.85 : 1);
  }

  telegraph(shape, data, delay) { this.sim.events.emit('telegraph', { shape, delay, ...data }); }

  fan(t) {
    const b = this.boss;
    b.ammo = 99;
    tryStartAttack(this.sim, b, t.pos.x - b.pos.x, t.pos.z - b.pos.z);
  }

  slam(t) {
    const x = t.pos.x, z = t.pos.z, r = 2.8, delay = 1.2 * this.diff;
    this.busy = 0.8;
    this.telegraph('circle', { x, z, r }, delay);
    this.sim.events.emit('bossAttack', { boss: this.boss, kind: 'slam' });
    this.sim.schedule(delay, () => {
      if (!this.boss.alive) return;
      for (const h of this.heroes()) if (dist(h.pos, { x, z }) <= r + h.radius) {
        applyDamage(this.sim, h, 1800, this.boss, 'direct');
        const dx = h.pos.x - x, dz = h.pos.z - z, l = Math.hypot(dx, dz) || 1;
        h.vel.x += (dx / l) * 6; h.vel.z += (dz / l) * 6;
      }
      this.sim.events.emit('bossImpact', { kind: 'slam', x, z, r });
    });
  }

  charge(t) {
    const b = this.boss;
    const dx = t.pos.x - b.pos.x, dz = t.pos.z - b.pos.z, l = Math.hypot(dx, dz) || 1;
    const len = Math.min(11, l + 3);
    const tx = b.pos.x + (dx / l) * len, tz = b.pos.z + (dz / l) * len;
    const delay = 0.95 * this.diff;
    this.busy = delay + 0.8;
    this.telegraph('line', { x1: b.pos.x, z1: b.pos.z, x2: tx, z2: tz, w: 2.4 }, delay);
    this.sim.events.emit('bossAttack', { boss: b, kind: 'charge' });
    this.sim.schedule(delay, () => {
      if (!b.alive) return;
      const fx = b.pos.x, fz = b.pos.z;
      b.motion = { fx, fz, tx, tz, t: 0, dur: 0.55, ignoreWalls: false, onEnd: () => {
        for (const h of this.heroes()) {
          if (segDist(h.pos, fx, fz, b.pos.x, b.pos.z) <= 1.2 + h.radius) applyDamage(this.sim, h, 1600, b, 'direct');
        }
        this.sim.events.emit('bossImpact', { kind: 'charge', x: b.pos.x, z: b.pos.z, r: 1.5 });
      } };
    });
  }

  shockwave() {
    const b = this.boss, r = 5.5, delay = 1.0 * this.diff;
    this.busy = delay + 0.4;
    this.telegraph('circle', { x: b.pos.x, z: b.pos.z, r, follow: b }, delay);
    this.sim.events.emit('bossAttack', { boss: b, kind: 'shockwave' });
    this.sim.schedule(delay, () => {
      if (!b.alive) return;
      for (const h of this.heroes()) if (dist(h.pos, b.pos) <= r + h.radius) { applyDamage(this.sim, h, 1200, b, 'direct'); applyStun(this.sim, h, 0.6); }
      this.sim.events.emit('bossImpact', { kind: 'shockwave', x: b.pos.x, z: b.pos.z, r });
    });
  }

  meteors() {
    const delay = 1.4 * this.diff;
    this.busy = 0.6;
    this.sim.events.emit('bossAttack', { boss: this.boss, kind: 'meteors' });
    const hs = this.heroes();
    for (let k = 0; k < 5; k++) {
      const h = hs[k % hs.length];
      const x = h.pos.x + (this.rand() - 0.5) * 4, z = h.pos.z + (this.rand() - 0.5) * 4, r = 1.8;
      this.telegraph('circle', { x, z, r }, delay + k * 0.15);
      this.sim.schedule(delay + k * 0.15, () => {
        for (const o of this.heroes()) if (dist(o.pos, { x, z }) <= r + o.radius) applyDamage(this.sim, o, 1300, this.boss, 'direct');
        this.sim.events.emit('bossImpact', { kind: 'meteor', x, z, r });
      });
    }
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function segDist(p, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / l2));
  return Math.hypot(p.x - (ax + dx * t), p.z - (az + dz * t));
}
