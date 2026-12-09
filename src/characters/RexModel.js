// Characters/RexModel — REX "Destruidor": stocky warrior, orange armor, spiky hair, forearm cannon.
// Chibi proportions (head ≈ 45% of height), big gloves/boots, readable silhouette from above.
// Built as a rigged SkinnedMesh (17 bones). Parts are sculpted from smooth primitives in bind pose.
import * as THREE from 'three';
import { toon, ellipsoid, capsule, cone, torus, cylinder, lathe, roundedBox } from '../effects/ToonKit.js';
import { buildSkinnedCharacter } from './SkinnedBuilder.js';

export const REX_BONES = [
  { name: 'root', pos: [0, 0, 0] },
  { name: 'hips', parent: 'root', pos: [0, 0.60, 0] },
  { name: 'spine', parent: 'hips', pos: [0, 0.74, 0] },
  { name: 'chest', parent: 'spine', pos: [0, 0.90, 0] },
  { name: 'neck', parent: 'chest', pos: [0, 1.08, 0] },
  { name: 'head', parent: 'neck', pos: [0, 1.16, 0] },
  { name: 'upperArmL', parent: 'chest', pos: [0.34, 1.02, 0] },
  { name: 'foreArmL', parent: 'upperArmL', pos: [0.36, 0.80, 0] },
  { name: 'handL', parent: 'foreArmL', pos: [0.37, 0.62, 0] },
  { name: 'upperArmR', parent: 'chest', pos: [-0.34, 1.02, 0] },
  { name: 'foreArmR', parent: 'upperArmR', pos: [-0.36, 0.80, 0] },
  { name: 'handR', parent: 'foreArmR', pos: [-0.37, 0.62, 0] },
  { name: 'thighL', parent: 'hips', pos: [0.15, 0.56, 0] },
  { name: 'shinL', parent: 'thighL', pos: [0.16, 0.32, 0] },
  { name: 'footL', parent: 'shinL', pos: [0.16, 0.11, 0] },
  { name: 'thighR', parent: 'hips', pos: [-0.15, 0.56, 0] },
  { name: 'shinR', parent: 'thighR', pos: [-0.16, 0.32, 0] },
  { name: 'footR', parent: 'shinR', pos: [-0.16, 0.11, 0] },
];

export const REX_PALETTE = {
  skin: 0xf4b98c, armor: 0xff7a1c, armorDark: 0xd9530f, suit: 0x2d3b52, metal: 0x707d8f,
  metalDark: 0x434c5c, gold: 0xffc93a, hair: 0x5b2a17, boots: 0x6b3f22, sole: 0x2a2028,
  glove: 0x3a3f4d, eyeWhite: 0xffffff, pupil: 0x17131c, mouth: 0x6e1d22, teeth: 0xfffbea,
  glow: 0x52f3ff, belt: 0x7a4a26,
};

export function buildRexModel(palette = REX_PALETTE, extras = null, buildOpts = {}) {
  const P = { ...REX_PALETTE, ...palette };
  const mats = {
    skin: toon(P.skin), armor: toon(P.armor), armorDark: toon(P.armorDark), suit: toon(P.suit),
    metal: toon(P.metal), metalDark: toon(P.metalDark), gold: toon(P.gold), hair: toon(P.hair),
    boots: toon(P.boots), sole: toon(P.sole), glove: toon(P.glove), eyeWhite: toon(P.eyeWhite),
    pupil: new THREE.MeshBasicMaterial({ color: P.pupil }), mouth: toon(P.mouth), teeth: toon(P.teeth),
    glow: new THREE.MeshBasicMaterial({ color: P.glow }), belt: toon(P.belt),
  };

  const parts = [];
  const add = (bone, mat, geo, opts = {}) => parts.push({ bone, mat, geo, ...opts });

  // ---------------- HEAD ----------------
  add('head', 'skin', ellipsoid(0.42, [0, 1.52, 0], [1, 0.95, 0.98], [0, 0, 0], 20));
  add('head', 'skin', ellipsoid(0.3, [0, 1.37, 0.07], [1.28, 0.8, 1.02]));            // chunky jaw
  add('head', 'skin', ellipsoid(0.09, [0.41, 1.5, 0], [0.6, 1, 0.8]));                 // ears
  add('head', 'skin', ellipsoid(0.09, [-0.41, 1.5, 0], [0.6, 1, 0.8]));
  add('head', 'skin', ellipsoid(0.065, [0, 1.46, 0.41], [1.1, 0.9, 1]));              // nose
  for (const s of [1, -1]) {
    add('head', 'eyeWhite', ellipsoid(0.1, [0.15 * s, 1.565, 0.355], [0.85, 1.15, 0.55], [0, 0.3 * s, 0]));
    add('head', 'pupil', ellipsoid(0.055, [0.142 * s, 1.56, 0.405], [1, 1.2, 0.5], [0, 0.3 * s, 0]), { outline: false });
    add('head', 'eyeWhite', ellipsoid(0.02, [0.125 * s, 1.59, 0.43]), { outline: false });
    // determined eyebrows, angled down toward the nose
    add('head', 'hair', capsule(0.034, 0.15, [0.155 * s, 1.68, 0.385], [0, 0.25 * s, Math.PI / 2 + 0.38 * s]));
  }
  add('head', 'mouth', ellipsoid(1, [0.035, 1.345, 0.37], [0.125, 0.058, 0.06], [0, 0, 0.14]));   // smirk
  add('head', 'teeth', ellipsoid(1, [0.04, 1.36, 0.395], [0.1, 0.024, 0.035], [0, 0, 0.14]), { outline: false });
  // hair cap + spikes
  add('head', 'hair', ellipsoid(0.43, [0, 1.74, -0.06], [1.04, 0.72, 1.0]));
  const spikes = [
    [0, 1.98, 0.14, 0.55, 0, 1.15], [-0.17, 1.95, 0.08, 0.4, 0.5, 1.0], [0.17, 1.95, 0.08, 0.4, -0.5, 1.0],
    [0, 2.0, -0.12, -0.45, 0, 1.05], [-0.25, 1.86, -0.12, -0.4, 0.75, 0.9], [0.25, 1.86, -0.12, -0.4, -0.75, 0.9],
    [-0.32, 1.76, 0.04, 0.1, 1.1, 0.8], [0.32, 1.76, 0.04, 0.1, -1.1, 0.8], [0, 1.84, -0.32, -1.15, 0, 0.95],
    [-0.16, 1.8, -0.3, -1.0, 0.5, 0.8], [0.16, 1.8, -0.3, -1.0, -0.5, 0.8],
  ];
  for (const [x, y, z, rx, rz, s] of spikes) add('head', 'hair', cone(0.115 * s, 0.36 * s, [x, y, z], [rx, 0, rz]));
  // little scar plaster on the cheek (personality detail)
  add('head', 'teeth', roundedBox(0.09, 0.035, 0.02, 0.01, [-0.24, 1.43, 0.33], [0, -0.5, 0.5]));

  // ---------------- NECK / TORSO ----------------
  add('neck', 'skin', cylinder(0.12, 0.13, 0.14, [0, 1.12, 0]));
  add('chest', 'armor', lathe([[0, 0.85], [0.25, 0.85], [0.33, 0.94], [0.35, 1.04], [0.29, 1.13], [0.14, 1.17], [0, 1.17]], [0, 0, 0], [0, 0, 0], [1, 1, 0.82], 26));
  add('chest', 'armorDark', lathe([[0.3, 0.86], [0.335, 0.9], [0.3, 0.94]], [0, 0, 0], [0, 0, 0], [1.02, 1, 0.85]), { outline: false });
  add('chest', 'gold', cylinder(0.085, 0.085, 0.04, [0, 1.0, 0.285], [Math.PI / 2, 0, 0]));          // emblem
  add('chest', 'armorDark', cylinder(0.05, 0.05, 0.05, [0, 1.0, 0.3], [Math.PI / 2, 0, 0]), { outline: false });
  add('chest', 'suit', torus(0.15, 0.045, [0, 1.13, 0], [Math.PI / 2, 0, 0]));                      // collar
  add('chest', 'metalDark', roundedBox(0.36, 0.32, 0.18, 0.06, [0, 1.0, -0.31]));                    // ammo pack
  add('chest', 'armor', roundedBox(0.37, 0.07, 0.19, 0.03, [0, 1.06, -0.31]));
  add('chest', 'glow', cylinder(0.035, 0.035, 0.03, [0.1, 0.94, -0.405], [Math.PI / 2, 0, 0]), { outline: false });
  add('chest', 'glow', cylinder(0.035, 0.035, 0.03, [-0.1, 0.94, -0.405], [Math.PI / 2, 0, 0]), { outline: false });
  add('spine', 'suit', ellipsoid(0.27, [0, 0.78, 0], [1.08, 0.78, 0.86]));
  add('hips', 'suit', ellipsoid(0.26, [0, 0.62, 0], [1.12, 0.7, 0.88]));
  add('hips', 'belt', torus(0.275, 0.045, [0, 0.7, 0], [Math.PI / 2, 0, 0], [1, 0.86, 1]));
  add('hips', 'gold', roundedBox(0.12, 0.09, 0.05, 0.02, [0, 0.7, 0.245]));

  // ---------------- ARMS ----------------
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R';
    add(`upperArm${L}`, 'armor', ellipsoid(0.175, [0.37 * s, 1.07, 0], [1.12, 0.82, 1.02]));        // shoulder pad
    add(`upperArm${L}`, 'armorDark', torus(0.15, 0.025, [0.37 * s, 1.03, 0], [Math.PI / 2, 0, 0], [1.05, 1, 1]), { outline: false });
    add(`upperArm${L}`, 'suit', capsule(0.088, 0.13, [0.355 * s, 0.9, 0]));
  }
  // left forearm + big glove
  add('foreArmL', 'suit', capsule(0.09, 0.08, [0.365, 0.73, 0]));
  add('foreArmL', 'armor', cylinder(0.105, 0.1, 0.09, [0.368, 0.665, 0]));
  add('handL', 'glove', ellipsoid(0.135, [0.372, 0.55, 0.01], [1, 1.05, 1.1]));
  add('handL', 'glove', ellipsoid(0.055, [0.32, 0.585, 0.1], [1, 1.2, 1]));                        // thumb
  // right forearm = cannon (forearm axis points down in bind pose, muzzle at the bottom)
  const cx = -0.37;
  add('foreArmR', 'metal', lathe([[0, 0.87], [0.14, 0.87], [0.185, 0.83], [0.195, 0.64], [0.175, 0.53], [0.13, 0.49], [0, 0.49]], [cx, 0, 0], [0, 0, 0], [1, 1, 1], 24));
  add('foreArmR', 'armor', torus(0.195, 0.035, [cx, 0.74, 0], [Math.PI / 2, 0, 0]));
  add('foreArmR', 'armor', torus(0.185, 0.03, [cx, 0.6, 0], [Math.PI / 2, 0, 0]));
  add('foreArmR', 'metalDark', lathe([[0.105, 0.5], [0.11, 0.36], [0.135, 0.34], [0.135, 0.29], [0.075, 0.29], [0.075, 0.31]], [cx, 0, 0], [0, 0, 0], [1, 1, 1], 20));
  add('foreArmR', 'pupil', cylinder(0.072, 0.072, 0.02, [cx, 0.3, 0]), { outline: false });          // dark bore
  add('foreArmR', 'gold', ellipsoid(0.1, [cx - 0.19, 0.68, 0], [0.55, 1, 1]));                     // ammo drum
  add('foreArmR', 'glow', roundedBox(0.035, 0.22, 0.03, 0.012, [cx, 0.67, 0.19]), { outline: false });
  add('foreArmR', 'glow', roundedBox(0.035, 0.22, 0.03, 0.012, [cx, 0.67, -0.19]), { outline: false });
  add('foreArmR', 'metalDark', roundedBox(0.08, 0.12, 0.08, 0.025, [cx + 0.15, 0.76, 0]));          // grip block

  // ---------------- LEGS ----------------
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R';
    add(`thigh${L}`, 'suit', capsule(0.105, 0.1, [0.155 * s, 0.45, 0]));
    add(`shin${L}`, 'armor', ellipsoid(0.085, [0.16 * s, 0.32, 0.07], [1, 0.9, 0.8]));             // knee pad
    add(`shin${L}`, 'suit', capsule(0.088, 0.07, [0.16 * s, 0.22, 0]));
    add(`foot${L}`, 'boots', ellipsoid(1, [0.16 * s, 0.1, 0.05], [0.135, 0.105, 0.2]));
    add(`foot${L}`, 'boots', cylinder(0.105, 0.1, 0.07, [0.16 * s, 0.17, -0.01]));
    add(`foot${L}`, 'armor', torus(0.105, 0.025, [0.16 * s, 0.2, -0.01], [Math.PI / 2, 0, 0]), { outline: false });
    add(`foot${L}`, 'sole', roundedBox(0.25, 0.05, 0.4, 0.024, [0.16 * s, 0.026, 0.05]));
  }

  if (extras) extras(add, mats, P);
  const built = buildSkinnedCharacter(REX_BONES, parts, mats, { outlineThickness: 0.021, ...buildOpts });

  // Muzzle locator (child of the cannon forearm bone) for flashes and visual shell spawn.
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  const fa = built.bones.foreArmR;
  muzzle.position.set(cx - fa.userData.world[0], 0.27 - fa.userData.world[1], 0);
  fa.add(muzzle);

  // Materials that flash when hit / glow when immune.
  return { ...built, muzzle, materials: mats, flashMats: [built.bodyMat] };
}
