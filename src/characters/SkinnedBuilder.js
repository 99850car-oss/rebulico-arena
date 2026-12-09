// Characters/SkinnedBuilder — turns a bone hierarchy + sculpted parts into real SkinnedMeshes
// that share one THREE.Skeleton. Parts are authored in bind pose (model space, feet on y=0,
// facing +Z) and skinned to their bone, exactly like a rigged GLB character.
import * as THREE from 'three';
import { mergeGeometries, outlineMaterial } from '../effects/ToonKit.js';
import { applySurfaceShader } from './Surfaces.js';

/**
 * @param {Array<{name:string,parent?:string,pos:[number,number,number]}>} boneSpecs world-space bind positions
 * @param {Array<{geo:THREE.BufferGeometry,bone:string,mat:string,outline?:boolean,shadow?:boolean}>} parts
 * @param {Record<string,THREE.Material>} materials
 */
export function buildSkinnedCharacter(boneSpecs, parts, materials, { outlineThickness = 0.022, surface = null, rim = 0xffffff } = {}) {
  const group = new THREE.Group();
  const bones = [];
  const byName = {};
  for (const spec of boneSpecs) {
    const b = new THREE.Bone();
    b.name = spec.name;
    const parent = spec.parent ? byName[spec.parent] : null;
    if (spec.parent && !parent) throw new Error(`Bone "${spec.name}" has unknown parent "${spec.parent}"`);
    const ppos = parent ? parent.userData.world : [0, 0, 0];
    b.position.set(spec.pos[0] - ppos[0], spec.pos[1] - ppos[1], spec.pos[2] - ppos[2]);
    b.userData.world = spec.pos;
    b.userData.bindPosition = b.position.clone();
    (parent ?? group).add(b);
    byName[spec.name] = b;
    bones.push(b);
  }
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  const boneIndex = Object.fromEntries(bones.map((b, i) => [b.name, i]));

  // Performance: every part's colour is baked into vertex colours, so a whole character is drawn with
  // three calls (lit toon body, unlit glowing details, outline hull) instead of one per material.
  for (const part of parts) {
    if (!(part.bone in boneIndex)) throw new Error(`Part skinned to unknown bone "${part.bone}"`);
    if (!materials[part.mat]) throw new Error(`Part uses unknown material "${part.mat}"`);
  }
  const lit = parts.filter((p) => !materials[p.mat].isMeshBasicMaterial);
  const glow = parts.filter((p) => materials[p.mat].isMeshBasicMaterial);
  const outlineParts = parts.filter((p) => p.outline !== false);

  const makeMesh = (list, material, name, withColor, withSurface = false) => {
    const geo = mergeGeometries(list.map((p) => p.geo));
    const count = geo.attributes.position.count;
    const si = new Uint16Array(count * 4);
    const sw = new Float32Array(count * 4);
    const col = withColor ? new Float32Array(count * 3) : null;
    const sf = withSurface ? new Float32Array(count * 4) : null;
    const sf2 = withSurface ? new Float32Array(count * 4) : null;
    const sfCache = {};
    let v = 0;
    for (const p of list) {
      const n = p.geo.attributes.position.count;
      const bi = boneIndex[p.bone];
      const c = materials[p.mat].color;
      const S = withSurface ? (sfCache[p.mat] ??= surface(p.mat, c)) : null;
      for (let i = 0; i < n; i++, v++) {
        si[v * 4] = bi; sw[v * 4] = 1;
        if (col) { col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; }
        if (S) {
          sf[v * 4] = S.pattern; sf[v * 4 + 1] = S.scale; sf[v * 4 + 2] = S.gloss; sf[v * 4 + 3] = S.strength;
          sf2[v * 4] = S.color2.r; sf2[v * 4 + 1] = S.color2.g; sf2[v * 4 + 2] = S.color2.b; sf2[v * 4 + 3] = S.glow;
        }
      }
    }
    if (sf) { geo.setAttribute('aSurf', new THREE.Float32BufferAttribute(sf, 4)); geo.setAttribute('aSurf2', new THREE.Float32BufferAttribute(sf2, 4)); }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.SkinnedMesh(geo, material);
    mesh.name = name;
    mesh.frustumCulled = false; // animated pose can leave the bind-pose bounds
    group.add(mesh);
    mesh.bind(skeleton, new THREE.Matrix4());
    return mesh;
  };

  const meshes = [];
  const anyToon = Object.values(materials).find((m) => m.isMeshToonMaterial);
  const doubleSided = lit.some((p) => materials[p.mat].side === THREE.DoubleSide);
  const bodyMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: anyToon?.gradientMap ?? null, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
  if (surface) applySurfaceShader(bodyMat, { rim });
  const body = makeMesh(lit, bodyMat, 'body', true, !!surface);
  body.castShadow = true;
  meshes.push(body);
  let glowMesh = null;
  if (glow.length) {
    glowMesh = makeMesh(glow, new THREE.MeshBasicMaterial({ vertexColors: true }), 'glow', true);
    meshes.push(glowMesh);
  }
  const outlineMesh = makeMesh(outlineParts, outlineMaterial(outlineThickness), 'outline', false);
  outlineMesh.castShadow = false;
  // the per-part materials only supplied colours
  for (const m of Object.values(materials)) m.dispose();

  // Part geometries are now merged; free the originals.
  for (const p of parts) p.geo.dispose();

  return { group, skeleton, bones: byName, meshes, outlineMesh, bodyMat };
}

/** Free GPU resources of a character built with buildSkinnedCharacter. */
export function disposeCharacter(built) {
  for (const m of [...built.meshes, built.outlineMesh].filter(Boolean)) {
    m.geometry.dispose();
    m.material.dispose();
  }
  built.texture?.dispose();
  for (const d of built.decals ?? []) { d.geometry.dispose(); d.material.dispose(); } // textures are cached and shared
  built.skeleton.dispose();
  built.group.removeFromParent();
}
