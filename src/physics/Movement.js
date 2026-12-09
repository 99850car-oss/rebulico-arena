// Physics/Movement — 360° movement with smooth acceleration, controlled deceleration, wall sliding,
// status effects (slow / stun / root) and scripted motions (dashes and leaps).

export function moveFighter(f, cmd, dt, world, speedFactor = 1) {
  f.prev.x = f.pos.x;
  f.prev.z = f.pos.z;
  if (!f.alive || f.def.speed === 0) { f.vel.x = f.vel.z = 0; return; }

  if (f.motion) { runMotion(f, dt, world); return; }

  let ix = cmd.moveX || 0, iz = cmd.moveZ || 0;
  const il = Math.hypot(ix, iz);
  if (il > 1) { ix /= il; iz /= il; }
  const st = f.status;
  if (st.stun > 0 || st.root > 0) { ix = iz = 0; }
  const slow = st.slowTimer > 0 ? 1 - st.slowFactor : 1;
  const max = f.def.speed * speedFactor * slow;

  const tvx = ix * max, tvz = iz * max;
  const dvx = tvx - f.vel.x, dvz = tvz - f.vel.z;
  const dl = Math.hypot(dvx, dvz);
  const rate = Math.hypot(ix, iz) > 0.01 ? f.def.accel : f.def.decel;
  const maxD = rate * dt;
  if (dl <= maxD) { f.vel.x = tvx; f.vel.z = tvz; }
  else { f.vel.x += (dvx / dl) * maxD; f.vel.z += (dvz / dl) * maxD; }

  const ox = f.pos.x, oz = f.pos.z;
  f.pos.x += f.vel.x * dt;
  f.pos.z += f.vel.z * dt;
  if (world.resolveCircle(f.pos, f.radius)) {
    f.vel.x = (f.pos.x - ox) / dt;
    f.vel.z = (f.pos.z - oz) / dt;
  }
}

/** Dashes slide along walls; leaps fly over them and land on the nearest free spot. */
function runMotion(f, dt, world) {
  const m = f.motion;
  m.t += dt;
  const k = Math.min(1, m.t / m.dur);
  const e = 1 - (1 - k) * (1 - k);
  const ox = f.pos.x, oz = f.pos.z;
  f.pos.x = m.fx + (m.tx - m.fx) * e;
  f.pos.z = m.fz + (m.tz - m.fz) * e;
  f.height = m.arc ? Math.sin(k * Math.PI) * m.arc : 0;
  if (!m.ignoreWalls) {
    if (world.resolveCircle(f.pos, f.radius)) {
      // blocked: continue from where the wall stopped us
      m.fx = f.pos.x - (m.tx - m.fx) * e; m.fz = f.pos.z - (m.tz - m.fz) * e;
    }
  } else {
    const b = world.bounds;
    f.pos.x = Math.max(b.minX + f.radius, Math.min(b.maxX - f.radius, f.pos.x));
    f.pos.z = Math.max(b.minZ + f.radius, Math.min(b.maxZ - f.radius, f.pos.z));
  }
  f.vel.x = (f.pos.x - ox) / dt;
  f.vel.z = (f.pos.z - oz) / dt;
  if (k >= 1) {
    f.motion = null;
    f.height = 0;
    world.resolveCircle(f.pos, f.radius);
    f.vel.x *= 0.2; f.vel.z *= 0.2;
    m.onEnd?.();
  }
}

/** Soft separation between living fighters so bodies never overlap. */
export function separateFighters(fighters, world) {
  for (let i = 0; i < fighters.length; i++) {
    const a = fighters[i];
    if (!a.alive || a.airborne) continue;
    for (let j = i + 1; j < fighters.length; j++) {
      const b = fighters[j];
      if (!b.alive || b.airborne) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
      const min = a.radius + b.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 1e-4;
      const nx = d2 > 1e-8 ? dx / d : 1, nz = d2 > 1e-8 ? dz / d : 0;
      // structures and the boss don't get pushed
      const wa = a.def.speed === 0 || a.def.id === 'boss' ? 0 : 1, wb = b.def.speed === 0 || b.def.id === 'boss' ? 0 : 1;
      const tot = wa + wb;
      if (tot === 0) continue;
      const push = min - d;
      a.pos.x -= nx * push * (wa / tot); a.pos.z -= nz * push * (wa / tot);
      b.pos.x += nx * push * (wb / tot); b.pos.z += nz * push * (wb / tot);
      if (wa) world.resolveCircle(a.pos, a.radius);
      if (wb) world.resolveCircle(b.pos, b.radius);
    }
  }
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function turnTowards(current, target, maxStep) {
  const d = wrapAngle(target - current);
  if (Math.abs(d) <= maxStep) return target;
  return wrapAngle(current + Math.sign(d) * maxStep);
}
