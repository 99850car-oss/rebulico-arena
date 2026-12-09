// Characters/VoxelHeroes — the cast from the character sheets, as crisp voxel figures with every face
// hand-painted (block-game skins in high resolution): BRUTUS, BOOMIX, BLAZE, VEX and LUNA.
// Proportions follow the sheets: big cube head, sturdy torso, thick arms and legs.
import * as THREE from 'three';
import { VB, buildVoxelSkinned } from './VoxelBuilder.js';
import { REX_BONES } from './RexModel.js';
import { COSTUMES } from './Costumes.js';
import { cylinder } from '../effects/ToonKit.js';

const PI = Math.PI;
const SIDES = [['L', 1], ['R', -1]];
export const VBODY = {
  head: [0.64, 0.6, 0.6, 1.46], chest: [0.56, 0.36, 0.3, 0.98], waist: [0.56, 0.22, 0.3, 0.69],
  upperArm: [0.24, 0.26, 0.26, 0.4, 0.97], foreArm: [0.24, 0.24, 0.26, 0.4, 0.72], hand: [0.25, 0.14, 0.27, 0.4, 0.53],
  thigh: [0.27, 0.3, 0.28, 0.14, 0.44], shin: [0.27, 0.2, 0.28, 0.14, 0.19], foot: [0.28, 0.1, 0.34, 0.14, 0.05, 0.03],
};
const FACE_Z = 0.3;

// shared palette pieces
const K = { eye: '#ffffff', pupil: '#17131c', mouth: '#6e1d22', teeth: '#fffbea' };

/** Eye in cells: white w×h, iris, pupil and a highlight. dir: -1 looks inward-left etc. */
function eye(p, x, y, { w = 3, h = 3, iris = '#7a3a1a', pupil = K.pupil, dir = 0, hl = true } = {}) {
  p.rect(x, y, w, h, K.eye);
  const ix = x + Math.max(0, Math.min(w - 2, Math.floor((w - 2) / 2) + dir));
  p.rect(ix, y + (h > 2 ? 1 : 0), 2, h - (h > 2 ? 1 : 0), iris);
  p.rect(ix + (dir >= 0 ? 1 : 0), y + h - 2 < y ? y : y + h - 2, 1, Math.min(2, h), pupil);
  if (hl) p.rect(ix, y + (h > 2 ? 1 : 0), 1, 1, '#ffffff');
}

// ================================================================== BRUTUS
const BR = { skin: '#f0a468', skinD: '#c8784a', blue: '#2457c8', blueD: '#173a96', red: '#d9333f', redD: '#a3202c', gold: '#ffc23a', goldD: '#c8901a', white: '#f4f4f4', brown: '#5a3a26' };
const brutus = {
  scale: 1.32, palette: { skin: 0xf0a468, top: 0xf0a468, top2: 0xf0a468, sleeve: 0xf0a468, glove: 0xf0a468, bottom: 0x2457c8, boots: 0x2457c8, belt: 0x5a3a26 },
  head: {
    color: BR.blue,
    front(p) {
      p.rect(6, 0, 4, 2, BR.red);                                                   // crest
      p.rect(5, 2, 6, 2, BR.gold); p.rect(7, 1, 2, 5, BR.gold); p.rect(7, 2, 2, 2, BR.goldD);   // cross emblem
      for (const [x, m] of [[2, 1], [9, -1]]) {
        p.rect(x, 6, 5, 3, BR.white); p.rect(x + (m > 0 ? 1 : 0), 9, 4, 1, BR.white);  // eye frames
        p.rect(x + (m > 0 ? 2 : 1), 7, 2, 2, '#8a4a1a'); p.rect(x + (m > 0 ? 3 : 1), 7, 1, 2, K.pupil); p.rect(x + (m > 0 ? 2 : 1), 7, 1, 1, '#ffffff');
      }
      p.rect(2, 4, 2, 1, BR.blueD); p.rect(4, 5, 2, 1, BR.blueD); p.rect(6, 5, 1, 1, BR.blueD);      // angry brows
      p.rect(12, 4, 2, 1, BR.blueD); p.rect(10, 5, 2, 1, BR.blueD); p.rect(9, 5, 1, 1, BR.blueD);
      p.rect(4, 10, 8, 1, BR.skin); p.rect(3, 11, 10, 4, BR.skin);                    // mouth opening of the mask
      p.rect(4, 12, 8, 2, K.mouth); p.rect(5, 12, 6, 1, K.teeth); p.rect(5, 13, 6, 1, '#ffffff'); p.rect(4, 14, 8, 1, BR.skinD);
      p.rect(1, 10, 2, 1, BR.white); p.rect(13, 10, 2, 1, BR.white);
    },
    side(p) { p.rect(1, 5, 4, 3, BR.white); p.rect(2, 8, 2, 2, BR.white); p.rect(0, 0, 15, 1, BR.blueD); },
    back(p) { p.rect(6, 2, 4, 10, BR.red); for (let k = 0; k < 4; k++) p.rect(6 + (k % 2) * 2, 3 + k * 2, 2, 1, BR.white); },
    top(p) { p.rect(6, 0, 4, 15, BR.red); p.darken(6, 0, 1, 15, 0.15); },
  },
  chest: {
    color: BR.skin,
    front(p) {
      p.rect(1, 3, 5, 1, BR.skinD); p.rect(8, 3, 5, 1, BR.skinD); p.rect(6, 1, 2, 3, BR.skinD); // pecs
      p.rect(5, 5, 2, 1, BR.skinD); p.rect(7, 5, 2, 1, BR.skinD); p.rect(5, 7, 4, 1, BR.skinD); p.rect(6.5, 4, 1, 5, BR.skinD);
      p.lighten(2, 1, 3, 2, 0.15); p.lighten(9, 1, 3, 2, 0.15);
      for (const x of [2, 10]) { p.rect(x, 0, 2, 9, BR.red); p.rect(x, 0, 2, 1, BR.gold); p.rect(x + 1, 0, 1, 9, BR.redD); }
    },
    back(p) { for (const x of [2, 10]) p.rect(x, 0, 2, 9, BR.red); },
  },
  waist: {
    color: BR.blue,
    all(p, cw) { p.hband(0, 3, BR.brown); p.rect(0, 3, cw, 1, BR.red); },
    front(p, cw) { p.hband(0, 3, BR.brown); p.rect(4, 0, 6, 3, BR.gold); p.rect(6, 0, 2, 3, BR.red); p.rect(5, 1, 4, 1, BR.red); p.rect(0, 3, cw, 1, BR.red); p.rect(1, 4, 1, 1, BR.white); p.rect(12, 4, 1, 1, BR.white); },
  },
  upperArm: { color: BR.skin, all(p, cw, ch) { p.rect(0, ch - 1, cw, 1, BR.gold); p.lighten(1, 1, 2, 2, 0.12); } },
  foreArm: { color: BR.skin, all(p, cw, ch) { p.hband(1, 2, BR.red); p.rect(0, 3, cw, 1, BR.gold); p.hband(4, ch - 4, BR.blue); } },
  hand: { color: BR.skin, front(p) { for (const x of [1, 3]) p.rect(x, 1, 1, 3, BR.skinD); p.rect(0, 0, 6, 1, BR.blueD); }, top(p) { for (const x of [1, 3]) p.rect(x, 0, 1, 7, BR.skinD); } },
  thigh: {
    color: BR.blue,
    front(p) { p.rect(0, 0, 7, 1, BR.red); p.rect(1, 3, 1, 1, BR.white); p.rect(2, 4, 1, 1, BR.white); p.rect(3, 3, 1, 1, BR.white); p.rect(4, 4, 1, 1, BR.white); p.rect(5, 3, 1, 1, BR.white); p.rect(0, 5, 7, 1, BR.red); },
    side(p) { p.rect(2, 0, 3, 8, BR.red); p.rect(3, 2, 1, 1, BR.white); p.rect(3, 5, 1, 1, BR.white); },
    back(p) { p.rect(0, 0, 7, 1, BR.red); },
  },
  shin: { color: BR.blue, all(p, cw) { p.hband(0, 2, BR.gold); p.rect(0, 3, cw, 1, BR.red); } },
  foot: { color: BR.blue, all(p, cw) { p.rect(0, 0, cw, 1, BR.red); p.rect(0, 1, cw, 1, BR.gold); }, top(p) { p.fill(BR.blue); p.rect(0, 0, 7, 1, BR.gold); } },
  extras(add) {
    // red cape with a white zigzag hem, and gold shoulder clasps
    add('chest', VB(0.62, 0.92, 0.05, [0, 0.66, -0.2], [0.14, 0, 0]), BR.red, {
      back(p, cw, ch) { for (let x = 0; x < cw; x++) { const h = x % 3 === 1 ? 3 : 2; p.rect(x, ch - h, 1, h, BR.white); } p.vband(0, 1, BR.redD); p.vband(cw - 1, 1, BR.redD); },
      front(p) { p.fill(BR.redD); },
    });
    for (const s of [1, -1]) add('chest', VB(0.14, 0.08, 0.32, [0.22 * s, 1.17, 0]), BR.gold);
    add('head', VB(0.16, 0.1, 0.64, [0, 1.8, 0]), BR.red);                                   // crest ridge
  },
  weapon() { return ['handR', -0.4, 0.42, 0.12]; },
};

// ================================================================== BOOMIX
const BO = { skin: '#f2c49a', skinD: '#d39a6a', hair: '#ece8f4', hairD: '#bdb8cc', orange: '#ff8a1c', orangeD: '#d0640c', white: '#f4ede4', strap: '#3a2a24', brown: '#4a3326', brownL: '#6b4a32', gold: '#ffc23a', metal: '#9aa0ab', metalD: '#6a707c', lens: '#ffc93a', red: '#d9333f', redD: '#a3202c', frame: '#7a5530' };
const boomix = {
  scale: 1.0, palette: { skin: 0xf2c49a, top: 0xff8a1c, top2: 0x4a3326, sleeve: 0xff8a1c, glove: 0x4a3326, bottom: 0x4a3326, boots: 0x6b4a32, belt: 0x4a3326 },
  head: {
    color: BO.skin,
    front(p) {
      p.hband(0, 2, BO.hair); p.hband(2, 3, BO.strap);
      for (const x of [2, 9]) { p.rect(x, 2, 5, 4, BO.frame); p.rect(x + 1, 3, 3, 2, BO.lens); p.rect(x + 1, 3, 1, 1, '#fff6c0'); }
      p.rect(2, 6, 4, 1, BO.hair); p.rect(10, 6, 4, 1, BO.hair); p.rect(1, 6, 1, 1, BO.hairD); p.rect(14, 6, 1, 1, BO.hairD);
      eye(p, 3, 7, { w: 3, h: 2, iris: '#3a2410', dir: 1, hl: false }); eye(p, 10, 7, { w: 3, h: 2, iris: '#3a2410', dir: -1, hl: false });
      p.rect(7, 8, 2, 2, BO.skinD);                                                           // nose
      p.rect(0, 8, 2, 7, BO.hair); p.rect(14, 8, 2, 7, BO.hair);                              // sideburns
      p.rect(3, 10, 10, 1, BO.hair); p.rect(2, 11, 3, 1, BO.hair); p.rect(11, 11, 3, 1, BO.hair);   // moustache
      p.rect(5, 11, 6, 3, K.mouth); p.rect(5, 11, 6, 1, K.teeth); p.rect(6, 13, 4, 1, '#e0505a');
      p.rect(1, 13, 4, 2, BO.hair); p.rect(11, 13, 4, 2, BO.hair); p.rect(4, 14, 8, 1, BO.hair);  // beard start
    },
    side(p) { p.hband(0, 3, BO.hair); p.hband(3, 2, BO.strap); p.rect(0, 5, 6, 10, BO.hair); p.rect(9, 6, 3, 3, BO.skinD); },
    back(p) { p.fill(BO.hair, 0.08); p.hband(3, 2, BO.strap); },
    top(p) { p.fill(BO.hair, 0.1); },
  },
  chest: {
    color: BO.orange,
    front(p) {
      p.vband(5, 4, BO.white); p.rect(5, 0, 4, 1, BO.orangeD);
      for (const x of [3, 10]) { p.vband(x, 1, BO.strap); p.rect(x, 4, 1, 1, BO.gold); }
      p.rect(1, 6, 2, 2, BO.orangeD); p.rect(11, 6, 2, 2, BO.orangeD); p.vband(4, 1, BO.orangeD); p.vband(9, 1, BO.orangeD);
    },
    back(p) { for (const x of [3, 10]) p.vband(x, 1, BO.strap); },
  },
  waist: { color: BO.brown, all(p, cw) { p.hband(0, 2, BO.strap); }, front(p, cw) { p.hband(0, 2, BO.strap); p.rect(5, 0, 4, 2, BO.gold); p.rect(6, 0, 2, 2, BO.goldD ?? '#c8901a'); p.rect(1, 2, 3, 3, BO.brownL); p.rect(10, 2, 3, 3, BO.brownL); p.rect(2, 3, 1, 1, BO.gold); } },
  upperArm: { color: BO.orange, all(p, cw, ch) { p.hband(ch - 2, 2, BO.white); p.rect(0, 1, cw, 1, BO.orangeD); } },
  foreArm: { color: BO.brownL, all(p, cw) { p.hband(0, 2, BO.strap); p.rect(1, 3, 2, 2, BO.metal); } },
  hand: { color: BO.brown, front(p) { for (const x of [1, 3]) p.rect(x, 1, 1, 3, BO.strap); } },
  thigh: { color: BO.brown, front(p) { p.rect(2, 5, 3, 3, BO.metal); p.rect(2, 5, 3, 1, BO.metalD); }, side(p) { p.rect(1, 1, 4, 3, BO.brownL); } },
  shin: { color: BO.brown, all(p, cw) { p.hband(3, 2, BO.strap); } },
  foot: { color: BO.brownL, front(p) { p.rect(2, 0, 3, 2, BO.metal); p.rect(0, 2, 7, 1, BO.strap); } },
  hair(add) {
    for (const [x, z, rx, rz, h] of [[-0.2, 0.02, 0.2, 0.7, 0.24], [0.2, 0.02, 0.2, -0.7, 0.24], [-0.08, -0.1, -0.4, 0.3, 0.28], [0.1, -0.12, -0.5, -0.35, 0.28], [0, -0.26, -0.9, 0, 0.24], [-0.3, -0.14, -0.2, 1.1, 0.22], [0.3, -0.14, -0.2, -1.1, 0.22], [0, 0.12, 0.6, 0, 0.2]]) add('head', VB(0.13, h, 0.13, [x, 1.86, z], [rx, PI / 4, rz]), BO.hair);
    add('head', VB(0.66, 0.08, 0.62, [0, 1.79, -0.01]), BO.hair);
    add('head', VB(0.52, 0.18, 0.14, [0, 1.09, 0.25]), BO.hair, { front(p) { p.fill(BO.hair, 0.1); p.rect(5, 0, 3, 1, BO.hairD); } });   // big beard
    add('head', VB(0.32, 0.12, 0.12, [0, 0.96, 0.22]), BO.hair);
    for (const s of [1, -1]) add('head', VB(0.2, 0.17, 0.08, [0.14 * s, 1.69, 0.33]), BO.frame, { front(p) { p.rect(1, 1, 3, 2, BO.lens); p.rect(1, 1, 1, 1, '#fff6c0'); } });   // goggles stick out
  },
  extras(add) {
    add('chest', VB(0.44, 0.46, 0.2, [0, 0.95, -0.26]), BO.brown, {
      back(p) { p.fill('#2f2420'); for (const [x, y] of [[0, 0], [9, 0], [0, 10], [9, 10]]) p.rect(x, y, 2, 2, BO.metal); p.rect(4, 3, 3, 3, '#f4f4f4'); p.rect(4, 4, 1, 1, '#2f2420'); p.rect(6, 4, 1, 1, '#2f2420'); p.rect(5, 6, 1, 1, '#f4f4f4'); },
    });
    for (let k = 0; k < 4; k++) {
      add('chest', VB(0.085, 0.3, 0.085, [-0.135 + k * 0.09, 1.27, -0.28]), BO.red, { all(p, cw) { p.rect(0, 3, cw, 1, '#2a2028'); p.rect(0, 0, 1, 7, BO.redD); } });
      add('chest', VB(0.02, 0.07, 0.02, [-0.135 + k * 0.09, 1.45, -0.28]), '#2a2028');
    }
    add('chest', cylinder(0.1, 0.1, 0.08, [0.25, 0.9, -0.3], [0, 0, PI / 2], [1, 1, 1], 10), '#c8a06a');
  },
  weapon(add) {
    for (const dx of [-0.055, 0, 0.055]) add('handR', VB(0.055, 0.3, 0.055, [-0.4 + dx, 0.4, 0.06]), BO.red, { all(p) { p.rect(0, 3, 2, 1, '#2a2028'); } });
    add('handR', VB(0.07, 0.07, 0.07, [-0.4, 0.22, 0.06], [PI / 4, PI / 4, 0]), '#ffe36b', null, true);
    add('handL', VB(0.26, 0.26, 0.26, [0.4, 0.38, 0.04]), '#2a2630', { front(p) { p.rect(1, 1, 5, 4, '#f4f4f4'); p.rect(2, 2, 1, 1, '#2a2630'); p.rect(4, 2, 1, 1, '#2a2630'); p.rect(2, 5, 3, 1, '#f4f4f4'); }, top(p) { p.rect(3, 3, 1, 1, '#6a6070'); } });
    add('handL', VB(0.04, 0.08, 0.04, [0.4, 0.55, 0.04]), '#2a2028');
    return ['handR', -0.4, 0.22, 0.06];
  },
};

// ================================================================== BLAZE
const BL = { skin: '#f2b98c', skinD: '#d09060', hair: '#c81e2a', hairD: '#8a121c', hairL: '#e8434c', red: '#c8202c', redD: '#8a121c', white: '#f4f4f4', scarf: '#2a4fa8', scarfD: '#1d3a80', star: '#ffd23f', jeans: '#2a3a78', jeansD: '#1d2a5a', cyan: '#4fe0ff', glove: '#2a2a33', belt: '#5a3a26', pouch: '#7a5530', frame: '#4a5070', lens: '#ffb52a', strap: '#2a3050', gold: '#ffc23a', metal: '#9aa0ab' };
const blaze = {
  scale: 0.97, palette: { skin: 0xf2b98c, top: 0xc8202c, top2: 0x2a3a78, sleeve: 0xc8202c, glove: 0x2a2a33, bottom: 0x2a3a78, boots: 0xd9333f, belt: 0x5a3a26 },
  head: {
    color: BL.skin,
    front(p) {
      p.hband(0, 2, BL.hair); p.rect(0, 2, 3, 3, BL.hair); p.rect(13, 2, 3, 3, BL.hair); p.rect(5, 2, 2, 1, BL.hairD);
      p.hband(2, 1, BL.strap);
      for (const x of [2, 9]) { p.rect(x, 2, 5, 3, BL.frame); p.rect(x + 1, 2, 3, 2, BL.lens); p.rect(x + 1, 2, 1, 1, '#fff0b0'); }
      p.rect(2, 6, 3, 1, BL.hairD); p.rect(5, 6, 1, 1, BL.hairD); p.rect(11, 6, 3, 1, BL.hairD); p.rect(10, 6, 1, 1, BL.hairD);
      eye(p, 3, 7, { w: 3, h: 3, iris: '#c81e2a', dir: 1 }); eye(p, 10, 7, { w: 3, h: 3, iris: '#c81e2a', dir: -1 });
      p.rect(7, 10, 2, 1, BL.skinD);
      p.rect(6, 12, 4, 1, K.mouth); p.rect(10, 11, 1, 1, K.mouth);                              // smirk
      p.rect(12, 10, 2, 1, '#f4f4f4'); p.rect(2, 11, 2, 1, '#ffb0a0');                          // band-aid, blush
    },
    side(p) { p.hband(0, 7, BL.hair); p.rect(3, 7, 3, 4, BL.hair); p.hband(2, 1, BL.strap); },
    back(p) { p.fill(BL.hair, 0.1); p.hband(2, 1, BL.strap); for (let k = 0; k < 8; k++) p.rect(1 + k * 2, 4 + (k % 3), 1, 4, BL.hairD); },
    top(p) { p.fill(BL.hair, 0.1); },
  },
  chest: {
    color: BL.red,
    front(p) {
      p.vband(5, 4, BL.white); p.hband(0, 2, BL.scarf); p.rect(6, 2, 2, 2, BL.scarf); p.rect(6, 4, 2, 1, BL.scarfD);
      p.vband(4, 1, BL.redD); p.vband(9, 1, BL.redD);
      p.rect(10, 4, 3, 1, BL.star); p.rect(11, 3, 1, 3, BL.star); p.rect(10, 6, 1, 1, BL.star); p.rect(12, 6, 1, 1, BL.star);   // star
      p.rect(0, 2, 2, 1, BL.star); p.rect(12, 2, 2, 1, BL.star);
    },
    back(p) {
      p.hband(0, 1, BL.scarf);
      for (const [x, y] of [[8, 1], [7, 2], [6, 3], [5, 4], [6, 4], [7, 4], [8, 4], [7, 5], [6, 6], [5, 7]]) p.rect(x, y, 2, 1, BL.star);   // lightning bolt
    },
  },
  waist: { color: BL.jeans, all(p) { p.hband(0, 2, BL.belt); }, front(p) { p.hband(0, 2, BL.belt); p.rect(6, 0, 3, 2, BL.gold); p.rect(1, 1, 2, 3, BL.pouch); p.rect(11, 1, 2, 3, BL.pouch); p.rect(6, 2, 1, 4, BL.jeansD); } },
  upperArm: { color: BL.red, all(p, cw) { p.rect(0, 2, cw, 1, BL.star); p.rect(0, 5, cw, 2, BL.redD); } },
  foreArm: { color: BL.glove, all(p, cw) { p.hband(0, 2, BL.red); p.rect(2, 3, 2, 1, BL.cyan); p.rect(0, 5, cw, 1, '#1a1a22'); } },
  hand: { color: BL.skin, all(p, cw) { p.rect(0, 0, cw, 1, BL.glove); }, front(p) { p.rect(0, 0, 6, 1, BL.glove); for (const x of [1, 3]) p.rect(x, 1, 1, 3, BL.skinD); } },
  thigh: { color: BL.jeans, front(p) { p.rect(3, 0, 1, 8, BL.jeansD); p.lighten(1, 2, 1, 4, 0.12); }, side(p) { p.rect(1, 2, 4, 3, BL.pouch); } },
  shin: { color: BL.jeans, all(p, cw) { p.hband(0, 2, BL.metal); p.rect(0, 4, cw, 1, BL.jeansD); } },
  foot: { color: '#d9333f', all(p, cw, ch) { p.hband(ch - 1, 1, '#f4f4f4'); }, front(p) { p.rect(1, 0, 5, 1, '#f4f4f4'); p.hband(2, 1, '#f4f4f4'); }, top(p) { p.rect(2, 3, 3, 4, '#f4f4f4'); } },
  hair(add) {
    add('head', VB(0.66, 0.12, 0.64, [0, 1.79, -0.01]), BL.hair);
    for (const [x, z, rx, rz, h, c] of [[0, 0.2, 0.9, 0, 0.28, BL.hair], [-0.18, 0.16, 0.8, 0.35, 0.26, BL.hair], [0.18, 0.16, 0.8, -0.35, 0.26, BL.hairL], [-0.1, -0.06, 0.2, 0.4, 0.3, BL.hairD], [0.12, -0.08, 0.2, -0.4, 0.3, BL.hair], [0, -0.24, -0.8, 0, 0.28, BL.hair], [-0.3, 0, 0, 1.0, 0.22, BL.hair], [0.3, 0, 0, -1.0, 0.22, BL.hairD]]) add('head', VB(0.14, h, 0.14, [x, 1.86, z], [rx, PI / 4, rz]), c);
    add('head', VB(0.68, 0.06, 0.66, [0, 1.68, 0]), BL.strap);
    for (const s of [1, -1]) add('head', VB(0.2, 0.15, 0.08, [0.14 * s, 1.7, 0.33]), BL.frame, { front(p) { p.rect(1, 1, 3, 2, BL.lens); p.rect(1, 1, 1, 1, '#fff0b0'); } });
  },
  extras(add) { add('thighL', VB(0.09, 0.12, 0.1, [0.29, 0.47, 0.04]), BL.cyan, null, true); },
  weapon(add) {
    for (const [L, s] of SIDES) {
      const x = 0.4 * s;
      add(`hand${L}`, VB(0.09, 0.14, 0.11, [x, 0.5, 0.04]), '#3a3f5a');
      add(`hand${L}`, VB(0.12, 0.36, 0.16, [x, 0.38, 0.12]), '#9aa0c8', { front(p) { p.rect(0, 2, 3, 4, BL.cyan); p.rect(0, 1, 3, 1, BL.lens); }, side(p) { p.rect(1, 2, 2, 5, '#6a708f'); p.rect(0, 1, 1, 1, BL.lens); } });
      add(`hand${L}`, VB(0.06, 0.05, 0.1, [x, 0.18, 0.12]), BL.cyan, null, true);
    }
    return ['handR', -0.4, 0.16, 0.12];
  },
};

// ================================================================== VEX
const VX = { skin: '#f2b98c', hood: '#1fa79a', hoodD: '#0f5f5a', hoodL: '#3fd0c0', hair: '#ecebf6', hairD: '#b8b6c8', black: '#23202c', blackD: '#16141c', teal: '#1fc8b8', purple: '#8a3fd9', purpleD: '#3a1a66', steel: '#c9ccd6' };
const vex = {
  scale: 0.95, palette: { skin: 0xf2b98c, top: 0x23202c, top2: 0x23202c, sleeve: 0x23202c, glove: 0x16141c, bottom: 0x1a1820, boots: 0x16141c, belt: 0x5a2a9a },
  head: {
    color: VX.blackD,
    front(p) {
      p.rect(1, 3, 14, 7, VX.skin);
      for (const [x, h] of [[1, 3], [3, 4], [5, 3], [7, 5], [9, 3], [11, 4], [13, 3]]) p.rect(x, 2, 2, h, VX.hair);   // white hair spikes
      p.rect(2, 2, 12, 1, VX.hair); p.rect(4, 5, 1, 1, VX.hairD); p.rect(10, 5, 1, 1, VX.hairD);
      p.rect(2, 6, 4, 1, VX.hairD); p.rect(10, 6, 4, 1, VX.hairD);
      eye(p, 3, 7, { w: 3, h: 2, iris: '#8a3fd9', dir: 1 }); eye(p, 10, 7, { w: 3, h: 2, iris: '#8a3fd9', dir: -1 });
      p.rect(0, 9, 16, 6, VX.black); p.rect(0, 9, 16, 1, '#2f2b3a'); p.rect(7, 11, 2, 1, VX.blackD); p.rect(4, 13, 8, 1, VX.blackD);   // face mask
    },
  },
  chest: {
    color: VX.black,
    front(p) {
      p.hband(0, 1, VX.teal);
      for (let k = 0; k < 9; k++) p.rect(1 + k * 1.4, k, 2, 1, VX.purpleD);                    // cross strap
      p.rect(6, 4, 2, 2, VX.steel); p.rect(6.5, 4.5, 1, 1, VX.blackD);
    },
    back(p) { p.hband(0, 1, VX.teal); },
  },
  waist: { color: VX.black, all(p) { p.hband(0, 2, '#5a2a9a'); }, front(p) { p.hband(0, 2, '#5a2a9a'); p.rect(6, 0, 2, 2, VX.steel); p.rect(1, 2, 3, 3, VX.purple); p.rect(10, 2, 2, 3, VX.blackD); } },
  upperArm: { color: VX.black, all(p, cw) { p.hband(3, 2, VX.teal); } },
  foreArm: { color: VX.black, all(p, cw) { p.hband(0, 1, VX.teal); p.hband(3, 2, VX.purple); } },
  hand: { color: VX.skin, all(p, cw) { p.hband(0, 2, VX.blackD); }, front(p) { p.hband(0, 2, VX.blackD); for (const x of [1, 3]) p.rect(x, 2, 1, 2, '#d09060'); } },
  thigh: { color: VX.black, side(p) { p.vband(2, 2, VX.purple); }, front(p) { p.rect(1, 2, 2, 3, VX.blackD); p.rect(4, 2, 2, 3, VX.blackD); } },
  shin: { color: VX.black, all(p, cw) { p.hband(1, 1, VX.teal); } },
  foot: { color: VX.blackD, all(p, cw, ch) { p.hband(ch - 1, 1, '#f4f4f4'); p.rect(0, 0, cw, 1, VX.teal); }, top(p) { p.rect(1, 1, 5, 2, VX.teal); } },
  hair(add) {
    const hood = { all(p, cw, ch) { p.fill(VX.hood, 0.07); p.vband(0, 1, VX.hoodD); p.vband(cw - 1, 1, VX.hoodD); p.hband(ch - 1, 1, VX.hoodD); } };
    add('head', VB(0.76, 0.14, 0.72, [0, 1.81, -0.03]), VX.hood, hood);
    add('head', VB(0.76, 0.7, 0.14, [0, 1.48, -0.34]), VX.hood, hood);
    add('head', VB(0.12, 0.68, 0.66, [0.38, 1.48, -0.03]), VX.hood, { ...hood, left(p, cw, ch) { hood.all(p, cw, ch); p.rect(5, 4, 5, 5, VX.purple); p.rect(6, 5, 3, 3, VX.purpleD); p.rect(7, 3, 1, 7, VX.purple); p.rect(4, 6, 7, 1, VX.purple); } });
    add('head', VB(0.12, 0.68, 0.66, [-0.38, 1.48, -0.03]), VX.hood, hood);
    add('head', VB(0.5, 0.26, 0.22, [0, 1.42, -0.44], [0.25, 0, 0]), VX.hoodD);
    for (const s of [1, -1]) add('head', VB(0.14, 0.12, 0.14, [0.22 * s, 1.92, -0.06], [0, PI / 4, 0]), VX.hood);
  },
  extras(add) {
    add('chest', VB(0.52, 0.86, 0.04, [0, 0.7, -0.19], [0.1, 0, 0]), VX.purpleD, {
      back(p, cw, ch) { p.fill(VX.purpleD, 0.08); for (let x = 0; x < cw; x++) { const h = [3, 5, 2, 4, 6][x % 5]; p.rect(x, ch - h, 1, h, x % 2 ? VX.purple : '#5a2a9a'); } p.hband(0, 2, VX.blackD); },
    });
  },
  weapon(add) {
    add('handR', VB(0.28, 0.035, 0.09, [-0.4, 0.4, 0.1], [0, 0, PI / 4]), VX.steel);
    add('handR', VB(0.28, 0.035, 0.09, [-0.4, 0.4, 0.1], [0, 0, -PI / 4]), VX.steel);
    add('handR', VB(0.09, 0.05, 0.1, [-0.4, 0.4, 0.1], [0, 0, PI / 4]), '#c77dff', null, true);
    return ['handR', -0.4, 0.4, 0.12];
  },
  noHairHide: true,
};

// ================================================================== LUNA
const LU = { skin: '#f8d0b0', skinD: '#e0a888', hair: '#f5b52a', hairL: '#ffd35a', hairD: '#d0901a', bow: '#6a2fb0', bowD: '#4a1f80', gold: '#ffc23a', coat: '#7a2fb8', coatD: '#4a1f80', navy: '#262a6a', white: '#f6f2ff', boots: '#5a2a9a', bootsD: '#2a1a44', pink: '#ff8fb0' };
const hairPaint = { all(p, cw, ch) { p.fill(LU.hair, 0.08); for (let x = 1; x < cw; x += 3) p.rect(x, 0, 1, ch, LU.hairD); for (let x = 2; x < cw; x += 4) p.rect(x, 1, 1, ch - 2, LU.hairL); } };
const luna = {
  scale: 0.95, palette: { skin: 0xf8d0b0, top: 0x7a2fb8, top2: 0x262a6a, sleeve: 0x7a2fb8, glove: 0xf8d0b0, bottom: 0xf8d0b0, boots: 0x5a2a9a, belt: 0xffc23a },
  head: {
    color: LU.skin,
    front(p) {
      p.hband(0, 3, LU.hair); p.rect(0, 3, 2, 10, LU.hair); p.rect(14, 3, 2, 10, LU.hair);
      for (const [x, h] of [[2, 2], [4, 3], [6, 1], [9, 2], [11, 3]]) p.rect(x, 3, 2, h, LU.hair);
      p.rect(3, 3, 1, 2, LU.hairD); p.rect(10, 3, 1, 2, LU.hairL);
      p.rect(3, 6, 3, 1, '#2a1a24'); p.rect(10, 6, 3, 1, '#2a1a24');                            // lashes
      eye(p, 3, 7, { w: 3, h: 3, iris: '#d9339a', dir: 1 }); eye(p, 10, 7, { w: 3, h: 3, iris: '#d9339a', dir: -1 });
      p.rect(2, 10, 2, 1, LU.pink); p.rect(12, 10, 2, 1, LU.pink);
      p.rect(7, 12, 2, 1, K.mouth); p.rect(6, 11, 1, 1, K.mouth); p.rect(9, 11, 1, 1, K.mouth);
      p.rect(4, 12, 1, 1, '#4a2a1a');                                                           // beauty mark
    },
    side: hairPaint.all, back: hairPaint.all, top: hairPaint.all,
  },
  chest: {
    color: LU.coat,
    front(p) {
      p.vband(5, 4, LU.white); p.rect(5, 1, 4, 2, LU.bow); p.rect(6, 1, 2, 2, LU.bowD); p.vband(4, 1, LU.gold); p.vband(9, 1, LU.gold);
      p.hband(8, 1, LU.gold); p.rect(6, 8, 2, 1, '#fff0a0'); for (const y of [4, 6]) { p.rect(3, y, 1, 1, LU.gold); p.rect(10, y, 1, 1, LU.gold); }
    },
    back(p) { p.hband(8, 1, LU.gold); },
  },
  waist: { color: LU.navy, all(p, cw, ch) { p.hband(0, 1, LU.gold); p.hband(ch - 2, 2, LU.white); for (let x = 0; x < cw; x += 2) p.rect(x, ch - 2, 1, 1, '#d8d0f0'); } },
  upperArm: { color: LU.coat, all(p, cw, ch) { p.rect(0, ch - 1, cw, 1, LU.gold); } },
  foreArm: { color: LU.coat, all(p, cw, ch) { p.hband(3, 3, LU.white); p.rect(0, 2, cw, 1, LU.coatD); for (let x = 0; x < cw; x += 2) p.rect(x, 5, 1, 1, '#d8d0f0'); } },
  hand: { color: LU.skin, front(p) { for (const x of [1, 3]) p.rect(x, 1, 1, 3, LU.skinD); } },
  thigh: { color: LU.skin, all(p, cw, ch) { p.hband(ch - 2, 2, LU.boots); } },
  shin: { color: LU.boots, all(p, cw) { p.hband(0, 1, LU.gold); p.rect(2, 2, 3, 1, LU.bootsD); } },
  foot: { color: LU.boots, all(p, cw, ch) { p.hband(ch - 1, 1, LU.bootsD); }, front(p) { p.rect(2, 0, 3, 2, LU.gold); } },
  hair(add) {
    add('head', VB(0.72, 0.16, 0.7, [0, 1.8, -0.01]), LU.hair, hairPaint);
    add('head', VB(0.76, 0.72, 0.16, [0, 1.42, -0.33]), LU.hair, hairPaint);
    for (const s of [1, -1]) { add('head', VB(0.14, 0.64, 0.52, [0.38 * s, 1.44, -0.05]), LU.hair, hairPaint); add('head', VB(0.16, 0.36, 0.2, [0.42 * s, 1.14, -0.06], [0, 0, 0.15 * s]), LU.hair, hairPaint); }
    add('head', VB(0.68, 0.62, 0.18, [0, 0.98, -0.37], [-0.12, 0, 0]), LU.hair, hairPaint);            // long hair down the back
    add('head', VB(0.52, 0.28, 0.16, [0, 0.66, -0.41], [-0.15, 0, 0]), LU.hair, hairPaint);
    add('head', VB(0.32, 0.26, 0.14, [0.17, 1.74, -0.4], [0, 0, -0.35]), LU.bow, { all(p) { p.fill(LU.bow); p.rect(1, 1, 2, 2, LU.bowD); } });   // big bow
    add('head', VB(0.32, 0.26, 0.14, [-0.17, 1.74, -0.4], [0, 0, 0.35]), LU.bow, { all(p) { p.fill(LU.bow); p.rect(4, 1, 2, 2, LU.bowD); } });
    add('head', VB(0.12, 0.12, 0.16, [0, 1.74, -0.41]), LU.bowD);
    for (const [x, y, rz] of [[-0.25, 1.84, 0.6], [-0.3, 1.76, 0], [-0.25, 1.68, -0.6]]) add('head', VB(0.05, 0.09, 0.05, [x, y, 0.3], [0, 0, rz]), LU.gold);   // crescent clip
  },
  extras(add) {
    add('chest', VB(0.6, 0.74, 0.05, [0, 0.56, -0.2], [0.12, 0, 0]), LU.coat, {
      back(p, cw, ch) {
        p.fill(LU.coat, 0.06); p.hband(ch - 1, 1, LU.gold);
        for (const [x, y, w, h] of [[5, 5, 1, 5], [6, 4, 1, 1], [6, 10, 1, 1], [7, 3, 2, 1], [7, 11, 2, 1], [4, 6, 1, 3]]) p.rect(x, y, w, h, LU.gold);   // crescent moon
        for (const [x, y] of [[10, 4], [11, 9], [3, 12]]) { p.rect(x, y, 1, 1, '#fff0a0'); }
      },
    });
    add('hips', VB(0.62, 0.2, 0.38, [0, 0.55, 0]), LU.navy, { all(p, cw, ch) { p.hband(ch - 2, 2, LU.white); for (let x = 0; x < cw; x += 2) p.rect(x, ch - 1, 1, 1, '#d8d0f0'); } });   // ruffled skirt
    add('thighR', VB(0.28, 0.04, 0.29, [-0.14, 0.47, 0]), '#16141c');
  },
  weapon(add) {
    const x = -0.4;
    add('foreArmR', VB(0.13, 0.52, 0.15, [x, 0.6, 0.06]), LU.bow, { all(p) { p.rect(0, 4, 3, 1, LU.gold); p.rect(1, 6, 1, 3, LU.gold); } });
    add('foreArmR', VB(0.11, 0.22, 0.13, [x, 0.88, 0.04]), '#2a1f44');
    add('foreArmR', VB(0.08, 0.62, 0.08, [x, 0.1, 0.08]), LU.bow, { all(p, cw, ch) { p.rect(0, ch - 2, cw, 2, LU.gold); p.rect(0, 3, cw, 1, '#2a1f44'); } });
    add('foreArmR', VB(0.09, 0.27, 0.09, [x, 0.6, 0.2]), '#2a1f44', { all(p, cw) { p.rect(0, 0, cw, 1, LU.gold); } });
    add('foreArmR', VB(0.07, 0.03, 0.07, [x, 0.46, 0.2]), '#4fc8ff', null, true);
    return ['foreArmR', x, -0.22, 0.08];
  },
};

export const VOXEL_HEROES = { brutus, boomix, blaze, vex, luna };
export const VOXEL_SCALE = Object.fromEntries(Object.entries(VOXEL_HEROES).map(([k, v]) => [k, v.scale]));

/** Builds a voxel hero (optionally wearing a costume from Costumes.js). */
export function buildVoxelHero(id, skin) {
  const H = VOXEL_HEROES[id];
  const costume = skin.costume ? COSTUMES[skin.costume] : null;
  const hide = costume?.hides ?? {};
  const pal = { ...H.palette, ...(costume?.palette ?? {}) };
  const parts = [];
  const add = (bone, geo, color, paint = null, glow = false) => parts.push({ bone, geo, color: typeof color === 'number' ? `#${new THREE.Color(color).getHexString()}` : color, paint, glow });
  const hex = (k, fallback = '#888888') => (pal[k] !== undefined ? `#${new THREE.Color(pal[k]).getHexString()}` : fallback);
  const part = (slot, fallbackColor) => (costume && hide.outfit ? { color: fallbackColor, paint: null } : H[slot]);

  // body
  const b = VBODY;
  const head = H.head;
  if (hide.face) add('head', VB(b.head[0], b.head[1], b.head[2], [0, b.head[3], 0]), hex('skin'));
  else add('head', VB(b.head[0], b.head[1], b.head[2], [0, b.head[3], 0]), head.color, head);
  const chest = part('chest', hex('top')), waist = part('waist', hex('top2')), ua = part('upperArm', hex('sleeve')), fa = part('foreArm', costume?.foreMat ? hex(costume.foreMat) : hex('skin'));
  const hand = part('hand', hex('glove', hex('skin'))), thigh = part('thigh', hex('bottom')), shin = part('shin', hex('bottom')), foot = part('foot', hex('boots'));
  add('chest', VB(b.chest[0], b.chest[1], b.chest[2], [0, b.chest[3], 0]), chest.color, chest);
  add('spine', VB(b.waist[0], b.waist[1], b.waist[2], [0, b.waist[3], 0]), waist.color, waist);
  for (const [L, s] of SIDES) {
    add(`upperArm${L}`, VB(b.upperArm[0], b.upperArm[1], b.upperArm[2], [b.upperArm[3] * s, b.upperArm[4], 0]), ua.color, ua);
    add(`foreArm${L}`, VB(b.foreArm[0], b.foreArm[1], b.foreArm[2], [b.foreArm[3] * s, b.foreArm[4], 0]), fa.color, fa);
    if (!(id === 'luna' && L === 'R')) add(`hand${L}`, VB(b.hand[0], b.hand[1], b.hand[2], [b.hand[3] * s, b.hand[4], 0]), hand.color, hand);
    add(`thigh${L}`, VB(b.thigh[0], b.thigh[1], b.thigh[2], [b.thigh[3] * s, b.thigh[4], 0]), thigh.color, thigh);
    add(`shin${L}`, VB(b.shin[0], b.shin[1], b.shin[2], [b.shin[3] * s, b.shin[4], 0]), shin.color, shin);
    add(`foot${L}`, VB(b.foot[0], b.foot[1], b.foot[2], [b.foot[3] * s, b.foot[4], b.foot[5]]), foot.color, foot);
  }
  if (!hide.hair) H.hair?.(add);
  if (!(costume && hide.outfit)) H.extras?.(add);
  const [bn, mx, my, mz] = H.weapon(add);

  // costume pieces: authored with bevelled boxes for the block bodies; rebuilt here as crisp voxels
  if (costume) {
    const P = { ...pal };
    const B = (w, h, d, pos, rot = [0, 0, 0]) => VB(w, h, d, pos, rot);
    const cadd = (bone, mat, geo) => {
      const c = P[mat] ?? COSTUME_COMMON[mat];
      if (c === undefined) throw new Error(`Costume ${skin.costume}: unknown colour ${mat}`);
      add(bone, geo, c, null, mat.startsWith('glow'));
    };
    costume.build(cadd, { id, P, B, BODY: VBODY, FACE_Z, SIDES });
  }

  const built = buildVoxelSkinned(REX_BONES, parts, `${id}|${skin.id}`);
  const muzzle = new THREE.Object3D(); muzzle.name = 'muzzle';
  const bone = built.bones[bn];
  muzzle.position.set(mx - bone.userData.world[0], my - bone.userData.world[1], mz - bone.userData.world[2]);
  bone.add(muzzle);
  return { ...built, muzzle, materials: {}, flashMats: [built.bodyMat], decals: [] };
}

const COSTUME_COMMON = { eyeWhite: 0xffffff, pupil: 0x17131c, mouth: 0x6e1d22, teeth: 0xfffbea, gold: 0xffc23a, metal: 0x9aa0ab, belt: 0x5a3a26, skin: 0xf2b98c, cape: 0xd9333f };
