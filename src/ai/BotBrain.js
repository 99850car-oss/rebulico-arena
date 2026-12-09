// ArtificialIntelligence/BotBrain — utility-based decision making for bots.
// States: explore, resources, cover, attack, retreat, flee, regenerate, objective (defend/capture/carry),
// helpAlly, ambush, evade. Specials/secondaries/ultimates are used through tactical rules.
// Bots see only what their team can see AND what is in their own line of sight (no wall-hacks),
// aim with human-like error and reaction delay, dodge projectiles, avoid danger and unstick themselves.
import { botCanSee } from '../combat/Visibility.js';

export const DIFFICULTY = {
  easy:   { label: 'Fácil',   reaction: 0.7,  aimError: 0.32, lead: 0,   dodge: 0.15, think: 0.4,  aggression: 0.35, abilityUse: 0.4 },
  normal: { label: 'Normal',  reaction: 0.45, aimError: 0.18, lead: 0.5, dodge: 0.45, think: 0.3,  aggression: 0.55, abilityUse: 0.7 },
  hard:   { label: 'Difícil', reaction: 0.24, aimError: 0.08, lead: 0.9, dodge: 0.75, think: 0.2,  aggression: 0.8,  abilityUse: 0.9 },
};

let botSeq = 0;

export class BotBrain {
  constructor(sim, fighter, nav, difficulty = 'normal', mode = null) {
    this.sim = sim; this.f = fighter; this.nav = nav; this.mode = mode;
    this.cfg = DIFFICULTY[difficulty] ?? DIFFICULTY.normal;
    this.rand = mulberry(0x9e3779b9 ^ ++botSeq * 7919);
    this.thinkTimer = this.rand() * this.cfg.think;          // staggered: bots don't all think on the same frame
    this.state = 'explore';
    this.target = null;
    this.goal = null;
    this.path = null;
    this.pathGoal = null;
    this.repathTimer = 0;
    this.memory = new Map();                                   // enemy id → {x,z,t}
    this.seenSince = new Map();                                // enemy id → time first seen (reaction delay)
    this.strafeDir = this.rand() < 0.5 ? 1 : -1;
    this.strafeTimer = 0;
    this.dodgeTimer = 0; this.dodgeCheck = 0; this.dodgeX = 0; this.dodgeZ = 0;
    this.dodged = new Set();
    this.stuckTimer = 0; this.unstickTimer = 0; this.unstickX = 0; this.unstickZ = 0;
    this.lastPos = { x: fighter.pos.x, z: fighter.pos.z };
    this.roam = null;
    this.ambushTimer = 0;
  }

  // ----------------------------------------------------------------- perception
  visibleEnemies() {
    const out = [];
    for (const e of this.sim.fighters) {
      if (!e.alive || e.team === this.f.team || e.airborne) continue;
      if (e.def.id === 'crystalBox') continue;
      if (botCanSee(this.sim, this.f, e)) {
        out.push(e);
        this.memory.set(e.id, { x: e.pos.x, z: e.pos.z, t: this.sim.time });
        if (!this.seenSince.has(e.id)) this.seenSince.set(e.id, this.sim.time);
      } else this.seenSince.delete(e.id);
    }
    return out;
  }

  danger(x, z) {
    let d = this.mode?.dangerAt?.(x, z) ?? 0;
    for (const zn of this.sim.zones) {
      if (zn.team === this.f.team || zn.damage <= 0) continue;
      if (Math.hypot(x - zn.x, z - zn.z) < zn.radius + 0.6) d += 3;
    }
    return d;
  }

  // ----------------------------------------------------------------- decisions
  think() {
    const f = this.f, sim = this.sim;
    const hp = f.hp / f.maxHp;
    const enemies = this.visibleEnemies();
    let target = null, best = Infinity;
    for (const e of enemies) {
      const d = dist(f.pos, e.pos);
      const score = d + (e.hp / e.maxHp) * 3 - (e === this.target ? 1.5 : 0) - (e.def.id === 'boss' ? 4 : 0);
      if (score < best) { best = score; target = e; }
    }
    this.target = target;
    const recentlyHit = sim.time - (f.lastHitTime ?? -99) < 1.5;
    const threat = f.lastAttacker && f.lastAttacker.alive ? f.lastAttacker : null;

    // 1. get out of danger (poison gas, enemy storms/blizzards/fire)
    if (this.danger(f.pos.x, f.pos.z) > 0) {
      this.state = 'evade';
      this.goal = this.mode?.safePoint?.(f) ?? this.findSafeSpot();
      return;
    }
    // 2. low health
    if (hp < 0.3 && f.def.id !== 'boss') {
      if (target || recentlyHit) {
        this.state = 'flee';
        const from = target ?? threat;
        this.goal = from ? this.fleePoint(from.pos) : this.nearestBush() ?? f.pos;
        return;
      }
      this.state = 'regenerate';
      this.goal = this.nearestBush(8) ?? { x: f.pos.x, z: f.pos.z };
      return;
    }
    // 3. mode objective with priority (carry gems home, defend a zone, revive...)
    const obj = this.mode?.botObjective?.(f);
    if (obj && obj.priority >= 2 && (!target || obj.priority >= 3)) { this.state = 'objective'; this.goal = obj; return; }
    // 4. fight — except during the calm opening (bots loot first; only fight back if attacked)
    const calm = sim.time < (this.mode?.calmTime ?? 3) && !(recentlyHit && threat);
    if (target && !calm) {
      const d = dist(f.pos, target.pos);
      this.state = hp < 0.5 && f.ammo < 1 && d < f.def.preferredRange ? 'retreat' : 'attack';
      return;
    }
    // 5. help an ally that is being hurt
    const ally = this.allyInTrouble();
    if (ally) { this.state = 'helpAlly'; this.goal = ally.lastAttacker?.alive ? { ...ally.lastAttacker.pos } : { ...ally.pos }; return; }
    // 6. lower-priority objective
    if (obj) { this.state = 'objective'; this.goal = obj; return; }
    // 7. resources: crystal boxes and pickups
    const res = this.nearestResource();
    if (res) { this.state = 'resources'; this.goal = res; return; }
    // 8. under fire without seeing the shooter → cover
    if (recentlyHit && threat) { this.state = 'cover'; this.goal = this.coverFrom(threat.pos) ?? this.fleePoint(threat.pos); return; }
    // 9. ambush from a bush if an enemy was seen nearby recently
    const recent = [...this.memory.values()].filter((m) => sim.time - m.t < 6 && dist(f.pos, m) < 9);
    if (recent.length && this.sim.map?.isBush(f.pos.x, f.pos.z) && hp > 0.6 && this.rand() < 0.7) {
      this.state = 'ambush'; this.goal = { x: f.pos.x, z: f.pos.z }; return;
    }
    if (recent.length && this.cfg.aggression > this.rand()) { this.state = 'explore'; this.goal = recent[0]; return; }
    // 10. explore
    this.state = 'explore';
    if (!this.roam || dist(f.pos, this.roam) < 1.5 || this.rand() < 0.05) this.roam = this.mode?.roamPoint?.(f, this.rand) ?? this.randomPoint();
    this.goal = this.roam;
  }

  allyInTrouble() {
    for (const a of this.sim.fighters) {
      if (a === this.f || !a.alive || a.team !== this.f.team || a.def.structure) continue;
      if (dist(a.pos, this.f.pos) > 11) continue;
      if (this.sim.time - (a.lastHitTime ?? -99) < 2 && a.hp / a.maxHp < 0.65) return a;
    }
    return null;
  }

  nearestResource() {
    const f = this.f;
    let best = null, bd = 13;
    for (const p of this.sim.pickups) {
      const d = dist(f.pos, p);
      if (d < bd && this.danger(p.x, p.z) === 0) { bd = d; best = { x: p.x, z: p.z, kind: 'pickup' }; }
    }
    for (const b of this.sim.fighters) {
      if (!b.alive || b.def.id !== 'crystalBox') continue;
      const d = dist(f.pos, b.pos);
      if (d < bd && this.danger(b.pos.x, b.pos.z) === 0) { bd = d; best = { x: b.pos.x, z: b.pos.z, kind: 'box', box: b }; }
    }
    return best;
  }

  nearestBush(maxD = 10) {
    const map = this.sim.map;
    if (!map) return null;
    const [ci, cj] = this.nav.toTile(this.f.pos.x, this.f.pos.z);
    let best = null, bd = maxD;
    for (let j = cj - maxD; j <= cj + maxD; j++) for (let i = ci - maxD; i <= ci + maxD; i++) {
      if (map.tiles[j]?.[i] !== 'g') continue;
      const p = map.tileCenter(i, j);
      const d = dist(this.f.pos, p);
      if (d < bd && this.danger(p.x, p.z) === 0) { bd = d; best = p; }
    }
    return best;
  }

  fleePoint(from) {
    const f = this.f;
    let dx = f.pos.x - from.x, dz = f.pos.z - from.z;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const bush = this.nearestBush(7);
    if (bush && (bush.x - f.pos.x) * dx + (bush.z - f.pos.z) * dz > 0) return bush;
    return this.clampToMap({ x: f.pos.x + dx * 6, z: f.pos.z + dz * 6 });
  }

  /** A walkable tile with a wall between it and the threat. */
  coverFrom(from) {
    const f = this.f;
    const [ci, cj] = this.nav.toTile(f.pos.x, f.pos.z);
    let best = null, bd = 7;
    for (let j = cj - 6; j <= cj + 6; j++) for (let i = ci - 6; i <= ci + 6; i++) {
      if (!this.nav.walkable(i, j)) continue;
      const p = this.sim.map.tileCenter(i, j);
      if (this.sim.world.lineClear(from.x, from.z, p.x, p.z)) continue;
      const d = dist(f.pos, p);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  findSafeSpot() {
    const f = this.f;
    for (let r = 2; r <= 10; r += 2) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const p = this.clampToMap({ x: f.pos.x + Math.cos(a) * r, z: f.pos.z + Math.sin(a) * r });
      if (this.danger(p.x, p.z) === 0) return p;
    }
    return { x: 0, z: 0 };
  }

  randomPoint() {
    const b = this.sim.world.bounds;
    for (let k = 0; k < 20; k++) {
      const p = { x: b.minX + 2 + this.rand() * (b.maxX - b.minX - 4), z: b.minZ + 2 + this.rand() * (b.maxZ - b.minZ - 4) };
      const [i, j] = this.nav.toTile(p.x, p.z);
      if (this.nav.walkable(i, j) && this.danger(p.x, p.z) === 0) return p;
    }
    return { x: 0, z: 0 };
  }

  clampToMap(p) {
    const b = this.sim.world.bounds;
    return { x: Math.max(b.minX + 1, Math.min(b.maxX - 1, p.x)), z: Math.max(b.minZ + 1, Math.min(b.maxZ - 1, p.z)) };
  }

  // ----------------------------------------------------------------- per-frame control
  update(dt) {
    const f = this.f, sim = this.sim;
    if (!f.alive) { this.path = null; return; }
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) { this.thinkTimer += this.cfg.think; this.think(); }

    const cmd = { moveX: 0, moveZ: 0, aimX: f.aim.x, aimZ: f.aim.z, aiming: false };
    let move = null;     // desired movement direction
    let aimAt = null;    // world point to aim at
    let fire = false;
    const t = this.target && this.target.alive && botCanSee(sim, f, this.target) ? this.target : null;
    if (!t && this.target && !this.target.alive) this.target = null;

    switch (this.state) {
      case 'attack': case 'retreat': {
        if (!t) { move = this.follow(this.goal ?? this.memory.get(this.target?.id) ?? f.pos); break; }
        const d = dist(f.pos, t.pos);
        const pref = this.state === 'retreat' ? f.def.preferredRange * 1.5 : f.def.preferredRange;
        const tx = t.pos.x - f.pos.x, tz = t.pos.z - f.pos.z, tl = Math.hypot(tx, tz) || 1;
        this.strafeTimer -= dt;
        if (this.strafeTimer <= 0) { this.strafeTimer = 0.8 + this.rand() * 1.4; if (this.rand() < 0.5) this.strafeDir *= -1; }
        if (d > pref + 1.2) move = this.follow(t.pos);
        else if (d < pref - 1.2) move = { x: -tx / tl + (-tz / tl) * this.strafeDir * 0.4, z: -tz / tl + (tx / tl) * this.strafeDir * 0.4 };
        else move = { x: (-tz / tl) * this.strafeDir, z: (tx / tl) * this.strafeDir };
        aimAt = this.predict(t);
        const reacted = sim.time - (this.seenSince.get(t.id) ?? sim.time) >= this.cfg.reaction;
        const range = f.def.attack.kind === 'melee' ? f.def.attack.range + t.radius : f.def.attack.range * 0.95;
        if (reacted && f.ammo >= 1 && d <= range) fire = this.rand() < 0.35 + this.cfg.aggression * 0.5;
        this.useAbilities(cmd, t, d, aimAt);
        break;
      }
      case 'flee': case 'evade': case 'cover': case 'helpAlly': case 'explore': case 'regenerate': {
        const g = this.goal ?? f.pos;
        move = dist(f.pos, g) > 0.6 ? this.follow(g) : null;
        if (this.state === 'flee') this.useDefensive(cmd);
        if (t) { // shoot back while moving if possible
          aimAt = this.predict(t);
          const d = dist(f.pos, t.pos);
          if (f.ammo >= 1 && d <= f.def.attack.range * 0.9 && sim.time - (this.seenSince.get(t.id) ?? sim.time) >= this.cfg.reaction) fire = this.rand() < 0.5;
        }
        break;
      }
      case 'ambush': {
        if (t && dist(f.pos, t.pos) < f.def.attack.range * 0.75) { this.state = 'attack'; break; }
        move = null;
        break;
      }
      case 'resources': {
        const g = this.goal;
        if (g?.kind === 'box' && g.box.alive) {
          const d = dist(f.pos, g.box.pos);
          const range = f.def.attack.kind === 'melee' ? f.def.attack.range : Math.min(f.def.attack.range * 0.8, 5);
          move = d > range ? this.follow(g.box.pos) : null;
          aimAt = g.box.pos;
          if (d <= range + 0.5 && f.ammo >= 1 && sim.world.lineClear(f.pos.x, f.pos.z, g.box.pos.x, g.box.pos.z)) fire = true;
        } else if (g) move = dist(f.pos, g) > 0.3 ? this.follow(g) : null;
        break;
      }
      case 'objective': {
        const g = this.goal;
        if (g) move = dist(f.pos, g) > (g.radius ?? 0.8) * 0.6 ? this.follow(g) : (g.hold ? null : this.wander(g));
        if (t) {
          aimAt = this.predict(t);
          if (f.ammo >= 1 && dist(f.pos, t.pos) <= f.def.attack.range * 0.95) fire = true;
          this.useAbilities(cmd, t, dist(f.pos, t.pos), aimAt);
        }
        break;
      }
      default: break;
    }

    // dodge incoming projectiles
    this.dodgeCheck -= dt;
    this.dodgeTimer -= dt;
    if (this.dodgeCheck <= 0 && this.dodgeTimer <= 0) this.checkDodge();
    if (this.dodgeTimer > 0) move = { x: this.dodgeX, z: this.dodgeZ };

    // avoid stepping into danger
    if (move) {
      const ml = Math.hypot(move.x, move.z) || 1;
      const nx = f.pos.x + (move.x / ml) * 1.2, nz = f.pos.z + (move.z / ml) * 1.2;
      if (this.state !== 'evade' && this.danger(nx, nz) > this.danger(f.pos.x, f.pos.z)) move = { x: -move.z, z: move.x };
    }

    // stuck detection: wanted to move but barely moved
    const moved = Math.hypot(f.pos.x - this.lastPos.x, f.pos.z - this.lastPos.z);
    this.lastPos.x = f.pos.x; this.lastPos.z = f.pos.z;
    if (move && !f.motion && f.status.root <= 0 && f.status.stun <= 0 && moved < 0.25 * dt * f.def.speed) this.stuckTimer += dt; else this.stuckTimer = 0;
    if (this.stuckTimer > 0.6) {
      this.stuckTimer = 0; this.path = null; this.unstickTimer = 0.45;
      const a = this.rand() * Math.PI * 2; this.unstickX = Math.cos(a); this.unstickZ = Math.sin(a);
      this.unstuckCount = (this.unstuckCount ?? 0) + 1;
    }
    if (this.unstickTimer > 0) { this.unstickTimer -= dt; move = { x: this.unstickX, z: this.unstickZ }; }

    if (move) { const l = Math.hypot(move.x, move.z) || 1; cmd.moveX = move.x / l; cmd.moveZ = move.z / l; }
    if (aimAt) {
      const err = this.gauss() * this.cfg.aimError;
      let ax = aimAt.x - f.pos.x, az = aimAt.z - f.pos.z;
      const c = Math.cos(err), s = Math.sin(err);
      [ax, az] = [ax * c + az * s, -ax * s + az * c];
      cmd.aimX = ax; cmd.aimZ = az;
    } else if (move) { cmd.aimX = cmd.moveX; cmd.aimZ = cmd.moveZ; }
    if (this.forceAim) { cmd.aimX = this.forceAim.x; cmd.aimZ = this.forceAim.z; this.forceAim = null; }
    if (fire) cmd.fire = true;
    sim.setCommand(f.id, cmd);
  }

  predict(t) {
    if (!this.cfg.lead) return { x: t.pos.x, z: t.pos.z };
    const sp = this.f.def.attack.speed ?? 15;
    const time = dist(this.f.pos, t.pos) / sp;
    return { x: t.pos.x + t.vel.x * time * this.cfg.lead, z: t.pos.z + t.vel.z * time * this.cfg.lead };
  }

  follow(goal) {
    const f = this.f;
    this.repathTimer -= 1 / 60;
    const changed = !this.pathGoal || dist(this.pathGoal, goal) > 1.5;
    if (!this.path || changed || this.repathTimer <= 0) {
      this.pathGoal = { x: goal.x, z: goal.z };
      this.repathTimer = 1.0 + this.rand() * 0.5;
      if (this.nav.clearWalk(f.pos.x, f.pos.z, goal.x, goal.z)) this.path = [{ x: goal.x, z: goal.z }];
      else this.path = this.nav.findPath(f.pos.x, f.pos.z, goal.x, goal.z, (x, z) => this.danger(x, z) * 4) ?? [{ x: goal.x, z: goal.z }];
      if (!this.path.length) this.path = [{ x: goal.x, z: goal.z }];
    }
    while (this.path.length > 1 && dist(f.pos, this.path[0]) < 0.45) this.path.shift();
    const w = this.path[0];
    return { x: w.x - f.pos.x, z: w.z - f.pos.z };
  }

  wander(center) {
    const a = this.sim.time * 0.8 + this.strafeDir;
    return { x: center.x + Math.cos(a) * 1.2 - this.f.pos.x, z: center.z + Math.sin(a) * 1.2 - this.f.pos.z };
  }

  checkDodge() {
    this.dodgeCheck = 0.12;
    if (this.rand() > this.cfg.dodge) { this.dodgeCheck = 0.3; return; }
    const f = this.f;
    for (const p of this.sim.projectiles.pool) {
      if (!p.active || p.team === f.team || p.lob || this.dodged.has(p.uid)) continue;
      const rx = f.pos.x - p.x, rz = f.pos.z - p.z;
      const along = rx * p.dx + rz * p.dz;
      if (along <= 0 || along > 4.5) continue;
      const perp = rx * p.dz - rz * p.dx;
      if (Math.abs(perp) > f.radius + p.radius + 0.35) continue;
      this.dodged.add(p.uid);
      const side = perp >= 0 ? 1 : -1;
      this.dodgeX = p.dz * side; this.dodgeZ = -p.dx * side;
      this.dodgeTimer = 0.32;
      return;
    }
  }

  useAbilities(cmd, t, d, aimAt) {
    const f = this.f, sim = this.sim;
    if (this.rand() > this.cfg.abilityUse * 0.25) return; // not every frame
    const sp = f.def.special;
    if (sp && f.superCharge >= 1 && f.special.phase === 'idle') {
      const reach = sp.kind === 'dashChain' ? sp.searchRange : sp.aimRange ?? 8;
      const heals = sp.kind === 'zone' && sp.zone.heal;
      if (heals ? f.hp / f.maxHp < 0.7 : d <= reach) {
        cmd.special = true;
        if (heals) this.forceAim = { x: 0.01, z: 0.01 }; // drop the healing garden on itself
      }
    }
    const u = f.def.ultimate;
    if (u && f.ultUnlocked && f.ultCooldown <= 0 && f.special.phase === 'idle' && !cmd.special && d <= (u.searchRange ?? u.aimRange ?? 8)) cmd.ultimate = true;
    const sc = f.def.secondary;
    if (sc && f.secondaryCooldown <= 0) {
      const hp = f.hp / f.maxHp;
      const hit = sim.time - (f.lastHitTime ?? -99) < 1;
      const use = {
        shield: hit && hp < 0.8, harden: hit && hp < 0.75, invisibility: d > 3.5 && d < 8,
        turret: d < sc.range, dash: sc.direction === 'back' ? d < 3.5 : d > 2.5 && d < 5.5,
        projectile: d < (sc.range ?? 6), iceWall: d < 5 && hp < 0.6,
      }[sc.kind];
      if (use) cmd.secondary = true;
    }

  }

  useDefensive(cmd) {
    const f = this.f;
    const sc = f.def.secondary;
    if (!sc || f.secondaryCooldown > 0) return;
    if (['shield', 'harden', 'invisibility'].includes(sc.kind) || (sc.kind === 'dash' && sc.direction === 'back') || sc.kind === 'iceWall') cmd.secondary = true;
  }

  gauss() { return (this.rand() + this.rand() + this.rand() - 1.5) * 1.15; }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
