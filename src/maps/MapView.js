// Maps/MapView — themed 3D scenery built from a tile map: Desert, Neon Lab, Enchanted Forest, Frozen Fortress.
// Everything repeated is an InstancedMesh (+ instanced outline hull). Bushes are real 3D clusters with a
// shader that makes them see-through around the local player so you can see yourself inside.
import * as THREE from 'three';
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
    const T = this.theme, map = this.map, px = 32;
    const cv = document.createElement('canvas');
    cv.width = map.w * px; cv.height = map.h * px;
    const g = cv.getContext('2d');
    for (let j = 0; j < map.h; j++) for (let i = 0; i < map.w; i++) {
      g.fillStyle = T.ground[(i + j) % 2];
      g.fillRect(i * px, j * px, px, px);
      const t = map.tiles[j][i];
      if (t === 'g') { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(i * px, j * px, px, px); }
    }
    for (let k = 0; k < map.w * map.h * 1.5; k++) {
      g.fillStyle = T.speck;
      const s = 1.5 + R() * 3;
      g.beginPath(); g.ellipse(R() * cv.width, R() * cv.height, s, s * 0.6, R() * 3, 0, Math.PI * 2); g.fill();
    }
    if (T.line) {
      g.strokeStyle = T.line; g.lineWidth = 2;
      for (let i = 0; i <= map.w; i += 2) { g.beginPath(); g.moveTo(i * px, 0); g.lineTo(i * px, cv.height); g.stroke(); }
      for (let j = 0; j <= map.h; j += 2) { g.beginPath(); g.moveTo(0, j * px); g.lineTo(cv.width, j * px); g.stroke(); }
    }
    const tex = this.track(new THREE.CanvasTexture(cv));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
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
    this.instanced(roundedBox(1, 1, 1, 0.14), wallMat, wm, { receive: true, colors: wc });
    this.instanced(roundedBox(1, 0.12, 1, 0.05), toon(T.wallTop), caps, { outline: false });
    if (th === 'lab') this.instanced(roundedBox(1.04, 0.07, 1.04, 0.02, [0, 0.4, 0]), new THREE.MeshBasicMaterial({ color: T.glow }), wm.map((m) => m.clone()), { outline: false, shadow: false });

    // ---- destructible obstacles (crates / barrels / tech crates / snowy crates)
    const xs = this.tiles('X');
    const xm = xs.map(([, , x, z]) => M(x, 0.5, z, (R() - 0.5) * 0.15));
    const ids = xs.map(([i, j]) => `x_${i}_${j}`);
    if (th === 'forest') {
      const barrel = lathe([[0.001, -0.5], [0.36, -0.5], [0.42, -0.25], [0.44, 0], [0.42, 0.25], [0.36, 0.5], [0.001, 0.5]], [0, 0, 0], [0, 0, 0], [1, 1, 1], 20);
      this.register(this.instanced(barrel, toon(T.crate), xm, { receive: true }), ids, xm);
      this.register(this.instanced(mergeGeometries([torus(0.42, 0.035, [0, -0.25, 0], [Math.PI / 2, 0, 0]), torus(0.42, 0.035, [0, 0.25, 0], [Math.PI / 2, 0, 0])]), toon(0x5d6577), xm, { outline: false }), ids, xm);
    } else {
      this.register(this.instanced(roundedBox(0.94, 0.94, 0.94, 0.1), toon(T.crate), xm, { receive: true }), ids, xm);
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
    const bushGeo = new THREE.IcosahedronGeometry(1, 1);
    this.instanced(bushGeo, bushMat, bm, { outline: false, colors: bc });
    if (th === 'frozen') this.instanced(new THREE.IcosahedronGeometry(1, 1), toon(0xffffff), bm.map((m) => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.55, 0)).multiply(new THREE.Matrix4().makeScale(0.55, 0.3, 0.55))), { outline: false, shadow: false });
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
      const cactus = mergeGeometries([cylinder(0.22, 0.26, 1.6, [0, 0.8, 0]), ellipsoid(0.22, [0, 1.6, 0]), cylinder(0.12, 0.12, 0.5, [0.32, 1.0, 0], [0, 0, Math.PI / 2]), cylinder(0.11, 0.11, 0.45, [0.48, 1.25, 0]), ellipsoid(0.11, [0.48, 1.48, 0]), cylinder(0.1, 0.1, 0.4, [-0.28, 0.8, 0], [0, 0, Math.PI / 2]), cylinder(0.1, 0.1, 0.35, [-0.44, 1.0, 0]), ellipsoid(0.1, [-0.44, 1.18, 0])]);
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
      this.instanced(new THREE.IcosahedronGeometry(1, 1), toon(0xffffff), leaves, { colors: lc });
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
    const T = this.theme, b = this.map.bounds;
    const m = [];
    for (let x = b.minX - 0.5; x <= b.maxX + 0.5; x += 1) { m.push(M(x, 0.4, b.minZ - 0.5)); m.push(M(x, 0.4, b.maxZ + 0.5)); }
    for (let z = b.minZ + 0.5; z <= b.maxZ - 0.5; z += 1) { m.push(M(b.minX - 0.5, 0.4, z)); m.push(M(b.maxX + 0.5, 0.4, z)); }
    this.instanced(roundedBox(1.0, 0.8, 1.0, 0.14), toon(new THREE.Color(T.wall).multiplyScalar(0.85)), m, { receive: true });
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
    } else this.instanced(new THREE.IcosahedronGeometry(1, 2), toon(col), big, { outline: false, receive: true });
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
