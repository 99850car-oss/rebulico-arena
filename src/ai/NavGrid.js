// ArtificialIntelligence/NavGrid — A* path finding on the tile map (8 directions, no corner cutting),
// followed by line-of-sight smoothing so bots walk natural straight lines instead of zig-zags.
// Reads the live tile map, so destroyed obstacles open new routes automatically.

const SOLID = new Set(['#', 'X', 'w', 'T', 'R']);

export class NavGrid {
  constructor(map, world) {
    this.map = map;
    this.world = world;
    this.w = map.w; this.h = map.h;
    this.g = new Float32Array(this.w * this.h);
    this.f = new Float32Array(this.w * this.h);
    this.from = new Int32Array(this.w * this.h);
    this.stamp = new Uint32Array(this.w * this.h);
    this.closed = new Uint32Array(this.w * this.h);
    this.run = 0;
    this.searches = 0;
  }

  walkable(i, j) {
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return false;
    return !SOLID.has(this.map.tiles[j][i]);
  }

  toTile(x, z) { return [Math.floor(x - this.map.ox), Math.floor(z - this.map.oz)]; }

  /** Nearest walkable tile to (i, j) within a small radius. */
  nearestWalkable(i, j) {
    if (this.walkable(i, j)) return [i, j];
    for (let r = 1; r <= 4; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) === r && this.walkable(i + di, j + dj)) return [i + di, j + dj];
    }
    return null;
  }

  /**
   * @param costFn optional (x,z)=>extra cost per tile (danger avoidance)
   * @returns array of world points (excluding start) or null
   */
  findPath(sx, sz, tx, tz, costFn = null, maxNodes = 2500) {
    this.searches++;
    const s = this.nearestWalkable(...this.toTile(sx, sz));
    const t = this.nearestWalkable(...this.toTile(tx, tz));
    if (!s || !t) return null;
    const W = this.w, run = ++this.run;
    const start = s[1] * W + s[0], goal = t[1] * W + t[0];
    const heap = new MinHeap();
    const h = (i, j) => { const dx = Math.abs(i - t[0]), dz = Math.abs(j - t[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    this.g[start] = 0; this.stamp[start] = run; this.from[start] = -1;
    heap.push(start, h(s[0], s[1]));
    let expanded = 0, found = false;
    while (heap.size) {
      const cur = heap.pop();
      if (this.closed[cur] === run) continue;
      this.closed[cur] = run;
      if (cur === goal) { found = true; break; }
      if (++expanded > maxNodes) break;
      const ci = cur % W, cj = (cur / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (!this.walkable(ni, nj)) continue;
        if (di && dj && (!this.walkable(ci + di, cj) || !this.walkable(ci, cj + dj))) continue; // no corner cutting
        const n = nj * W + ni;
        if (this.closed[n] === run) continue;
        let step = di && dj ? 1.414 : 1;
        if (costFn) step += costFn(this.map.ox + ni + 0.5, this.map.oz + nj + 0.5);
        const ng = this.g[cur] + step;
        if (this.stamp[n] !== run || ng < this.g[n]) {
          this.stamp[n] = run; this.g[n] = ng; this.from[n] = cur;
          heap.push(n, ng + h(ni, nj));
        }
      }
    }
    if (!found) return null;
    const tiles = [];
    for (let c = goal; c !== -1 && c !== start; c = this.from[c]) tiles.push(c);
    tiles.reverse();
    const pts = tiles.map((c) => ({ x: this.map.ox + (c % W) + 0.5, z: this.map.oz + ((c / W) | 0) + 0.5 }));
    if (pts.length) pts[pts.length - 1] = { x: tx, z: tz };
    return this.smooth(sx, sz, pts);
  }

  /** Drops waypoints that can be skipped while keeping a body-wide clear line. */
  smooth(sx, sz, pts) {
    if (pts.length < 3) return pts;
    const out = [];
    let ax = sx, az = sz, k = 0;
    while (k < pts.length) {
      let far = k;
      for (let m = pts.length - 1; m > k; m--) {
        if (this.clearWalk(ax, az, pts[m].x, pts[m].z)) { far = m; break; }
      }
      out.push(pts[far]);
      ax = pts[far].x; az = pts[far].z;
      k = far + 1;
    }
    return out;
  }

  /** Line walkable for a body (checks tiles along the segment, including water). */
  clearWalk(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / 0.35);
    for (let k = 1; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
      for (const [ox, oz] of [[0.32, 0.32], [-0.32, 0.32], [0.32, -0.32], [-0.32, -0.32]]) {
        const [i, j] = this.toTile(x + ox, z + oz);
        if (!this.walkable(i, j)) return false;
      }
    }
    return true;
  }
}

class MinHeap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(key, pri) {
    const k = this.k, p = this.p;
    let i = k.length; k.push(key); p.push(pri);
    while (i > 0) { const par = (i - 1) >> 1; if (p[par] <= pri) break; k[i] = k[par]; p[i] = p[par]; i = par; }
    k[i] = key; p[i] = pri;
  }
  pop() {
    const k = this.k, p = this.p, top = k[0];
    const lk = k.pop(), lp = p.pop();
    if (k.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= k.length) break;
        if (c + 1 < k.length && p[c + 1] < p[c]) c++;
        if (p[c] >= lp) break;
        k[i] = k[c]; p[i] = p[c]; i = c;
      }
      k[i] = lk; p[i] = lp;
    }
    return top;
  }
}
