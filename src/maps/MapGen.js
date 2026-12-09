// Maps/MapGen — builds tile maps (1 tile = 1 m) for every theme and layout.
// Layouts are generated from a fixed seed and then mirrored, so maps are identical on every play and
// fair for every spawn: Showdown uses 4-fold rotational symmetry, team modes a 180° rotation.
// A connectivity pass guarantees every spawn and objective can be reached without destroying anything.
//
// Tiles: '.' floor  '#' indestructible wall  'X' destructible obstacle  'g' bush  'w' water (blocks walking, not shots)
//        '=' bridge  'T' tree/cactus/pylon/crystal (round, solid)  'R' rock (round, solid)

import { CollisionWorld } from '../physics/Collision.js';

export const THEMES = {
  desert: { id: 'desert', name: 'Deserto dos Forasteiros', water: false },
  lab: { id: 'lab', name: 'Laboratório Neon', water: false },
  forest: { id: 'forest', name: 'Floresta Encantada', water: true },
  frozen: { id: 'frozen', name: 'Fortaleza Congelada', water: true },
};

const SOLID = new Set(['#', 'X', 'w', 'T', 'R']);

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

class Grid {
  constructor(w, h, fill = '.') { this.w = w; this.h = h; this.t = Array.from({ length: h }, () => Array(w).fill(fill)); }
  get(i, j) { return i < 0 || j < 0 || i >= this.w || j >= this.h ? '#' : this.t[j][i]; }
  set(i, j, v) { if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.t[j][i] = v; }
  rect(i0, j0, w, h, v) { for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w; i++) this.set(i, j, v); }
  blob(ci, cj, r, v, R, only = null) {
    for (let j = Math.floor(cj - r); j <= cj + r; j++) for (let i = Math.floor(ci - r); i <= ci + r; i++) {
      const d = Math.hypot(i - ci, j - cj) + (R() - 0.5) * 0.9;
      if (d <= r && (!only || only.has(this.get(i, j)))) this.set(i, j, v);
    }
  }
}

// ---------------------------------------------------------------- layout painters
function paintQuadrant(g, R, theme, i0, j0, w, h, density = 1) {
  const floor = new Set(['.']);
  // wall segments (L shapes and bars)
  for (let k = 0; k < Math.round(5 * density); k++) {
    const i = i0 + 1 + Math.floor(R() * (w - 4)), j = j0 + 1 + Math.floor(R() * (h - 4));
    const len = 2 + Math.floor(R() * 4);
    if (R() < 0.5) g.rect(i, j, len, 1, '#'); else g.rect(i, j, 1, len, '#');
    if (R() < 0.45) g.rect(i, j, R() < 0.5 ? 2 : 1, R() < 0.5 ? 2 : 1, '#');
  }
  // bush patches
  for (let k = 0; k < Math.round(6 * density); k++) {
    g.blob(i0 + 1 + R() * (w - 2), j0 + 1 + R() * (h - 2), 1.2 + R() * 1.6, 'g', R, floor);
  }
  // destructible clusters
  for (let k = 0; k < Math.round(4 * density); k++) {
    const i = i0 + 1 + Math.floor(R() * (w - 3)), j = j0 + 1 + Math.floor(R() * (h - 3));
    const cw = 1 + Math.floor(R() * 3), ch = 1 + Math.floor(R() * 2);
    for (let jj = j; jj < j + ch; jj++) for (let ii = i; ii < i + cw; ii++) if (g.get(ii, jj) === '.') g.set(ii, jj, 'X');
  }
  // trees / rocks
  for (let k = 0; k < Math.round(4 * density); k++) {
    const i = i0 + Math.floor(R() * w), j = j0 + Math.floor(R() * h);
    if (g.get(i, j) === '.' || g.get(i, j) === 'g') g.set(i, j, R() < 0.6 ? 'T' : 'R');
  }
}

function rotate180(g) {
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
    const oi = g.w - 1 - i, oj = g.h - 1 - j;
    if (j * g.w + i < oj * g.w + oi) continue;
    g.set(i, j, g.get(oi, oj));
  }
}

function rotate4(g) { // copy top-left quadrant to the other three by 90° rotations (square maps)
  const n = g.w, q = n / 2;
  for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) {
    const v = g.get(i, j);
    g.set(n - 1 - j, i, v); g.set(n - 1 - i, n - 1 - j, v); g.set(j, n - 1 - i, v);
  }
}

function clearAround(g, ci, cj, r) {
  for (let j = Math.floor(cj - r); j <= cj + r; j++) for (let i = Math.floor(ci - r); i <= ci + r; i++) {
    if (Math.hypot(i - ci, j - cj) <= r) g.set(i, j, '.');
  }
}

/** Carve corridors until every walkable tile is reachable from the start tile.
 *  @param mirror (i,j) => [[i,j], ...] every tile opened is also opened at its symmetric positions (fairness). */
function ensureConnected(g, si, sj, mirror = (i, j) => [[i, j]]) {
  for (let pass = 0; pass < 40; pass++) {
    const seen = new Uint8Array(g.w * g.h);
    const q = [[si, sj]]; seen[sj * g.w + si] = 1;
    while (q.length) {
      const [i, j] = q.pop();
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= g.w || nj >= g.h || seen[nj * g.w + ni] || SOLID.has(g.get(ni, nj))) continue;
        seen[nj * g.w + ni] = 1; q.push([ni, nj]);
      }
    }
    let lone = null;
    for (let j = 0; j < g.h && !lone; j++) for (let i = 0; i < g.w; i++) {
      if (!SOLID.has(g.get(i, j)) && !seen[j * g.w + i]) { lone = [i, j]; break; }
    }
    if (!lone) return true;
    // walk from the lone tile toward the start, opening solid tiles (water becomes a bridge)
    // the corridor is 2 tiles wide (a 1-tile gap is too tight for bodies to steer through)
    let [i, j] = lone;
    const open = (a, b) => {
      for (const [x, y] of mirror(a, b)) { const v = g.get(x, y); if (SOLID.has(v) && x > 0 && y > 0 && x < g.w - 1 && y < g.h - 1) g.set(x, y, v === 'w' ? '=' : '.'); }
    };
    while (!seen[j * g.w + i]) {
      const horiz = Math.abs(si - i) > Math.abs(sj - j);
      if (horiz) i += Math.sign(si - i); else j += Math.sign(sj - j);
      open(i, j);
      if (horiz) open(i, j + 1); else open(i + 1, j);
    }
  }
  return false;
}

function addRiver(g, R, horizontal) {
  // a winding river across the map with bridges
  const n = horizontal ? g.w : g.h;
  let c = (horizontal ? g.h : g.w) * (0.3 + R() * 0.15);
  for (let k = 0; k < n; k++) {
    c += (R() - 0.5) * 0.8;
    for (let d = 0; d < 2; d++) {
      const i = horizontal ? k : Math.round(c) + d, j = horizontal ? Math.round(c) + d : k;
      if (g.get(i, j) !== '#') g.set(i, j, 'w');
    }
    // bridges are 2 tiles wide so a body (≈1 m) crosses comfortably
    if (k % 7 === 4) for (const kk of [k - 1, k]) for (let d = -1; d < 3; d++) { const i = horizontal ? kk : Math.round(c) + d, j = horizontal ? Math.round(c) + d : kk; if (g.get(i, j) === 'w' || g.get(i, j) === '#') g.set(i, j, '='); }
  }
}

// ---------------------------------------------------------------- public API
/**
 * @param {'desert'|'lab'|'forest'|'frozen'} theme
 * @param {'showdown'|'teams'|'boss'|'arena'} layout
 */
export function generateMap(theme, layout) {
  if (!THEMES[theme]) throw new Error(`Unknown theme ${theme}`);
  const seed = [...`${theme}-${layout}`].reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
  const R = rng(seed);
  let g, spawns = [], objectives = {};

  if (layout === 'showdown') {
    const n = 40;
    g = new Grid(n, n);
    paintQuadrant(g, R, theme, 1, 1, n / 2 - 1, n / 2 - 1, 1.6);
    if (THEMES[theme].water) g.blob(n / 2 - 6, n / 2 - 9, 2.2, 'w', R, new Set(['.', 'g']));
    rotate4(g);
    g.rect(n / 2 - 2, n / 2 - 2, 4, 4, '.');
    // 10 spawns on a ring; 4-fold symmetric positions + 2 at diagonals
    const ring = 16;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.2;
      const i = Math.round(n / 2 + Math.cos(a) * ring), j = Math.round(n / 2 + Math.sin(a) * ring);
      clearAround(g, i, j, 1.6);
      spawns.push({ i, j });
    }
    // crystal boxes: 3 per quadrant, symmetric
    const boxes = [];
    for (const [bi, bj] of [[9, 10], [14, 5], [6, 15]]) {
      for (const [i, j] of [[bi, bj], [n - 1 - bj, bi], [n - 1 - bi, n - 1 - bj], [bj, n - 1 - bi]]) { clearAround(g, i, j, 1); boxes.push({ i, j }); }
    }
    objectives.crystalBoxes = boxes;
    ensureConnected(g, n / 2, n / 2, (i, j) => [[i, j], [n - 1 - j, i], [n - 1 - i, n - 1 - j], [j, n - 1 - i]]);
  } else if (layout === 'teams') {
    const w = 26, h = 34;
    g = new Grid(w, h);
    paintQuadrant(g, R, theme, 1, 1, w - 2, h / 2 - 1, 1.4);
    if (THEMES[theme].water) addRiver(g, R, true);
    // everything is placed in point-symmetric pairs (i,j) ↔ (w-1-i, h-1-j) so both teams get the same map
    const mir = (i, j) => [[i, j], [w - 1 - i, h - 1 - j]];
    const clearSym = (i, j, r) => { clearAround(g, i, j, r); clearAround(g, w - 1 - i, h - 1 - j, r); };
    rotate180(g);
    for (const [i, j] of [[w / 2 - 4, h - 3], [w / 2 - 1, h - 2], [w / 2 + 2, h - 3]]) { clearSym(i, j, 1.5); spawns.push({ i, j, team: 0 }); }
    for (const s of spawns.slice()) spawns.push({ i: w - 1 - s.i, j: h - 1 - s.j, team: 1 });
    // objectives: centre mine / control zones (the centre of a 26×34 grid is between tiles 12 and 13)
    clearSym(w / 2 - 0.5, h / 2 - 0.5, 2.6);
    objectives.center = { i: w / 2 - 0.5, j: h / 2 - 0.5 };
    objectives.zones = [{ i: w / 2 - 0.5, j: h / 2 - 0.5 }, { i: 4, j: h / 2 + 2 }, { i: w - 5, j: h / 2 - 3 }];
    for (const z of objectives.zones) clearSym(z.i, z.j, 2);
    ensureConnected(g, Math.floor(w / 2), Math.floor(h / 2), mir);
  } else if (layout === 'boss') {
    const n = 30;
    g = new Grid(n, n);
    for (const [i, j] of [[6, 7], [n - 8, 7], [6, n - 9], [n - 8, n - 9]]) g.rect(i, j, 2, 2, '#');
    for (const [i, j] of [[3, 14], [n - 5, 14]]) g.rect(i, j, 2, 3, 'X');
    for (const [i, j] of [[2, 2], [n - 4, 2], [2, n - 4], [n - 4, n - 4]]) g.blob(i + 1, j + 1, 1.8, 'g', R);
    spawns = [{ i: n / 2 - 3, j: n - 4, team: 0 }, { i: n / 2, j: n - 3, team: 0 }, { i: n / 2 + 3, j: n - 4, team: 0 }];
    objectives.boss = { i: n / 2, j: 9 };
    ensureConnected(g, n / 2, n / 2);
  } else if (layout === 'arena') {
    // Arena Infinita: square pit, the hero starts in the middle; pillars and crates for cover, bushes in the corners
    const n = 28;
    g = new Grid(n, n);
    for (const [i, j] of [[7, 7], [n - 9, 7], [7, n - 9], [n - 9, n - 9]]) g.rect(i, j, 2, 2, '#');
    for (const [i, j, w, h] of [[n / 2 - 1, 4, 2, 1], [n / 2 - 1, n - 5, 2, 1], [4, n / 2 - 1, 1, 2], [n - 5, n / 2 - 1, 1, 2]]) g.rect(i, j, w, h, 'X');
    for (const [i, j] of [[2, 2], [n - 4, 2], [2, n - 4], [n - 4, n - 4]]) g.blob(i + 1, j + 1, 1.7, 'g', R);
    spawns = [{ i: n / 2, j: n / 2, team: 0 }];
    objectives.center = { i: n / 2, j: n / 2 };
    ensureConnected(g, n / 2, n / 2);
  } else {
    throw new Error(`Unknown layout ${layout}`);
  }
  return finalizeMap(g, theme, layout, spawns, objectives);
}

function finalizeMap(g, theme, layout, spawns, objectives) {
  const ox = -g.w / 2, oz = -g.h / 2;
  const toWorld = ({ i, j, ...rest }) => ({ x: ox + i + 0.5, z: oz + j + 0.5, ...rest });
  const map = {
    id: `${theme}-${layout}`, theme, layout, name: THEMES[theme].name,
    w: g.w, h: g.h, ox, oz, tiles: g.t,
    bounds: { minX: ox, maxX: ox + g.w, minZ: oz, maxZ: oz + g.h },
    spawns: spawns.map(toWorld),
    objectives: Object.fromEntries(Object.entries(objectives).map(([k, v]) => [k, Array.isArray(v) ? v.map(toWorld) : toWorld(v)])),
  };
  return attachMapHelpers(map);
}

/** Adds lookup helpers used by the simulation (bushes), the bots (nav) and the view. */
export function attachMapHelpers(map) {
  map.tileAt = (x, z) => {
    const i = Math.floor(x - map.ox), j = Math.floor(z - map.oz);
    if (i < 0 || j < 0 || i >= map.w || j >= map.h) return '#';
    return map.tiles[j][i];
  };
  map.isBush = (x, z) => map.tileAt(x, z) === 'g';
  map.tileCenter = (i, j) => ({ x: map.ox + i + 0.5, z: map.oz + j + 0.5 });
  map.count = (v) => map.tiles.reduce((n, row) => n + row.filter((t) => t === v).length, 0);
  return map;
}

/** Collision world from tiles: wall runs merged into boxes, each destructible tile its own box. */
export function buildWorldFromTiles(map) {
  const world = new CollisionWorld(map.bounds);
  for (let j = 0; j < map.h; j++) {
    let i = 0;
    while (i < map.w) {
      const v = map.tiles[j][i];
      if (v === '#' || v === 'w') {
        let k = i;
        while (k < map.w && map.tiles[j][k] === v) k++;
        world.addBox(map.ox + i, map.ox + k, map.oz + j, map.oz + j + 1, { id: `${v === '#' ? 'wall' : 'water'}_${i}_${j}`, blocksProjectiles: v === '#' });
        i = k;
        continue;
      }
      const x = map.ox + i + 0.5, z = map.oz + j + 0.5;
      if (v === 'X') world.addBox(x - 0.48, x + 0.48, z - 0.48, z + 0.48, { id: `x_${i}_${j}`, destructible: true });
      if (v === 'T') world.addCircle(x, z, 0.42, { id: `t_${i}_${j}` });
      if (v === 'R') world.addCircle(x, z, 0.45, { id: `r_${i}_${j}` });
      i++;
    }
  }
  return world;
}

/** Converts a destroyed collider id back to a floor tile (keeps nav and bushes in sync). */
export function clearDestroyedTile(map, id) {
  const m = /^x_(\d+)_(\d+)$/.exec(id);
  if (!m) return false;
  map.tiles[+m[2]][+m[1]] = '.';
  return true;
}
