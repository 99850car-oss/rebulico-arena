// Effects/WorldFx — persistent things on the ground: ability zones, meteor and boss warnings,
// collectible crystals, temporary ice walls, Domination areas, the crystal mine and the poison gas.
import * as THREE from 'three';
import { toon, outlineMaterial, place, cone, cylinder, lathe } from './ToonKit.js';

const ZONE_LOOK = {
  storm: { color: 0x6a8cff, edge: 0x9ff8ff },
  blizzard: { color: 0xbfe8ff, edge: 0xffffff },
  smoke: { color: 0x5a3a8a, edge: 0xb36bff },
  fire: { color: 0xff6a1a, edge: 0xffd23f },
  heal: { color: 0x5fe07a, edge: 0xd8ffb0 },
};

function decal(radius, color, opacity, inner = 0) {
  const g = inner > 0 ? new THREE.RingGeometry(inner, radius, 48) : new THREE.CircleGeometry(radius, 48);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.renderOrder = 1;
  return m;
}

export class WorldFx {
  constructor(scene, effects) {
    this.scene = scene;
    this.effects = effects;
    this.root = new THREE.Group();
    this.root.name = 'worldFx';
    scene.add(this.root);
    this.zones = new Map();
    this.warnings = [];
    this.pickups = new Map();
    this.walls = [];
    this.objectives = null;
    this.gas = null;
    this.t = 0;
    const crystalGeo = place(new THREE.OctahedronGeometry(0.22, 0), [0, 0, 0], [0, 0, 0], [0.8, 1.35, 0.8]);
    this.pickupGeo = crystalGeo;
    this.pickupMats = { power: toon(0x5fffa0, { emissive: 0x1f7a4a }), gem: toon(0xc77dff, { emissive: 0x4a1f7a }) };
    this.outline = outlineMaterial(0.03);
    this.iceGeo = place(new THREE.OctahedronGeometry(0.42, 0), [0, 0.55, 0], [0, 0, 0], [0.8, 1.6, 0.8]);
    this.iceMat = toon(0xbff0ff, { emissive: 0x2a5a7a, transparent: true, opacity: 0.88 });
    this.meteorGeo = new THREE.IcosahedronGeometry(0.55, 1);
    this.meteorMat = toon(0x7a3a2a, { emissive: 0xff4a12 });
  }

  // ----------------------------------------------------------------- ability zones
  addZone(z) {
    const look = ZONE_LOOK[z.type] ?? ZONE_LOOK.storm;
    const g = new THREE.Group();
    g.position.set(z.x, 0.04, z.z);
    const fill = decal(z.radius, look.color, 0.28);
    const edge = decal(z.radius, look.edge, 0.8, z.radius - 0.12);
    g.add(fill, edge);
    if (z.type === 'storm') { const cloud = decal(z.radius * 0.9, 0x2a2f4a, 0.35); cloud.position.y = 2.6; g.add(cloud); }
    this.root.add(g);
    this.zones.set(z.id, { z, g, look, t: 0 });
  }

  removeZone(id) {
    const e = this.zones.get(id);
    if (!e) return;
    e.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    e.g.removeFromParent();
    this.zones.delete(id);
  }

  zoneTick(z) {
    const e = this.zones.get(z.id);
    if (!e) return;
    const fx = this.effects;
    if (z.type === 'storm') for (let k = 0; k < 2; k++) {
      const a = Math.random() * 6.28, r = Math.random() * z.radius;
      fx.lightning({ x: z.x + Math.cos(a) * r, z: z.z + Math.sin(a) * r + 0.01 }, { x: z.x + Math.cos(a) * r, z: z.z + Math.sin(a) * r }, 0xbff8ff);
      fx.ring(z.x + Math.cos(a) * r, z.z + Math.sin(a) * r, 0.1, 0.7, 0.2, 0x9ff8ff, 0.07);
    }
    if (z.type === 'heal') for (let k = 0; k < 4; k++) { const a = Math.random() * 6.28, r = Math.random() * z.radius; fx.heal(z.x + Math.cos(a) * r, z.z + Math.sin(a) * r); }
  }

  // ----------------------------------------------------------------- warnings (meteors, boss telegraphs)
  warn(shape, data, delay, color = 0xff3b3b, meteor = false) {
    const g = new THREE.Group();
    let fill;
    if (shape === 'circle') {
      g.add(decal(data.r, color, 0.18));
      fill = decal(data.r, color, 0.45);
      g.add(decal(data.r, color, 0.9, data.r - 0.08));
      g.position.set(data.x, 0.05, data.z);
    } else {
      const len = Math.hypot(data.x2 - data.x1, data.z2 - data.z1);
      const geo = new THREE.PlaneGeometry(data.w, len); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, len / 2);
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false })));
      const g2 = geo.clone();
      fill = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false }));
      g.position.set(data.x1, 0.05, data.z1);
      g.rotation.y = Math.atan2(data.x2 - data.x1, data.z2 - data.z1);
    }
    g.add(fill);
    let rock = null;
    if (meteor) { rock = new THREE.Mesh(this.meteorGeo, this.meteorMat); rock.castShadow = true; this.root.add(rock); }
    this.root.add(g);
    this.warnings.push({ g, fill, t: 0, delay, shape, data, rock });
  }

  // ----------------------------------------------------------------- pickups
  addPickup(p) {
    const m = new THREE.Mesh(this.pickupGeo, this.pickupMats[p.type] ?? this.pickupMats.power);
    const h = new THREE.Mesh(this.pickupGeo, this.outline);
    const g = new THREE.Group(); g.add(m, h);
    g.position.set(p.x, 0.6, p.z);
    g.userData.phase = Math.random() * 6;
    this.root.add(g);
    this.pickups.set(p.id, g);
  }
  removePickup(id) { const g = this.pickups.get(id); if (g) { g.removeFromParent(); this.pickups.delete(id); } }

  // ----------------------------------------------------------------- ice walls
  iceWall(e) {
    const g = new THREE.Group();
    const n = Math.round(e.length / 0.5);
    for (let i = 0; i <= n; i++) {
      const u = -e.length / 2 + (i / n) * e.length;
      const m = new THREE.Mesh(this.iceGeo, this.iceMat);
      m.position.set(e.x + e.px * u, 0, e.z + e.pz * u);
      m.rotation.y = Math.random() * 3; m.scale.y = 0.8 + Math.random() * 0.5;
      m.castShadow = true;
      g.add(m);
    }
    this.root.add(g);
    this.walls.push({ g, x: e.x, z: e.z, t: 0, dur: e.duration, melting: false });
    this.effects.burst(e.x, 0.6, e.z, 14, { speed: 2, up: 2, life: 0.5, s0: 0.12, s1: 0, color: 0xffffff, color2: 0x8fe3ff, drag: 2 });
  }
  iceWallEnd(e) {
    const w = this.walls.find((q) => Math.abs(q.x - e.x) < 0.01 && Math.abs(q.z - e.z) < 0.01 && !q.melting);
    if (w) { w.melting = true; w.t = 0; this.effects.burst(e.x, 0.6, e.z, 12, { speed: 1.5, up: 1, life: 0.6, s0: 0.12, s1: 0, color: 0xe8fdff, color2: 0x8fe3ff, drag: 2 }); }
  }

  // ----------------------------------------------------------------- mode objectives
  setObjectives(kind, data) {
    this.objectives = { kind, items: [] };
    if (kind === 'domination') {
      for (const z of data) {
        const g = new THREE.Group(); g.position.set(z.x, 0.04, z.z);
        const base = decal(z.radius, 0xffffff, 0.15);
        const edge = decal(z.radius, 0xffffff, 0.9, z.radius - 0.15);
        const prog = decal(z.radius - 0.2, 0xffffff, 0.35);
        const flag = new THREE.Mesh(cylinder(0.05, 0.05, 2.2, [0, 1.1, 0]), toon(0xdddddd));
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshToonMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
        banner.position.set(0.36, 1.95, 0);
        g.add(base, edge, prog, flag, banner);
        this.root.add(g);
        this.objectives.items.push({ z, g, edge, prog, banner });
      }
    } else if (kind === 'mine') {
      const g = new THREE.Group(); g.position.set(data.x, 0, data.z);
      g.add(new THREE.Mesh(lathe([[0.001, 0.3], [0.9, 0.3], [1.1, 0.1], [1.2, 0], [0.001, 0]]), toon(0x5a4a6a)));
      for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.28; const c = new THREE.Mesh(cone(0.14, 0.6, [Math.cos(a) * 0.7, 0.55, Math.sin(a) * 0.7], [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3]), toon(0xc77dff, { emissive: 0x3a1a5a })); g.add(c); }
      this.root.add(g);
      this.objectives.items.push({ g });
    }
  }

  updateObjectives(mode) {
    if (!this.objectives || this.objectives.kind !== 'domination') return;
    for (const it of this.objectives.items) {
      const v = it.z.value, col = it.z.owner === 'blue' ? 0x3a8bff : it.z.owner === 'red' ? 0xff4a4a : v > 0 ? 0x8ab8ff : v < 0 ? 0xff9a9a : 0xffffff;
      it.edge.material.color.set(col); it.banner.material.color.set(col);
      it.prog.scale.setScalar(Math.max(0.01, Math.abs(v)));
      it.prog.material.color.set(v >= 0 ? 0x3a8bff : 0xff4a4a);
    }
  }

  setGas(enabled) {
    if (!enabled || this.gas) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0x6bd66b, transparent: true, opacity: 0.38, depthWrite: false });
    const geo = new THREE.BoxGeometry(1, 2.2, 1); geo.translate(0, 1.1, 0);
    this.gas = { mat, geo, sides: [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(geo, mat); m.renderOrder = 5; this.root.add(m); return m; }) };
  }

  updateGas(rect, bounds, dt) {
    if (!this.gas) return;
    const big = 30, [w, e, n, s] = this.gas.sides;
    const W = bounds.maxX - bounds.minX + big * 2;
    w.position.set((bounds.minX - big + rect.minX) / 2, 0, 0); w.scale.set(Math.max(0.01, rect.minX - bounds.minX + big), 1, W);
    e.position.set((rect.maxX + bounds.maxX + big) / 2, 0, 0); e.scale.set(Math.max(0.01, bounds.maxX + big - rect.maxX), 1, W);
    n.position.set((rect.minX + rect.maxX) / 2, 0, (bounds.minZ - big + rect.minZ) / 2); n.scale.set(rect.maxX - rect.minX, 1, Math.max(0.01, rect.minZ - bounds.minZ + big));
    s.position.set((rect.minX + rect.maxX) / 2, 0, (rect.maxZ + bounds.maxZ + big) / 2); s.scale.set(rect.maxX - rect.minX, 1, Math.max(0.01, bounds.maxZ + big - rect.maxZ));
    if (Math.random() < dt * 20) {
      const side = Math.floor(Math.random() * 4);
      const t = Math.random();
      const x = side < 2 ? (side ? rect.maxX : rect.minX) : rect.minX + t * (rect.maxX - rect.minX);
      const z = side >= 2 ? (side === 3 ? rect.maxZ : rect.minZ) : rect.minZ + t * (rect.maxZ - rect.minZ);
      this.effects.emit({ x, y: 0.5 + Math.random(), z, vy: 0.3, life: 1.4, s0: 0.3, s1: 0.6, color: 0x8fe08f, color2: 0x4a9a4a, drag: 1 });
    }
  }

  // ----------------------------------------------------------------- update
  update(dt) {
    this.t += dt;
    for (const e of this.zones.values()) {
      e.t += dt;
      const z = e.z;
      e.g.children[1].scale.setScalar(1 + 0.03 * Math.sin(e.t * 6));
      const fade = Math.min(1, (z.duration - z.t) / 0.4);
      e.g.children[0].material.opacity = 0.28 * fade;
      if (Math.random() < dt * 10) {
        const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.radius;
        const x = z.x + Math.cos(a) * r, zz = z.z + Math.sin(a) * r;
        if (z.type === 'blizzard') this.effects.emit({ x, y: 2, z: zz, vx: Math.cos(e.t * 2) * 2, vy: -1.5, vz: Math.sin(e.t * 2) * 2, life: 1, s0: 0.07, s1: 0.03, color: 0xffffff, color2: 0xbfe8ff, drag: 0.5 });
        else if (z.type === 'fire') this.effects.flame(x, 0.2, zz);
        else if (z.type === 'smoke') this.effects.emit({ x, y: 0.3, z: zz, vx: (Math.random() - 0.5) * 0.8, vy: 0.5, vz: (Math.random() - 0.5) * 0.8, life: 1.4, s0: 0.35, s1: 0.8, color: 0x6a4f8f, color2: 0x2a1f3a, drag: 1.2 });
        else if (z.type === 'heal') this.effects.emit({ x, y: 0.2, z: zz, vy: 1.2, life: 0.8, s0: 0.08, s1: 0, color: 0xd8ffb0, color2: 0x5fe07a, drag: 1 });
      }
    }
    for (let i = this.warnings.length - 1; i >= 0; i--) {
      const w = this.warnings[i];
      w.t += dt;
      const k = Math.min(1, w.t / w.delay);
      if (w.shape === 'circle') w.fill.scale.setScalar(Math.max(0.01, k));
      else w.fill.scale.set(1, 1, Math.max(0.01, k));
      if (w.data.follow) w.g.position.set(w.data.follow.pos.x, 0.05, w.data.follow.pos.z);
      if (w.rock) { w.rock.position.set(w.data.x + (1 - k) * 4, 0.5 + (1 - k) * 14, w.data.z - (1 - k) * 3); w.rock.rotation.x += dt * 4; }
      if (w.t >= w.delay) {
        w.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
        w.g.removeFromParent();
        w.rock?.removeFromParent();
        this.warnings.splice(i, 1);
      }
    }
    for (const g of this.pickups.values()) {
      g.rotation.y += dt * 2;
      g.position.y = 0.6 + Math.sin(this.t * 3 + g.userData.phase) * 0.12;
    }
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.t += dt;
      if (!w.melting) { const k = Math.min(1, w.t / 0.2); w.g.scale.set(1, k, 1); }
      else { const k = 1 - w.t / 0.4; w.g.scale.set(1, Math.max(0.01, k), 1); if (k <= 0) { w.g.removeFromParent(); this.walls.splice(i, 1); } }
    }
    if (this.objectives?.kind === 'mine') this.objectives.items[0].g.rotation.y += dt * 0.3;
  }

  clear() {
    for (const id of [...this.zones.keys()]) this.removeZone(id);
    for (const w of this.warnings) { w.g.removeFromParent(); w.rock?.removeFromParent(); }
    this.warnings.length = 0;
    for (const id of [...this.pickups.keys()]) this.removePickup(id);
    for (const w of this.walls) w.g.removeFromParent();
    this.walls.length = 0;
  }

  dispose() {
    this.clear();
    this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose?.(); if (o.material !== this.iceMat) o.material.dispose?.(); } });
    this.pickupGeo.dispose(); this.iceGeo.dispose(); this.meteorGeo.dispose();
    this.iceMat.dispose(); this.meteorMat.dispose(); this.outline.dispose();
    for (const m of Object.values(this.pickupMats)) m.dispose();
    if (this.gas) { this.gas.geo.dispose(); this.gas.mat.dispose(); }
    this.root.removeFromParent();
  }
}
