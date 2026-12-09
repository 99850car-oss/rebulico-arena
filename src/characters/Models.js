// Characters/Models — sculpted, rigged 3D models for every character, the boss and their skins.
// All humanoids share REX_BONES (so every animation works on every body); size differences come from
// a uniform scale on the root group. Weapons are skinned to the hand/forearm bones so they follow the hands.
import * as THREE from 'three';
import { toon, ellipsoid, capsule, cone, torus, cylinder, lathe, roundedBox, place } from '../effects/ToonKit.js';
import { buildSkinnedCharacter } from './SkinnedBuilder.js';
import { REX_BONES, buildRexModel } from './RexModel.js';
import { getSkin } from './Skins.js';
import { surfaceLookup } from './Surfaces.js';
import { buildBlockHero } from './BlockModels.js';
import { buildVoxelHero, VOXEL_HEROES, VOXEL_SCALE } from './VoxelHeroes.js';
import { PLAYABLE } from './CharacterDefs.js';

const PI = Math.PI;

// --------------------------------------------------------------------------------- shared helpers
function materialsFrom(P, flat = new Set()) {
  const m = {};
  for (const [k, v] of Object.entries(P)) {
    if (k.startsWith('glow') || k === 'pupil') m[k] = new THREE.MeshBasicMaterial({ color: v });
    else m[k] = toon(v);
  }
  return m;
}

/** Open shell (hood): a sphere with a gap facing +Z. */
function shell(r, pos, scale, gap = 1.9) {
  const g = new THREE.SphereGeometry(r, 26, 18, PI / 2 + gap / 2, 2 * PI - gap);
  return place(g, pos, [0, 0, 0], scale);
}

/** Curved tube (bows, tails, roots). */
function tube(points, radius, seg = 16) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, seg, radius, 8, false);
}

function eyes(add, style, P) {
  for (const s of [1, -1]) {
    if (style === 'big' || style === 'happy') {
      const big = style === 'happy' ? 1.15 : 1;
      add('head', 'eyeWhite', ellipsoid(0.1 * big, [0.15 * s, 1.56, 0.355], [0.85, 1.15, 0.55], [0, 0.3 * s, 0]));
      add('head', 'pupil', ellipsoid(0.058 * big, [0.142 * s, 1.555, 0.405], [1, 1.2, 0.5], [0, 0.3 * s, 0]), { outline: false });
      add('head', 'eyeWhite', ellipsoid(0.022, [0.125 * s, 1.588, 0.43]), { outline: false });
      if (P.iris) add('head', 'iris', ellipsoid(0.03, [0.143 * s, 1.548, 0.418], [1, 1.2, 0.5], [0, 0.3 * s, 0]), { outline: false });
    } else if (style === 'narrow') {
      add('head', 'glowEye', ellipsoid(0.075, [0.14 * s, 1.56, 0.37], [1.2, 0.38, 0.4], [0, 0.3 * s, -0.2 * s]), { outline: false });
    }
  }
}

function brows(add, mat, angle = 0.3, y = 1.68) {
  for (const s of [1, -1]) add('head', mat, capsule(0.03, 0.13, [0.155 * s, y, 0.385], [0, 0.25 * s, PI / 2 + angle * s]));
}

function mouth(add, kind) {
  if (kind === 'grin') {
    add('head', 'mouth', ellipsoid(1, [0.02, 1.35, 0.37], [0.12, 0.055, 0.06], [0, 0, 0.1]));
    add('head', 'teeth', ellipsoid(1, [0.025, 1.365, 0.395], [0.095, 0.022, 0.035], [0, 0, 0.1]), { outline: false });
  } else if (kind === 'smile') {
    add('head', 'mouth', torus(0.07, 0.018, [0, 1.37, 0.385], [0.25, 0, PI], [1, 1, 1], PI), { outline: false });
  } else if (kind === 'open') {
    add('head', 'mouth', ellipsoid(1, [0, 1.35, 0.375], [0.07, 0.06, 0.05]));
  }
}

/**
 * Generic chibi humanoid body. Materials: skin, top, top2, bottom, sleeve, glove, boots, sole, eyeWhite, pupil, mouth, teeth.
 * cfg: { headR, eyes, mouth, browsMat, noRightHand, noLegs, chest:[...profile], gloveScale }
 */
function humanoid(add, P, cfg = {}) {
  const hr = cfg.headR ?? 0.42;
  add('head', 'skin', ellipsoid(hr, [0, 1.52, 0], [1, 0.95, 0.98], [0, 0, 0], 20));
  if (cfg.jaw !== false) add('head', 'skin', ellipsoid(0.28, [0, 1.38, 0.07], [1.15, 0.78, 1]));
  if (cfg.ears !== false) for (const s of [1, -1]) add('head', 'skin', ellipsoid(0.085, [0.4 * s, 1.5, 0], [0.6, 1, 0.8]));
  if (cfg.nose !== false) add('head', 'skin', ellipsoid(0.055, [0, 1.465, 0.405], [1.1, 0.9, 1]));
  eyes(add, cfg.eyes ?? 'big', P);
  if (cfg.browsMat) brows(add, cfg.browsMat, cfg.browAngle ?? 0.25);
  mouth(add, cfg.mouth ?? 'smile');
  add('neck', 'skin', cylinder(0.11, 0.12, 0.14, [0, 1.12, 0]));
  add('chest', 'top', lathe(cfg.chest ?? [[0, 0.85], [0.24, 0.85], [0.31, 0.94], [0.32, 1.04], [0.27, 1.13], [0.13, 1.17], [0, 1.17]], [0, 0, 0], [0, 0, 0], [1, 1, 0.84], 24));
  add('spine', 'top2', ellipsoid(0.25, [0, 0.78, 0], [1.05, 0.78, 0.86]));
  add('hips', 'bottom', ellipsoid(0.25, [0, 0.62, 0], [1.1, 0.7, 0.88]));
  const gs = cfg.gloveScale ?? 1;
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R';
    add(`upperArm${L}`, 'sleeve', ellipsoid(0.13, [0.35 * s, 1.04, 0], [1, 0.9, 1]));
    add(`upperArm${L}`, 'sleeve', capsule(0.08, 0.13, [0.355 * s, 0.9, 0]));
    if (!(s < 0 && cfg.noRightForearm)) {
      add(`foreArm${L}`, cfg.foreMat ?? 'sleeve', capsule(0.075, 0.09, [0.365 * s, 0.72, 0]));
      if (!(s < 0 && cfg.noRightHand)) {
        add(`hand${L}`, 'glove', ellipsoid(0.105 * gs, [0.37 * s, 0.56, 0.01], [1, 1.05, 1.1]));
        add(`hand${L}`, 'glove', ellipsoid(0.045 * gs, [0.33 * s, 0.585, 0.08], [1, 1.2, 1]));
      }
    }
    if (!cfg.noLegs) {
      add(`thigh${L}`, 'bottom', capsule(0.095, 0.1, [0.15 * s, 0.45, 0]));
      add(`shin${L}`, 'bottom', capsule(0.08, 0.07, [0.16 * s, 0.23, 0]));
    }
    add(`foot${L}`, 'boots', ellipsoid(1, [0.16 * s, 0.1, 0.05], [0.125, 0.1, 0.19]));
    add(`foot${L}`, 'sole', roundedBox(0.23, 0.045, 0.37, 0.02, [0.16 * s, 0.024, 0.05]));
  }
}

function spikes(add, mat, list, base = 0.11) {
  for (const [x, y, z, rx, rz, s] of list) add('head', mat, cone(base * s, 0.34 * s, [x, y, z], [rx, 0, rz]));
}

// --------------------------------------------------------------------------------- accessories
const ACCESSORIES = {
  sunglasses(add) {
    for (const s of [1, -1]) add('head', 'shades', roundedBox(0.17, 0.1, 0.03, 0.03, [0.15 * s, 1.57, 0.42], [0, 0.25 * s, 0]));
    add('head', 'shades', roundedBox(0.1, 0.025, 0.02, 0.01, [0, 1.585, 0.44]));
  },
  headphones(add) {
    add('head', 'phones', torus(0.44, 0.03, [0, 1.62, 0], [0, PI / 2, 0], [1, 1, 1], PI));
    for (const s of [1, -1]) add('head', 'phones', cylinder(0.11, 0.11, 0.08, [0.43 * s, 1.5, 0], [0, 0, PI / 2]));
  },
  strawHat(add) {
    add('head', 'straw', cylinder(0.62, 0.66, 0.04, [0, 1.86, -0.02]));
    add('head', 'straw', lathe([[0.001, 2.12], [0.2, 2.1], [0.3, 1.98], [0.32, 1.86]], [0, 0, -0.02]));
    add('head', 'hatBand', torus(0.315, 0.03, [0, 1.9, -0.02], [PI / 2, 0, 0]));
  },
  crown(add) {
    add('head', 'gold', lathe([[0.25, 2.02], [0.28, 2.1], [0.28, 2.14], [0.25, 2.14]], [0, 0, 0], [0, 0, 0], [1, 1, 1], 20));
    for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; add('head', 'gold', cone(0.06, 0.2, [Math.sin(a) * 0.27, 2.23, Math.cos(a) * 0.27])); }
    add('head', 'glowGem', ellipsoid(0.05, [0, 2.09, 0.29]), { outline: false });
  },
  halo(add) { add('head', 'glowFx', torus(0.38, 0.03, [0, 1.62, -0.38], [0, 0, 0], [1, 1, 1], PI * 1.5), { outline: false }); },
  horns(add, mat = 'horn') {
    for (const s of [1, -1]) add('head', mat, tube([[0.25 * s, 1.78, 0.05], [0.4 * s, 1.95, -0.05], [0.42 * s, 2.15, -0.2]], 0.05));
    for (const s of [1, -1]) add('head', mat, cone(0.05, 0.12, [0.42 * s, 2.2, -0.22], [-0.6, 0, 0]));
  },
  wings(add, mat = 'wing') {
    for (const s of [1, -1]) for (let k = 0; k < 4; k++) {
      add('chest', mat, ellipsoid(1, [0.32 * s + 0.12 * k * s, 1.15 + 0.05 * k, -0.38 - 0.03 * k], [0.08, 0.32 - k * 0.04, 0.03], [0.2, 0, -0.5 * s - k * 0.25 * s]));
    }
  },
  cape(add, mat = 'cape') {
    add('chest', mat, lathe([[0.3, 1.12], [0.38, 0.8], [0.45, 0.35], [0.47, 0.2]], [0, 0, -0.1], [0, 0, 0], [1, 1, 0.55], 20), { shadow: true });
  },
  tail(add, mat = 'tailMat') {
    add('hips', mat, tube([[0, 0.6, -0.2], [0, 0.45, -0.5], [0.15, 0.3, -0.75], [0.3, 0.35, -0.9]], 0.07));
    add('hips', mat, cone(0.08, 0.18, [0.36, 0.38, -0.98], [0, 0, -PI / 2]));
  },
  butterflyWings(add) {
    for (const s of [1, -1]) {
      add('chest', 'wingA', ellipsoid(1, [0.32 * s, 1.18, -0.36], [0.28, 0.24, 0.025], [0, 0.35 * s, 0.4 * s]));
      add('chest', 'wingB', ellipsoid(1, [0.26 * s, 0.88, -0.34], [0.18, 0.14, 0.025], [0, 0.35 * s, -0.4 * s]));
    }
  },
};

// --------------------------------------------------------------------------------- characters
const BUILDERS = {
  nyx(add, P, skin) {
    humanoid(add, P, { eyes: 'narrow', mouth: 'none', nose: false, ears: false, jaw: true, foreMat: 'sleeve' });
    add('head', 'hood', shell(0.47, [0, 1.56, -0.02], [1.04, 1.02, 1.04]));
    add('head', 'hood', cone(0.16, 0.36, [0, 1.86, -0.36], [-1.0, 0, 0]));
    add('head', 'mask', ellipsoid(0.3, [0, 1.38, 0.13], [1.2, 0.62, 0.95]));
    add('head', 'accent', roundedBox(0.5, 0.05, 0.05, 0.02, [0, 1.47, 0.39]), { outline: false });
    add('chest', 'accent', torus(0.17, 0.06, [0, 1.12, 0], [PI / 2, 0, 0]));
    add('chest', 'accent', tube([[0.05, 1.1, -0.2], [0.12, 0.9, -0.42], [0.22, 0.7, -0.55]], 0.05));
    add('chest', 'accent', tube([[-0.05, 1.1, -0.2], [-0.05, 0.92, -0.45], [-0.12, 0.76, -0.62]], 0.045));
    add('hips', 'top2', torus(0.26, 0.04, [0, 0.7, 0], [PI / 2, 0, 0], [1, 0.86, 1]));
    for (const s of [1, -1]) add('hips', 'accent', roundedBox(0.09, 0.1, 0.06, 0.025, [0.2 * s, 0.68, 0.16]));
    for (const s of [1, -1]) add(`upperArm${s > 0 ? 'L' : 'R'}`, 'accent', ellipsoid(0.12, [0.37 * s, 1.08, 0], [1.1, 0.7, 1]));
    const len = skin?.legendary ? 1.45 : 1;
    for (const [hand, s] of [['handL', 1], ['handR', -1]]) {
      add(hand, 'metal', cylinder(0.03, 0.03, 0.14, [0.37 * s, 0.5, 0.02]));
      add(hand, 'metal', torus(0.05, 0.015, [0.37 * s, 0.44, 0.02], [PI / 2, 0, 0]));
      add(hand, 'glowBlade', ellipsoid(1, [0.37 * s, 0.44 - 0.19 * len, 0.02], [0.04, 0.2 * len, 0.012]), { outline: false });
    }
  },

  volt(add, P, skin) {
    humanoid(add, P, { eyes: 'big', mouth: 'grin', browsMat: 'hair', browAngle: 0.15, gloveScale: 1.35 });
    add('head', 'hair', ellipsoid(0.43, [0, 1.72, -0.06], [1.04, 0.72, 1.0]));
    spikes(add, 'hair', [[0, 1.96, 0.18, 0.8, 0, 1.1], [-0.18, 1.94, 0.12, 0.7, 0.5, 1], [0.18, 1.94, 0.12, 0.7, -0.5, 1], [0.08, 2.0, -0.05, 0.2, -0.3, 1], [-0.3, 1.8, 0, 0.2, 1.1, 0.8], [0.3, 1.8, 0, 0.2, -1.1, 0.8], [0, 1.85, -0.32, -1.1, 0, 0.9]]);
    if (!skin?.legendary) {
      add('head', 'strap', torus(0.43, 0.025, [0, 1.72, 0], [PI / 2 - 0.15, 0, 0]), { outline: false });
      for (const s of [1, -1]) {
        add('head', 'metal', torus(0.085, 0.03, [0.14 * s, 1.75, 0.36], [-0.4, 0.3 * s, 0]));
        add('head', 'glowLens', ellipsoid(0.07, [0.14 * s, 1.75, 0.37], [1, 1, 0.4], [-0.4, 0.3 * s, 0]), { outline: false });
      }
    } else {
      add('head', 'metal', shell(0.47, [0, 1.6, -0.02], [1.04, 0.95, 1.04], 2.4));
      add('head', 'glowLens', roundedBox(0.52, 0.09, 0.06, 0.03, [0, 1.6, 0.4]), { outline: false });
      add('head', 'metal', cylinder(0.02, 0.02, 0.3, [0.3, 2.0, -0.1], [0, 0, -0.3]));
      add('head', 'glowCore', ellipsoid(0.05, [0.36, 2.15, -0.1]), { outline: false });
    }
    add('chest', 'top', roundedBox(0.5, 0.1, 0.3, 0.04, [0, 1.12, 0.02]));
    const pack = skin?.legendary ? 1.25 : 1;
    add('chest', 'metal', roundedBox(0.36 * pack, 0.4 * pack, 0.22, 0.07, [0, 0.98, -0.32]));
    for (let k = 0; k < 3; k++) add('chest', 'accent', torus(0.07, 0.025, [0.1, 1.2 + k * 0.06, -0.32], [PI / 2, 0, 0]), { outline: false });
    add('chest', 'metal', cylinder(0.015, 0.015, 0.36, [-0.12, 1.32, -0.32]));
    add('chest', 'glowCore', ellipsoid(0.05, [-0.12, 1.52, -0.32]), { outline: false });
    add('chest', 'glowCore', roundedBox(0.16, 0.16, 0.03, 0.04, [0, 0.95, -0.44]), { outline: false });
    if (skin?.legendary) for (const s of [1, -1]) add('chest', 'metal', cylinder(0.05, 0.08, 0.3, [0.16 * s, 1.35, -0.32]));
    for (const [hand, s] of [['handL', 1], ['handR', -1]]) add(hand, 'glowCore', roundedBox(0.09, 0.07, 0.03, 0.015, [0.37 * s, 0.57, 0.14]), { outline: false });
    add('hips', 'accent', torus(0.26, 0.035, [0, 0.69, 0], [PI / 2, 0, 0], [1, 0.86, 1]), { outline: false });
    add('hips', 'metal', roundedBox(0.1, 0.12, 0.06, 0.025, [0.2, 0.66, 0.17]));
  },

  brutus(add, P, skin) {
    humanoid(add, P, { headR: 0.36, eyes: 'narrow', mouth: 'none', nose: false, ears: false, chest: [[0, 0.82], [0.32, 0.82], [0.42, 0.95], [0.44, 1.06], [0.36, 1.16], [0.15, 1.2], [0, 1.2]], gloveScale: 2.1, foreMat: 'skin' });
    add('head', 'skin', ellipsoid(0.2, [0, 1.66, 0.25], [1.6, 0.45, 0.8]));                   // heavy brow
    add('head', 'skin', ellipsoid(0.22, [0, 1.36, 0.12], [1.4, 0.7, 1.0]));                  // jaw
    add('head', 'teeth', roundedBox(0.2, 0.04, 0.04, 0.015, [0, 1.33, 0.32]), { outline: false });
    for (const [x, y, z, s] of [[0.42, 1.16, 0, 1.25], [-0.42, 1.16, 0, 1.25], [0, 1.15, -0.28, 1.1], [0.2, 0.96, -0.3, 0.85], [-0.22, 0.9, -0.3, 0.8]]) {
      add(x > 0.3 ? 'upperArmL' : x < -0.3 ? 'upperArmR' : 'chest', 'rock', place(new THREE.DodecahedronGeometry(0.2 * s, 0), [x, y, z], [0.3, 0.5, 0.2]));
    }
    const cr = skin?.legendary ? 'glowCrystal' : 'crystal';
    for (const [b, x, y, z, rx, rz, s] of [['upperArmL', 0.45, 1.35, -0.05, 0.2, -0.4, 1.1], ['upperArmL', 0.35, 1.32, 0.1, 0.4, -0.2, 0.8], ['upperArmR', -0.45, 1.35, -0.05, 0.2, 0.4, 1.1], ['chest', 0, 1.3, -0.3, -0.5, 0, 1.2], ['chest', 0.15, 1.2, -0.38, -0.8, -0.3, 0.8], ['head', 0.1, 1.88, -0.05, -0.2, -0.3, 0.7], ['head', -0.12, 1.86, 0, 0.1, 0.4, 0.6]]) {
      add(b, cr, place(new THREE.OctahedronGeometry(0.11 * s, 0), [x, y, z], [rx, 0, rz], [0.7, 1.8, 0.7]));
    }
    for (const s of [1, -1]) add(`foreArm${s > 0 ? 'L' : 'R'}`, 'skin', ellipsoid(0.17, [0.37 * s, 0.72, 0], [1, 1.25, 1]));
    if (skin?.legendary) ACCESSORIES.horns(add, 'rock');
  },

  pix(add, P, skin) {
    humanoid(add, P, { eyes: 'big', mouth: 'grin', browsMat: 'hair', browAngle: 0.35, noRightHand: true });
    add('head', 'hair', ellipsoid(0.445, [0, 1.62, -0.05], [1.04, 0.88, 1.02]));
    add('head', 'hair', ellipsoid(0.2, [0.22, 1.66, 0.3], [1.1, 0.55, 0.5], [0, 0, -0.5]));        // side bangs
    add('head', 'hair', ellipsoid(0.16, [-0.25, 1.7, 0.28], [1, 0.5, 0.5], [0, 0, 0.6]));
    add('head', 'hair', tube([[0, 1.9, -0.25], [0, 2.05, -0.45], [0, 1.85, -0.7], [0, 1.6, -0.75]], 0.09));   // ponytail
    add('head', 'accent', torus(0.08, 0.03, [0, 1.92, -0.28], [0.6, 0, 0]), { outline: false });
    for (const s of [1, -1]) add('head', 'accent', ellipsoid(0.03, [0.4 * s, 1.43, 0.02]), { outline: false });
    add('chest', 'top', torus(0.19, 0.06, [0, 1.12, 0.02], [PI / 2 + 0.2, 0, 0], [1, 0.8, 1]));
    add('chest', 'accent', roundedBox(0.1, 0.1, 0.02, 0.03, [0.15, 1.0, 0.28], [0, 0.3, 0.3]), { outline: false });
    add('chest', 'top2', roundedBox(0.18, 0.28, 0.04, 0.05, [0, 0.98, 0.25]), { outline: false });
    // rifle along the right forearm (points forward when the forearm is raised)
    const cx = -0.37, lg = skin?.legendary ? 1.25 : 1;
    add('foreArmR', 'metal', roundedBox(0.12, 0.5, 0.14, 0.04, [cx, 0.6, 0.04]));
    add('foreArmR', 'top', roundedBox(0.1, 0.22, 0.12, 0.04, [cx, 0.86, 0.02]));                   // stock
    add('foreArmR', 'metal', cylinder(0.04, 0.045, 0.45 * lg, [cx, 0.35 - 0.225 * (lg - 1), 0.06]));
    add('foreArmR', 'glowGun', roundedBox(0.03, 0.34, 0.03, 0.012, [cx, 0.58, 0.12]), { outline: false });
    add('foreArmR', 'metal', cylinder(0.045, 0.045, 0.2, [cx, 0.62, 0.17]));                        // scope
    add('foreArmR', 'glowGun', cylinder(0.035, 0.035, 0.02, [cx, 0.51, 0.17]), { outline: false });
    add('foreArmR', 'accent', torus(0.05, 0.015, [cx, 0.14 - 0.45 * (lg - 1), 0.06], [PI / 2, 0, 0]), { outline: false });
    if (skin?.legendary) for (const s of [1, -1]) add('foreArmR', 'accent', roundedBox(0.02, 0.18, 0.1, 0.01, [cx + 0.06 * s, 0.2, 0.06]));
  },

  ember(add, P, skin) {
    humanoid(add, P, { eyes: 'big', mouth: 'open', browsMat: 'hair', browAngle: -0.15, gloveScale: 1.3, noLegs: true });
    const flames = [[0, 1.98, 0.05, 0.2, 0, 1.3, 'hair'], [-0.18, 1.92, 0.05, 0.3, 0.5, 1.05, 'hair2'], [0.18, 1.92, 0.05, 0.3, -0.5, 1.05, 'hair2'], [0, 1.9, -0.22, -0.6, 0, 1.15, 'hair'], [-0.26, 1.78, -0.1, -0.3, 0.9, 0.9, 'hair'], [0.26, 1.78, -0.1, -0.3, -0.9, 0.9, 'hair'], [0.1, 2.05, -0.05, -0.1, -0.2, 0.8, 'glowFlame'], [-0.08, 2.02, 0.12, 0.4, 0.3, 0.6, 'glowFlame']];
    add('head', 'hair', ellipsoid(0.43, [0, 1.7, -0.05], [1.03, 0.75, 1.0]));
    for (const [x, y, z, rx, rz, s, m] of flames) add('head', m, cone(0.13 * s, 0.42 * s, [x, y, z], [rx, 0, rz]), { outline: m !== 'glowFlame' });
    add('hips', 'top', lathe([[0.26, 0.74], [0.32, 0.55], [0.42, 0.3], [0.45, 0.18], [0.001, 0.18]], [0, 0, 0], [0, 0, 0], [1, 1, 0.9], 24));
    add('hips', 'accent', torus(0.44, 0.03, [0, 0.2, 0], [PI / 2, 0, 0], [1, 0.9, 1]), { outline: false });
    add('chest', 'accent', torus(0.18, 0.04, [0, 1.12, 0], [PI / 2, 0, 0]), { outline: false });
    add('chest', 'accent', place(new THREE.OctahedronGeometry(0.06), [0, 1.0, 0.28], [0, 0, 0], [1, 1.3, 0.6]));
    for (const [hand, s] of [['handL', 1], ['handR', -1]]) add(hand, 'glowFlame', cone(0.06, 0.16, [0.37 * s, 0.68, 0.12], [0.5, 0, 0]), { outline: false });
  },

  bloom(add, P, skin) {
    humanoid(add, P, { eyes: 'happy', mouth: 'smile', ears: false, nose: false, foreMat: 'sleeve', gloveScale: 0.9 });
    for (const s of [1, -1]) {
      add('head', 'leaf', ellipsoid(1, [0.43 * s, 1.58, -0.02], [0.2, 0.07, 0.11], [0, 0.3 * s, 0.6 * s]));
      add('head', 'cheek', ellipsoid(0.05, [0.24 * s, 1.44, 0.34], [1, 0.6, 0.4]), { outline: false });
      add(`upperArm${s > 0 ? 'L' : 'R'}`, 'leaf', ellipsoid(1, [0.42 * s, 1.0, 0.05], [0.1, 0.035, 0.06], [0, 0, 0.8 * s]));
    }
    const flower = (x, y, z, r, tilt) => {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * PI * 2;
        add('head', 'petal', ellipsoid(1, [x + Math.cos(a) * r, y + 0.01, z + Math.sin(a) * r], [r * 0.85, r * 0.3, r * 0.55], [tilt, -a, 0]));
      }
      add('head', 'petal2', ellipsoid(r * 0.55, [x, y + 0.05, z], [1, 0.6, 1]), { outline: false });
    };
    const big = skin?.legendary ? 1.6 : 1;
    flower(0, 1.98, -0.02, 0.13 * big, 0.2);
    flower(0.27, 1.84, 0.08, 0.07, 0.4);
    flower(-0.26, 1.86, -0.12, 0.07, 0.3);
    add('chest', 'leaf', torus(0.2, 0.05, [0, 1.12, 0], [PI / 2, 0, 0]));
    // root fingers
    for (const [hand, s] of [['handL', 1], ['handR', -1]]) for (let k = 0; k < 3; k++) {
      add(hand, 'sleeve', capsule(0.025, 0.08, [0.37 * s + (k - 1) * 0.04, 0.47, 0.03], [0.2, 0, (k - 1) * 0.3]));
    }
    if (skin?.legendary) ACCESSORIES.butterflyWings(add);
  },

  frost(add, P, skin) {
    humanoid(add, P, { eyes: 'big', mouth: 'smile', browsMat: 'hair', browAngle: 0.1 });
    add('head', 'hair', ellipsoid(0.44, [0, 1.66, -0.08], [1.04, 0.82, 1.03]));
    spikes(add, 'hair', [[0.15, 1.9, 0.2, 1.3, -0.4, 1.0], [-0.05, 1.92, 0.22, 1.3, 0.1, 1.05], [-0.22, 1.86, 0.16, 1.1, 0.5, 0.9], [0, 1.75, -0.38, -1.6, 0, 1.1], [0.25, 1.7, -0.3, -1.4, -0.5, 1], [-0.25, 1.7, -0.3, -1.4, 0.5, 1]]);
    add('chest', 'top', lathe([[0.3, 1.1], [0.36, 0.8], [0.42, 0.5], [0.46, 0.34], [0.3, 0.34]], [0, 0, 0], [0, 0, 0], [1, 1, 0.85], 24));
    add('chest', 'top2', torus(0.44, 0.05, [0, 0.35, 0], [PI / 2, 0, 0], [1, 0.85, 1]));
    add('chest', 'top2', torus(0.2, 0.07, [0, 1.13, 0], [PI / 2, 0, 0]));
    add('chest', 'accent', tube([[0.1, 1.12, 0.12], [0.2, 0.95, 0.26], [0.18, 0.78, 0.28]], 0.045));
    for (const s of [1, -1]) add(`foot${s > 0 ? 'L' : 'R'}`, 'top2', torus(0.1, 0.035, [0.16 * s, 0.2, -0.01], [PI / 2, 0, 0]));
    // ice bow in the left hand: arc bulges forward (-Y in bind), limbs extend along ±Z (vertical when aimed)
    const B = skin?.legendary ? 1.25 : 1;
    const hx = 0.37, hy = 0.54;
    add('handL', 'bow', tube([[hx, hy + 0.02, 0.55 * B], [hx, hy - 0.2 * B, 0.3 * B], [hx, hy - 0.26 * B, 0], [hx, hy - 0.2 * B, -0.3 * B], [hx, hy + 0.02, -0.55 * B]], 0.035, 24));
    add('handL', 'glowString', cylinder(0.008, 0.008, 1.1 * B, [hx, hy + 0.02, 0], [PI / 2, 0, 0]), { outline: false });
    for (const s of [1, -1]) add('handL', 'glowIce', place(new THREE.OctahedronGeometry(0.06), [hx, hy + 0.03, 0.57 * B * s], [0, 0, 0], [0.7, 0.7, 1.6]), { outline: false });
  },

  boss(add, P) {
    // TROMBAZORD: a giant toy elephant-robot. Trunk cannon, ear plates, visor eye.
    add('head', 'body', roundedBox(0.8, 0.62, 0.7, 0.2, [0, 1.5, 0]));
    add('head', 'glowEye', roundedBox(0.6, 0.1, 0.06, 0.04, [0, 1.58, 0.35]), { outline: false });
    for (const s of [1, -1]) add('head', 'accent', ellipsoid(1, [0.48 * s, 1.52, -0.05], [0.06, 0.32, 0.26], [0, 0, 0.2 * s]));
    add('head', 'dark', tube([[0, 1.36, 0.32], [0, 1.2, 0.48], [0, 1.0, 0.5], [0, 0.88, 0.42]], 0.11, 20));
    add('head', 'accent', torus(0.12, 0.03, [0, 0.88, 0.42], [PI / 2 + 0.3, 0, 0]));
    add('head', 'metal', cylinder(0.025, 0.025, 0.3, [0.2, 1.92, 0], [0, 0, -0.3]));
    add('head', 'glowEye', ellipsoid(0.05, [0.25, 2.07, 0]), { outline: false });
    for (const s of [1, -1]) add('head', 'teethW', cone(0.05, 0.22, [0.2 * s, 1.24, 0.34], [2.2, 0, 0]));
    add('chest', 'body', roundedBox(0.84, 0.5, 0.62, 0.18, [0, 0.98, 0]));
    add('chest', 'accent', roundedBox(0.44, 0.32, 0.05, 0.08, [0, 0.96, 0.31]));
    add('chest', 'glowCore', cylinder(0.08, 0.08, 0.03, [0, 0.96, 0.345], [PI / 2, 0, 0]), { outline: false });
    add('spine', 'dark', cylinder(0.26, 0.3, 0.16, [0, 0.76, 0]));
    add('hips', 'body', roundedBox(0.66, 0.24, 0.5, 0.1, [0, 0.62, 0]));
    for (const s of [1, -1]) {
      const L = s > 0 ? 'L' : 'R';
      add(`upperArm${L}`, 'accent', ellipsoid(0.2, [0.44 * s, 1.08, 0], [1, 0.9, 1]));
      add(`upperArm${L}`, 'dark', cylinder(0.1, 0.1, 0.2, [0.4 * s, 0.9, 0]));
      add(`foreArm${L}`, 'body', cylinder(0.15, 0.18, 0.24, [0.4 * s, 0.72, 0]));
      add(`hand${L}`, 'dark', ellipsoid(0.17, [0.4 * s, 0.53, 0.02], [1, 0.9, 1.1]));
      add(`thigh${L}`, 'dark', cylinder(0.12, 0.12, 0.2, [0.17 * s, 0.45, 0]));
      add(`shin${L}`, 'body', cylinder(0.15, 0.17, 0.2, [0.17 * s, 0.24, 0]));
      add(`foot${L}`, 'accent', roundedBox(0.3, 0.12, 0.38, 0.05, [0.17 * s, 0.07, 0.04]));
    }
  },
};

// ---------------------------------------------------------------------------- legendary extras
const LEGENDARY_EXTRAS = {
  rex: (add) => { ACCESSORIES.horns(add); ACCESSORIES.tail(add); ACCESSORIES.wings(add); },
  nyx: (add) => ACCESSORIES.halo(add),
  volt: () => {},
  brutus: () => {},
  pix: (add) => { for (const s of [1, -1]) add('head', 'glowFx', place(new THREE.OctahedronGeometry(0.05), [0.3 * s, 1.85, 0.2], [0, 0, 0], [1, 1, 0.4]), { outline: false }); },
  ember: (add) => { ACCESSORIES.wings(add, 'wing'); ACCESSORIES.crown(add); },
  bloom: () => {},
  frost: (add) => { ACCESSORIES.crown(add); ACCESSORIES.cape(add); },
};

export const MODEL_SCALE = { ...VOXEL_SCALE, rex: 1, nyx: 0.95, volt: 0.95, pix: 0.95, ember: 0.88, bloom: 1, frost: 1, boss: 2.7, turret: 1 };

/** Builds the rigged model for a character id and skin id. Returns the same shape as buildRexModel. */
export function buildCharacterModel(id, skinId = 'default') {
  const skin = getSkin(id, skinId);
  let built;
  if (VOXEL_HEROES[id]) {
    // the cast: crisp voxel figures with hand-painted faces (VoxelHeroes.js)
    built = buildVoxelHero(id, skin);
  } else if (PLAYABLE.includes(id)) {
    built = buildBlockHero(id, skin);
  } else if (id === 'rex') {
    const extras = (add, mats, P) => {
      for (const [k, v] of Object.entries(skin.extraMats ?? {})) mats[k] = k.startsWith('glow') ? new THREE.MeshBasicMaterial({ color: v }) : toon(v);
      if (skin.accessory) ACCESSORIES[skin.accessory](add);
      if (skin.legendary) {
        LEGENDARY_EXTRAS.rex(add);
        // dragon-jaw cannon muzzle
        for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; add('foreArmR', 'teeth', cone(0.03, 0.09, [-0.37 + Math.cos(a) * 0.12, 0.26, Math.sin(a) * 0.12], [PI, 0, 0])); }
      }
    };
    built = buildRexModel(skin.palette ?? {}, extras, { surface: surfaceLookup(skin), rim: skin.fx ?? 0xffffff });
  } else {
    const P = { ...BASE_PALETTES[id], ...(skin.palette ?? {}), ...(skin.extraMats ?? {}) };
    const mats = materialsFrom(P, new Set(id === 'brutus' ? ['skin', 'rock', 'bottom', 'top', 'top2', 'sleeve', 'glove', 'boots'] : []));
    if (mats.hood) mats.hood.side = THREE.DoubleSide;
    const parts = [];
    const add = (bone, mat, geo, opts = {}) => {
      if (!mats[mat]) throw new Error(`Model ${id}: missing material "${mat}"`);
      parts.push({ bone, mat, geo, ...opts });
    };
    BUILDERS[id](add, P, skin);
    if (skin.accessory) ACCESSORIES[skin.accessory](add);
    if (skin.legendary) LEGENDARY_EXTRAS[id]?.(add);
    built = buildSkinnedCharacter(REX_BONES, parts, mats, { outlineThickness: id === 'boss' ? 0.012 : 0.021, surface: surfaceLookup(skin), rim: skin.fx ?? 0xffffff });
    const muzzle = new THREE.Object3D();
    muzzle.name = 'muzzle';
    const MUZZLE = { pix: ['foreArmR', -0.37, 0.1 - (skin.legendary ? 0.11 : 0), 0.06], frost: ['handL', 0.37, 0.3, 0], boss: ['head', 0, 0.85, 0.45], nyx: ['handR', -0.37, 0.3, 0.02] };
    const [bn, mx, my, mz] = MUZZLE[id] ?? ['handR', -0.37, 0.56, 0.12];
    const bone = built.bones[bn];
    muzzle.position.set(mx - bone.userData.world[0], my - bone.userData.world[1], mz - bone.userData.world[2]);
    bone.add(muzzle);
    built = { ...built, muzzle, materials: mats, flashMats: [built.bodyMat] };
  }
  built.group.scale.setScalar(MODEL_SCALE[id] ?? 1);
  built.skin = skin;
  return built;
}

// ---------------------------------------------------------------------------- base palettes
const COMMON = { eyeWhite: 0xffffff, pupil: 0x17131c, mouth: 0x6e1d22, teeth: 0xfffbea, sole: 0x2a2028, metal: 0x5d6577, gold: 0xffc93a, glowFx: 0xffe66b, glowGem: 0x52f3ff, shades: 0x1d1424, phones: 0x2d2d3a, straw: 0xf1cf6a, hatBand: 0xd9433b, horn: 0xf3e6c8, wing: 0xff7a1c, cape: 0x6a2fb0, tailMat: 0xd9433b, wingA: 0xff9fd0, wingB: 0x8fd3ff };

export const BASE_PALETTES = {
  nyx: { ...COMMON, skin: 0xf0c3a5, top: 0x3b2a5c, top2: 0x2a1d44, bottom: 0x2a1d44, sleeve: 0x3b2a5c, glove: 0x1c1430, boots: 0x1c1430, hood: 0x4a3277, mask: 0x6a3fc4, accent: 0xa56bff, glowEye: 0xff7ae6, glowBlade: 0xff4fd8 },
  volt: { ...COMMON, skin: 0xffd2b0, top: 0xf3f4f0, top2: 0x2bb3c0, bottom: 0x34465e, sleeve: 0x2bb3c0, glove: 0x2f6bff, boots: 0x4a3a30, hair: 0xf2b632, accent: 0xff9f1c, strap: 0x3a3f4d, glowLens: 0x9ff8ff, glowCore: 0x5ff3ff, iris: 0x3a7bd5 },
  brutus: { ...COMMON, skin: 0x948e86, top: 0x857f77, top2: 0x6b665f, bottom: 0x5f5a54, sleeve: 0x948e86, glove: 0x7a746d, boots: 0x5f5a54, rock: 0x7d776f, crystal: 0x4fd2ff, glowCrystal: 0xff8a2a, glowEye: 0x7ff0ff, teeth: 0xd8d2c8 },
  pix: { ...COMMON, skin: 0xf6c9a8, top: 0xffd23f, top2: 0x1fb5a8, bottom: 0x2b2d42, sleeve: 0xffd23f, glove: 0xff4f9a, boots: 0xf4f4f4, hair: 0xff5fa2, accent: 0x3cd6ff, glowGun: 0xff3df0, metal: 0x3a3f4d, iris: 0x2bb3c0 },
  ember: { ...COMMON, skin: 0xffd9b8, top: 0xb5242f, top2: 0x7a1a2a, bottom: 0x7a1a2a, sleeve: 0xb5242f, glove: 0xff7a1c, boots: 0x4a2a2a, hair: 0xff6a1c, hair2: 0xffb23f, accent: 0xffd23f, glowFlame: 0xffe36b, iris: 0xd9741f },
  bloom: { ...COMMON, skin: 0x7ccf5a, top: 0x5fb847, top2: 0x6ccf52, bottom: 0x4a8f34, sleeve: 0x8a5a32, glove: 0x6e4a2a, boots: 0x6e4a2a, petal: 0xff7fb0, petal2: 0xffd23f, leaf: 0x3f9a3a, cheek: 0xff9fb8, mouth: 0x3d2a1a },
  frost: { ...COMMON, skin: 0xf2d0b8, top: 0x2f6fd1, top2: 0xeef6ff, bottom: 0x263a5c, sleeve: 0x2f6fd1, glove: 0x1f3a66, boots: 0xeef6ff, hair: 0xf2f7ff, accent: 0x8fe3ff, bow: 0xbfefff, glowString: 0xe8fdff, glowIce: 0x9ff8ff, iris: 0x4aa3ff },
  boss: { ...COMMON, body: 0x2a9d8f, accent: 0xffd23f, dark: 0x263238, glowEye: 0xff3b3b, glowCore: 0xff8a3d, teethW: 0xfff6e0 },
};
