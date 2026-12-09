// Combat/Damage — the single place where health and status effects change. Emits events for UI/effects/audio.

export const REVEAL_TIME = 1.1; // seconds a fighter stays visible in a bush after attacking or being hit

export function applyDamage(sim, target, amount, source, kind = 'direct') {
  if (!target.alive) return 0;
  if (target.invulnTimer > 0) {
    sim.events.emit('immune', { target, x: target.pos.x, z: target.pos.z });
    return 0;
  }
  if (source && kind !== 'debug') amount *= source.damageMul ?? 1;
  if (target.status.harden > 0) amount *= 1 - target.status.hardenReduction;
  amount = Math.max(0, Math.round(amount));
  target.status.reveal = Math.max(target.status.reveal, REVEAL_TIME);
  if (source && source !== target) { target.lastAttacker = source; target.lastHitTime = sim.time; }

  if (target.shield.hp > 0 && amount > 0) {
    const absorbed = Math.min(target.shield.hp, amount);
    target.shield.hp -= absorbed;
    amount -= absorbed;
    target.lastCombatTime = sim.time;
    if (source) source.lastCombatTime = sim.time;
    sim.events.emit('shieldHit', { target, source, absorbed, broken: target.shield.hp <= 0, x: target.pos.x, z: target.pos.z });
    if (target.shield.hp <= 0) { target.shield.timer = 0; sim.events.emit('shieldDown', { fighter: target, broken: true }); }
    chargeSuper(sim, source, absorbed, kind, target);
  }

  const dealt = Math.min(target.hp, amount);
  if (dealt <= 0) return 0;
  target.hp -= dealt;
  target.lastCombatTime = sim.time;
  target.stats.damageTaken += dealt;
  if (source) {
    source.lastCombatTime = sim.time;
    source.stats.damageDealt += dealt;
  }
  sim.events.emit('damage', { target, source, amount: dealt, kind, x: target.pos.x, z: target.pos.z });
  chargeSuper(sim, source, dealt, kind, target);
  if (target.hp <= 0) kill(sim, target, source);
  return dealt;
}

/** Valid damage (including damage stopped by a shield) charges the attacker's special. */
export function chargeSuper(sim, source, amount, kind, target) {
  if (!source || !source.alive || !source.def.superCharge) return;
  if (kind === 'special' || kind === 'ultimate' || kind === 'debug') return;
  if (target && target.def.structure && target.def.id !== 'crystalBox') return; // turrets don't feed supers
  if (source.superCharge >= 1) return;
  source.superCharge = Math.min(1, source.superCharge + amount / source.def.superCharge.damageToFill);
  if (source.superCharge >= 1) sim.events.emit('superReady', { fighter: source });
}

export function heal(sim, target, amount, source = null, show = false) {
  if (!target.alive || amount <= 0 || target.noHeal) return 0; // noHeal: Arena Infinita enemies
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  const healed = target.hp - before;
  if (source && healed > 0) source.stats.healing += healed;
  if (show && healed > 0) sim.events.emit('heal', { target, source, amount: Math.round(healed), x: target.pos.x, z: target.pos.z });
  return healed;
}

// ---------------- status effects ----------------
export function applySlow(sim, target, factor, duration) {
  if (!target.alive || target.invulnTimer > 0 || target.def.structure) return;
  const s = target.status;
  s.slowFactor = Math.max(s.slowTimer > 0 ? s.slowFactor : 0, factor);
  s.slowTimer = Math.max(s.slowTimer, duration);
  sim.events.emit('status', { target, type: 'slow' });
}
export function applyStun(sim, target, duration) {
  if (!target.alive || target.invulnTimer > 0 || target.def.structure || target.def.id === 'boss') return;
  target.status.stun = Math.max(target.status.stun, duration);
  target.attack.phase = 'idle';
  if (target.special.phase === 'windup') target.special.phase = 'idle';
  target.fireBuffer = 0;
  sim.events.emit('status', { target, type: 'stun', duration });
}
export function applyRoot(sim, target, duration) {
  if (!target.alive || target.invulnTimer > 0 || target.def.structure || target.def.id === 'boss') return;
  target.status.root = Math.max(target.status.root, duration);
  sim.events.emit('status', { target, type: 'root', duration });
}
export function applyBurn(sim, target, dps, duration, source) {
  if (!target.alive || target.invulnTimer > 0) return;
  const s = target.status;
  s.burnDps = Math.max(s.burnTimer > 0 ? s.burnDps : 0, dps);
  s.burnTimer = Math.max(s.burnTimer, duration);
  s.burnSource = source;
  sim.events.emit('status', { target, type: 'burn' });
}
export function cleanse(target) {
  const s = target.status;
  s.slowTimer = 0; s.stun = 0; s.root = 0; s.burnTimer = 0;
}

/** Called each fixed step for every living fighter. */
export function updateStatus(sim, f, dt) {
  const s = f.status;
  if (s.slowTimer > 0) { s.slowTimer -= dt; if (s.slowTimer <= 0) s.slowFactor = 0; }
  if (s.stun > 0) s.stun = Math.max(0, s.stun - dt);
  if (s.root > 0) s.root = Math.max(0, s.root - dt);
  if (s.invis > 0) s.invis = Math.max(0, s.invis - dt);
  if (s.reveal > 0) s.reveal = Math.max(0, s.reveal - dt);
  if (s.harden > 0) s.harden = Math.max(0, s.harden - dt);
  if (s.burnTimer > 0) {
    s.burnTimer -= dt;
    s.burnAcc += dt;
    if (s.burnAcc >= 0.5) {
      s.burnAcc -= 0.5;
      applyDamage(sim, f, s.burnDps * 0.5, s.burnSource, 'burn');
    }
    if (s.burnTimer <= 0) { s.burnDps = 0; s.burnAcc = 0; }
  }
}

export function kill(sim, target, source) {
  if (!target.alive) return;
  target.hp = 0;
  target.alive = false;
  target.vel.x = target.vel.z = 0;
  target.attack.phase = 'idle';
  target.attack.shots = 0;
  target.special.phase = 'idle';
  target.fireBuffer = 0;
  target.motion = null;
  target.airborne = false;
  target.shield.hp = 0; target.shield.timer = 0;
  target.respawnTimer = target.def.respawn.delay;
  target.stats.deaths++;
  if (source && source !== target) source.stats.kills++;
  sim.events.emit('death', { target, source, x: target.pos.x, z: target.pos.z });
}
