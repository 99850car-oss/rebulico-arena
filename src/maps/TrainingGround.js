// Maps/TrainingGround — 3D scenery for the training ground, built from TrainingGroundData.
// Repeated props use InstancedMesh (+ instanced outline hulls). Trees and grass are real 3D volumes.
import * as THREE from 'three';
import { propId } from './TrainingGroundData.js';
import { toon, toonGradient, outlineMaterial, roundedBox, ellipsoid, cylinder, cone, lathe, torus, mergeGeometries } from '../effects/ToonKit.js';

function rand(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class TrainingGroundView {
  constructor(scene, data) {
    this.data = data;
    this.group = new THREE.Group();
    this.group.name = 'map_training';
    scene.add(this.group);
    this.disposables = [];
    this.propInstances = new Map(); // prop id → [{mesh, index, matrix}] (destructible props only)
    this.destroyed = new Set();
    this.outline = this.track(outlineMaterial(0.03));
    const R = rand(7);

    this.buildGround(R);
    this.buildBorder(R);
    this.buildProps(R);
    this.buildDecor(R);
  }

  track(x) { this.disposables.push(x); return x; }

  instanced(geo, mat, matrices, { outline = true, shadow = true, receive = false, colors = null } = {}) {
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

  mesh(geo, mat, { outline = true, shadow = true, receive = false } = {}) {
    this.track(geo); this.track(mat);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = shadow; m.receiveShadow = receive;
    this.group.add(m);
    if (outline) this.group.add(new THREE.Mesh(geo, this.outline));
    return m;
  }

  buildGround(R) {
    const b = this.data.bounds;
    const W = b.maxX - b.minX, D = b.maxZ - b.minZ;
    // Field texture: mowed stripes, soft noise, chalk training lines.
    const cv = document.createElement('canvas');
    const px = 48;
    cv.width = W * px; cv.height = D * px;
    const g = cv.getContext('2d');
    for (let i = 0; i < W; i += 2) {
      g.fillStyle = '#7fcf5a'; g.fillRect(i * px, 0, px, cv.height);
      g.fillStyle = '#74c451'; g.fillRect((i + 1) * px, 0, px, cv.height);
    }
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(30,90,30,0.07)';
      const s = 2 + R() * 5;
      g.beginPath(); g.ellipse(R() * cv.width, R() * cv.height, s, s * 0.6, R() * 3, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 6; g.lineCap = 'round';
    const cx = cv.width / 2, cz = cv.height / 2;
    g.beginPath(); g.arc(cx, cz, 2.6 * px, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(px * 0.8, cz); g.lineTo(cv.width - px * 0.8, cz); g.stroke();
    g.strokeRect(px * 0.8, px * 0.8, cv.width - px * 1.6, cv.height - px * 1.6);
    // target pads under the dummies
    for (const d of this.data.dummies) {
      const x = (d.x - b.minX) * px, z = (d.z - b.minZ) * px;
      g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.beginPath(); g.arc(x, z, 0.85 * px, 0, Math.PI * 2); g.stroke();
      if (d.patrol) {
        g.setLineDash([14, 12]);
        g.beginPath(); g.moveTo((d.patrol.ax - b.minX) * px, z); g.lineTo((d.patrol.bx - b.minX) * px, z); g.stroke();
        g.setLineDash([]);
      }
    }
    const tex = this.track(new THREE.CanvasTexture(cv));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const field = this.mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshToonMaterial({ map: tex, gradientMap: toonGradient() }), { outline: false, shadow: false, receive: true });
    field.rotation.x = -Math.PI / 2;
    field.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);

    // Outer meadow (slightly darker) extends beyond the camera limits.
    const outer = this.mesh(new THREE.PlaneGeometry(W + 40, D + 40), toon(0x5fae45), { outline: false, shadow: false, receive: true });
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.02;
  }

  buildBorder(R) {
    const b = this.data.bounds;
    // Low rounded curb all around the field.
    const curb = [];
    const seg = 2;
    const pushSeg = (x, z, rotY) => curb.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.12, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)), new THREE.Vector3(1, 1, 1)));
    for (let x = b.minX + seg / 2; x < b.maxX; x += seg) { pushSeg(x, b.minZ - 0.3, 0); pushSeg(x, b.maxZ + 0.3, 0); }
    for (let z = b.minZ + seg / 2; z < b.maxZ; z += seg) { pushSeg(b.minX - 0.3, z, Math.PI / 2); pushSeg(b.maxX + 0.3, z, Math.PI / 2); }
    this.instanced(roundedBox(seg - 0.06, 0.26, 0.55, 0.1), toon(0xf1e3c4), curb, { receive: true });

    // Wooden fence posts + rails outside the curb.
    const posts = [], rails = [];
    const off = 1.0;
    const rect = [[b.minX - off, b.minZ - off], [b.maxX + off, b.minZ - off], [b.maxX + off, b.maxZ + off], [b.minX - off, b.maxZ + off]];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = rect[i], [bx, bz] = rect[(i + 1) % 4];
      const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 2.4);
      const yaw = Math.atan2(bx - ax, bz - az);
      for (let k = 0; k < n; k++) {
        const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        posts.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.55, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 0.3, (R() - 0.5) * 0.08)), new THREE.Vector3(1, 1, 1)));
        const t2 = (k + 0.5) / n, mx = ax + (bx - ax) * t2, mz = az + (bz - az) * t2;
        for (const y of [0.42, 0.78]) {
          rails.push(new THREE.Matrix4().compose(new THREE.Vector3(mx, y, mz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, (R() - 0.5) * 0.05)), new THREE.Vector3(1, 1, len / n / 2.4)));
        }
      }
    }
    this.instanced(roundedBox(0.22, 1.1, 0.22, 0.07), toon(0xa9683a), posts);
    this.instanced(roundedBox(0.1, 0.14, 2.45, 0.05), toon(0xc98a52), rails);
  }

  buildProps(R) {
    const byType = (t) => this.data.props.filter((p) => p.type === t);

    // Stone walls = stacks of irregular rounded blocks + mossy cap (collider is the full box).
    const blocks = [], blockColors = [], caps = [];
    for (const w of byType('stone')) {
      const along = w.w >= w.d;
      const len = along ? w.w : w.d, thick = along ? w.d : w.w;
      const n = Math.max(2, Math.round(len / 0.9));
      for (let row = 0; row < 2; row++) {
        const shift = row % 2 ? 0.45 : 0;
        for (let i = 0; i < n; i++) {
          const u = -len / 2 + (i + 0.5) * (len / n) + (row ? shift - 0.225 : 0);
          if (Math.abs(u) > len / 2 - 0.2) continue;
          const sx = len / n * (0.98 + R() * 0.06), sy = 0.56 + R() * 0.05, sz = thick * (0.94 + R() * 0.08);
          const x = w.x + (along ? u : 0), z = w.z + (along ? 0 : u);
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0.3 + row * 0.58, z),
            new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.06, (along ? 0 : Math.PI / 2) + (R() - 0.5) * 0.06, (R() - 0.5) * 0.05)),
            new THREE.Vector3(sx, sy, sz));
          blocks.push(m);
          const c = new THREE.Color(0x9aa3b5).offsetHSL(0, 0, (R() - 0.5) * 0.08);
          blockColors.push(c);
        }
      }
      caps.push(new THREE.Matrix4().compose(new THREE.Vector3(w.x, w.h + 0.02, w.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, along ? 0 : Math.PI / 2, 0)), new THREE.Vector3(len * 0.96, 1, thick * 0.9)));
    }
    const blockMat = toon(0xffffff);
    this.instanced(roundedBox(1, 1, 1, 0.16), blockMat, blocks, { receive: true, colors: blockColors });
    this.instanced(roundedBox(1, 0.12, 1, 0.05), toon(0x6fbf4a), caps, { outline: false });

    const ids = (t) => this.data.props.map((p, i) => [p, i]).filter(([p]) => p.type === t).map(([p, i]) => propId(p, i));
    const register = (mesh, idList, matrices) => {
      for (const m of [mesh, mesh.userData.hull].filter(Boolean)) {
        idList.forEach((id, k) => {
          if (!this.propInstances.has(id)) this.propInstances.set(id, []);
          this.propInstances.get(id).push({ mesh: m, index: k, matrix: matrices[k].clone() });
        });
      }
    };

    // Crates: body + darker frame planks.
    const crates = byType('crate').map((c) => new THREE.Matrix4().compose(new THREE.Vector3(c.x, 0.5, c.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (R() - 0.5) * 0.12, 0)), new THREE.Vector3(1, 1, 1)));
    const crateIds = ids('crate');
    register(this.instanced(roundedBox(0.96, 0.96, 0.96, 0.1), toon(0xd99a55), crates, { receive: true }), crateIds, crates);
    const frameGeo = mergeGeometries([
      roundedBox(0.16, 0.98, 0.16, 0.05, [0.42, 0, 0.42]), roundedBox(0.16, 0.98, 0.16, 0.05, [-0.42, 0, 0.42]),
      roundedBox(0.16, 0.98, 0.16, 0.05, [0.42, 0, -0.42]), roundedBox(0.16, 0.98, 0.16, 0.05, [-0.42, 0, -0.42]),
      roundedBox(0.98, 0.14, 0.16, 0.05, [0, 0.43, 0.43]), roundedBox(0.98, 0.14, 0.16, 0.05, [0, -0.43, 0.43]),
      roundedBox(0.98, 0.14, 0.16, 0.05, [0, 0.43, -0.43]), roundedBox(0.98, 0.14, 0.16, 0.05, [0, -0.43, -0.43]),
      roundedBox(0.16, 0.14, 0.98, 0.05, [0.43, 0.43, 0]), roundedBox(0.16, 0.14, 0.98, 0.05, [-0.43, 0.43, 0]),
      roundedBox(1.12, 0.12, 0.06, 0.03, [0, 0, 0.48], [0, 0, Math.PI / 4]), roundedBox(1.12, 0.12, 0.06, 0.03, [0, 0, -0.48], [0, 0, -Math.PI / 4]),
      roundedBox(0.06, 0.12, 1.12, 0.03, [0.48, 0, 0], [Math.PI / 4, 0, 0]), roundedBox(0.06, 0.12, 1.12, 0.03, [-0.48, 0, 0], [-Math.PI / 4, 0, 0]),
    ]);
    register(this.instanced(frameGeo, toon(0x9a5f2c), crates, { outline: false }), crateIds, crates);

    // Barrels (lathe) with metal hoops and a lid.
    const barrels = byType('barrel').map((b) => new THREE.Matrix4().compose(new THREE.Vector3(b.x, 0, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)), new THREE.Vector3(1, 1, 1)));
    const barrelIds = ids('barrel');
    register(this.instanced(lathe([[0.001, 0], [0.36, 0], [0.42, 0.25], [0.44, 0.5], [0.42, 0.75], [0.36, 1.0], [0.001, 1.0]], [0, 0, 0], [0, 0, 0], [1, 1, 1], 24), toon(0xd8433b), barrels, { receive: true }), barrelIds, barrels);
    register(this.instanced(mergeGeometries([torus(0.4, 0.035, [0, 0.22, 0], [Math.PI / 2, 0, 0], [1.04, 1.04, 1]), torus(0.4, 0.035, [0, 0.78, 0], [Math.PI / 2, 0, 0], [1.04, 1.04, 1]), cylinder(0.3, 0.3, 0.04, [0, 1.0, 0])]), toon(0x5d6577), barrels, { outline: false }), barrelIds, barrels);
    register(this.instanced(cylinder(0.08, 0.08, 0.03, [0.15, 0.62, 0.42], [Math.PI / 2, 0, 0]), new THREE.MeshBasicMaterial({ color: 0xfff1d0 }), barrels, { outline: false, shadow: false }), barrelIds, barrels);

    // Rocks: displaced dodecahedrons.
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const rp = rockGeo.attributes.position, rv = new THREE.Vector3();
    for (let i = 0; i < rp.count; i++) {
      rv.fromBufferAttribute(rp, i);
      const n = 1 + 0.12 * Math.sin(rv.x * 5.1 + rv.z * 3.3) + 0.08 * Math.cos(rv.y * 7.7);
      rp.setXYZ(i, rv.x * n, rv.y * n, rv.z * n);
    }
    const rockSmooth = rockGeo;
    rockSmooth.computeVertexNormals();
    const rocks = byType('rock').map((r) => new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.h * 0.35, r.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(R(), R() * 6, R() * 0.4)), new THREE.Vector3(r.r * 1.05, r.h * 0.7, r.r * 1.05)));
    this.instanced(rockSmooth, toon(0x8e97ab), rocks, { receive: true });

    // Trees (inside field and as background decor).
    const trees = byType('tree').map((t) => ({ x: t.x, z: t.z, s: t.h / 3.1 }));
    const b = this.data.bounds;
    for (let i = 0; i < 26; i++) {
      const side = i % 4;
      const t = R();
      let x, z;
      if (side === 0) { x = b.minX - 2.5 - R() * 3; z = b.minZ + t * (b.maxZ - b.minZ); }
      else if (side === 1) { x = b.maxX + 2.5 + R() * 3; z = b.minZ + t * (b.maxZ - b.minZ); }
      else if (side === 2) { z = b.minZ - 2.5 - R() * 3; x = b.minX + t * (b.maxX - b.minX); }
      else { z = b.maxZ + 2.5 + R() * 2.5; x = b.minX + t * (b.maxX - b.minX); }
      trees.push({ x, z, s: 0.9 + R() * 0.5 });
    }
    const trunkM = [], leafM = [], leafC = [];
    for (const t of trees) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0));
      trunkM.push(new THREE.Matrix4().compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(t.s, t.s, t.s)));
      const blobs = [[0, 2.2, 0, 1.0], [0.6, 1.85, 0.2, 0.72], [-0.55, 1.9, -0.15, 0.75], [0.1, 2.75, -0.1, 0.7], [-0.1, 1.75, 0.55, 0.62]];
      for (const [bx, by, bz, br] of blobs) {
        leafM.push(new THREE.Matrix4().compose(new THREE.Vector3(t.x + bx * t.s, by * t.s, t.z + bz * t.s), q, new THREE.Vector3(br * t.s, br * t.s * 0.9, br * t.s)));
        leafC.push(new THREE.Color(0x4fae3f).offsetHSL((R() - 0.5) * 0.03, 0, (R() - 0.5) * 0.08));
      }
    }
    this.instanced(mergeGeometries([cylinder(0.2, 0.32, 1.8, [0, 0.9, 0], [0, 0, 0], [1, 1, 1], 10), cylinder(0.06, 0.1, 0.7, [0.3, 1.35, 0], [0, 0, -0.9], [1, 1, 1], 8)]), toon(0x8a5530), trunkM);
    this.instanced(new THREE.IcosahedronGeometry(1, 2), toon(0xffffff), leafM, { colors: leafC });
  }

  buildDecor(R) {
    const b = this.data.bounds;
    const blocked = (x, z, pad) => this.data.props.some((p) => (p.w !== undefined
      ? Math.abs(x - p.x) < p.w / 2 + pad && Math.abs(z - p.z) < p.d / 2 + pad
      : Math.hypot(x - p.x, z - p.z) < p.r + pad));
    // 3D grass tufts (three blades each) scattered on the field edges and the meadow.
    const tuftGeo = mergeGeometries([cone(0.05, 0.32, [0, 0.16, 0]), cone(0.045, 0.26, [0.06, 0.12, 0.02], [0, 0, -0.35]), cone(0.045, 0.24, [-0.05, 0.11, -0.02], [0.1, 0, 0.4])]);
    const tufts = [], tuftC = [];
    for (let i = 0; i < 420; i++) {
      const x = b.minX - 6 + R() * (b.maxX - b.minX + 12), z = b.minZ - 6 + R() * (b.maxZ - b.minZ + 12);
      const inside = x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ;
      if (inside && (Math.abs(x) < b.maxX - 2.2 && Math.abs(z) < b.maxZ - 2.2)) continue; // keep combat area readable
      if (blocked(x, z, 0.3)) continue;
      const s = 0.8 + R() * 0.7;
      tufts.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)), new THREE.Vector3(s, s, s)));
      tuftC.push(new THREE.Color(0x58b33d).offsetHSL(0, 0, (R() - 0.3) * 0.12));
    }
    this.instanced(tuftGeo, toon(0xffffff), tufts, { outline: false, shadow: false, colors: tuftC });

    // Flowers: stem-less blossoms (5 petals + heart) in the meadow outside the fence.
    const petals = [], petalC = [], hearts = [];
    const palette = [0xff6b9a, 0xffd23f, 0xffffff, 0x8fd3ff, 0xff8f4a];
    for (let i = 0; i < 90; i++) {
      const x = b.minX - 6 + R() * (b.maxX - b.minX + 12), z = b.minZ - 6 + R() * (b.maxZ - b.minZ + 12);
      if (x > b.minX - 1.3 && x < b.maxX + 1.3 && z > b.minZ - 1.3 && z < b.maxZ + 1.3) continue;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0));
      petals.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.12, z), q, new THREE.Vector3(1, 1, 1)));
      petalC.push(new THREE.Color(palette[i % palette.length]));
      hearts.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.15, z), q, new THREE.Vector3(1, 1, 1)));
    }
    const petalGeo = mergeGeometries([0, 1, 2, 3, 4].map((k) => ellipsoid(0.07, [Math.cos(k * 1.2566) * 0.08, 0, Math.sin(k * 1.2566) * 0.08], [1, 0.35, 0.7], [0, -k * 1.2566, 0], 10)));
    this.instanced(petalGeo, toon(0xffffff), petals, { outline: false, shadow: false, colors: petalC });
    this.instanced(ellipsoid(0.045, [0, 0, 0], [1, 0.6, 1], [0, 0, 0], 10), toon(0xffb21f), hearts, { outline: false, shadow: false });
  }

  propColor(id) { return id.startsWith('barrel') ? [0xd8433b, 0x5d6577] : [0xd99a55, 0x9a5f2c]; }

  /** Hide a destroyed prop (all its instanced parts). Returns its type colours for debris. */
  destroyProp(id) {
    const parts = this.propInstances.get(id);
    if (!parts || this.destroyed.has(id)) return false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const { mesh, index } of parts) { mesh.setMatrixAt(index, zero); mesh.instanceMatrix.needsUpdate = true; }
    this.destroyed.add(id);
    return true;
  }

  /** Restore every destroyed prop (new match). */
  resetProps() {
    for (const id of this.destroyed) {
      for (const { mesh, index, matrix } of this.propInstances.get(id)) { mesh.setMatrixAt(index, matrix); mesh.instanceMatrix.needsUpdate = true; }
    }
    this.destroyed.clear();
  }

  dispose() {
    for (const d of this.disposables) d.dispose?.();
    this.group.removeFromParent();
  }
}
