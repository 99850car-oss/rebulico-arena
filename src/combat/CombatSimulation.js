// Combat/CombatSimulation — deterministic fixed-step simulation of a match.
// It knows nothing about input devices or rendering: it consumes "commands" and emits events.
// This is the layer a future authoritative server would run.
import { EventBus } from '../core/EventBus.js';
import { ProjectileSystem } from './ProjectileSystem.js';
import { tryStartAttack, updateAttack, FIRE_BUFFER } from './AttackSystem.js';
import { heal, updateStatus } from './Damage.js';
import { canSee } from './Visibility.js';
import { moveFighter, separateFighters, turnTowards } from '../physics/Movement.js';
import {
  tryStartSpecial, tryStartUltimate, updateSpecial, specialMoveFactor,
  tryStartSecondary, updateSecondary, updateTurret,
} from '../abilities/AbilitySystem.js';
import { updateZones } from '../abilities/Zones.js';

export const SIM_DT = 1 / 60;
const FACE_AIM_TIME = 0.75;

export function emptyCommand() {
  return { moveX: 0, moveZ: 0, aimX: 0, aimZ: 1, fire: false, aiming: false, special: false, secondary: false, ultimate: false };
}

export class CombatSimulation {
  constructor(world, events = new EventBus(), map = null) {
    this.world = world;
    this.events = events;
    this.map = map;          // optional: tile map (bushes, nav)
    this.fighters = [];
    this.commands = new Map();
    this.projectiles = new ProjectileSystem(160);
    this.zones = [];
    this.pickups = [];
    this.timers = [];
    this.time = 0;
    this.respawnEnabled = true;
    this.getRespawnPoint = null; // (fighter) => {x,z} | null (null = stay dead)
    this.pickupSeq = 0;
  }

  addFighter(f) {
    f.fireBuffer = 0;
    f.specialBuffer = 0;
    this.fighters.push(f);
    this.commands.set(f.id, emptyCommand());
    this.events.emit('spawn', { fighter: f, first: true });
    return f;
  }

  removeFighter(f) {
    const i = this.fighters.indexOf(f);
    if (i < 0) return;
    this.fighters.splice(i, 1);
    this.commands.delete(f.id);
    this.events.emit('despawn', { fighter: f });
  }

  getFighter(id) { return this.fighters.find((f) => f.id === id); }

  setCommand(id, cmd) {
    const c = this.commands.get(id);
    if (!c) throw new Error(`setCommand: unknown fighter ${id}`);
    Object.assign(c, cmd);
  }

  schedule(delay, fn) { this.timers.push({ at: this.time + delay, fn }); }

  canSee(team, target) { return canSee(this, team, target); }

  addPickup(type, x, z, extra = {}) {
    const p = { id: ++this.pickupSeq, type, x, z, age: 0, ...extra };
    this.pickups.push(p);
    this.events.emit('pickupSpawn', { pickup: p });
    return p;
  }

  step(dt = SIM_DT) {
    this.time += dt;
    const t = this.time;

    // scheduled actions (meteors, temporary walls)
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (this.timers[i].at <= t) { const { fn } = this.timers[i]; this.timers.splice(i, 1); fn(); }
    }

    for (const f of [...this.fighters]) {
      if (f.invulnTimer > 0) f.invulnTimer = Math.max(0, f.invulnTimer - dt);
      if (f.expires > 0) {
        f.expires -= dt;
        if (f.expires <= 0 || (!f.alive && f.expires > 0.5)) { this.removeFighter(f); continue; }
      }
      if (!f.alive) {
        f.prev.x = f.pos.x; f.prev.z = f.pos.z;
        if (this.respawnEnabled && f.canRespawn) {
          f.respawnTimer -= dt;
          if (f.respawnTimer <= 0) {
            const p = this.getRespawnPoint ? this.getRespawnPoint(f) : f.spawn;
            if (p) { f.resetForRespawn(p.x, p.z); this.events.emit('spawn', { fighter: f, first: false }); }
            else f.respawnTimer = 0.25; // try again shortly (e.g. waiting for a teammate)
          }
        }
        continue;
      }

      updateStatus(this, f, dt);
      if (!f.alive) continue;

      if (f.def.id === 'turret') { updateTurret(this, f, dt); f.prev.x = f.pos.x; f.prev.z = f.pos.z; continue; }

      const cmd = this.commands.get(f.id);
      const al = Math.hypot(cmd.aimX, cmd.aimZ);
      if (al > 1e-6) { f.aim.x = cmd.aimX / al; f.aim.z = cmd.aimZ / al; f.aimDist = al; }
      if (cmd.aiming) f.lastAimTime = t;

      if (cmd.fire) { f.fireBuffer = FIRE_BUFFER; cmd.fire = false; }
      if (f.fireBuffer > 0) {
        if (tryStartAttack(this, f, f.aim.x, f.aim.z)) f.fireBuffer = 0;
        else f.fireBuffer = Math.max(0, f.fireBuffer - dt);
      }
      if (cmd.special) {
        cmd.special = false;
        if (f.def.special && f.superCharge < 1) this.events.emit('specialNotReady', { fighter: f });
        else f.specialBuffer = FIRE_BUFFER;
      }
      if (f.specialBuffer > 0) {
        if (tryStartSpecial(this, f, f.aim.x, f.aim.z, f.aimDist)) f.specialBuffer = 0;
        else f.specialBuffer = Math.max(0, f.specialBuffer - dt);
      }
      if (cmd.ultimate) { cmd.ultimate = false; tryStartUltimate(this, f, f.aim.x, f.aim.z, f.aimDist); }
      if (cmd.secondary) { cmd.secondary = false; tryStartSecondary(this, f); }

      moveFighter(f, cmd, dt, this.world, specialMoveFactor(f));

      let targetYaw = f.yaw;
      if (f.motion) targetYaw = Math.atan2(f.motion.tx - f.motion.fx, f.motion.tz - f.motion.fz) || f.yaw;
      else if (t - f.lastAimTime < FACE_AIM_TIME) {
        targetYaw = f.special.phase !== 'idle' ? Math.atan2(f.special.dirX, f.special.dirZ)
          : f.attack.phase !== 'idle' ? Math.atan2(f.attack.dirX, f.attack.dirZ)
            : Math.atan2(f.aim.x, f.aim.z);
      } else if (f.speed > 0.4) targetYaw = Math.atan2(f.vel.x, f.vel.z);
      f.yaw = f.motion ? targetYaw : turnTowards(f.yaw, targetYaw, f.def.turnRate * dt);

      updateAttack(this, f, dt);
      updateSpecial(this, f, dt);
      updateSecondary(this, f, dt);

      const rg = f.def.regen;
      if (f.hp < f.maxHp && t - f.lastCombatTime >= rg.delay) heal(this, f, f.maxHp * rg.perSecond * dt);
    }

    separateFighters(this.fighters, this.world);
    this.projectiles.update(dt, this);
    updateZones(this, dt);
    this.updatePickups(dt);
  }

  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;
      if (p.age < 0.35) continue; // short pop-out before it can be collected
      for (const f of this.fighters) {
        if (!f.alive || f.def.structure || f.def.id === 'boss' || f.def.id === 'dummy') continue;
        if (Math.hypot(f.pos.x - p.x, f.pos.z - p.z) > f.radius + 0.45) continue;
        this.pickups.splice(i, 1);
        if (p.type === 'power') f.addPower(1);
        if (p.type === 'gem') f.carried += 1;
        this.events.emit('pickup', { pickup: p, fighter: f });
        break;
      }
    }
  }

  dispose() {
    this.projectiles.clear();
    this.fighters.length = 0;
    this.commands.clear();
    this.zones.length = 0;
    this.pickups.length = 0;
    this.timers.length = 0;
  }
}
