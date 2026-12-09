// Characters/Fighter — authoritative simulation state of one combatant (no rendering data).
// Yaw convention: direction = (sin(yaw), cos(yaw)) on X/Z, which matches Object3D.rotation.y.

let nextId = 1;

export function freshStatus() {
  return {
    slowFactor: 0, slowTimer: 0,   // movement reduced by slowFactor (0..1)
    stun: 0,                       // cannot move or act
    root: 0,                       // cannot move (can still act)
    burnDps: 0, burnTimer: 0, burnSource: null, burnAcc: 0,
    invis: 0,                      // hidden from enemies unless very close (revealed by attacking)
    harden: 0, hardenReduction: 0, // damage reduction
    reveal: 0,                     // visible even inside a bush (after attacking / being hit)
  };
}

export class Fighter {
  constructor(def, { team, x = 0, z = 0, name, isPlayer = false, isBot = false, id, skin = 'default' } = {}) {
    this.id = id ?? `f${nextId++}`;
    this.def = def;
    this.name = name ?? def.name;
    this.team = team;
    this.isPlayer = isPlayer;
    this.isBot = isBot;
    this.skin = skin;
    this.radius = def.radius;
    this.spawn = { x, z };

    this.pos = { x, z };
    this.prev = { x, z };
    this.vel = { x: 0, z: 0 };
    this.yaw = 0;
    this.aim = { x: 0, z: 1 };
    this.lastAimTime = -99;

    this.maxHp = def.maxHp;
    this.hp = def.maxHp;
    this.alive = true;
    this.respawnTimer = 0;
    this.canRespawn = true;
    this.invulnTimer = 0;
    this.lastCombatTime = -99;

    this.ammo = def.ammo.max;
    this.reloadTimer = 0;
    this.attack = { phase: 'idle', timer: 0, shots: 0, dirX: 0, dirZ: 1 };

    this.superCharge = 0;
    this.special = { phase: 'idle', timer: 0, dirX: 0, dirZ: 1, tx: 0, tz: 0, ability: null, step: 0 };
    this.shield = { hp: 0, timer: 0 };
    this.secondaryCooldown = 0;
    this.ultCooldown = 0;
    this.ultUnlocked = false;

    this.status = freshStatus();
    this.motion = null;      // scripted movement (dash / leap): {fx,fz,tx,tz,t,dur,airborne,ignoreWalls,onEnd}
    this.airborne = false;   // untargetable while in the air
    this.power = 0;          // power crystals collected (Showdown)
    this.damageMul = def.levelDamageMul ?? 1;
    this.carried = 0;        // mode crystals carried (Crystal Hunt)
    this.owner = null;       // for summoned entities (turret)
    this.expires = 0;        // >0 for temporary entities
    this.stats = { damageDealt: 0, damageTaken: 0, kills: 0, deaths: 0, shots: 0, healing: 0, boxes: 0 };
  }

  get ammoFloat() {
    const max = this.def.ammo.max;
    if (this.ammo >= max) return max;
    return this.ammo + this.reloadTimer / this.def.ammo.reloadTime;
  }

  get speed() { return Math.hypot(this.vel.x, this.vel.z); }

  get busy() { return this.attack.phase !== 'idle' || this.special.phase !== 'idle'; }

  /** Power crystals add +10% max health (and damage, via damageMul) each. */
  addPower(n = 1) {
    this.power += n;
    const extra = Math.round(this.def.maxHp * 0.1 * n);
    this.maxHp += extra;
    this.hp += extra;
    this.damageMul += 0.1 * n;
  }

  resetForRespawn(x = this.spawn.x, z = this.spawn.z) {
    this.pos.x = this.prev.x = x;
    this.pos.z = this.prev.z = z;
    this.vel.x = this.vel.z = 0;
    this.hp = this.maxHp;
    this.alive = true;
    this.ammo = this.def.ammo.max;
    this.reloadTimer = 0;
    this.attack.phase = 'idle'; this.attack.timer = 0; this.attack.shots = 0;
    this.special.phase = 'idle'; this.special.timer = 0;
    this.shield.hp = 0; this.shield.timer = 0;
    this.status = freshStatus();
    this.motion = null;
    this.airborne = false;
    this.invulnTimer = this.def.respawn.immunity;
  }
}
