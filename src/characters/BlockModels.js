// Characters/BlockModels — polished block-style heroes. Every body part is a bevelled box (rounded edges,
// toon shading, ink outline, procedural surface detail) — blocky silhouettes without pixel textures.
// All heroes share REX_BONES, so every animation keeps working; costumes (Costumes.js) are layered on
// the same body measurements so they always fit the hero wearing them.
import * as THREE from 'three';
import { toon, toonGradient, roundedBox, cylinder, cone, place } from '../effects/ToonKit.js';
import { buildSkinnedCharacter } from './SkinnedBuilder.js';
import { REX_BONES } from './RexModel.js';
import { surfaceLookup } from './Surfaces.js';
import { COSTUMES } from './Costumes.js';

const PI = Math.PI;

/** Bevelled box; the bevel scales with the smallest side so small pieces stay crisp. */
export const B = (w, h, d, pos, rot = [0, 0, 0], r = null) => roundedBox(w, h, d, r ?? Math.min(w, h, d) * 0.2, pos, rot, 2);

/** Body measurements (bind pose, model units). Costumes read these so they fit every hero. */
export const BODY = {
  head: { w: 0.62, h: 0.58, d: 0.58, y: 1.47 },          // top 1.76, face plane z = 0.29
  chest: { w: 0.52, h: 0.32, d: 0.3, y: 0.98 },
  waist: { w: 0.48, h: 0.16, d: 0.28, y: 0.76 },
  hips: { w: 0.46, h: 0.13, d: 0.27, y: 0.635 },
  upperArm: { w: 0.17, h: 0.26, d: 0.18, x: 0.36, y: 0.91 },
  foreArm: { w: 0.16, h: 0.2, d: 0.17, x: 0.365, y: 0.71 },
  hand: { w: 0.15, h: 0.13, d: 0.16, x: 0.37, y: 0.565 },
  thigh: { w: 0.2, h: 0.24, d: 0.22, x: 0.13, y: 0.46 },
  shin: { w: 0.19, h: 0.18, d: 0.21, x: 0.135, y: 0.25 },
  boot: { w: 0.21, h: 0.14, d: 0.29, x: 0.14, y: 0.08, z: 0.035 },
};
export const FACE_Z = BODY.head.d / 2;
export const SIDES = [['L', 1], ['R', -1]];

// ------------------------------------------------------------------ palettes (shared keys)
const COMMON = { eyeWhite: 0xffffff, pupil: 0x17131c, mouth: 0x6e1d22, teeth: 0xfffbea, sole: 0x2a2028, metal: 0x5d6577, metalDark: 0x3a404d, gold: 0xffc93a, belt: 0x5a3a26, cheek: 0xff9fb8, shades: 0x1d1424, phones: 0x2d2d3a, straw: 0xf1cf6a, hatBand: 0xd9433b, horn: 0xf3e6c8, wing: 0xff7a1c, cape: 0x6a2fb0, tailMat: 0xd9433b, glowFx: 0xffe66b };
export const BLOCK_PALETTES = { // (more heroes register theirs from RosterModels.js)
  rex: { ...COMMON, skin: 0xf4b98c, top: 0xff7a1c, top2: 0xd9530f, sleeve: 0x2d3b52, bottom: 0x2d3b52, glove: 0x3a3f4d, boots: 0x6b3f22, hair: 0x5b2a17, accent: 0xffc93a, metal: 0x707d8f, metalDark: 0x434c5c, glow: 0x52f3ff },
  nyx: { ...COMMON, skin: 0xf0c3a5, top: 0x3b2a5c, top2: 0x2a1d44, bottom: 0x2a1d44, sleeve: 0x3b2a5c, glove: 0x1c1430, boots: 0x1c1430, hair: 0x2a1d44, hood: 0x4a3277, mask: 0x6a3fc4, accent: 0xa56bff, glowEye: 0xff7ae6, glowBlade: 0xff4fd8 },
  volt: { ...COMMON, skin: 0xffd2b0, top: 0xf3f4f0, top2: 0x2bb3c0, bottom: 0x34465e, sleeve: 0x2bb3c0, glove: 0x2f6bff, boots: 0x4a3a30, hair: 0xf2b632, accent: 0xff9f1c, strap: 0x3a3f4d, glowLens: 0x9ff8ff, glowCore: 0x5ff3ff },
  brutus: { ...COMMON, skin: 0x948e86, top: 0x857f77, top2: 0x6b665f, bottom: 0x5f5a54, sleeve: 0x948e86, glove: 0x7a746d, boots: 0x5f5a54, hair: 0x6b665f, rock: 0x7d776f, crystal: 0x4fd2ff, glowCrystal: 0xff8a2a, glowEye: 0x7ff0ff },
  pix: { ...COMMON, skin: 0xf6c9a8, top: 0xffd23f, top2: 0x1fb5a8, bottom: 0x2b2d42, sleeve: 0xffd23f, glove: 0xff4f9a, boots: 0xf4f4f4, hair: 0xff5fa2, accent: 0x3cd6ff, glowGun: 0xff3df0, metal: 0x3a3f4d },
  ember: { ...COMMON, skin: 0xffd9b8, top: 0xb5242f, top2: 0x7a1a2a, bottom: 0x7a1a2a, sleeve: 0xb5242f, glove: 0xff7a1c, boots: 0x4a2a2a, hair: 0xff6a1c, hair2: 0xffb23f, accent: 0xffd23f, glowFlame: 0xffe36b },
  bloom: { ...COMMON, skin: 0x7ccf5a, top: 0x5fb847, top2: 0x6ccf52, bottom: 0x4a8f34, sleeve: 0x8a5a32, glove: 0x6e4a2a, boots: 0x6e4a2a, hair: 0x3f9a3a, petal: 0xff7fb0, petal2: 0xffd23f, leaf: 0x3f9a3a, mouth: 0x3d2a1a },
  frost: { ...COMMON, skin: 0xf2d0b8, top: 0x2f6fd1, top2: 0xeef6ff, bottom: 0x263a5c, sleeve: 0x2f6fd1, glove: 0x1f3a66, boots: 0xeef6ff, hair: 0xf2f7ff, accent: 0x8fe3ff, bow: 0xbfefff, glowString: 0xe8fdff, glowIce: 0x9ff8ff },
};
// old REX skin palettes used armor/suit names: map them onto the shared keys
const REX_ALIASES = { armor: 'top', armorDark: 'top2', suit: ['sleeve', 'bottom'] };

/** Hero look: face style, glove size, which hand holds the weapon, hair builder, outfit and weapon. */
export const HERO = {
  rex: { eyes: 'square', mouth: 'grin', brow: 0.25, gloves: 1.0, noHand: 'R' },
  nyx: { eyes: 'narrow', mouth: 'none', brow: 0.35, gloves: 1.0, eyeGlow: true },
  volt: { eyes: 'big', mouth: 'grin', brow: 0.12, gloves: 1.35 },
  brutus: { eyes: 'narrow', mouth: 'none', brow: 0.2, gloves: 1.9, eyeGlow: true },
  pix: { eyes: 'big', mouth: 'smile', brow: 0.3, gloves: 1.0, noHand: 'R' },
  ember: { eyes: 'big', mouth: 'open', brow: -0.15, gloves: 1.15 },
  bloom: { eyes: 'happy', mouth: 'smile', brow: 0, gloves: 0.95, cheeks: true },
  frost: { eyes: 'square', mouth: 'smile', brow: 0.1, gloves: 1.0 },
};

// ------------------------------------------------------------------ body
function face(add, P, H, hideMouth = false) {
  const z = FACE_Z + 0.012, ey = 1.49;
  const glowEyes = H.eyeGlow && P.glowEye !== undefined;
  for (const [, s] of SIDES) {
    const x = 0.135 * s;
    if (glowEyes) { add('head', 'glowEye', B(0.15, 0.05, 0.03, [x, ey, z], [0, 0, 0.18 * s]), { outline: false }); continue; }
    const tall = H.eyes === 'big' ? 0.16 : H.eyes === 'narrow' ? 0.08 : 0.13;
    if (H.eyes === 'happy') { add('head', 'pupil', B(0.13, 0.035, 0.03, [x, ey, z], [0, 0, 0]), { outline: false }); continue; }
    add('head', 'eyeWhite', B(0.14, tall, 0.03, [x, ey, z]), { outline: false });
    add('head', 'pupil', B(0.075, tall * 0.72, 0.03, [x - 0.012 * s, ey - 0.008, z + 0.006]), { outline: false });
    add('head', 'eyeWhite', B(0.025, 0.025, 0.02, [x - 0.03 * s, ey + tall * 0.18, z + 0.016]), { outline: false });   // sparkle
    add('head', 'hair', B(0.15, 0.035, 0.03, [x, ey + tall / 2 + 0.05, z], [0, 0, H.brow * s]), { outline: false });
  }
  if (H.cheeks) for (const [, s] of SIDES) add('head', 'cheek', B(0.08, 0.04, 0.02, [0.2 * s, 1.39, z]), { outline: false });
  if (hideMouth || H.mouth === 'none') return;
  if (H.mouth === 'grin') { add('head', 'mouth', B(0.2, 0.06, 0.02, [0, 1.33, z]), { outline: false }); add('head', 'teeth', B(0.17, 0.022, 0.02, [0, 1.347, z + 0.004]), { outline: false }); }
  else if (H.mouth === 'open') add('head', 'mouth', B(0.12, 0.09, 0.02, [0, 1.33, z]), { outline: false });
  else { add('head', 'mouth', B(0.14, 0.035, 0.02, [0, 1.335, z]), { outline: false }); for (const [, s] of SIDES) add('head', 'mouth', B(0.035, 0.035, 0.02, [0.075 * s, 1.35, z]), { outline: false }); }
}

function body(add, P, H, o = {}) {
  const b = BODY;
  add('head', H.headMat ?? 'skin', B(b.head.w, b.head.h, b.head.d, [0, b.head.y, 0], [0, 0, 0], 0.09));
  if (!o.hideFace && !H.decalFace) face(add, P, H, o.hideMouth);
  if (!H.noEars) for (const [, s] of SIDES) add('head', H.headMat ?? 'skin', B(0.06, 0.12, 0.1, [0.325 * s, 1.45, 0]));      // ears
  add('neck', 'skin', B(0.22, 0.08, 0.2, [0, 1.15, 0]));
  add('chest', 'top', B(b.chest.w, b.chest.h, b.chest.d, [0, b.chest.y, 0]));
  add('spine', H.waistMat ?? 'top2', B(b.waist.w, b.waist.h, b.waist.d, [0, b.waist.y, 0]));
  add('hips', 'belt', B(b.waist.w + 0.03, 0.06, b.waist.d + 0.03, [0, 0.695, 0]));
  add('hips', 'gold', B(0.08, 0.07, 0.03, [0, 0.695, b.waist.d / 2 + 0.02]), { outline: false });
  add('hips', 'bottom', B(b.hips.w, b.hips.h, b.hips.d, [0, b.hips.y, 0]));
  for (const [L, s] of SIDES) {
    add(`upperArm${L}`, 'sleeve', B(b.upperArm.w, b.upperArm.h, b.upperArm.d, [b.upperArm.x * s, b.upperArm.y, 0]));
    add(`foreArm${L}`, o.foreMat ?? 'skin', B(b.foreArm.w, b.foreArm.h, b.foreArm.d, [b.foreArm.x * s, b.foreArm.y, 0]));
    if (H.noHand !== L) {
      const g = H.gloves;
      add(`hand${L}`, 'glove', B(b.hand.w * g, b.hand.h * g, b.hand.d * g, [b.hand.x * s, b.hand.y - (g - 1) * 0.05, 0]));
      add(`hand${L}`, 'glove', B(b.hand.w * g + 0.02, 0.05, b.hand.d * g + 0.02, [b.hand.x * s, b.hand.y + b.hand.h * g / 2 + 0.01 - (g - 1) * 0.05, 0]));   // cuff
    }
    add(`thigh${L}`, H.thighMat ?? 'bottom', B(b.thigh.w, b.thigh.h, b.thigh.d, [b.thigh.x * s, b.thigh.y, 0]));
    add(`shin${L}`, H.shinMat ?? 'bottom', B(b.shin.w, b.shin.h, b.shin.d, [b.shin.x * s, b.shin.y, 0]));
    add(`foot${L}`, 'boots', B(b.boot.w, b.boot.h, b.boot.d, [b.boot.x * s, b.boot.y, b.boot.z]));
    add(`foot${L}`, 'sole', B(b.boot.w + 0.01, 0.035, b.boot.d + 0.01, [b.boot.x * s, 0.018, b.boot.z]), { outline: false });
  }
}

// ------------------------------------------------------------------ hair and outfits per hero
export const HAIR = {
  rex(add) {
    add('head', 'hair', B(0.66, 0.14, 0.64, [0, 1.79, -0.01]));
    add('head', 'hair', B(0.66, 0.1, 0.12, [0, 1.71, 0.27], [0.2, 0, 0]));
    add('head', 'hair', B(0.66, 0.34, 0.1, [0, 1.6, -0.3]));
    for (const [, s] of SIDES) add('head', 'hair', B(0.08, 0.22, 0.5, [0.32 * s, 1.64, -0.04]));
    for (const [x, r] of [[-0.18, 0.3], [0.05, -0.2], [0.22, 0.25]]) add('head', 'hair', B(0.16, 0.12, 0.16, [x, 1.88, 0.06], [0.3, 0, r]));
  },
  volt(add) {
    add('head', 'hair', B(0.66, 0.12, 0.64, [0, 1.79, -0.01]));
    add('head', 'hair', B(0.66, 0.3, 0.1, [0, 1.62, -0.3]));
    for (const [x, z, rz, rx, h] of [[0, 0.12, 0, 0.5, 0.3], [-0.2, 0.08, 0.5, 0.3, 0.26], [0.2, 0.08, -0.5, 0.3, 0.26], [-0.1, -0.15, 0.25, -0.5, 0.28], [0.12, -0.18, -0.3, -0.6, 0.27], [0, -0.26, 0, -0.9, 0.24]]) add('head', 'hair', B(0.13, h, 0.13, [x, 1.9, z], [rx, 0, rz]));
  },
  pix(add) {
    add('head', 'hair', B(0.66, 0.14, 0.64, [0, 1.79, -0.01]));
    add('head', 'hair', B(0.66, 0.42, 0.1, [0, 1.56, -0.3]));
    add('head', 'hair', B(0.3, 0.12, 0.1, [0.17, 1.7, 0.28], [0, 0, -0.25]));
    add('head', 'hair', B(0.24, 0.1, 0.1, [-0.2, 1.71, 0.28], [0, 0, 0.3]));
    for (const [, s] of SIDES) add('head', 'hair', B(0.08, 0.36, 0.3, [0.32 * s, 1.58, 0.06]));
    add('head', 'accent', B(0.14, 0.08, 0.1, [0, 1.84, -0.3]));
    add('head', 'hair', B(0.15, 0.32, 0.15, [0, 1.66, -0.44], [-0.5, 0, 0]));                // ponytail
    add('head', 'hair', B(0.13, 0.22, 0.13, [0, 1.42, -0.52], [-0.2, 0, 0]));
  },
  ember(add) {
    add('head', 'hair', B(0.66, 0.12, 0.64, [0, 1.78, -0.01]));
    add('head', 'hair', B(0.66, 0.36, 0.1, [0, 1.6, -0.3]));
    add('head', 'hair', B(0.66, 0.1, 0.1, [0, 1.71, 0.28], [0.25, 0, 0]));
    for (const [x, z, h, m] of [[0, 0, 0.42, 'hair'], [-0.18, 0.05, 0.3, 'hair'], [0.18, 0.04, 0.32, 'hair'], [0, -0.18, 0.34, 'hair'], [0.02, 0.02, 0.2, 'hair2'], [-0.17, 0.06, 0.14, 'hair2'], [0.18, 0.05, 0.15, 'hair2']]) {
      add('head', m, B(m === 'hair2' ? 0.1 : 0.17, h, m === 'hair2' ? 0.1 : 0.17, [x, 1.84 + h / 2 + (m === 'hair2' ? 0.08 : 0), z], [0, PI / 4, 0]));
    }
  },
  bloom(add) {
    add('head', 'leaf', B(0.66, 0.1, 0.64, [0, 1.79, -0.01]));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * PI * 2;
      add('head', k % 2 ? 'petal' : 'petal2', B(0.2, 0.06, 0.12, [Math.cos(a) * 0.17, 1.86, Math.sin(a) * 0.17], [0, -a, 0.3]));
    }
    add('head', 'petal2', B(0.12, 0.08, 0.12, [0, 1.89, 0]));
    add('head', 'leaf', B(0.06, 0.24, 0.06, [0.18, 1.98, -0.05], [0, 0, -0.4]));
    add('head', 'leaf', B(0.18, 0.04, 0.12, [0.26, 2.08, -0.05], [0, 0, -0.5]));
  },
  frost(add) {
    add('head', 'hair', B(0.66, 0.14, 0.64, [0, 1.79, -0.01]));
    add('head', 'hair', B(0.68, 0.62, 0.12, [0, 1.42, -0.3]));
    for (const [, s] of SIDES) add('head', 'hair', B(0.08, 0.5, 0.42, [0.33 * s, 1.5, -0.06]));
    add('head', 'hair', B(0.4, 0.12, 0.1, [-0.1, 1.71, 0.28], [0.15, 0, 0.12]));
    add('head', 'accent', B(0.07, 0.07, 0.04, [0.22, 1.72, 0.3], [0, 0, PI / 4]));        // snowflake clip
  },
  nyx(add) {
    // hood: open at the face, with a pointed tip at the back
    add('head', 'hood', B(0.72, 0.09, 0.68, [0, 1.81, -0.02]));
    add('head', 'hood', B(0.72, 0.66, 0.09, [0, 1.49, -0.33]));
    for (const [, s] of SIDES) add('head', 'hood', B(0.09, 0.66, 0.62, [0.36 * s, 1.49, -0.02]));
    add('head', 'hood', B(0.72, 0.08, 0.08, [0, 1.79, 0.3]));
    add('head', 'hood', B(0.2, 0.24, 0.2, [0, 1.84, -0.4], [-0.7, 0, PI / 4]));
    add('head', 'mask', B(0.6, 0.2, 0.05, [0, 1.35, FACE_Z + 0.02]));
    add('head', 'accent', B(0.6, 0.04, 0.05, [0, 1.455, FACE_Z + 0.025]), { outline: false });
  },
  brutus(add) {
    add('head', 'rock', B(0.66, 0.12, 0.62, [0, 1.79, -0.02]));
    add('head', 'rock', B(0.64, 0.08, 0.12, [0, 1.6, 0.27]));                                 // brow ridge
    for (const [x, z, r] of [[-0.18, 0.05, 0.4], [0.16, -0.1, -0.3], [0, -0.22, 0.1]]) add('head', 'crystal', B(0.1, 0.22, 0.1, [x, 1.9, z], [0.2, PI / 4, r]));
    add('head', 'rock', B(0.5, 0.12, 0.08, [0, 1.3, 0.28]));                                  // jaw
  },
};

export const OUTFIT = {
  rex(add) {
    add('chest', 'top', B(0.56, 0.3, 0.34, [0, 0.99, 0.01]));
    for (const [L, s] of SIDES) add(`upperArm${L}`, 'top2', B(0.24, 0.12, 0.24, [0.37 * s, 1.03, 0]));
    add('chest', 'accent', B(0.12, 0.12, 0.03, [0.13, 1.03, 0.18]), { outline: false });
    add('chest', 'top2', B(0.36, 0.32, 0.18, [0, 0.98, -0.24]));                               // back pack
  },
  nyx(add) {
    add('chest', 'accent', B(0.54, 0.06, 0.32, [0, 0.9, 0]), { outline: false });
    add('hips', 'top2', B(0.5, 0.14, 0.3, [0, 0.58, 0]));
    add('chest', 'hood', B(0.18, 0.5, 0.06, [0.12, 0.78, -0.18], [0.3, 0, 0.1]));           // scarf tails
    add('chest', 'hood', B(0.16, 0.44, 0.06, [-0.06, 0.8, -0.19], [0.35, 0, -0.1]));
  },
  volt(add) {
    add('chest', 'top2', B(0.54, 0.1, 0.32, [0, 1.1, 0]));
    add('chest', 'metal', B(0.36, 0.4, 0.2, [0, 0.98, -0.25]));                                // battery pack
    add('chest', 'glowCore', B(0.2, 0.2, 0.03, [0, 0.98, -0.36]), { outline: false });
    add('head', 'strap', B(0.66, 0.06, 0.66, [0, 1.66, 0]), { outline: false });
    for (const [, s] of SIDES) { add('head', 'metal', B(0.17, 0.14, 0.06, [0.14 * s, 1.66, 0.33])); add('head', 'glowLens', B(0.12, 0.09, 0.03, [0.14 * s, 1.66, 0.36]), { outline: false }); }
  },
  brutus(add) {
    for (const [L, s] of SIDES) add(`upperArm${L}`, 'rock', B(0.27, 0.16, 0.26, [0.38 * s, 1.04, 0]));
    add('chest', 'rock', B(0.58, 0.18, 0.34, [0, 1.06, 0]));
    add('chest', 'crystal', B(0.12, 0.26, 0.12, [0.16, 1.18, -0.16], [0.3, PI / 4, -0.2]));
    add('chest', 'crystal', B(0.1, 0.2, 0.1, [-0.14, 1.16, -0.17], [0.3, PI / 4, 0.3]));
    add('chest', 'glowCrystal', B(0.12, 0.12, 0.03, [0, 0.97, 0.165]), { outline: false });
  },
  pix(add) {
    add('chest', 'top2', B(0.2, 0.26, 0.03, [0, 0.97, 0.155]), { outline: false });
    add('chest', 'accent', B(0.09, 0.09, 0.03, [0.17, 1.04, 0.16]), { outline: false });
    add('hips', 'top2', B(0.5, 0.12, 0.3, [0, 0.6, 0]));
  },
  ember(add) {
    add('chest', 'accent', B(0.4, 0.08, 0.34, [0, 1.12, 0.01]));                              // scarf
    add('chest', 'accent', B(0.1, 0.24, 0.05, [0.12, 0.98, 0.18], [0.2, 0, -0.1]));
    add('hips', 'top2', B(0.5, 0.16, 0.3, [0, 0.58, 0]));
  },
  bloom(add) {
    add('chest', 'leaf', B(0.56, 0.08, 0.34, [0, 1.12, 0]));
    for (const [, s] of SIDES) add('chest', 'leaf', B(0.2, 0.06, 0.14, [0.2 * s, 1.14, 0.12], [0, 0, 0.3 * s]));
    add('hips', 'top2', B(0.5, 0.14, 0.3, [0, 0.6, 0]));
    add('chest', 'petal', B(0.1, 0.1, 0.03, [0.15, 1.0, 0.16], [0, 0, PI / 4]), { outline: false });
  },
  frost(add) {
    add('chest', 'top2', B(0.56, 0.1, 0.34, [0, 1.11, 0]));
    add('chest', 'top2', B(0.14, 0.3, 0.05, [0.13, 0.98, 0.17], [0.1, 0, -0.08]));
    add('hips', 'top2', B(0.5, 0.06, 0.3, [0, 0.69, 0]));
  },
};

/** Weapons point along -Y in the bind pose (forward once the arm is raised). Returns the muzzle point. */
export const WEAPON = {
  rex(add, P, lg) {
    const x = -0.37;
    add('foreArmR', 'metal', B(0.24, 0.44 * lg, 0.24, [x, 0.6 - 0.22 * (lg - 1), 0]));
    add('foreArmR', 'top', B(0.27, 0.07, 0.27, [x, 0.74, 0]));
    add('foreArmR', 'top', B(0.27, 0.07, 0.27, [x, 0.52, 0]));
    add('foreArmR', 'metalDark', B(0.2, 0.12, 0.2, [x, 0.33 - 0.44 * (lg - 1), 0]));
    add('foreArmR', 'pupil', B(0.12, 0.02, 0.12, [x, 0.27 - 0.44 * (lg - 1), 0]), { outline: false });
    add('foreArmR', 'accent', B(0.1, 0.2, 0.12, [x - 0.17, 0.66, 0]));
    for (const z of [0.125, -0.125]) add('foreArmR', 'glow', B(0.04, 0.22, 0.02, [x, 0.64, z]), { outline: false });
    return ['foreArmR', x, 0.25 - 0.44 * (lg - 1), 0];
  },
  nyx(add, P, lg) {
    for (const [L, s] of SIDES) {
      add(`hand${L}`, 'metal', B(0.05, 0.12, 0.05, [0.37 * s, 0.46, 0.02]));
      add(`hand${L}`, 'metal', B(0.14, 0.03, 0.06, [0.37 * s, 0.4, 0.02]));
      add(`hand${L}`, 'glowBlade', B(0.035, 0.4 * lg, 0.08, [0.37 * s, 0.38 - 0.2 * lg, 0.02]), { outline: false });
    }
    return ['handR', -0.37, 0.3, 0.02];
  },
  volt(add) {
    for (const [L, s] of SIDES) add(`hand${L}`, 'glowCore', B(0.12, 0.1, 0.03, [0.37 * s, 0.52, 0.12]), { outline: false });
    return ['handR', -0.37, 0.46, 0.12];
  },
  brutus(add) {
    for (const [L, s] of SIDES) add(`hand${L}`, 'rock', B(0.3, 0.08, 0.3, [0.37 * s, 0.62, 0]));
    return ['handR', -0.37, 0.4, 0.1];
  },
  pix(add, P, lg) {
    const x = -0.37;
    add('foreArmR', 'metal', B(0.13, 0.5, 0.15, [x, 0.6, 0.04]));
    add('foreArmR', 'top', B(0.11, 0.2, 0.13, [x, 0.86, 0.02]));
    add('foreArmR', 'metal', B(0.08, 0.45 * lg, 0.08, [x, 0.35 - 0.225 * (lg - 1), 0.06]));
    add('foreArmR', 'glowGun', B(0.03, 0.34, 0.03, [x, 0.58, 0.13]), { outline: false });
    add('foreArmR', 'metal', B(0.08, 0.2, 0.08, [x, 0.62, 0.17]));
    add('foreArmR', 'accent', B(0.1, 0.03, 0.1, [x, 0.14 - 0.45 * (lg - 1), 0.06]), { outline: false });
    return ['foreArmR', x, 0.1 - (lg - 1) * 0.45, 0.06];
  },
  ember(add) {
    for (const [L, s] of SIDES) {
      add(`hand${L}`, 'glowFlame', B(0.12, 0.16, 0.12, [0.37 * s, 0.44, 0.06], [0, PI / 4, 0]), { outline: false });
      add(`hand${L}`, 'accent', B(0.07, 0.1, 0.07, [0.37 * s, 0.36, 0.06], [0, PI / 4, 0]), { outline: false });
    }
    return ['handR', -0.37, 0.4, 0.08];
  },
  bloom(add) {
    add('handR', 'glove', B(0.06, 0.9, 0.06, [-0.37, 0.5, 0.08]));                             // staff
    add('handR', 'leaf', B(0.18, 0.1, 0.18, [-0.37, 0.07, 0.08], [0, PI / 4, 0]));
    add('handR', 'petal', B(0.12, 0.12, 0.12, [-0.37, -0.02, 0.08], [PI / 4, PI / 4, 0]));
    return ['handR', -0.37, 0.0, 0.08];
  },
  frost(add, P, lg) {
    const hx = 0.37, hy = 0.54;
    // block bow: a chain of bevelled segments along an arc (limbs vertical once aimed)
    const seg = 7;
    for (let k = 0; k < seg; k++) {
      const t = k / (seg - 1) * 2 - 1;
      const z = t * 0.55 * lg, y = hy - (1 - t * t) * 0.26 * lg;
      add('handL', 'bow', B(0.07, 0.07, 0.19 * lg, [hx, y, z], [-Math.atan(t * 0.9) * 0.9, 0, 0]));
    }
    add('handL', 'glowString', cylinder(0.008, 0.008, 1.1 * lg, [hx, hy + 0.02, 0], [PI / 2, 0, 0]), { outline: false });
    for (const s of [1, -1]) add('handL', 'glowIce', place(new THREE.OctahedronGeometry(0.06), [hx, hy + 0.03, 0.57 * lg * s], [0, 0, 0], [0.7, 0.7, 1.6]), { outline: false });
    return ['handL', 0.37, 0.3, 0];
  },
};

// ------------------------------------------------------------------ accessories for themed / legendary skins
export const BLOCK_ACCESSORIES = {
  sunglasses(add) {
    add('head', 'shades', B(0.56, 0.12, 0.04, [0, 1.49, FACE_Z + 0.03]), { outline: false });
    for (const [, s] of SIDES) add('head', 'shades', B(0.04, 0.04, 0.3, [0.3 * s, 1.5, 0.16]), { outline: false });
  },
  headphones(add) {
    add('head', 'phones', B(0.74, 0.07, 0.12, [0, 1.83, 0]));
    for (const [, s] of SIDES) { add('head', 'phones', B(0.1, 0.22, 0.22, [0.36 * s, 1.5, 0])); add('head', 'accent', B(0.03, 0.14, 0.14, [0.415 * s, 1.5, 0]), { outline: false }); }
  },
  strawHat(add) {
    add('head', 'straw', B(0.98, 0.04, 0.98, [0, 1.82, 0]));
    add('head', 'straw', B(0.6, 0.18, 0.6, [0, 1.92, 0]));
    add('head', 'hatBand', B(0.62, 0.06, 0.62, [0, 1.86, 0]), { outline: false });
  },
  horns(add) { for (const [, s] of SIDES) add('head', 'horn', B(0.1, 0.3, 0.1, [0.26 * s, 1.92, -0.05], [-0.4, 0, -0.5 * s])); },
  wings(add, mat = 'wing') {
    for (const [, s] of SIDES) {
      add('chest', mat, B(0.5, 0.08, 0.32, [0.36 * s, 1.15, -0.32], [0.2, 0.25 * s, 0.5 * s]));
      add('chest', mat, B(0.4, 0.06, 0.26, [0.62 * s, 1.36, -0.36], [0.2, 0.3 * s, 0.9 * s]));
    }
  },
  tail(add) { for (let k = 0; k < 4; k++) add('hips', 'tailMat', B(0.16 - k * 0.025, 0.16 - k * 0.025, 0.22, [0, 0.6 - k * 0.07, -0.25 - k * 0.18], [0.4, 0, 0])); },
  halo(add) { for (let k = 0; k < 8; k++) { const a = (k / 8) * PI * 2; add('head', 'glowFx', B(0.12, 0.04, 0.06, [Math.cos(a) * 0.32, 2.02, Math.sin(a) * 0.32], [0, -a, 0]), { outline: false }); } },
  crown(add) {
    add('head', 'gold', B(0.5, 0.08, 0.5, [0, 1.84, 0]));
    for (const [x, z] of [[0.18, 0.18], [-0.18, 0.18], [0.18, -0.18], [-0.18, -0.18], [0, 0.2]]) add('head', 'gold', B(0.08, 0.14, 0.08, [x, 1.93, z]));
  },
  cape(add) { add('chest', 'cape', B(0.56, 0.82, 0.05, [0, 0.72, -0.2], [0.12, 0, 0])); },
};
export const LEGENDARY = {
  rex: (add) => { BLOCK_ACCESSORIES.horns(add); BLOCK_ACCESSORIES.tail(add); BLOCK_ACCESSORIES.wings(add); },
  nyx: (add) => BLOCK_ACCESSORIES.halo(add),
  pix: (add) => { for (const [, s] of SIDES) add('head', 'glowFx', B(0.06, 0.06, 0.03, [0.3 * s, 1.85, 0.2], [0, 0, PI / 4]), { outline: false }); },
  ember: (add) => { BLOCK_ACCESSORIES.wings(add, 'wing'); BLOCK_ACCESSORIES.crown(add); },
  frost: (add) => { BLOCK_ACCESSORIES.crown(add); BLOCK_ACCESSORIES.cape(add); },
  volt: (add) => { add('head', 'metal', B(0.7, 0.3, 0.68, [0, 1.72, -0.01])); add('head', 'glowLens', B(0.6, 0.08, 0.04, [0, 1.6, 0.33]), { outline: false }); },
};

function materialsFrom(P) {
  const m = {};
  for (const [k, v] of Object.entries(P)) m[k] = k.startsWith('glow') || k === 'pupil' ? new THREE.MeshBasicMaterial({ color: v }) : toon(v);
  return m;
}

/**
 * Builds a block-style hero. `skin` is the skin definition (palette, accessory, legendary, costume).
 * Returns the same shape as the other model builders: { group, bones, muzzle, materials, flashMats, bodyMat }.
 */
export function buildBlockHero(id, skin) {
  const H = HERO[id];
  const costume = skin.costume ? COSTUMES[skin.costume] : null;
  const P = { ...BLOCK_PALETTES[id] };
  const legacy = skin.palette ?? {};
  for (const [k, v] of Object.entries(legacy)) {
    const alias = id === 'rex' ? REX_ALIASES[k] : null;
    if (alias) for (const a of [].concat(alias)) P[a] = v; else P[k] = v;
  }
  Object.assign(P, skin.extraMats ?? {}, costume?.palette ?? {}, skin.costumePalette ?? {});
  const mats = materialsFrom(P);
  if (mats.hood) mats.hood.side = THREE.DoubleSide;
  const parts = [];
  const add = (bone, mat, geo, opts = {}) => {
    if (!mats[mat]) throw new Error(`Block model ${id}: missing material "${mat}"`);
    parts.push({ bone, mat, geo, ...opts });
  };
  const hide = costume?.hides ?? {};
  body(add, P, H, { hideFace: hide.face, hideMouth: hide.mouth, foreMat: costume?.foreMat });
  if (!hide.hair) HAIR[id]?.(add, P);
  if (!hide.outfit) OUTFIT[id]?.(add, P);
  const lg = skin.legendary ? 1.25 : 1;
  const [bn, mx, my, mz] = WEAPON[id](add, P, lg);
  if (skin.accessory && !hide.hair) BLOCK_ACCESSORIES[skin.accessory](add);
  if (skin.legendary) LEGENDARY[id]?.(add);
  if (costume) costume.build(add, { id, P, H, B, BODY, FACE_Z, SIDES });

  const built = buildSkinnedCharacter(REX_BONES, parts, mats, { outlineThickness: 0.02, surface: surfaceLookup({ surface: { ...(skin.surface ?? {}), ...(costume?.surface ?? {}) } }), rim: skin.fx ?? costume?.fx ?? 0xffffff });
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  const bone = built.bones[bn];
  muzzle.position.set(mx - bone.userData.world[0], my - bone.userData.world[1], mz - bone.userData.world[2]);
  bone.add(muzzle);
  // painted details (faces, emblems): crisp canvas textures on thin planes riding the bones
  const decals = [];
  if (typeof document !== 'undefined' && H.decals) {
    for (const d of H.decals({ P, hide, costume, skin })) {
      if (!d) continue;
      const db = built.bones[d.bone];
      const geo = new THREE.PlaneGeometry(d.w, d.h);
      const mat = new THREE.MeshToonMaterial({ map: decalTexture(`${id}:${d.key}`, d.paint, d.w, d.h), transparent: true, alphaTest: 0.04, gradientMap: toonGradient(), depthWrite: true, side: d.double ? THREE.DoubleSide : THREE.FrontSide });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(d.pos[0] - db.userData.world[0], d.pos[1] - db.userData.world[1], d.pos[2] - db.userData.world[2]);
      m.rotation.set(...(d.rot ?? [0, 0, 0]));
      m.renderOrder = 2;
      db.add(m);
      decals.push(m);
    }
  }
  return { ...built, muzzle, materials: mats, flashMats: [built.bodyMat], decals };
}

const DECAL_CACHE = new Map();
/** Paints a decal once (512 px on its long side) and reuses the texture for every copy of the hero. */
function decalTexture(key, paint, w, h) {
  if (DECAL_CACHE.has(key)) return DECAL_CACHE.get(key);
  const long = 512, cw = w >= h ? long : Math.round(long * w / h), ch = h >= w ? long : Math.round(long * h / w);
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d');
  g.lineJoin = 'round'; g.lineCap = 'round';
  paint(g, cw, ch);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  DECAL_CACHE.set(key, tex);
  return tex;
}
