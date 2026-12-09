// Characters/VoxelBuilder — crisp voxel characters: sharp-edged boxes whose six faces each get their own
// hand-painted region in one texture atlas (like a block-game skin, painted in high resolution).
// Parts are skinned rigidly to the shared bones, so every existing animation drives them.
import * as THREE from 'three';
import { toonGradient } from '../effects/ToonKit.js';

export const CELL = 0.04;   // model units per texture cell ("pixel" of the skin)
const PX = 8;               // canvas pixels per cell (sharp, never blurry)

/** Face order of THREE.BoxGeometry: +x, -x, +y, -y, +z, -z. Names as seen on the character. */
const FACES = ['left', 'right', 'top', 'bottom', 'front', 'back'];

/** A voxel box. `paint` is {front, back, left, right, top, bottom, all} → (p, cw, ch) painters. */
export function VB(w, h, d, pos = [0, 0, 0], rot = [0, 0, 0], paint = null) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.userData.vox = { w, h, d, paint };
  if (rot[0] || rot[1] || rot[2]) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(...pos);
  return g;
}

function hash(a, b, c) { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
const _c = new THREE.Color();
function shade(hex, k) { _c.set(hex); _c.multiplyScalar(k); return `#${_c.getHexString()}`; }

/** Painting helper handed to painters: everything in cell units, origin at the face's top-left. */
function painter(g, x0, y0, cw, ch, seed) {
  const P = {
    cw, ch,
    rect(x, y, w, h, color) { g.fillStyle = typeof color === 'number' ? `#${new THREE.Color(color).getHexString()}` : color; g.fillRect(x0 + x * PX, y0 + y * PX, w * PX, h * PX); },
    /** Fills with a base colour and a subtle per-cell variation (the hand-painted block look). */
    fill(color, amount = 0.06, x = 0, y = 0, w = cw, h = ch) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) P.rect(i, j, 1, 1, shade(color, 1 + (hash(i, j, seed) - 0.5) * amount * 2));
    },
    cell(x, y, color) { P.rect(x, y, 1, 1, color); },
    /** Horizontal / vertical bands. */
    hband(y, h, color, amount = 0.05) { P.fill(color, amount, 0, y, cw, h); },
    vband(x, w, color, amount = 0.05) { P.fill(color, amount, x, 0, w, ch); },
    /** Soft edge shading: darker bottom row, lighter top row. */
    bevel(k = 0.1) {
      g.fillStyle = `rgba(0,0,0,${k})`; g.fillRect(x0, y0 + (ch - 1) * PX, cw * PX, PX);
      g.fillStyle = `rgba(255,255,255,${k * 0.7})`; g.fillRect(x0, y0, cw * PX, PX);
    },
    darken(x, y, w, h, k = 0.2) { g.fillStyle = `rgba(0,0,0,${k})`; g.fillRect(x0 + x * PX, y0 + y * PX, w * PX, h * PX); },
    lighten(x, y, w, h, k = 0.2) { g.fillStyle = `rgba(255,255,255,${k})`; g.fillRect(x0 + x * PX, y0 + y * PX, w * PX, h * PX); },
    seed,
  };
  return P;
}

class Atlas {
  constructor(width = 1024) { this.W = width; this.x = 0; this.y = 0; this.rowH = 0; this.items = []; }
  alloc(w, h) {
    if (this.x + w > this.W) { this.x = 0; this.y += this.rowH + 2; this.rowH = 0; }
    const r = { x: this.x, y: this.y, w, h };
    this.x += w + 2; this.rowH = Math.max(this.rowH, h);
    return r;
  }
  get height() { return this.y + this.rowH; }
}

/**
 * @param boneSpecs bones (world bind positions)
 * @param parts [{bone, geo (VB box or any geometry), color, paint?, glow?}]
 */
const TEXTURES = new Map(); // painted atlases, shared by every copy of the same hero + skin

export function buildVoxelSkinned(boneSpecs, parts, cacheKey = null) {
  const group = new THREE.Group();
  const bones = [], byName = {};
  for (const spec of boneSpecs) {
    const b = new THREE.Bone(); b.name = spec.name;
    const parent = spec.parent ? byName[spec.parent] : null;
    const pp = parent ? parent.userData.world : [0, 0, 0];
    b.position.set(spec.pos[0] - pp[0], spec.pos[1] - pp[1], spec.pos[2] - pp[2]);
    b.userData.world = spec.pos; b.userData.bindPosition = b.position.clone();
    (parent ?? group).add(b); byName[spec.name] = b; bones.push(b);
  }
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const boneIndex = Object.fromEntries(bones.map((b, i) => [b.name, i]));

  // 1) lay out every face in the atlas
  const atlas = new Atlas(1024);
  const jobs = [];
  let seed = 1;
  for (const p of parts) {
    if (!(p.bone in boneIndex)) throw new Error(`Voxel part on unknown bone "${p.bone}"`);
    const v = p.geo.userData.vox;
    if (v) {
      const dims = [[v.d, v.h], [v.d, v.h], [v.w, v.d], [v.w, v.d], [v.w, v.h], [v.w, v.h]];
      p.rects = dims.map(([fw, fh], k) => {
        const cw = Math.max(1, Math.round(fw / CELL)), ch = Math.max(1, Math.round(fh / CELL));
        const r = atlas.alloc(cw * PX, ch * PX);
        jobs.push({ r, cw, ch, face: FACES[k], part: p, seed: seed++ });
        return r;
      });
    } else {
      p.rects = null;
      const r = atlas.alloc(PX, PX);
      p.solid = r;
      jobs.push({ r, cw: 1, ch: 1, face: 'all', part: p, seed: seed++ });
    }
  }
  // 2) paint
  const H = 1 << Math.ceil(Math.log2(Math.max(8, atlas.height)));
  const cached = cacheKey ? TEXTURES.get(cacheKey) : null;
  const cv = !cached && typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (cv) {
    cv.width = atlas.W; cv.height = H;
    const g = cv.getContext('2d');
    for (const j of jobs) {
      const P = painter(g, j.r.x, j.r.y, j.cw, j.ch, j.seed);
      P.fill(j.part.color, j.part.noise ?? 0.06);
      const pt = j.part.paint;
      const fn = pt && (typeof pt === 'function' ? pt : pt[j.face] ?? (j.face === 'left' || j.face === 'right' ? pt.side : null) ?? pt.all);
      if (fn) fn(P, j.cw, j.ch, j.face);
      if (j.part.bevel !== false && j.cw > 1) P.bevel(j.face === 'top' || j.face === 'bottom' ? 0.04 : 0.1);
    }
  }
  const tex = cached ?? (cv ? new THREE.CanvasTexture(cv) : null);
  if (tex && !cached) {
    if (cacheKey) TEXTURES.set(cacheKey, tex);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
  }

  // 3) remap UVs, skin and merge (lit body + glowing parts)
  const merge = (list) => {
    let vc = 0, ic = 0;
    for (const p of list) { vc += p.geo.attributes.position.count; ic += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count; }
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2);
    const si = new Uint16Array(vc * 4), sw = new Float32Array(vc * 4), idx = new Uint32Array(ic);
    let vo = 0, io = 0;
    for (const p of list) {
      const g = p.geo;
      if (!g.attributes.normal) g.computeVertexNormals();
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, vo * 3);
      nor.set(g.attributes.normal.array, vo * 3);
      const guv = g.attributes.uv;
      for (let i = 0; i < n; i++) {
        let u, v;
        if (p.rects) {
          const r = p.rects[Math.floor(i / 4)];
          const su = guv.getX(i), sv = guv.getY(i);
          u = (r.x + su * r.w) / atlas.W; v = 1 - (r.y + (1 - sv) * r.h) / H;
        } else { u = (p.solid.x + PX / 2) / atlas.W; v = 1 - (p.solid.y + PX / 2) / H; }
        uv[(vo + i) * 2] = u; uv[(vo + i) * 2 + 1] = v;
        si[(vo + i) * 4] = boneIndex[p.bone]; sw[(vo + i) * 4] = 1;
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo;
      else for (let i = 0; i < n; i++) idx[io++] = i + vo;
      vo += n;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    return out;
  };
  const meshes = [];
  const bodyMat = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonGradient() });
  const body = new THREE.SkinnedMesh(merge(parts.filter((p) => !p.glow)), bodyMat);
  body.name = 'body'; body.frustumCulled = false; body.castShadow = true;
  group.add(body); body.bind(skeleton, new THREE.Matrix4()); meshes.push(body);
  const glowParts = parts.filter((p) => p.glow);
  if (glowParts.length) {
    const gm = new THREE.SkinnedMesh(merge(glowParts), new THREE.MeshBasicMaterial({ map: tex }));
    gm.name = 'glow'; gm.frustumCulled = false;
    group.add(gm); gm.bind(skeleton, new THREE.Matrix4()); meshes.push(gm);
  }
  for (const p of parts) p.geo.dispose();
  // a cached atlas is shared: only free it here when it was not cached
  return { group, skeleton, bones: byName, meshes, outlineMesh: null, bodyMat, texture: cacheKey ? null : tex };
}
