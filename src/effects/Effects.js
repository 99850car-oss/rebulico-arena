// Effects/Effects — pooled, capped visual effects. Particles live in one InstancedMesh; projectiles,
// rings, slashes and lightning arcs are recycled meshes; one reusable point light. Nothing is allocated per shot.
import * as THREE from 'three';
import { toon, outlineMaterial, lathe, ellipsoid, mergeGeometries, cylinder, cone } from './ToonKit.js';
import { SkinFx } from './SkinFx.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// Projectile looks: geometry factory, colour, scale, trail colours, lob arc height
const STYLES = {
  shell: { geo: 'shell', color: 0xffb13b, emissive: 0x7a2c00, trail: [0xffe9a8, 0xff8a3a] },
  missile: { geo: 'shell', color: 0xff8a3a, emissive: 0x7a2c00, scale: 2.3, trail: [0xfff0b0, 0xff5a1a], smoke: true },
  bolt: { geo: 'orb', basic: 0x9ff8ff, scale: 1.1, trail: [0xffffff, 0x52f3ff] },
  wave: { geo: 'wave', basic: 0xc8e8ff, scale: 1, trail: [0xe9dcc0, 0x9aa3b5], ground: true },
  laser: { geo: 'beam', basic: 0xff5fe0, scale: 1, trail: [0xffffff, 0xff3df0] },
  laserBig: { geo: 'beam', basic: 0xffa3f5, scale: 1.6, trail: [0xffffff, 0xff3df0] },
  fireball: { geo: 'orb', basic: 0xffa63a, scale: 1.6, trail: [0xffe36b, 0xff3a1a], flame: true },
  seed: { geo: 'seed', color: 0x8ad04a, emissive: 0x2a4a10, scale: 1.3, trail: [0xd8ffb0, 0x6ab04a], lob: 2.2 },
  arrow: { geo: 'arrow', color: 0xbfefff, emissive: 0x2a5a7a, scale: 1, trail: [0xffffff, 0x8fe3ff] },
  root: { geo: 'orb', basic: 0x6ab04a, scale: 1.4, trail: [0xb8e08a, 0x4f7a2a] },
  dynamite: { geo: 'dynamite', color: 0xd9333f, emissive: 0x3a0808, scale: 1.2, trail: [0xffe36b, 0xff7a1c], lob: 2.0, spin: true },
  bomb: { geo: 'bomb', color: 0x2a2630, emissive: 0x000000, scale: 1.5, trail: [0xffe36b, 0xff5a1a], lob: 2.4, spin: true, smoke: true },
  energy: { geo: 'beam', basic: 0x4fc8ff, scale: 1.1, trail: [0xffffff, 0x3a8cff] },
  shuriken: { geo: 'shuriken', color: 0xb36bff, emissive: 0x3a1a6a, scale: 1, trail: [0xe0b8ff, 0x7a3aff], spin: true },
  moonShot: { geo: 'beam', basic: 0xffd23f, scale: 1.2, trail: [0xffffff, 0xb36bff] },
  crescent: { geo: 'crescent', basic: 0xc77dff, scale: 1, trail: [0xffffff, 0x9a4fff] },
};

export class Effects {
  constructor(scene, { maxParticles = 420 } = {}) {
    this.scene = scene;
    this.maxParticles = maxParticles;
    this.capacity = 700;
    this.root = new THREE.Group();
    this.root.name = 'effects';
    scene.add(this.root);
    this.disposables = [];

    const geo = new THREE.IcosahedronGeometry(1, 1);
    this.pMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), this.capacity);
    this.pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3), 3);
    this.pMesh.frustumCulled = false;
    this.pMesh.count = 0;
    this.root.add(this.pMesh);
    this.disposables.push(geo, this.pMesh.material);
    this.parts = [];
    for (let i = 0; i < this.capacity; i++) this.parts.push({ alive: false, color: new THREE.Color(), color2: new THREE.Color() });
    this.liveCount = 0;
    this.freeHint = 0;

    // rings (shockwaves, spawn, objectives)
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.75, 1, 40); ringGeo.rotateX(-Math.PI / 2);
    this.disposables.push(ringGeo);
    for (let i = 0; i < 20; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const r = new THREE.Mesh(ringGeo, mat); r.visible = false; r.renderOrder = 2;
      this.root.add(r); this.disposables.push(mat);
      this.rings.push({ mesh: r, t: 0, dur: 1, r0: 0.2, r1: 1, active: false });
    }

    // melee slash arcs
    this.slashes = [];
    const arcGeo = new THREE.RingGeometry(0.9, 1.0, 24, 1, -1.0, 2.0); arcGeo.rotateX(-Math.PI / 2);
    this.disposables.push(arcGeo);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(arcGeo, mat); m.visible = false; m.renderOrder = 3;
      this.root.add(m); this.disposables.push(mat);
      this.slashes.push({ mesh: m, t: 0, active: false });
    }

    // lightning arcs
    this.bolts = [];
    for (let i = 0; i < 10; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9 * 3), 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xbff8ff, transparent: true });
      const l = new THREE.Line(g, mat); l.visible = false; l.frustumCulled = false; l.renderOrder = 3;
      this.root.add(l); this.disposables.push(g, mat);
      this.bolts.push({ line: l, t: 0, active: false });
    }

    this.light = new THREE.PointLight(0xffa040, 0, 7, 1.6);
    this.light.position.set(0, 1.2, 0);
    this.root.add(this.light);
    this.lightLife = 0;

    this.buildProjectileGeos();
    this.shells = new Map();
    this.pools = new Map(); // style|fx → groups
    this.skinFx = new SkinFx(this); // themed shots / impacts / knock-outs for costumes and legendaries
  }

  buildProjectileGeos() {
    const G = {};
    G.shell = mergeGeometries([lathe([[0, -0.22], [0.1, -0.2], [0.12, -0.05], [0.11, 0.08], [0.06, 0.2], [0, 0.24]], [0, 0, 0], [Math.PI / 2, 0, 0])]);
    G.orb = new THREE.IcosahedronGeometry(0.16, 2);
    G.wave = (() => { const g = new THREE.TorusGeometry(0.6, 0.12, 6, 20, Math.PI * 0.9); g.rotateX(Math.PI / 2); g.rotateY(Math.PI * 0.05 - Math.PI / 2 + Math.PI); return g; })();
    G.beam = cylinder(0.06, 0.06, 0.7, [0, 0, 0], [Math.PI / 2, 0, 0]);
    G.seed = ellipsoid(0.14, [0, 0, 0], [1, 0.8, 1.3]);
    G.dynamite = mergeGeometries([cylinder(0.07, 0.07, 0.36, [-0.07, 0, 0], [Math.PI / 2, 0, 0]), cylinder(0.07, 0.07, 0.36, [0.07, 0, 0], [Math.PI / 2, 0, 0]), cylinder(0.07, 0.07, 0.36, [0, 0.11, 0], [Math.PI / 2, 0, 0]), cylinder(0.012, 0.012, 0.12, [0, 0.12, 0.22], [Math.PI / 2, 0, 0])]);
    G.bomb = mergeGeometries([new THREE.IcosahedronGeometry(0.2, 2), cylinder(0.06, 0.06, 0.08, [0, 0.21, 0]), cylinder(0.012, 0.012, 0.12, [0, 0.3, 0])]);
    G.shuriken = (() => { const sh = new THREE.Shape(); for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.07 : 0.24; if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }); g.center(); g.rotateX(Math.PI / 2); return g; })();
    G.crescent = (() => { const g = new THREE.TorusGeometry(0.55, 0.09, 6, 22, Math.PI * 1.1); g.rotateX(Math.PI / 2); g.rotateY(Math.PI / 2 - Math.PI * 0.55); return g; })();
    G.arrow = mergeGeometries([cylinder(0.025, 0.025, 0.7, [0, 0, -0.1], [Math.PI / 2, 0, 0]), cone(0.07, 0.18, [0, 0, 0.32], [Math.PI / 2, 0, 0])]);
    this.geos = G;
    this.outlineMat = outlineMaterial(0.03);
    this.disposables.push(...Object.values(G), this.outlineMat);
    this.matCache = new Map();
  }

  materialFor(style, fx) {
    const key = `${style}|${fx ?? ''}`;
    if (this.matCache.has(key)) return this.matCache.get(key);
    const st = STYLES[style] ?? STYLES.shell;
    const color = fx ?? st.basic ?? st.color;
    const mat = st.basic !== undefined || fx ? new THREE.MeshBasicMaterial({ color }) : toon(st.color, { emissive: st.emissive });
    this.matCache.set(key, mat);
    this.disposables.push(mat);
    return mat;
  }

  setMaxParticles(n) { this.maxParticles = Math.min(this.capacity, n); }

  // ------------------------------------------------------------------ particles
  emit(o) {
    if (this.liveCount >= this.maxParticles) return null;
    let p = null;
    for (let k = 0; k < this.capacity; k++) {
      const i = (this.freeHint + k) % this.capacity;
      if (!this.parts[i].alive) { p = this.parts[i]; this.freeHint = i + 1; break; }
    }
    if (!p) return null;
    p.alive = true; this.liveCount++;
    p.x = o.x; p.y = o.y; p.z = o.z;
    p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0;
    p.life = 0; p.max = o.life ?? 0.5;
    p.s0 = o.s0 ?? 0.15; p.s1 = o.s1 ?? 0;
    p.g = o.g ?? 0; p.drag = o.drag ?? 2;
    p.color.set(o.color ?? 0xffffff);
    p.color2.set(o.color2 ?? o.color ?? 0xffffff);
    p.stretch = o.stretch ?? 0;
    return p;
  }

  burst(x, y, z, n, o) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (o.speed ?? 2) * (0.5 + Math.random());
      this.emit({ x, y, z, vx: Math.cos(a) * sp, vy: (o.up ?? 1) * (0.5 + Math.random()), vz: Math.sin(a) * sp, ...o });
    }
  }

  muzzleFlash(pos, dx, dz, scale = 1, fx = null) {
    const c1 = fx ?? 0xfff3a0, c2 = fx ?? 0xff7a1c;
    for (let i = 0; i < 7 * scale; i++) {
      const a = (Math.random() - 0.5) * 0.9, sp = (3 + Math.random() * 4) * Math.sqrt(scale);
      const c = Math.cos(a), s = Math.sin(a);
      this.emit({ x: pos.x, y: pos.y, z: pos.z, vx: (dx * c + dz * s) * sp, vy: Math.random() * 1.2, vz: (-dx * s + dz * c) * sp,
        life: 0.12 + Math.random() * 0.08, s0: (0.14 + Math.random() * 0.08) * scale, s1: 0, color: c1, color2: c2, drag: 9 });
    }
    this.emit({ x: pos.x + dx * 0.1, y: pos.y, z: pos.z + dz * 0.1, life: 0.07 * scale, s0: 0.28 * scale, s1: 0.1, color: 0xffffff, color2: c1 });
    this.flashLight(pos.x, pos.y, pos.z, fx ?? 0xffb040, 3 * scale, 0.07 * scale);
    if (scale > 1.5) this.ring(pos.x, pos.z, 0.2, 1.2, 0.3, 0xfff0b0, 0.1);
  }

  explosion(x, z, radius = 1, y = 0.75, fx = null) {
    const hot = fx ?? 0xfff0a0, warm = fx ? new THREE.Color(fx).multiplyScalar(0.7).getHex() : 0xff5a1a;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4, sp = 1.5 + Math.random() * 2.5;
      this.emit({ x, y: y * 0.7, z, vx: Math.cos(a) * sp, vy: 1.5 + Math.random() * 2.5, vz: Math.sin(a) * sp,
        life: 0.3 + Math.random() * 0.2, s0: 0.26 + Math.random() * 0.18 * radius, s1: 0, color: hot, color2: warm, drag: 4, g: -2 });
    }
    this.burst(x, 0.4, z, 6, { speed: 1, life: 0.6, s0: 0.2, s1: 0.32, color: 0x6b6476, color2: 0xb7b0c0, drag: 2.5 });
    this.burst(x, y * 0.7, z, 8, { speed: 6, up: 4, life: 0.35, s0: 0.06, s1: 0, color: 0xffffff, color2: hot, drag: 3, g: -14, stretch: 0.06 });
    this.ring(x, z, 0.2, radius * 1.35, 0.32, hot, 0.06);
    this.flashLight(x, 1.0, z, fx ?? 0xff8a30, 8, 0.18);
  }

  bigExplosion(x, z, radius, fx = null) {
    this.explosion(x, z, radius * 0.8, 0.6, fx);
    const hot = fx ?? 0xfff7c0, warm = fx ? new THREE.Color(fx).multiplyScalar(0.6).getHex() : 0xff4a12;
    this.burst(x, 0.5, z, 20, { speed: 4, up: 3.5, life: 0.55, s0: 0.45, s1: 0, color: hot, color2: warm, drag: 3.5, g: -3 });
    this.burst(x, 0.3, z, 10, { speed: 1.2, life: 1.3, s0: 0.3, s1: 0.55, color: 0x4f4858, color2: 0xa8a0b4, drag: 1.8 });
    this.ring(x, z, 0.3, radius * 1.25, 0.45, 0xffe08a, 0.07);
    this.ring(x, z, 0.2, radius * 0.8, 0.3, 0xffffff, 0.09);
    this.flashLight(x, 1.2, z, fx ?? 0xff7a20, 16, 0.3);
  }

  impact(style, x, z, fx) {
    const st = STYLES[style] ?? STYLES.shell;
    if (style === 'shell' || style === 'missile') return;
    const [a, b] = st.trail;
    this.burst(x, 0.8, z, 10, { speed: 3, up: 2, life: 0.3, s0: 0.12, s1: 0, color: fx ?? a, color2: fx ?? b, drag: 4, g: -6 });
    this.ring(x, z, 0.1, style === 'wave' ? 1.4 : 0.8, 0.22, fx ?? b, 0.07);
  }

  hitSparks(x, z, y = 1.0) {
    this.burst(x, y, z, 8, { speed: 4, up: 2.5, life: 0.22, s0: 0.08, s1: 0, color: 0xffffff, color2: 0xfff07a, drag: 5, g: -8, stretch: 0.05 });
  }

  dust(x, z, vx, vz) {
    for (let i = 0; i < 3; i++) {
      this.emit({ x: x + (Math.random() - 0.5) * 0.15, y: 0.06, z: z + (Math.random() - 0.5) * 0.15,
        vx: -vx * 0.12 + (Math.random() - 0.5) * 0.6, vy: 0.5 + Math.random() * 0.4, vz: -vz * 0.12 + (Math.random() - 0.5) * 0.6,
        life: 0.4 + Math.random() * 0.15, s0: 0.07, s1: 0.16, color: 0xe9dcc0, color2: 0xcbbd9e, drag: 4 });
    }
  }

  poof(x, z, tint = 0xd9d0f0) {
    this.burst(x, 0.5, z, 16, { speed: 2, up: 2, life: 0.6, s0: 0.25, s1: 0, color: 0xffffff, color2: tint, drag: 3.5 });
    const stars = [0xffd23f, 0x52f3ff, 0xff6b9a, 0x9bff6b];
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 2;
      this.emit({ x, y: 0.8, z, vx: Math.cos(a) * sp, vy: 3 + Math.random() * 2, vz: Math.sin(a) * sp, life: 0.7, s0: 0.09, s1: 0.04, color: stars[i % 4], drag: 1.5, g: -9 });
    }
  }

  castBurst(x, y, z, color) {
    this.burst(x, y, z, 14, { speed: 2.5, up: 2, life: 0.45, s0: 0.12, s1: 0, color: 0xffffff, color2: color, drag: 3 });
    this.ring(x, z, 0.3, 1.4, 0.35, color, 0.08);
  }

  flame(x, y, z) { this.emit({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, vy: 1.6, life: 0.4, s0: 0.12, s1: 0, color: 0xffe36b, color2: 0xff3a1a, drag: 1 }); }
  frost(x, y, z) { this.emit({ x: x + (Math.random() - 0.5) * 0.6, y, z: z + (Math.random() - 0.5) * 0.6, vy: -0.4, life: 0.6, s0: 0.06, s1: 0.02, color: 0xffffff, color2: 0x8fe3ff, drag: 1 }); }
  spark(x, y, z, c) { const a = Math.random() * 6.28; this.emit({ x, y, z, vx: Math.cos(a) * 2, vy: 1 + Math.random(), vz: Math.sin(a) * 2, life: 0.18, s0: 0.05, s1: 0, color: 0xffffff, color2: c, drag: 3, stretch: 0.05 }); }
  afterimage(x, y, z, c) { this.emit({ x, y: y + (Math.random() - 0.5) * 0.8, z, life: 0.25, s0: 0.22, s1: 0, color: c, color2: 0xffffff, drag: 1 }); }

  debris(x, z, color = 0xd99a55, color2 = 0x9a5f2c) {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, sp = 2.5 + Math.random() * 3.5;
      this.emit({ x: x + (Math.random() - 0.5) * 0.6, y: 0.4 + Math.random() * 0.5, z: z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * sp, vy: 3 + Math.random() * 4, vz: Math.sin(a) * sp, life: 0.8 + Math.random() * 0.4, s0: 0.1 + Math.random() * 0.08, s1: 0.06, color: i % 3 ? color : color2, drag: 1.2, g: -16, stretch: 0.03 });
    }
    this.burst(x, 0.2, z, 6, { speed: 1.4, up: 0.6, life: 0.7, s0: 0.2, s1: 0.4, color: 0xe9dcc0, color2: 0xcbbd9e, drag: 2.5 });
  }

  shieldBreak(x, z) {
    this.burst(x, 1.0, z, 16, { speed: 3, up: 2, life: 0.4, s0: 0.09, s1: 0, color: 0xffd27a, color2: 0xffffff, drag: 3, g: -6, stretch: 0.04 });
    this.ring(x, z, 0.8, 1.6, 0.3, 0xffb24a, 0.1);
  }

  superReadyBurst(x, z) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.emit({ x: x + Math.cos(a) * 0.6, y: 0.2, z: z + Math.sin(a) * 0.6, vx: Math.cos(a) * 0.5, vy: 3.2, vz: Math.sin(a) * 0.5, life: 0.55, s0: 0.1, s1: 0, color: 0xffe14a, color2: 0xffffff, drag: 1.5 });
    }
    this.ring(x, z, 0.3, 1.1, 0.4, 0xffd23f, 0.06);
  }

  heal(x, z) { this.burst(x, 0.6, z, 4, { speed: 0.6, up: 2.2, life: 0.7, s0: 0.1, s1: 0, color: 0xb8ffb0, color2: 0x4fd86a, drag: 1 }); }

  spawnRing(pos) {
    this.ring(pos.x, pos.z, 0.2, 1.3, 0.5, 0x7ff6ff, 0.05);
    this.ring(pos.x, pos.z, 0.1, 0.9, 0.35, 0xffffff, 0.07);
  }

  ring(x, z, r0, r1, dur, color, y = 0.06) {
    const r = this.rings.find((q) => !q.active) ?? this.rings[0];
    Object.assign(r, { active: true, t: 0, dur, r0, r1 });
    r.mesh.material.color.set(color);
    r.mesh.position.set(x, y, z);
    r.mesh.visible = true;
  }

  slash(x, z, yaw, index, color, range) {
    const s = this.slashes.find((q) => !q.active) ?? this.slashes[0];
    s.active = true; s.t = 0;
    s.mesh.material.color.set(color);
    s.mesh.position.set(x, 0.85 + index * 0.08, z);
    s.mesh.rotation.set(0, yaw + Math.PI / 2 + (index % 2 ? 0.3 : -0.3), (index % 2 ? 0.25 : -0.25));
    s.mesh.scale.setScalar(range * 0.9);
    s.mesh.visible = true;
    this.burst(x + Math.sin(yaw) * range * 0.7, 0.9, z + Math.cos(yaw) * range * 0.7, 5, { speed: 2, up: 1, life: 0.2, s0: 0.07, s1: 0, color: 0xffffff, color2: color, drag: 4 });
  }

  lightning(a, b, color = 0xbff8ff) {
    const bo = this.bolts.find((q) => !q.active) ?? this.bolts[0];
    bo.active = true; bo.t = 0;
    const pos = bo.line.geometry.attributes.position;
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, j = k === 0 || k === 8 ? 0 : 0.35;
      pos.setXYZ(k, a.x + (b.x - a.x) * t + (Math.random() - 0.5) * j, 1.0 + (Math.random() - 0.5) * j, a.z + (b.z - a.z) * t + (Math.random() - 0.5) * j);
    }
    pos.needsUpdate = true;
    bo.line.material.color.set(color);
    bo.line.visible = true;
    this.spark(b.x, 1, b.z, color);
  }

  flashLight(x, y, z, color, intensity, life) {
    this.light.position.set(x, y, z);
    this.light.color.set(color);
    this.light.intensity = intensity;
    this.lightLife = life; this.lightMax = life; this.lightPeak = intensity;
  }

  // ------------------------------------------------------------------ projectiles
  acquireShell(style, fx) {
    const key = `${style}|${fx ?? ''}`;
    let pool = this.pools.get(key);
    if (!pool) { pool = []; this.pools.set(key, pool); }
    let g = pool.pop();
    if (!g) {
      const st = STYLES[style] ?? STYLES.shell;
      g = new THREE.Group();
      const geo = this.geos[st.geo];
      const body = new THREE.Mesh(geo, this.materialFor(style, fx));
      g.add(body);
      if (st.basic === undefined) g.add(new THREE.Mesh(geo, this.outlineMat));
      g.scale.setScalar(st.scale ?? 1);
      g.userData.key = key;
      this.root.add(g);
    }
    g.visible = true;
    return g;
  }

  acquireThemed(theme) {
    const key = `theme|${theme}`;
    let pool = this.pools.get(key);
    if (!pool) { pool = []; this.pools.set(key, pool); }
    let g = pool.pop();
    if (!g) { g = this.skinFx.makeProjectile(theme); g.userData.key = key; }
    g.visible = true;
    return g;
  }

  /** Keeps a mesh per live projectile; @param fxOf (p) => colour override or null */
  syncShells(pool, dt, alpha, offsets, fxOf, themeOf = () => null) {
    const seen = new Set();
    for (const p of pool) {
      if (!p.active) continue;
      seen.add(p.uid);
      let g = this.shells.get(p.uid);
      const st = STYLES[p.style] ?? STYLES.shell;
      const theme = themeOf(p);
      const themed = theme && SkinFx.has(theme);
      if (!g) {
        g = themed ? this.acquireThemed(theme) : this.acquireShell(p.style, fxOf(p));
        g.userData.offset = (offsets.get(p.uid) || new THREE.Vector3()).clone();
        offsets.delete(p.uid);
        g.userData.age = 0;
        this.shells.set(p.uid, g);
      }
      g.userData.age += dt;
      const k = Math.exp(-g.userData.age * 14);
      const x = p.px + (p.x - p.px) * alpha, z = p.pz + (p.z - p.pz) * alpha;
      let y = st.ground ? 0.35 : 0.78;
      if (st.lob) { const t = (p.traveled + p.speed * dt * alpha) / p.range; y = 0.6 + Math.sin(Math.min(1, t) * Math.PI) * st.lob * Math.min(1, p.range / 6); }
      g.position.set(x + g.userData.offset.x * k, y + g.userData.offset.y * k, z + g.userData.offset.z * k);
      g.rotation.set(0, Math.atan2(p.dx, p.dz), 0);
      if (themed) { this.skinFx.animateProjectile(g, p, dt, g.userData.age); continue; }
      if (st.geo === 'shell' || st.geo === 'seed') g.children[0].rotation.z += dt * 18;
      if (st.spin) { g.children[0].rotation.y += dt * (st.geo === 'shuriken' ? 26 : 10); if (g.children[1]) g.children[1].rotation.copy(g.children[0].rotation); }
      const fx = fxOf(p);
      const [ta, tb] = st.trail;
      if (st.smoke) {
        this.emit({ x: g.position.x - p.dx * 0.6, y: g.position.y, z: g.position.z - p.dz * 0.6, vx: Math.random() - 0.5, vy: 0.6, vz: Math.random() - 0.5, life: 0.5, s0: 0.22, s1: 0.05, color: fx ?? ta, color2: fx ?? tb, drag: 2 });
        if (Math.random() < 0.7) this.emit({ x: g.position.x - p.dx * 0.8, y: g.position.y, z: g.position.z - p.dz * 0.8, vy: 0.4, life: 0.8, s0: 0.18, s1: 0.4, color: 0x8a8296, color2: 0xcfc8d8, drag: 1.5 });
      } else if (Math.random() < (st.flame ? 1 : 0.6)) {
        this.emit({ x: g.position.x - p.dx * 0.25, y: g.position.y, z: g.position.z - p.dz * 0.25, vy: st.flame ? 0.8 : 0.3, life: st.flame ? 0.35 : 0.22, s0: st.flame ? 0.16 : 0.09, s1: 0, color: fx ?? ta, color2: fx ?? tb, drag: 1 });
      }
    }
    for (const [uid, g] of this.shells) {
      if (!seen.has(uid)) { g.visible = false; this.shells.delete(uid); this.pools.get(g.userData.key).push(g); }
    }
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    let n = 0;
    for (const p of this.parts) {
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.max) { p.alive = false; this.liveCount--; continue; }
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.3; }
      const k = p.life / p.max;
      const s = p.s0 + (p.s1 - p.s0) * k;
      _p.set(p.x, p.y, p.z);
      if (p.stretch > 0) {
        const sp = Math.hypot(p.vx, p.vy, p.vz) || 1;
        _q.setFromUnitVectors(UP, _s.set(p.vx / sp, p.vy / sp, p.vz / sp));
        _s.set(s, s + sp * p.stretch, s);
      } else { _q.identity(); _s.set(s, s, s); }
      _m.compose(_p, _q, _s);
      this.pMesh.setMatrixAt(n, _m);
      _c.copy(p.color).lerp(p.color2, Math.min(1, k * 1.6));
      this.pMesh.setColorAt(n, _c);
      n++;
    }
    this.pMesh.count = n;
    this.pMesh.instanceMatrix.needsUpdate = true;
    this.pMesh.instanceColor.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.active) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) { r.active = false; r.mesh.visible = false; continue; }
      const sc = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) ** 3);
      r.mesh.scale.set(sc, 1, sc);
      r.mesh.material.opacity = 1 - k;
    }
    for (const s of this.slashes) {
      if (!s.active) continue;
      s.t += dt;
      if (s.t > 0.18) { s.active = false; s.mesh.visible = false; continue; }
      s.mesh.material.opacity = 1 - s.t / 0.18;
    }
    for (const b of this.bolts) {
      if (!b.active) continue;
      b.t += dt;
      if (b.t > 0.16) { b.active = false; b.line.visible = false; continue; }
      b.line.material.opacity = 1 - b.t / 0.16;
    }
    this.skinFx.update(dt);
    if (this.lightLife > 0) { this.lightLife -= dt; this.light.intensity = Math.max(0, this.lightPeak * (this.lightLife / this.lightMax)); }
    else this.light.intensity = 0;
  }

  activeParticles() { return this.liveCount; }
  activeRings() { return this.rings.filter((r) => r.active).length; }

  clear() {
    for (const p of this.parts) p.alive = false;
    this.liveCount = 0;
    this.pMesh.count = 0;
    for (const r of this.rings) { r.active = false; r.mesh.visible = false; }
    for (const s of this.slashes) { s.active = false; s.mesh.visible = false; }
    for (const b of this.bolts) { b.active = false; b.line.visible = false; }
    for (const [, g] of this.shells) { g.visible = false; this.pools.get(g.userData.key).push(g); }
    this.shells.clear();
    this.light.intensity = 0; this.lightLife = 0;
    this.skinFx?.clear();
  }

  dispose() {
    this.clear();
    this.skinFx.dispose();
    for (const d of this.disposables) d.dispose();
    this.root.removeFromParent();
  }
}
