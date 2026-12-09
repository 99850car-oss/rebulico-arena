// Effects/SkinFx — themed effects for costumes and legendary skins: projectile looks and trails,
// impacts, specials and knock-outs. Built on top of Effects (particles, rings, light) plus three
// pooled extras: tumbling 3D debris pieces (gears, bones, coins, stars…), additive flash spheres
// and light pillars. Everything is pooled and capped; nothing is allocated per shot.
import * as THREE from 'three';
import { toon, roundedBox, mergeGeometries, cylinder } from './ToonKit.js';

const PI = Math.PI;

function starShape(points = 5, r1 = 0.5, r0 = 0.22) {
  const s = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const a = (i / (points * 2)) * PI * 2 - PI / 2, r = i % 2 ? r0 : r1;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
  g.center();
  return g;
}

function buildPieceGeos() {
  const G = {};
  G.cube = roundedBox(1, 1, 1, 0.18);
  G.gear = mergeGeometries([cylinder(0.42, 0.42, 0.2, [0, 0, 0], [0, 0, 0], [1, 1, 1], 10), ...Array.from({ length: 8 }, (_, k) => roundedBox(0.2, 0.18, 0.2, 0.04, [Math.cos(k * PI / 4) * 0.5, 0, Math.sin(k * PI / 4) * 0.5], [0, -k * PI / 4, 0], 1))]);
  G.bolt = mergeGeometries([cylinder(0.12, 0.12, 0.7, [0, 0, 0]), cylinder(0.26, 0.26, 0.16, [0, 0.38, 0], [0, 0, 0], [1, 1, 1], 6)]);
  G.bone = mergeGeometries([roundedBox(0.22, 0.9, 0.22, 0.06), roundedBox(0.42, 0.24, 0.3, 0.08, [0, 0.5, 0]), roundedBox(0.42, 0.24, 0.3, 0.08, [0, -0.5, 0])]);
  G.leaf = roundedBox(0.7, 0.08, 0.4, 0.04, [0, 0, 0], [0, PI / 4, 0]);
  G.coin = cylinder(0.45, 0.45, 0.12, [0, 0, 0], [PI / 2, 0, 0], [1, 1, 1], 14);
  G.shard = new THREE.OctahedronGeometry(0.5, 0);
  G.goo = new THREE.IcosahedronGeometry(0.5, 1);
  G.star = starShape();
  G.shuriken = starShape(4, 0.55, 0.16);
  return G;
}

/** Look of each theme. colors: [main, accent]; trail: particle colours; piece: debris shapes. */
const THEMES = {
  aura: { proj: 'auraOrb', colors: [0xfff27a, 0xffb52a], trail: [0xffffff, 0xffd23f], pieces: ['cube'], pieceColors: [0xb8a890, 0x8a7a66], light: 0xffe14a },
  dino: { proj: 'dinoFire', colors: [0x9bff4a, 0xff8a1c], trail: [0xd8ff7a, 0x3fbf2a], pieces: ['bone', 'leaf'], pieceColors: [0xf3ead8, 0x4fae3f], light: 0x9bff4a },
  robot: { proj: 'laser', colors: [0x52f3ff, 0xffffff], trail: [0xffffff, 0x52f3ff], pieces: ['gear', 'bolt'], pieceColors: [0x9aa8bf, 0x5d6b82], light: 0x52f3ff },
  ninja: { proj: 'shuriken', colors: [0xd9dee8, 0xff3b5c], trail: [0xff7a8a, 0x3a2f45], pieces: ['leaf'], pieceColors: [0xff7fa8, 0xffd0dc], light: 0xff3b5c },
  astro: { proj: 'starOrb', colors: [0xbfe0ff, 0x7a9bff], trail: [0xffffff, 0x9ab8ff], pieces: ['star'], pieceColors: [0xffffff, 0xbfe0ff], light: 0x9ab8ff },
  pirate: { proj: 'cannonball', colors: [0x2a2630, 0xffc93a], trail: [0xbfb8c8, 0x6b6476], pieces: ['coin'], pieceColors: [0xffc93a, 0xffe07a], light: 0xff9a3a },
  knight: { proj: 'bladeWave', colors: [0xe8eef8, 0x9ab8ff], trail: [0xffffff, 0xb8c8e8], pieces: ['shard'], pieceColors: [0xc9d2e0, 0x8a94a6], light: 0xdde8ff },
  zombie: { proj: 'gooBall', colors: [0x9bff4a, 0x5a8a2a], trail: [0xb8ff7a, 0x4f7a2a], pieces: ['goo'], pieceColors: [0x9bff4a, 0x6fbf3a], light: 0x9bff4a },
  hero: { proj: 'heroStar', colors: [0xffd23f, 0xd9334f], trail: [0xffffff, 0xffd23f], pieces: ['star'], pieceColors: [0xffd23f, 0xd9334f], light: 0xffd23f },
  mage: { proj: 'magicOrb', colors: [0xe0a8ff, 0x8a3fff], trail: [0xffffff, 0xc77dff], pieces: ['star'], pieceColors: [0xe0a8ff, 0xffd23f], light: 0xc77dff },
};

export class SkinFx {
  constructor(effects) {
    this.E = effects;
    this.root = effects.root;
    this.geos = buildPieceGeos();
    this.disposables = [...Object.values(this.geos)];
    this.matCache = new Map();
    // tumbling debris pieces
    this.pieces = [];
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(this.geos.cube, toon(0xffffff));
      m.visible = false; this.root.add(m);
      this.pieces.push({ mesh: m, active: false });
    }
    // additive flash spheres (anime explosions, energy bursts)
    this.blasts = [];
    const sphere = new THREE.IcosahedronGeometry(1, 3);
    this.disposables.push(sphere);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const m = new THREE.Mesh(sphere, mat); m.visible = false; m.renderOrder = 4; this.root.add(m);
      this.disposables.push(mat);
      this.blasts.push({ mesh: m, active: false });
    }
    // light pillars (knock-out beams)
    this.pillars = [];
    const col = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); col.translate(0, 0.5, 0);
    this.disposables.push(col);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(col, mat); m.visible = false; m.renderOrder = 4; this.root.add(m);
      this.disposables.push(mat);
      this.pillars.push({ mesh: m, active: false });
    }
    this.projGeos = this.buildProjectiles();
  }

  static has(theme) { return !!THEMES[theme]; }

  mat(color, basic = false) {
    const key = `${color}|${basic}`;
    if (!this.matCache.has(key)) { const m = basic ? new THREE.MeshBasicMaterial({ color }) : toon(color); this.matCache.set(key, m); this.disposables.push(m); }
    return this.matCache.get(key);
  }

  // ------------------------------------------------------------------ projectiles
  buildProjectiles() {
    const P = {};
    P.auraOrb = () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 2), this.mat(0xffffff, true)));
      const halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.userData.pulse = true; g.add(halo);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 20), this.mat(0xfff27a, true)); ring.userData.spin = 'x'; g.add(ring);
      return g;
    };
    P.dinoFire = () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), this.mat(0xd8ff7a, true)));
      const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), new THREE.MeshBasicMaterial({ color: 0x5fd12a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      h.userData.pulse = true; g.add(h);
      return g;
    };
    P.laser = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(cylinder(0.05, 0.05, 0.8, [0, 0, 0], [PI / 2, 0, 0]), this.mat(0xffffff, true))); const o = new THREE.Mesh(cylinder(0.1, 0.1, 0.9, [0, 0, 0], [PI / 2, 0, 0]), new THREE.MeshBasicMaterial({ color: 0x52f3ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(o); return g; };
    P.shuriken = () => { const g = new THREE.Group(); const m = new THREE.Mesh(this.geos.shuriken, this.mat(0xd9dee8)); m.scale.setScalar(0.45); m.rotation.x = -PI / 2; m.userData.spin = 'z'; g.add(m); return g; };
    P.starOrb = () => { const g = new THREE.Group(); const s = new THREE.Mesh(this.geos.star, this.mat(0xffffff, true)); s.scale.setScalar(0.4); s.userData.spin = 'z'; g.add(s); const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), new THREE.MeshBasicMaterial({ color: 0x7a9bff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); h.userData.pulse = true; g.add(h); return g; };
    P.cannonball = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 2), this.mat(0x2a2630))); const fuse = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), this.mat(0xffc93a, true)); fuse.position.set(0.08, 0.12, 0); g.add(fuse); return g; };
    P.bladeWave = () => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 4, 16, PI), new THREE.MeshBasicMaterial({ color: 0xe8eef8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); m.rotation.x = -PI / 2; m.rotation.z = PI; g.add(m); return g; };
    P.gooBall = () => { const g = new THREE.Group(); const m = new THREE.Mesh(this.geos.goo, this.mat(0x9bff4a)); m.scale.setScalar(0.32); m.userData.wobble = true; g.add(m); return g; };
    P.heroStar = () => { const g = new THREE.Group(); const s = new THREE.Mesh(this.geos.star, this.mat(0xffd23f, true)); s.scale.setScalar(0.5); s.rotation.x = -PI / 2; s.userData.spin = 'z'; g.add(s); return g; };
    P.magicOrb = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 2), this.mat(0xffffff, true))); const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 2), new THREE.MeshBasicMaterial({ color: 0xc77dff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); h.userData.pulse = true; g.add(h); const s = new THREE.Mesh(this.geos.star, this.mat(0xffd23f, true)); s.scale.setScalar(0.18); s.position.set(0.3, 0, 0); s.userData.orbit = true; g.add(s); return g; };
    return P;
  }

  /** A new projectile look for this theme (or null when the theme has none). */
  makeProjectile(theme) {
    const t = THEMES[theme];
    if (!t) return null;
    const g = this.projGeos[t.proj]();
    g.userData.theme = theme;
    this.root.add(g);
    return g;
  }

  /** Per-frame animation and trail of a themed projectile. */
  animateProjectile(g, p, dt, age) {
    const t = THEMES[g.userData.theme];
    g.traverse((o) => {
      if (o.userData.spin) o.rotation[o.userData.spin] += dt * 22;
      if (o.userData.pulse) o.scale.setScalar(1 + Math.sin(age * 30) * 0.15);
      if (o.userData.wobble) o.scale.set(0.32 * (1 + Math.sin(age * 25) * 0.12), 0.32 * (1 - Math.sin(age * 25) * 0.12), 0.32);
      if (o.userData.orbit) { o.position.set(Math.cos(age * 14) * 0.32, Math.sin(age * 14) * 0.32, 0); o.rotation.z += dt * 10; }
    });
    const x = g.position.x - p.dx * 0.2, y = g.position.y, z = g.position.z - p.dz * 0.2;
    const E = this.E;
    if (g.userData.theme === 'aura') {
      for (let k = 0; k < 2; k++) E.emit({ x: x + (Math.random() - 0.5) * 0.2, y: y + (Math.random() - 0.5) * 0.2, z: z + (Math.random() - 0.5) * 0.2, vx: -p.dx * 1.5 + (Math.random() - 0.5), vy: (Math.random() - 0.5), vz: -p.dz * 1.5 + (Math.random() - 0.5), life: 0.3, s0: 0.16, s1: 0, color: 0xffffff, color2: 0xffb52a, drag: 4 });
    } else if (g.userData.theme === 'pirate') {
      E.emit({ x, y, z, vy: 0.4, life: 0.6, s0: 0.1, s1: 0.28, color: 0xbfb8c8, color2: 0x6b6476, drag: 2 });
    } else if (Math.random() < 0.85) {
      E.emit({ x, y, z, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6, life: 0.28, s0: 0.11, s1: 0, color: t.trail[0], color2: t.trail[1], drag: 2 });
    }
  }

  // ------------------------------------------------------------------ building blocks
  piece(shape, color, x, y, z, { speed = 4, up = 4, size = 0.12, life = 1.2, g = -14 } = {}) {
    const pc = this.pieces.find((q) => !q.active) ?? this.pieces[Math.floor(Math.random() * this.pieces.length)];
    const a = Math.random() * PI * 2, sp = speed * (0.4 + Math.random() * 0.8);
    Object.assign(pc, { active: true, t: 0, life, g, size, vx: Math.cos(a) * sp, vy: up * (0.6 + Math.random() * 0.7), vz: Math.sin(a) * sp, sx: (Math.random() - 0.5) * 14, sy: (Math.random() - 0.5) * 14 });
    pc.mesh.geometry = this.geos[shape];
    pc.mesh.material = this.mat(color);
    pc.mesh.position.set(x, y, z);
    pc.mesh.scale.setScalar(size);
    pc.mesh.visible = true;
  }

  blast(x, y, z, r0, r1, dur, color, opacity = 0.9) {
    const b = this.blasts.find((q) => !q.active) ?? this.blasts[0];
    Object.assign(b, { active: true, t: 0, r0, r1, dur, opacity });
    b.mesh.material.color.set(color);
    b.mesh.position.set(x, y, z);
    b.mesh.visible = true;
  }

  pillar(x, z, radius, height, dur, color) {
    const p = this.pillars.find((q) => !q.active) ?? this.pillars[0];
    Object.assign(p, { active: true, t: 0, dur, radius, height });
    p.mesh.material.color.set(color);
    p.mesh.position.set(x, 0, z);
    p.mesh.visible = true;
  }

  /** Radial speed lines (anime streaks) flying out from a point. */
  speedLines(x, y, z, n, speed, color) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + Math.random() * 0.3;
      this.E.emit({ x, y, z, vx: Math.cos(a) * speed, vy: (Math.random() - 0.3) * speed * 0.3, vz: Math.sin(a) * speed, life: 0.22, s0: 0.06, s1: 0.02, color: 0xffffff, color2: color, drag: 2, stretch: 0.09 });
    }
  }

  scatter(theme, x, y, z, n, opts = {}) {
    const t = THEMES[theme];
    for (let i = 0; i < n; i++) this.piece(t.pieces[i % t.pieces.length], t.pieceColors[i % t.pieceColors.length], x, y, z, opts);
  }

  // ------------------------------------------------------------------ moments
  muzzle(theme, pos, dx, dz) {
    const t = THEMES[theme]; if (!t) return;
    const E = this.E;
    if (theme === 'aura') { this.blast(pos.x, pos.y, pos.z, 0.1, 0.45, 0.14, 0xfff27a, 0.9); this.speedLines(pos.x, pos.y, pos.z, 6, 5, 0xffd23f); }
    else if (theme === 'pirate') E.burst(pos.x, pos.y, pos.z, 6, { speed: 1, up: 0.6, life: 0.7, s0: 0.12, s1: 0.3, color: 0xd8d0e0, color2: 0x6b6476, drag: 2.5 });
    else if (theme === 'robot') for (let i = 0; i < 4; i++) E.spark(pos.x, pos.y, pos.z, 0x52f3ff);
    else this.blast(pos.x, pos.y, pos.z, 0.08, 0.3, 0.12, t.colors[0], 0.7);
  }

  impact(theme, x, z, radius = 0.8) {
    const t = THEMES[theme]; if (!t) return false;
    const E = this.E, y = 0.75, big = Math.max(0.8, radius);
    switch (theme) {
      case 'aura': // anime explosion: white core flash, shockwave rings, speed lines, dust and rock chunks
        this.blast(x, y, z, 0.2, big * 1.15, 0.22, 0xffffff, 1);
        this.blast(x, y, z, 0.3, big * 1.6, 0.4, 0xffc23a, 0.7);
        E.ring(x, z, 0.2, big * 2.0, 0.35, 0xffffff, 0.08);
        E.ring(x, z, 0.1, big * 1.4, 0.45, 0xffd23f, 0.06);
        this.speedLines(x, y, z, 14, 10, 0xffd23f);
        E.burst(x, 0.2, z, 10, { speed: 2.5, up: 0.4, life: 0.7, s0: 0.18, s1: 0.4, color: 0xe9dcc0, color2: 0xb8a890, drag: 3 });
        this.scatter(theme, x, 0.3, z, 4, { speed: 4, up: 6, size: 0.1 });
        E.flashLight(x, 1.2, z, 0xffe14a, 14, 0.25);
        break;
      case 'dino':
        this.blast(x, y, z, 0.2, big * 1.1, 0.3, 0x9bff4a, 0.8);
        E.burst(x, y, z, 14, { speed: 3, up: 3, life: 0.45, s0: 0.2, s1: 0, color: 0xffe36b, color2: 0x3fbf2a, drag: 3, g: -3 });
        this.scatter(theme, x, 0.5, z, 4, { size: 0.1 });
        E.ring(x, z, 0.2, big * 1.4, 0.3, 0x9bff4a, 0.06);
        break;
      case 'robot':
        for (let i = 0; i < 10; i++) E.spark(x, y, z, 0x52f3ff);
        this.blast(x, y, z, 0.1, big * 0.8, 0.18, 0x52f3ff, 0.8);
        this.scatter(theme, x, 0.6, z, 3, { size: 0.09 });
        E.ring(x, z, 0.1, big * 1.2, 0.25, 0x52f3ff, 0.06);
        break;
      case 'ninja':
        E.burst(x, 0.6, z, 10, { speed: 1.6, up: 1.2, life: 0.6, s0: 0.25, s1: 0.4, color: 0x5a4f66, color2: 0x2a2433, drag: 3 });
        this.scatter(theme, x, 0.8, z, 5, { speed: 2.5, up: 3, size: 0.07, g: -4, life: 1.4 });
        E.slash(x, z, Math.random() * 6, 0, 0xff3b5c, 0.9);
        break;
      case 'astro':
        this.blast(x, y, z, 0.15, big, 0.25, 0xbfe0ff, 0.85);
        this.scatter(theme, x, 0.8, z, 6, { speed: 3, up: 3, size: 0.09, g: -2, life: 1 });
        E.ring(x, z, 0.1, big * 1.5, 0.4, 0x9ab8ff, 0.06);
        break;
      case 'pirate':
        E.burst(x, 0.5, z, 12, { speed: 2, up: 1.5, life: 0.9, s0: 0.25, s1: 0.5, color: 0xd8d0e0, color2: 0x6b6476, drag: 2.2 });
        E.explosion(x, z, big * 0.7, 0.6, 0xffa23a);
        this.scatter(theme, x, 0.5, z, 5, { size: 0.09 });
        break;
      case 'knight':
        for (let i = 0; i < 8; i++) E.spark(x, y, z, 0xdde8ff);
        E.slash(x, z, 0.6, 0, 0xffffff, 1.1); E.slash(x, z, -0.9, 1, 0xdde8ff, 1.1);
        this.scatter(theme, x, 0.7, z, 3, { size: 0.08 });
        break;
      case 'zombie':
        this.scatter(theme, x, 0.7, z, 7, { speed: 3, up: 3, size: 0.12 });
        E.ring(x, z, 0.2, big * 1.2, 0.5, 0x6fbf3a, 0.04);
        E.burst(x, 0.5, z, 8, { speed: 1.5, up: 1, life: 0.7, s0: 0.2, s1: 0.35, color: 0xb8ff7a, color2: 0x4f7a2a, drag: 2.5 });
        break;
      case 'hero':
        this.blast(x, y, z, 0.2, big * 1.1, 0.2, 0xffffff, 1);
        this.speedLines(x, y, z, 10, 8, 0xd9334f);
        this.scatter(theme, x, 0.8, z, 6, { speed: 4, up: 4, size: 0.1 });
        E.ring(x, z, 0.1, big * 1.5, 0.3, 0xffd23f, 0.06);
        break;
      case 'mage':
        this.blast(x, y, z, 0.15, big, 0.3, 0xc77dff, 0.8);
        for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; E.emit({ x: x + Math.cos(a) * 0.8, y: 0.4, z: z + Math.sin(a) * 0.8, vx: -Math.sin(a) * 3, vy: 1.5, vz: Math.cos(a) * 3, life: 0.6, s0: 0.1, s1: 0, color: 0xffffff, color2: 0xc77dff, drag: 2 }); }
        E.ring(x, z, 0.2, big * 1.4, 0.4, 0xc77dff, 0.06);
        this.scatter(theme, x, 0.6, z, 3, { size: 0.07, g: -3 });
        break;
      default: return false;
    }
    E.flashLight(x, 1.1, z, t.light, 8, 0.15);
    return true;
  }

  special(theme, x, y, z) {
    const t = THEMES[theme]; if (!t) return;
    const E = this.E;
    this.blast(x, y, z, 0.3, 1.6, 0.35, t.colors[0], 0.7);
    E.ring(x, z, 0.3, 2.2, 0.45, t.colors[0], 0.07);
    E.ring(x, z, 0.2, 1.4, 0.35, 0xffffff, 0.09);
    if (theme === 'aura') { this.pillar(x, z, 0.8, 4, 0.5, 0xffd23f); this.speedLines(x, 0.8, z, 16, 9, 0xffd23f); }
    else this.scatter(theme, x, 1, z, 6, { speed: 3, up: 5, size: 0.1 });
    E.flashLight(x, 1.4, z, t.light, 12, 0.3);
  }

  /** Knock-out effect. Returns true when the body should vanish (it exploded / turned to smoke). */
  death(theme, x, z) {
    const t = THEMES[theme]; if (!t) return false;
    const E = this.E;
    switch (theme) {
      case 'aura':
        this.pillar(x, z, 0.9, 7, 0.9, 0xffd23f);
        this.blast(x, 1, z, 0.3, 2.2, 0.5, 0xfff27a, 0.8);
        this.speedLines(x, 1, z, 18, 11, 0xffd23f);
        E.ring(x, z, 0.3, 3, 0.5, 0xffffff, 0.07);
        return true;
      case 'robot':
        this.blast(x, 0.9, z, 0.3, 1.6, 0.3, 0xffb040, 0.9);
        E.explosion(x, z, 1.2, 0.9, 0xffa040);
        this.scatter(theme, x, 1, z, 12, { speed: 5, up: 7, size: 0.12, life: 1.6 });
        for (let i = 0; i < 14; i++) E.spark(x, 1, z, 0x52f3ff);
        return true;
      case 'dino':
        this.scatter(theme, x, 1, z, 10, { speed: 4, up: 6, size: 0.12, life: 1.6 });
        E.burst(x, 0.6, z, 14, { speed: 2.5, up: 2, life: 0.6, s0: 0.25, s1: 0, color: 0xd8ff7a, color2: 0x3fbf2a, drag: 3 });
        return false;
      case 'ninja':
        E.burst(x, 0.8, z, 22, { speed: 2.2, up: 1.6, life: 0.9, s0: 0.35, s1: 0.6, color: 0x5a4f66, color2: 0x1f1a26, drag: 3 });
        this.scatter(theme, x, 1, z, 8, { speed: 2, up: 2, size: 0.07, g: -3, life: 1.6 });
        return true;
      case 'astro':
        this.pillar(x, z, 0.6, 6, 0.8, 0x9ab8ff);
        this.scatter(theme, x, 1, z, 10, { speed: 2, up: 6, size: 0.1, g: -1, life: 1.6 });
        return true;
      case 'pirate':
        this.scatter(theme, x, 1, z, 12, { speed: 3.5, up: 6, size: 0.1, life: 1.6 });
        E.burst(x, 0.6, z, 10, { speed: 1.5, up: 1, life: 1, s0: 0.3, s1: 0.5, color: 0xd8d0e0, color2: 0x6b6476, drag: 2 });
        return false;
      case 'knight':
        this.scatter(theme, x, 1, z, 9, { speed: 3.5, up: 5, size: 0.11, life: 1.5 });
        for (let i = 0; i < 12; i++) E.spark(x, 1, z, 0xdde8ff);
        return false;
      case 'zombie':
        this.scatter(theme, x, 1, z, 12, { speed: 3, up: 4, size: 0.14, life: 1.5 });
        E.ring(x, z, 0.3, 1.6, 0.8, 0x6fbf3a, 0.04);
        return true;
      case 'hero':
        this.blast(x, 1, z, 0.3, 1.8, 0.3, 0xffffff, 1);
        this.scatter(theme, x, 1, z, 10, { speed: 5, up: 6, size: 0.12, life: 1.4 });
        this.speedLines(x, 1, z, 14, 10, 0xd9334f);
        return false;
      case 'mage':
        this.pillar(x, z, 0.7, 5, 0.8, 0xc77dff);
        for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2; E.emit({ x: x + Math.cos(a) * 1.2, y: 0.3, z: z + Math.sin(a) * 1.2, vx: -Math.cos(a) * 2 - Math.sin(a) * 3, vy: 2.5, vz: -Math.sin(a) * 2 + Math.cos(a) * 3, life: 0.8, s0: 0.12, s1: 0, color: 0xffffff, color2: 0xc77dff, drag: 1.5 }); }
        return true;
      default: return false;
    }
  }

  update(dt) {
    for (const p of this.pieces) {
      if (!p.active) continue;
      p.t += dt;
      if (p.t >= p.life) { p.active = false; p.mesh.visible = false; continue; }
      const m = p.mesh;
      p.vy += p.g * dt;
      m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
      if (m.position.y < p.size * 0.5) { m.position.y = p.size * 0.5; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; p.sx *= 0.5; p.sy *= 0.5; }
      m.rotation.x += p.sx * dt; m.rotation.y += p.sy * dt;
      const k = p.t / p.life;
      m.scale.setScalar(p.size * (k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1));
    }
    for (const b of this.blasts) {
      if (!b.active) continue;
      b.t += dt;
      const k = b.t / b.dur;
      if (k >= 1) { b.active = false; b.mesh.visible = false; continue; }
      b.mesh.scale.setScalar(b.r0 + (b.r1 - b.r0) * (1 - (1 - k) ** 3));
      b.mesh.material.opacity = b.opacity * (1 - k);
    }
    for (const p of this.pillars) {
      if (!p.active) continue;
      p.t += dt;
      const k = p.t / p.dur;
      if (k >= 1) { p.active = false; p.mesh.visible = false; continue; }
      const w = p.radius * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) * 0.9);
      p.mesh.scale.set(w, p.height * Math.min(1, k * 4), w);
      p.mesh.material.opacity = 0.85 * (1 - k);
    }
  }

  clear() {
    for (const q of [...this.pieces]) { q.active = false; q.mesh.visible = false; }
    for (const q of [...this.blasts, ...this.pillars]) { q.active = false; q.mesh.visible = false; }
  }

  dispose() { this.clear(); for (const d of this.disposables) d.dispose?.(); }
}
