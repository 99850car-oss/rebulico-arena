// Abilities/Zones — persistent ground areas: electric storm, blizzard, fire, healing garden.
// Each zone ticks at a fixed interval and affects fighters inside its radius.
import { applyDamage, heal, applySlow, applyStun, cleanse } from '../combat/Damage.js';

let zoneSeq = 0;

export function createZone(sim, owner, x, z, cfg, kind = 'special') {
  const zone = {
    id: ++zoneSeq, owner, team: owner.team, x, z,
    type: cfg.type, radius: cfg.radius, duration: cfg.duration, tick: cfg.tick ?? 0.5,
    damage: cfg.damage ?? 0, heal: cfg.heal ?? 0, slow: cfg.slow ?? 0, cleanse: !!cfg.cleanse,
    t: 0, acc: cfg.tick ?? 0.5, kind, // first tick happens immediately
  };
  if (cfg.freezeOnCast) {
    for (const f of sim.fighters) {
      if (f.alive && f.team !== owner.team && dist(f, zone) <= zone.radius + f.radius) applyStun(sim, f, cfg.freezeOnCast);
    }
  }
  sim.zones.push(zone);
  sim.events.emit('zoneStart', { zone });
  return zone;
}

const dist = (f, z) => Math.hypot(f.pos.x - z.x, f.pos.z - z.z);

export function updateZones(sim, dt) {
  for (let i = sim.zones.length - 1; i >= 0; i--) {
    const z = sim.zones[i];
    z.t += dt;
    z.acc += dt;
    while (z.acc >= z.tick) {
      z.acc -= z.tick;
      for (const f of sim.fighters) {
        if (!f.alive || dist(f, z) > z.radius + f.radius * 0.5) continue;
        const ally = f.team === z.team;
        if (z.heal > 0 && ally) {
          heal(sim, f, z.heal, z.owner, true);
          if (z.cleanse) cleanse(f);
        }
        if (!ally && !f.airborne) {
          if (z.damage > 0) applyDamage(sim, f, z.damage, z.owner, z.kind === 'trail' ? 'direct' : z.kind);
          if (z.slow > 0) applySlow(sim, f, z.slow, z.tick + 0.15);
        }
      }
      sim.events.emit('zoneTick', { zone: z });
    }
    if (z.t >= z.duration) {
      sim.zones.splice(i, 1);
      sim.events.emit('zoneEnd', { zone: z });
    }
  }
}
