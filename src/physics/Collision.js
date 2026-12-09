// Physics/Collision — pure math, no Three.js dependency (testable in Node).
// World space: X/Z ground plane. Static colliders are axis-aligned boxes and circles.

export class CollisionWorld {
  constructor(bounds) {
    // bounds: {minX, maxX, minZ, maxZ} — playable area limits
    this.bounds = bounds;
    this.boxes = [];   // {id, minX, maxX, minZ, maxZ, blocksProjectiles}
    this.circles = []; // {id, x, z, r, blocksProjectiles}
  }

  addBox(minX, maxX, minZ, maxZ, opts = {}) {
    if (!(minX < maxX && minZ < maxZ)) throw new Error(`Invalid box collider ${minX},${maxX},${minZ},${maxZ}`);
    const b = { id: opts.id ?? `box${this.boxes.length}`, minX, maxX, minZ, maxZ, blocksProjectiles: opts.blocksProjectiles !== false, destructible: !!opts.destructible, x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
    this.boxes.push(b);
    return b;
  }

  addCircle(x, z, r, opts = {}) {
    if (!(r > 0)) throw new Error(`Invalid circle collider radius ${r}`);
    const c = { id: opts.id ?? `circle${this.circles.length}`, x, z, r, blocksProjectiles: opts.blocksProjectiles !== false, destructible: !!opts.destructible };
    this.circles.push(c);
    return c;
  }

  /**
   * Push a circle (pos, radius) out of every static collider and keep it inside bounds.
   * Mutates pos. Returns true if any correction happened.
   * Several iterations handle corners where two colliders meet.
   */
  resolveCircle(pos, radius) {
    let corrected = false;
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (const b of this.boxes) {
        const cx = clamp(pos.x, b.minX, b.maxX);
        const cz = clamp(pos.z, b.minZ, b.maxZ);
        let dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2);
          const push = radius - d;
          pos.x += (dx / d) * push;
          pos.z += (dz / d) * push;
        } else {
          // Center is inside the box: exit through the nearest face.
          const left = pos.x - b.minX, right = b.maxX - pos.x;
          const down = pos.z - b.minZ, up = b.maxZ - pos.z;
          const m = Math.min(left, right, down, up);
          if (m === left) pos.x = b.minX - radius;
          else if (m === right) pos.x = b.maxX + radius;
          else if (m === down) pos.z = b.minZ - radius;
          else pos.z = b.maxZ + radius;
        }
        moved = true;
      }
      for (const c of this.circles) {
        const dx = pos.x - c.x, dz = pos.z - c.z;
        const min = radius + c.r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        if (d > 1e-6) {
          pos.x = c.x + (dx / d) * min;
          pos.z = c.z + (dz / d) * min;
        } else {
          pos.x = c.x + min;
        }
        moved = true;
      }
      const bd = this.bounds;
      if (pos.x < bd.minX + radius) { pos.x = bd.minX + radius; moved = true; }
      if (pos.x > bd.maxX - radius) { pos.x = bd.maxX - radius; moved = true; }
      if (pos.z < bd.minZ + radius) { pos.z = bd.minZ + radius; moved = true; }
      if (pos.z > bd.maxZ - radius) { pos.z = bd.maxZ - radius; moved = true; }
      if (!moved) break;
      corrected = true;
    }
    return corrected;
  }

  /**
   * Swept circle (radius r) along segment A→B against projectile-blocking colliders and bounds.
   * Returns the smallest t in [0,1] of first contact, or null when the path is clear.
   */
  sweep(ax, az, bx, bz, r = 0) {
    let best = null;
    this.lastHit = null; // collider of the first contact (null = bounds or nothing)
    const dx = bx - ax, dz = bz - az;
    for (const b of this.boxes) {
      if (!b.blocksProjectiles) continue;
      const t = segmentBox(ax, az, dx, dz, b.minX - r, b.maxX + r, b.minZ - r, b.maxZ + r);
      if (t !== null && (best === null || t < best)) { best = t; this.lastHit = b; }
    }
    for (const c of this.circles) {
      if (!c.blocksProjectiles) continue;
      const t = segmentCircle(ax, az, dx, dz, c.x, c.z, c.r + r);
      if (t !== null && (best === null || t < best)) { best = t; this.lastHit = c; }
    }
    const bd = this.bounds;
    const tb = segmentExitBounds(ax, az, dx, dz, bd.minX + r, bd.maxX - r, bd.minZ + r, bd.maxZ - r);
    if (tb !== null && (best === null || tb < best)) { best = tb; this.lastHit = null; }
    return best;
  }

  /**
   * Removes destructible colliders touched by a circle (x, z, radius). Returns the removed colliders.
   * Indestructible walls are never removed.
   */
  destroyInRadius(x, z, radius) {
    const removed = [];
    this.boxes = this.boxes.filter((b) => {
      if (!b.destructible) return true;
      const cx = clamp(x, b.minX, b.maxX), cz = clamp(z, b.minZ, b.maxZ);
      if (Math.hypot(x - cx, z - cz) <= radius) { removed.push(b); return false; }
      return true;
    });
    this.circles = this.circles.filter((c) => {
      if (!c.destructible) return true;
      if (Math.hypot(x - c.x, z - c.z) <= radius + c.r) { removed.push(c); return false; }
      return true;
    });
    return removed;
  }

  /** Remove colliders by id (temporary walls). */
  removeIds(ids) {
    const set = new Set(ids);
    this.boxes = this.boxes.filter((b) => !set.has(b.id));
    this.circles = this.circles.filter((c) => !set.has(c.id));
  }

  /** True when a straight line between two points is not blocked (used later for line of sight). */
  lineClear(ax, az, bx, bz) {
    return this.sweep(ax, az, bx, bz, 0) === null;
  }
}

export function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

/** Segment (origin + t*dir, t∈[0,1]) vs AABB via slab method. Returns entry t or null. Starts inside → 0. */
export function segmentBox(ox, oz, dx, dz, minX, maxX, minZ, maxZ) {
  let tmin = 0, tmax = 1;
  if (Math.abs(dx) < 1e-12) {
    if (ox < minX || ox > maxX) return null;
  } else {
    let t1 = (minX - ox) / dx, t2 = (maxX - ox) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (Math.abs(dz) < 1e-12) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    let t1 = (minZ - oz) / dz, t2 = (maxZ - oz) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}

/** Segment vs circle. Returns first t in [0,1] or null. Starting inside → 0. */
export function segmentCircle(ox, oz, dx, dz, cx, cz, r) {
  const fx = ox - cx, fz = oz - cz;
  const c = fx * fx + fz * fz - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz;
  if (a < 1e-12) return null;
  const b = 2 * (fx * dx + fz * dz);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}

/** First t where the segment leaves the rectangle (assumes start inside). */
function segmentExitBounds(ox, oz, dx, dz, minX, maxX, minZ, maxZ) {
  let best = null;
  const test = (t) => { if (t >= 0 && t <= 1 && (best === null || t < best)) best = t; };
  if (dx > 0) test((maxX - ox) / dx); else if (dx < 0) test((minX - ox) / dx);
  if (dz > 0) test((maxZ - oz) / dz); else if (dz < 0) test((minZ - oz) / dz);
  return best;
}
