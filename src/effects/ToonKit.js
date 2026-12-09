// Effects/ToonKit — shared cartoon look: 3-band toon shading, inverted-hull outlines, geometry helpers.
import * as THREE from 'three';

let gradientTex = null;
export function toonGradient() {
  if (gradientTex) return gradientTex;
  // 4 tones: deep shadow, shadow, lit, highlight — soft but clearly cartoon.
  const data = new Uint8Array([90, 90, 90, 255, 165, 165, 165, 255, 230, 230, 230, 255, 255, 255, 255, 255]);
  gradientTex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  gradientTex.minFilter = THREE.NearestFilter;
  gradientTex.magFilter = THREE.NearestFilter;
  gradientTex.generateMipmaps = false;
  gradientTex.needsUpdate = true;
  return gradientTex;
}

export function toon(color, extra = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...extra });
}

/**
 * Inverted-hull outline. Vertices are pushed along their normal *before* skinning/instancing,
 * so it works for SkinnedMesh, InstancedMesh and plain meshes alike.
 */
export function outlineMaterial(thickness = 0.022, color = 0x1d1424) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.userData.thickness = { value: thickness };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uOutline = m.userData.thickness;
    shader.vertexShader = 'uniform float uOutline;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  transformed += normalize(normal) * uOutline;'
    );
  };
  m.customProgramCacheKey = () => 'outline-hull';
  return m;
}

// ---------- geometry helpers (all return non-indexed-safe BufferGeometry in final position) ----------

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

/** Apply position / euler rotation / scale to a geometry in place. */
export function place(geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  _e.set(rot[0], rot[1], rot[2]);
  _q.setFromEuler(_e);
  _s.set(scale[0], scale[1], scale[2]);
  _p.set(pos[0], pos[1], pos[2]);
  _m.compose(_p, _q, _s);
  geo.applyMatrix4(_m);
  return geo;
}

export function ellipsoid(r, pos, scale = [1, 1, 1], rot = [0, 0, 0], seg = 14) {
  return place(new THREE.SphereGeometry(r, seg, Math.max(10, seg * 0.7 | 0)), pos, rot, scale);
}

export function capsule(r, len, pos, rot = [0, 0, 0], scale = [1, 1, 1]) {
  return place(new THREE.CapsuleGeometry(r, len, 4, 10), pos, rot, scale);
}

export function cone(r, h, pos, rot = [0, 0, 0], scale = [1, 1, 1]) {
  return place(new THREE.ConeGeometry(r, h, 9, 1), pos, rot, scale);
}

export function torus(r, tube, pos, rot = [0, 0, 0], scale = [1, 1, 1], arc = Math.PI * 2) {
  return place(new THREE.TorusGeometry(r, tube, 6, 18, arc), pos, rot, scale);
}

export function cylinder(rTop, rBot, h, pos, rot = [0, 0, 0], scale = [1, 1, 1], seg = 12) {
  return place(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1), pos, rot, scale);
}

/** Lathe from [radius, y] pairs (y ascending or descending), revolved around Y, then placed. */
export function lathe(profile, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], seg = 16) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y));
  const g = new THREE.LatheGeometry(pts, seg);
  g.computeVertexNormals();
  return place(g, pos, rot, scale);
}

/** Rounded box built from a subdivided box whose vertices are pulled toward a rounded shape. */
export function roundedBox(w, h, d, radius, pos = [0, 0, 0], rot = [0, 0, 0], seg = 2) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const hx = w / 2 - radius, hy = h / 2 - radius, hz = d / 2 - radius;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    const dir = v.clone().sub(c);
    if (dir.lengthSq() < 1e-12) continue;
    dir.normalize();
    p.setXYZ(i, c.x + dir.x * radius, c.y + dir.y * radius, c.z + dir.z * radius);
    n.setXYZ(i, dir.x, dir.y, dir.z);
  }
  // Merge seams so outlines don't split at the box faces.
  g.deleteAttribute('uv');
  const merged = mergeVertices(g);
  merged.computeVertexNormals();
  return place(merged, pos, rot);
}

/** Minimal vertex welding (position-based) — avoids depending on BufferGeometryUtils. */
export function mergeVertices(geo, tol = 1e-4) {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.attributes.position;
  const map = new Map();
  const newPos = [];
  const index = [];
  const k = 1 / tol;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${Math.round(x * k)}_${Math.round(y * k)}_${Math.round(z * k)}`;
    let id = map.get(key);
    if (id === undefined) { id = newPos.length / 3; map.set(key, id); newPos.push(x, y, z); }
    index.push(id);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  out.setIndex(index);
  if (src !== geo) src.dispose();
  geo.dispose();
  return out;
}

/** Concatenate several geometries (position+normal only) into one indexed geometry. */
export function mergeGeometries(geos) {
  let vCount = 0, iCount = 0;
  for (const g of geos) {
    vCount += g.attributes.position.count;
    iCount += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const idx = new Uint32Array(iCount);
  let vo = 0, io = 0;
  for (const g of geos) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, vo * 3);
    nor.set(g.attributes.normal.array, vo * 3);
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo; }
    else { for (let i = 0; i < g.attributes.position.count; i++) idx[io++] = i + vo; }
    vo += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
