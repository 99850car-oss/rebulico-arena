// Maps/MapView — themed 3D scenery built from a tile map: Desert, Neon Lab, Enchanted Forest, Frozen Fortress.
// Everything repeated is an InstancedMesh (+ instanced outline hull). Bushes are real 3D clusters with a
// shader that makes them see-through around the local player so you can see yourself inside.
import * as THREE from 'three';
import { applyWorldPattern } from './WorldPatterns.js';
import { toon, toonGradient, outlineMaterial, roundedBox, ellipsoid, cylinder, cone, lathe, torus, mergeGeometries, place } from '../effects/ToonKit.js';

const THEME = {
  desert: {
    sky: 0xffd9a8, fog: [40, 80], hemi: [0xfff1d6, 0xc89a5a, 1.35], sun: 2.2,
    ground: ['#f0c987', '#e9bd78'], speck: 'rgba(160,110,60,0.12)', line: null,
    wall: 0xd9925a, wallTop: 0xb8703e, crate: 0xc98a52, crateFrame: 0x8a5a32, bush: 0xa3a645, bushB: 0x8a8f38,
    rock: 0xc8946a, water: 0x5ab0e0, bridge: 0xa9683a,
  },
  lab: {
    sky: 0x1d2433, fog: [40, 75], hemi: [0xb8d8ff, 0x2a3040, 1.5], sun: 1.6,
    ground: ['#3a4256', '#343b4e'], speck: 'rgba(120,200,255,0.06)', line: 'rgba(82,243,255,0.35)',
    wall: 0x5d6577, wallTop: 0x3a4152, glow: 0x52f3ff, crate: 0x3a6fd5, crateFrame: 0x23305a, bush: 0x2fd6a0, bushB: 0xd64fd0,
    rock: 0x4a5266, water: 0x2a5aa0, bridge: 0x5d6577,
  },
  forest: {
    sky: 0xb8e6ff, fog: [45, 85], hemi: [0xe8f6ff, 0x4a7a3a, 1.35], sun: 2.0,
    ground: ['#6fbf4a', '#66b545'], speck: 'rgba(255,255,255,0.06)', line: null,
    wall: 0x9aa3b5, wallTop: 0x6fbf4a, crate: 0xb5653a, crateFrame: 0x6a3d22, bush: 0x3f9a3a, bushB: 0x2f8a35,
    rock: 0x8e97ab, water: 0x3aa0e0, bridge: 0xa9683a,
  },
  frozen: {
    sky: 0xd8f0ff, fog: [40, 80], hemi: [0xffffff, 0x9ab8d8, 1.5], sun: 1.9,
    ground: ['#eef6ff', '#e2eefb'], speck: 'rgba(120,170,220,0.1)', line: null,
    wall: 0x9fd8ff, wallTop: 0xffffff, crate: 0x8a6a5a, crateFrame: 0xeef6ff, bush: 0x5aa88f, bushB: 0x4a9a80,
    rock: 0xb8c8dc, water: 0x5ab0e0, bridge: 0xd8f0ff,
  },
};

function rand(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const M = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

export class MapView {
  constructor(scene, map, stage) {
    this.map = map;
    this.theme = THEME[map.theme];
    this.group = new THREE.Group();
    this.group.name = `map_${map.id}`;
    scene.add(this.group);
    this.disposables = [];
    this.outline = this.track(outlineMaterial(0.03));
    this.propInstances = new Map();
    this.destroyed = new Set();
    this.bushUniforms = { uPlayer: { value: new THREE.Vector3(9999, 0, 9999) }, uFade: { value: 1.6 } };
    this.waterMeshes = [];
    this.time = 0;
    const R = rand(map.w * 131 + map.h);
    this.applyLighting(scene, stage);
    this.buildGround(R);
    this.buildTiles(R);
    this.buildBorder(R);
    this.buildDecor(R);
    this.buildScatter(R);
    this.buildAmbient(scene);
  }

  /** Small 3D details on open floor (purely visual, no collision): pebbles, grass tufts, ice shards. */
  buildScatter(R) {
    const th = this.map.theme, open = this.tiles('.');
    const pick = (p) => open.filter(() => R() < p);
    const jitter = ([, , x, z]) => [x + (R() - 0.5) * 0.8, z + (R() - 0.5) * 0.8];
    if (th === 'desert' || th === 'frozen') {
      const pts = pick(th === 'desert' ? 0.35 : 0.2);
      const m = pts.map((t) => { const [x, z] = jitter(t); const k = 0.06 + R() * 0.09; return M(x, k * 0.4, z, R() * 6, k, k * 0.7, k); });
      const col = th === 'desert' ? 0xc8946a : 0xbfe4ff;
      this.instanced(new THREE.DodecahedronGeometry(1, 0), toon(col), m, { outline: false, shadow: false });
    }
    if (th === 'forest' || th === 'desert') {
      const pts = pick(th === 'forest' ? 0.45 : 0.1);
      const blade = mergeGeometries([new THREE.BoxGeometry(0.22, 0.24, 0.02).translate(0, 0.12, 0), new THREE.BoxGeometry(0.02, 0.2, 0.2).translate(0, 0.1, 0)]);
      const m = [], c = [];
      for (const t of pts) for (let n = 0; n < 1; n++) {
        const [x, z] = jitter(t); const k = 0.8 + R() * 0.7; m.push(M(x, 0, z, R() * 6, k, k, k));
        c.push(new THREE.Color(th === 'forest' ? 0x4faa3a : 0xa39a45).offsetHSL((R() - 0.5) * 0.04, 0, (R() - 0.5) * 0.12));
      }
      this.instanced(blade, toon(0xffffff), m, { outline: false, shadow: false, colors: c });
    }
    if (th === 'lab') {
      const pts = pick(0.05);
      const m = pts.map((t) => { const [x, z] = jitter(t); return M(x, 0.02, z, R() * 6, 0.5 + R() * 0.4, 1, 0.12); });
      this.instanced(new THREE.BoxGeometry(1, 0.03, 1), new THREE.MeshBasicMaterial({ color: 0x52f3ff, transparent: true, opacity: 0.55 }), m, { outline: false, shadow: false });
    }
  }

  /** Floating particles around the camera: dust, leaves/fireflies, sparks, snow. */
  buildAmbient(scene) {
    const th = this.map.theme, N = 140;
    const cfg = {
      desert: { color: 0xffe6b0, size: 5, fall: -0.05, drift: 0.6, alpha: 0.55 },
      forest: { color: 0xd8ff7a, size: 6, fall: 0.05, drift: 0.35, alpha: 0.8 },
      lab: { color: 0x7ff6ff, size: 4, fall: 0.15, drift: 0.2, alpha: 0.85 },
      frozen: { color: 0xffffff, size: 6, fall: -0.7, drift: 0.35, alpha: 0.95 },
    }[th];
    const pos = new Float32Array(N * 3);
    this.ambientSeeds = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 34; pos[i * 3 + 1] = Math.random() * 5; pos[i * 3 + 2] = (Math.random() - 0.5) * 26; this.ambientSeeds[i] = Math.random() * 100; }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const tex = this.track(new THREE.CanvasTexture(cv));
    const mat = this.track(new THREE.PointsMaterial({ color: cfg.color, size: cfg.size * Math.min(2, window.devicePixelRatio || 1), sizeAttenuation: false, map: tex, transparent: true, opacity: cfg.alpha, depthWrite: false, blending: th === 'lab' || th === 'forest' ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.ambient = new THREE.Points(geo, mat);
    this.ambient.frustumCulled = false;
    this.ambientCfg = cfg;
    this.group.add(this.ambient);
  }

  updateAmbient(dt, center) {
    if (!this.ambient || !center) return;
    const a = this.ambient.geometry.attributes.position, p = a.array, c = this.ambientCfg, t = this.time;
    for (let i = 0; i < p.length / 3; i++) {
      const s = this.ambientSeeds[i];
      p[i * 3] += Math.sin(t * 0.7 + s) * c.drift * dt + c.drift * 0.3 * dt;
      p[i * 3 + 1] += c.fall * dt + Math.sin(t * 1.3 + s * 2) * 0.1 * dt;
      p[i * 3 + 2] += Math.cos(t * 0.5 + s) * c.drift * dt;
      // keep the cloud around the player (wrap), and inside a 0–5 m height band
      const dx = p[i * 3] - center.x, dz = p[i * 3 + 2] - center.z;
      if (dx > 17) p[i * 3] -= 34; else if (dx < -17) p[i * 3] += 34;
      if (dz > 13) p[i * 3 + 2] -= 26; else if (dz < -13) p[i * 3 + 2] += 26;
      if (p[i * 3 + 1] < 0) p[i * 3 + 1] += 5; else if (p[i * 3 + 1] > 5) p[i * 3 + 1] -= 5;
    }
    a.needsUpdate = true;
  }

  track(x) { this.disposables.push(x); return x; }

  applyLighting(scene, stage) {
    const T = this.theme;
    scene.background = new THREE.Color(T.sky);
    scene.fog = new THREE.Fog(T.sky, T.fog[0], T.fog[1]);
    if (stage) {
      stage.hemi.color.set(T.hemi[0]); stage.hemi.groundColor.set(T.hemi[1]); stage.hemi.intensity = T.hemi[2];
      stage.sun.intensity = T.sun;
    }
  }

  instanced(geo, mat, matrices, { outline = true, shadow = true, receive = false, colors = null } = {}) {
    if (!matrices.length) { geo.dispose(); return null; }
    this.track(geo); this.track(mat);
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    if (colors) colors.forEach((c, i) => mesh.setColorAt(i, c));
    mesh.castShadow = shadow; mesh.receiveShadow = receive;
    this.group.add(mesh);
    if (outline) {
      const hull = new THREE.InstancedMesh(geo, this.outline, matrices.length);
      matrices.forEach((m, i) => hull.setMatrixAt(i, m));
      this.group.add(hull);
      mesh.userData.hull = hull;
    }
    return mesh;
  }

  register(mesh, ids, matrices) {
    if (!mesh) return;
    for (const m of [mesh, mesh.userData.hull].filter(Boolean)) {
      ids.forEach((id, k) => {
        if (!this.propInstances.has(id)) this.propInstances.set(id, []);
        this.propInstances.get(id).push({ mesh: m, index: k, matrix: matrices[k].clone() });
      });
    }
  }

  tiles(v) {
    const out = [];
    for (let j = 0; j < this.map.h; j++) for (let i = 0; i < this.map.w; i++) if (this.map.tiles[j][i] === v) out.push([i, j, this.map.ox + i + 0.5, this.map.oz + j + 0.5]);
    return out;
  }

  buildGround(R) {
    const T = this.theme, map = this.map, th = map.theme;
    const px = 48; // texels per tile: sharp detail up close
    const cv = document.createElement('canvas');
    cv.width = map.w * px; cv.height = map.h * px;
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const blot = (x, y, r, color) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
    const ell = (x, y, rx, ry, rot, color) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); };

    // 1) base colour with large soft variation (no hard checkerboard)
    g.fillStyle = T.ground[0]; g.fillRect(0, 0, W, H);
    for (let k = 0; k < map.w * map.h * 0.35; k++) blot(R() * W, R() * H, px * (1 + R() * 2.5), R() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.07)');
    // faint tile grid so distances stay readable
    g.globalAlpha = th === 'lab' ? 1 : 0.5;
    for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) if ((i + j) % 2) { g.fillStyle = th === 'lab' ? T.ground[1] : 'rgba(0,0,0,0.035)'; g.fillRect(i * px, j * px, px, px); }
    g.globalAlpha = 1;

    // 2) theme detail
    if (th === 'desert') {
      for (let k = 0; k < map.h * 3; k++) { // wind ripples
        const y = R() * H, x = R() * W, len = px * (2 + R() * 4);
        g.strokeStyle = 'rgba(170,110,50,0.16)'; g.lineWidth = 2; g.beginPath();
        for (let t = 0; t <= 1; t += 0.1) g.lineTo(x + t * len, y + Math.sin(t * 6 + k) * 3);
        g.stroke();
      }
      for (let k = 0; k < map.w * map.h * 2.5; k++) ell(R() * W, R() * H, 1 + R() * 3, 1 + R() * 2, R() * 3, R() < 0.6 ? 'rgba(150,95,45,0.22)' : 'rgba(255,240,210,0.45)');
      for (let k = 0; k < map.w * map.h * 0.06; k++) { // small cracked patches
        const x = R() * W, y = R() * H; g.strokeStyle = 'rgba(140,90,40,0.25)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y);
        for (let t = 0; t < 4; t++) g.lineTo(x + (R() - 0.5) * px, y + (R() - 0.5) * px); g.stroke();
      }
    } else if (th === 'forest') {
      for (let k = 0; k < map.w * map.h * 40; k++) { // grass blades
        const x = R() * W, y = R() * H, h = 3 + R() * 6;
        g.strokeStyle = R() < 0.5 ? 'rgba(40,110,30,0.35)' : 'rgba(170,230,110,0.35)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 3, y - h * 0.6, x + (R() - 0.5) * 4, y - h); g.stroke();
      }
      for (let k = 0; k < map.w * map.h * 0.5; k++) { // clover and tiny flowers
        const x = R() * W, y = R() * H;
        if (R() < 0.7) for (let a = 0; a < 3; a++) ell(x + Math.cos(a * 2.1) * 3, y + Math.sin(a * 2.1) * 3, 2.6, 2.2, a, 'rgba(60,140,45,0.55)');
        else { const c = ['#ffffff', '#ffd23f', '#ff9ac8'][Math.floor(R() * 3)]; for (let a = 0; a < 5; a++) ell(x + Math.cos(a * 1.26) * 2.2, y + Math.sin(a * 1.26) * 2.2, 1.6, 1.6, 0, c); ell(x, y, 1.3, 1.3, 0, '#ffb13b'); }
      }
      for (let k = 0; k < map.w * map.h * 0.04; k++) blot(R() * W, R() * H, px * (0.6 + R()), 'rgba(140,100,50,0.35)'); // dirt patches
    } else if (th === 'lab') {
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
      for (let j = 0; j <= map.h; j++) { g.beginPath(); g.moveTo(0, j * px); g.lineTo(W, j * px); g.stroke(); }
      for (let i = 0; i <= map.w; i++) { g.beginPath(); g.moveTo(i * px, 0); g.lineTo(i * px, H); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1;
      for (let j = 0; j <= map.h; j++) { g.beginPath(); g.moveTo(0, j * px + 2); g.lineTo(W, j * px + 2); g.stroke(); }
      for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) { // bolts and vents
        for (const [a, b] of [[5, 5], [px - 5, 5], [5, px - 5], [px - 5, px - 5]]) ell(i * px + a, j * px + b, 1.6, 1.6, 0, 'rgba(200,220,255,0.25)');
        if (R() < 0.06) { g.fillStyle = 'rgba(0,0,0,0.3)'; for (let v = 0; v < 4; v++) g.fillRect(i * px + 12, j * px + 12 + v * 7, px - 24, 3); }
      }
      g.strokeStyle = 'rgba(82,243,255,0.45)'; g.lineWidth = 3; g.shadowColor = '#52f3ff'; g.shadowBlur = 8;
      for (let i = 0; i <= map.w; i += 4) { g.beginPath(); g.moveTo(i * px, 0); g.lineTo(i * px, H); g.stroke(); }
      for (let j = 0; j <= map.h; j += 4) { g.beginPath(); g.moveTo(0, j * px); g.lineTo(W, j * px); g.stroke(); }
      g.shadowBlur = 0;
    } else { // frozen
      for (let k = 0; k < map.w * map.h * 0.25; k++) blot(R() * W, R() * H, px * (0.8 + R() * 1.6), 'rgba(140,190,240,0.16)');
      for (let k = 0; k < map.w * map.h * 0.05; k++) { // ice patches with cracks
        const x = R() * W, y = R() * H, r = px * (0.6 + R() * 0.9);
        ell(x, y, r, r * 0.7, R() * 3, 'rgba(170,215,255,0.45)');
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.2;
        for (let c = 0; c < 3; c++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * r * 1.6, y + (R() - 0.5) * r); g.stroke(); }
      }
      for (let k = 0; k < map.w * map.h * 3; k++) ell(R() * W, R() * H, 0.8 + R() * 1.4, 0.8 + R(), 0, R() < 0.7 ? 'rgba(255,255,255,0.9)' : 'rgba(120,170,220,0.3)');
    }

    // 3) baked contact shadows (ambient occlusion) around everything that stands on the floor
    for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) {
      const t = map.tiles[j][i];
      const cx = (i + 0.5) * px, cy = (j + 0.5) * px;
      if (t === '#' || t === 'X' || t === 'T' || t === 'R') blot(cx + px * 0.18, cy + px * 0.12, px * (t === '#' ? 1.15 : 0.9), `rgba(0,0,0,${t === '#' ? 0.32 : 0.24})`);
      if (t === 'g') blot(cx, cy, px * 0.85, 'rgba(0,40,0,0.22)');
      if (t === 'w') { g.fillStyle = 'rgba(40,80,120,0.4)'; g.fillRect(i * px, j * px, px, px); }
    }
    // darker band along the outer wall
    const edge = px * 1.4;
    for (const [x0, y0, x1, y1] of [[0, 0, 0, edge], [0, H, 0, H - edge]]) { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, Math.min(y0, y1), W, edge); }
    for (const [x0, x1] of [[0, edge], [W, W - edge]]) { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), 0, edge, H); }

    const tex = this.track(new THREE.CanvasTexture(cv));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const geo = new THREE.PlaneGeometry(map.w, map.h);
    const field = new THREE.Mesh(geo, this.track(new THREE.MeshToonMaterial({ map: tex, gradientMap: toonGradient() })));
    this.track(geo);
    field.rotation.x = -Math.PI / 2;
    field.position.set(map.ox + map.w / 2, 0, map.oz + map.h / 2);
    field.receiveShadow = true;
    this.group.add(field);
    const og = new THREE.PlaneGeometry(map.w + 60, map.h + 60);
    const outer = new THREE.Mesh(og, this.track(toon(new THREE.Color(T.ground[1]).multiplyScalar(0.85))));
    this.track(og);
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02;
    outer.receiveShadow = true;
    this.group.add(outer);
  }

  buildTiles(R) {
    const T = this.theme, th = this.map.theme;
    // ---- walls
    const walls = this.tiles('#');
    const wm = [], wc = [], caps = [];
    for (const [, , x, z] of walls) {
      wm.push(M(x, 0.65, z, (R() - 0.5) * 0.05, 1.02, 1.3 + R() * 0.08, 1.02));
      wc.push(new THREE.Color(T.wall).offsetHSL(0, 0, (R() - 0.5) * 0.06));
      caps.push(M(x, 1.36, z, 0, 1.04, 1, 1.04));
    }
    const wallMat = th === 'frozen' ? toon(0xffffff, { transparent: true, opacity: 0.92 }) : toon(0xffffff);
    applyWorldPattern(wallMat, { desert: 'blocks', forest: 'mossy', lab: 'panels', frozen: 'ice' }[th], { accent: th === 'forest' ? 0x4f9a35 : 0xffffff, glow: T.glow ?? 0x52f3ff });
    this.instanced(roundedBox(1, 1, 1, 0.14, [0, 0, 0], [0, 0, 0], 1), wallMat, wm, { receive: true, colors: wc });
    this.instanced(roundedBox(1, 0.12, 1, 0.05, [0, 0, 0], [0, 0, 0], 1), toon(T.wallTop), caps, { outline: false });
    if (th === 'lab') this.instanced(roundedBox(1.04, 0.07, 1.04, 0.02, [0, 0.4, 0]), new THREE.MeshBasicMaterial({ color: T.glow }), wm.map((m) => m.clone()), { outline: false, shadow: false });

    // ---- destructible obstacles (crates / barrels / tech crates / snowy crates)
    const xs = this.tiles('X');
    const xm = xs.map(([, , x, z]) => M(x, 0.5, z, (R() - 0.5) * 0.15));
    const ids = xs.map(([i, j]) => `x_${i}_${j}`);
    if (th === 'forest') {
      const barrel = lathe([[0.001, -0.5], [0.36, -0.5], [0.42, -0.25], [0.44, 0], [0.42, 0.25], [0.36, 0.5], [0.001, 0.5]], [0, 0, 0], [0, 0, 0], [1, 1, 1], 20);
      this.register(this.instanced(barrel, applyWorldPattern(toon(T.crate), 'wood'), xm, { receive: true }), ids, xm);
      this.register(this.instanced(mergeGeometries([torus(0.42, 0.035, [0, -0.25, 0], [Math.PI / 2, 0, 0]), torus(0.42, 0.035, [0, 0.25, 0], [Math.PI / 2, 0, 0])]), toon(0x5d6577), xm, { outline: false }), ids, xm);
    } else {
      this.register(this.instanced(roundedBox(0.94, 0.94, 0.94, 0.1, [0, 0, 0], [0, 0, 0], 1), th === 'lab' ? applyWorldPattern(toon(T.crate), 'panels', { glow: T.glow }) : applyWorldPattern(toon(T.crate), 'wood'), xm, { receive: true }), ids, xm);
      const frame = mergeGeometries([
        roundedBox(0.98, 0.14, 0.16, 0.05, [0, 0.42, 0.42], [0, 0, 0], 1), roundedBox(0.98, 0.14, 0.16, 0.05, [0, -0.42, 0.42], [0, 0, 0], 1),
        roundedBox(0.98, 0.14, 0.16, 0.05, [0, 0.42, -0.42], [0, 0, 0], 1), roundedBox(0.98, 0.14, 0.16, 0.05, [0, -0.42, -0.42], [0, 0, 0], 1),
        roundedBox(0.16, 0.14, 0.98, 0.05, [0.42, 0.42, 0], [0, 0, 0], 1), roundedBox(0.16, 0.14, 0.98, 0.05, [-0.42, 0.42, 0], [0, 0, 0], 1),
        roundedBox(1.1, 0.12, 0.06, 0.03, [0, 0, 0.47], [0, 0, Math.PI / 4], 1), roundedBox(1.1, 0.12, 0.06, 0.03, [0, 0, -0.47], [0, 0, -Math.PI / 4], 1),
      ]);
      const frameMat = th === 'lab' ? new THREE.MeshBasicMaterial({ color: T.glow }) : toon(T.crateFrame);
      this.register(this.instanced(frame, frameMat, xm, { outline: false }), ids, xm);
      if (th === 'frozen') this.register(this.instanced(ellipsoid(0.5, [0, 0.5, 0], [1, 0.25, 1]), toon(0xffffff), xm, { outline: false }), ids, xm);
    }

    // ---- bushes: 3-4 blobs per tile, see-through near the player
    const bushes = this.tiles('g');
    const bm = [], bc = [];
    for (const [, , x, z] of bushes) {
      const n = 3 + (R() < 0.5 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const s = 0.42 + R() * 0.18;
        bm.push(M(x + (R() - 0.5) * 0.55, 0.32 + R() * 0.25, z + (R() - 0.5) * 0.55, R() * 6, s, s * (0.9 + R() * 0.3), s));
        bc.push(new THREE.Color(R() < 0.75 ? T.bush : T.bushB).offsetHSL((R() - 0.5) * 0.03, 0, (R() - 0.5) * 0.08));
      }
    }
    const bushMat = toon(0xffffff, { transparent: true });
    bushMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.bushUniforms);
      sh.vertexShader = 'varying vec3 vBushW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\n vBushW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\n vBushW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
      sh.fragmentShader = 'uniform vec3 uPlayer; uniform float uFade; varying vec3 vBushW;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= mix(0.3, 1.0, smoothstep(uFade - 0.5, uFade + 0.3, distance(vBushW.xz, uPlayer.xz)));\n#include <opaque_fragment>');
    };
    bushMat.customProgramCacheKey = () => 'bush-fade';
    const bushGeo = new THREE.IcosahedronGeometry(1, 0);
    this.instanced(bushGeo, bushMat, bm, { outline: false, colors: bc });
    if (th === 'frozen') this.instanced(new THREE.IcosahedronGeometry(1, 0), toon(0xffffff), bm.map((m) => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.55, 0)).multiply(new THREE.Matrix4().makeScale(0.55, 0.3, 0.55))), { outline: false, shadow: false });
    if (th === 'desert' || th === 'forest') {
      const fl = [], fc = [];
      for (const [, , x, z] of bushes) if (R() < 0.35) { fl.push(M(x + (R() - 0.5) * 0.5, 0.82, z + (R() - 0.5) * 0.5)); fc.push(new THREE.Color([0xff7fb0, 0xffd23f, 0xffffff][Math.floor(R() * 3)])); }
      this.instanced(ellipsoid(0.08, [0, 0, 0], [1, 0.6, 1], [0, 0, 0], 8), toon(0xffffff), fl, { outline: false, shadow: false, colors: fc });
    }

    // ---- water and bridges
    const water = this.tiles('w');
    const wmx = water.map(([, , x, z]) => M(x, -0.06, z));
    const wMesh = this.instanced(new THREE.BoxGeometry(1, 0.1, 1), new THREE.MeshToonMaterial({ color: T.water, gradientMap: toonGradient(), transparent: true, opacity: 0.92 }), wmx, { outline: false, shadow: false, receive: true });
    if (wMesh) this.waterMeshes.push(wMesh);
    this.waterTiles = water;
    const bridges = this.tiles('=');
    this.instanced(roundedBox(1, 0.12, 1, 0.04), toon(T.bridge), bridges.map(([, , x, z]) => M(x, 0.03, z)), { outline: false, receive: true });
    const planks = [];
    for (const [, , x, z] of bridges) for (const o of [-0.3, 0, 0.3]) planks.push(M(x, 0.1, z + o, 0, 1, 1, 1));
    this.instanced(roundedBox(1.02, 0.04, 0.22, 0.02), toon(new THREE.Color(T.bridge).multiplyScalar(0.8)), planks, { outline: false, shadow: false });

    // ---- round solids: trees / cacti / pylons / crystals, and rocks
    this.buildPillars(this.tiles('T'), R, true);
    const rocks = this.tiles('R');
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    this.instanced(rockGeo, toon(T.rock), rocks.map(([, , x, z]) => M(x, 0.35, z, R() * 6, 1, 0.8 + R() * 0.3, 1, R() * 0.3)), { receive: true });
  }

  /** Theme pillars inside the field (solid) or as decoration outside it. */
  buildPillars(list, R, solid, scaleRange = [1, 1]) {
    if (!list.length) return;
    const th = this.map.theme;
    const s = () => scaleRange[0] + R() * (scaleRange[1] - scaleRange[0]);
    if (th === 'desert') {
      const cactus = mergeGeometries([cylinder(0.22, 0.26, 1.6, [0, 0.8, 0], [0, 0, 0], [1, 1, 1], 8), ellipsoid(0.22, [0, 1.6, 0], [1, 1, 1], [0, 0, 0], 7), cylinder(0.12, 0.12, 0.5, [0.32, 1.0, 0], [0, 0, Math.PI / 2], [1, 1, 1], 8), cylinder(0.11, 0.11, 0.45, [0.48, 1.25, 0], [0, 0, 0], [1, 1, 1], 8), ellipsoid(0.11, [0.48, 1.48, 0], [1, 1, 1], [0, 0, 0], 7), cylinder(0.1, 0.1, 0.4, [-0.28, 0.8, 0], [0, 0, Math.PI / 2], [1, 1, 1], 8), cylinder(0.1, 0.1, 0.35, [-0.44, 1.0, 0], [0, 0, 0], [1, 1, 1], 8), ellipsoid(0.1, [-0.44, 1.18, 0], [1, 1, 1], [0, 0, 0], 7)]);
      this.instanced(cactus, toon(0x5fa84a), list.map(([, , x, z]) => { const k = s(); return M(x, 0, z, R() * 6, k, k, k); }));
    } else if (th === 'lab') {
      const mats = list.map(([, , x, z]) => M(x, 0, z, R() * 6));
      this.instanced(mergeGeometries([lathe([[0.001, 0], [0.4, 0], [0.42, 0.12], [0.2, 0.2], [0.16, 1.4], [0.24, 1.5], [0.001, 1.55]])]), toon(0x5d6577), mats);
      this.instanced(new THREE.IcosahedronGeometry(0.2, 2), new THREE.MeshBasicMaterial({ color: 0xff4fd8 }), mats.map((m) => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.75, 0))), { outline: false, shadow: false });
    } else if (th === 'forest') {
      const trees = [], shrooms = [];
      list.forEach((t, k) => (k % 3 === 2 ? shrooms : trees).push(t));
      const tm = trees.map(([, , x, z]) => { const k = s(); return M(x, 0, z, R() * 6, k, k, k); });
      this.instanced(mergeGeometries([cylinder(0.2, 0.3, 1.8, [0, 0.9, 0], [0, 0, 0], [1, 1, 1], 10)]), toon(0x8a5530), tm);
      const leaves = [], lc = [];
      for (const m of tm) for (const [bx, by, bz, br] of [[0, 2.2, 0, 0.95], [0.55, 1.85, 0.2, 0.7], [-0.5, 1.9, -0.15, 0.72], [0.1, 2.7, -0.1, 0.65]]) {
        leaves.push(m.clone().multiply(M(bx, by, bz, 0, br, br * 0.9, br)));
        lc.push(new THREE.Color(0x4fae3f).offsetHSL((R() - 0.5) * 0.03, 0, (R() - 0.5) * 0.08));
      }
      this.instanced(new THREE.IcosahedronGeometry(1, 0), toon(0xffffff), leaves, { colors: lc });
      const sm = shrooms.map(([, , x, z]) => { const k = s() * 1.2; return M(x, 0, z, R() * 6, k, k, k); });
      this.instanced(cylinder(0.16, 0.22, 1.0, [0, 0.5, 0]), toon(0xf3e6c8), sm);
      this.instanced(ellipsoid(0.62, [0, 1.05, 0], [1, 0.55, 1]), toon(0xe0413b), sm);
      this.instanced(ellipsoid(0.09, [0.3, 1.25, 0.2], [1, 0.4, 1]), toon(0xffffff), sm, { outline: false });
    } else {
      const sp = list.map(([, , x, z]) => { const k = s(); return M(x, 0, z, R() * 6, k, k, k); });
      this.instanced(mergeGeometries([place(new THREE.OctahedronGeometry(0.32, 0), [0, 0.8, 0], [0, 0, 0], [1, 2.6, 1]), place(new THREE.OctahedronGeometry(0.2, 0), [0.3, 0.45, 0.1], [0, 0, -0.4], [1, 2.2, 1]), place(new THREE.OctahedronGeometry(0.18, 0), [-0.25, 0.4, -0.12], [0.3, 0, 0.4], [1, 2.2, 1])]), toon(0x9fe0ff, { emissive: 0x1a4a6a }), sp);
    }
  }

  buildBorder(R) {
    const T = this.theme, b = this.map.bounds, th = this.map.theme;
    const m = [];
    for (let x = b.minX - 0.5; x <= b.maxX + 0.5; x += 1) { m.push(M(x, 0.4, b.minZ - 0.5)); m.push(M(x, 0.4, b.maxZ + 0.5)); }
    for (let z = b.minZ + 0.5; z <= b.maxZ - 0.5; z += 1) { m.push(M(b.minX - 0.5, 0.4, z)); m.push(M(b.maxX + 0.5, 0.4, z)); }
    const borderMat = applyWorldPattern(toon(new THREE.Color(T.wall).multiplyScalar(0.85)), { desert: 'blocks', forest: 'mossy', lab: 'panels', frozen: 'ice' }[th], { accent: th === 'forest' ? 0x4f9a35 : 0xffffff, glow: T.glow ?? 0x52f3ff });
    this.instanced(roundedBox(1.0, 0.8, 1.0, 0.14, [0, 0, 0], [0, 0, 0], 1), borderMat, m, { receive: true });
  }

  buildDecor(R) {
    const b = this.map.bounds, th = this.map.theme;
    const pts = [];
    for (let k = 0; k < 70; k++) {
      const side = k % 4, t = R(), d = 2 + R() * 9;
      let x, z;
      if (side === 0) { x = b.minX - d; z = b.minZ - 6 + t * (b.maxZ - b.minZ + 12); }
      else if (side === 1) { x = b.maxX + d; z = b.minZ - 6 + t * (b.maxZ - b.minZ + 12); }
      else if (side === 2) { z = b.minZ - d; x = b.minX + t * (b.maxX - b.minX); }
      else { z = b.maxZ + d; x = b.minX + t * (b.maxX - b.minX); }
      pts.push([0, 0, x, z]);
    }
    this.buildPillars(pts.slice(0, 24), R, false, [1.0, 1.8]);
    // theme blobs: dunes / machine blocks / bushes / snow hills
    const big = pts.slice(40).map(([, , x, z]) => M(x, -0.2, z, R() * 6, 1.4 + R() * 1.6, 0.6 + R() * 0.7, 1.4 + R() * 1.6));
    const col = { desert: 0xe9bd78, lab: 0x2d3445, forest: 0x4a9a3a, frozen: 0xffffff }[th];
    if (th === 'lab') {
      this.instanced(roundedBox(1.6, 1.4, 1.2, 0.15), toon(0x3a4152), big.map((m) => m.clone().multiply(M(0, 0.9, 0, 0, 0.6, 1.2, 0.6))));
      this.instanced(roundedBox(1.0, 0.5, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0x52f3ff }), big.map((m) => m.clone().multiply(M(0, 1.2, 0.37, 0, 0.6, 1.2, 0.6))), { outline: false, shadow: false });
    } else this.instanced(new THREE.IcosahedronGeometry(1, 1), toon(col), big, { outline: false, receive: true });
  }

  destroyProp(id) {
    const parts = this.propInstances.get(id);
    if (!parts || this.destroyed.has(id)) return false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { mesh, index } of parts) { mesh.setMatrixAt(index, zero); mesh.instanceMatrix.needsUpdate = true; }
    this.destroyed.add(id);
    return true;
  }

  propColor(id) { return id.startsWith('x_') ? [this.theme.crate, this.theme.crateFrame] : [0xd99a55, 0x9a5f2c]; }

  update(dt, player, effects) {
    this.time += dt;
    if (player) this.bushUniforms.uPlayer.value.set(player.x, 0, player.z);
    this.updateAmbient(dt, player);
    if (this.waterTiles?.length && Math.random() < dt * 6) {
      const [, , x, z] = this.waterTiles[Math.floor(Math.random() * this.waterTiles.length)];
      effects.ring(x + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6, 0.05, 0.35, 0.8, 0xffffff, 0.01);
    }
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
    this.group.removeFromParent();
  }
}
