// Characters/RosterModels — the cast from the character sheets: BRUTUS, BOOMIX, BLAZE, VEX and LUNA.
// Built from bevelled blocks on the shared rig (all animations work) plus painted decals for faces and
// emblems, following each sheet's colours, clothes, accessories and weapons.
import * as THREE from 'three';
import { cylinder } from '../effects/ToonKit.js';
import { B, BODY, FACE_Z, SIDES, HERO, HAIR, OUTFIT, WEAPON, BLOCK_PALETTES } from './BlockModels.js';

const PI = Math.PI;
const COMMON = { eyeWhite: 0xffffff, pupil: 0x17131c, mouth: 0x6e1d22, teeth: 0xfffbea, sole: 0xf4f4f4, metal: 0x9aa0ab, metalDark: 0x3a404d, gold: 0xffc23a, belt: 0x5a3a26, cheek: 0xff9fb8, glowFx: 0xffe66b, shades: 0x1d1424, phones: 0x2d2d3a, straw: 0xf1cf6a, hatBand: 0xd9433b, horn: 0xf3e6c8, wing: 0xff7a1c, cape: 0xd9333f, tailMat: 0xd9433b };

// ------------------------------------------------------------------ face painting helpers
// Face decal covers the head front: 0.62 wide × 0.58 tall (y 1.18 → 1.76). (u, v) in model units.
const FACE = { w: 0.62, h: 0.58 };
const fx = (W) => (u) => ((u + FACE.w / 2) / FACE.w) * W;
const fy = (H) => (v) => ((1.76 - v) / FACE.h) * H;
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
function poly(g, pts, fill, stroke = null, lw = 0) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = fill; g.fill();
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
/** Cartoon eye: white, coloured iris, pupil and two highlights. look: horizontal shift of the iris. */
function eye(g, X, Y, u, v, { w = 0.12, h = 0.11, iris = '#7a3a1a', look = 0, side = 1, squint = 0, lashes = false } = {}) {
  const x = X(u - w / 2), y = Y(v + h / 2), W = X(u + w / 2) - x, H = Y(v - h / 2) - y;
  g.fillStyle = '#ffffff'; rr(g, x, y + H * squint, W, H * (1 - squint), W * 0.18);
  const iw = W * 0.58, ih = H * (1 - squint) * 0.9;
  const ix = x + (W - iw) / 2 - look * side * W * 0.12, iy = y + H * squint + (H * (1 - squint) - ih) / 2 + H * 0.04;
  g.fillStyle = iris; rr(g, ix, iy, iw, ih, iw * 0.22);
  g.fillStyle = '#17131c'; rr(g, ix + iw * 0.25, iy + ih * 0.22, iw * 0.5, ih * 0.62, iw * 0.15);
  g.fillStyle = '#ffffff'; rr(g, ix + iw * 0.12, iy + ih * 0.12, iw * 0.3, ih * 0.26, 3); rr(g, ix + iw * 0.6, iy + ih * 0.62, iw * 0.18, ih * 0.16, 2);
  g.strokeStyle = '#1d1424'; g.lineWidth = Math.max(3, W * 0.07); g.beginPath(); g.roundRect(x, y + H * squint, W, H * (1 - squint), W * 0.18); g.stroke();
  if (lashes) { g.lineWidth = W * 0.09; g.beginPath(); g.moveTo(x - W * 0.08, y + H * 0.1); g.lineTo(x + W * 1.08, y - H * 0.05); g.stroke(); }
}
/** Thick angled brow. tilt > 0 = angry (inner end low). */
function brow(g, X, Y, u, v, { w = 0.15, h = 0.035, tilt = 0.03, side = 1, color = '#3a2418' } = {}) {
  const inner = u - (w / 2) * side, outer = u + (w / 2) * side;
  poly(g, [[X(inner), Y(v - tilt)], [X(outer), Y(v + tilt * 0.4)], [X(outer), Y(v + tilt * 0.4 - h)], [X(inner), Y(v - tilt - h)]], color);
}

// ------------------------------------------------------------------ BRUTUS (luchador)
BLOCK_PALETTES.brutus = { ...COMMON, skin: 0xf0a468, top: 0xf0a468, top2: 0xf0a468, sleeve: 0xf0a468, glove: 0xf0a468, bottom: 0x2457c8, boots: 0x2457c8, mask: 0x2457c8, maskDark: 0x173a96, red: 0xd9333f, white: 0xf4f4f4, belt: 0x5a3a26, hair: 0x2457c8, sole: 0x173a96 };
HERO.brutus = {
  eyes: 'square', mouth: 'grin', brow: 0.2, gloves: 1.9, headMat: 'mask', decalFace: true, noEars: true,
  decals: ({ hide, costume }) => [
    !hide.face && { key: 'face', bone: 'head', w: FACE.w, h: FACE.h, pos: [0, 1.47, FACE_Z + 0.004], paint: paintBrutusFace },
    !costume && { key: 'abs', bone: 'chest', w: 0.42, h: 0.3, pos: [0, 0.98, 0.152], paint: paintAbs },
    !costume && { key: 'capeZig', bone: 'chest', w: 0.6, h: 0.16, pos: [0, 0.3, -0.27], rot: [0.12, PI, 0], paint: paintZigzag('#f4f4f4'), double: true },
  ],
};
function paintBrutusFace(g, W, H) {
  const X = fx(W), Y = fy(H);
  // mouth opening of the mask (skin) with a big grin
  g.fillStyle = '#f0a468'; rr(g, X(-0.2), Y(1.38), X(0.2) - X(-0.2), Y(1.18) - Y(1.38), 14);
  g.fillStyle = '#ffffff'; rr(g, X(-0.13), Y(1.325), X(0.13) - X(-0.13), Y(1.255) - Y(1.325), 10);
  g.strokeStyle = '#6e1d22'; g.lineWidth = 5; g.beginPath(); g.roundRect(X(-0.13), Y(1.325), X(0.13) - X(-0.13), Y(1.255) - Y(1.325), 10); g.stroke();
  g.beginPath(); g.moveTo(X(-0.13), Y(1.29)); g.lineTo(X(0.13), Y(1.29)); g.stroke();
  // white eye frames of the mask (angled), then eyes and angry brows
  for (const s of [1, -1]) {
    poly(g, [[X(0.03 * s), Y(1.43)], [X(0.25 * s), Y(1.45)], [X(0.29 * s), Y(1.6)], [X(0.04 * s), Y(1.55)]], '#f4f4f4');
    eye(g, X, Y, 0.14 * s, 1.5, { w: 0.13, h: 0.1, iris: '#8a4a1a', side: s, squint: 0.15 });
    brow(g, X, Y, 0.14 * s, 1.6, { w: 0.17, h: 0.04, tilt: 0.035, side: s, color: '#173a96' });
  }
}
function paintAbs(g, W, H) {
  g.strokeStyle = 'rgba(150,70,30,0.55)'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(W / 2, H * 0.08); g.lineTo(W / 2, H * 0.95); g.stroke();
  for (const s of [1, -1]) { g.beginPath(); g.moveTo(W / 2 + s * 6, H * 0.4); g.quadraticCurveTo(W / 2 + s * W * 0.3, H * 0.48, W / 2 + s * W * 0.42, H * 0.25); g.stroke(); }
  for (const y of [0.62, 0.8]) { g.beginPath(); g.moveTo(W * 0.32, H * y); g.lineTo(W * 0.68, H * y); g.stroke(); }
}
function paintZigzag(color) {
  return (g, W, H) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, H); for (let k = 0; k <= 8; k++) g.lineTo((k / 8) * W, k % 2 ? H * 0.2 : H * 0.75); g.lineTo(W, H); g.closePath(); g.fill(); };
}
HAIR.brutus = (add) => {
  add('head', 'red', B(0.16, 0.1, 0.64, [0, 1.79, -0.01]));                          // red crest over the mask
  add('head', 'red', B(0.12, 0.08, 0.12, [0, 1.82, 0.27]));
  add('head', 'gold', B(0.17, 0.05, 0.05, [0, 1.67, FACE_Z + 0.02]));                 // gold cross emblem
  add('head', 'gold', B(0.05, 0.16, 0.05, [0, 1.67, FACE_Z + 0.02]));
  add('head', 'gold', B(0.09, 0.05, 0.05, [0, 1.73, FACE_Z + 0.02]));
  for (const s of [1, -1]) add('head', 'white', B(0.03, 0.12, 0.14, [0.315 * s, 1.52, 0.18]), { outline: false });  // mask side trims
  add('head', 'red', B(0.1, 0.3, 0.06, [0, 1.6, -0.31]));                               // lace at the back
};
OUTFIT.brutus = (add) => {
  for (const s of [1, -1]) {
    add('chest', 'red', B(0.08, 0.33, 0.03, [0.15 * s, 0.98, 0.158]));                // suspenders
    add('chest', 'red', B(0.08, 0.33, 0.03, [0.15 * s, 0.98, -0.158]));
    add('chest', 'gold', B(0.12, 0.09, 0.34, [0.18 * s, 1.12, 0]));                   // shoulder clasps
  }
  add('hips', 'belt', B(0.56, 0.12, 0.34, [0, 0.71, 0]));
  add('hips', 'gold', B(0.18, 0.16, 0.05, [0, 0.71, 0.18]));                            // buckle with a cross
  add('hips', 'red', B(0.12, 0.035, 0.03, [0, 0.71, 0.21]), { outline: false });
  add('hips', 'red', B(0.035, 0.12, 0.03, [0, 0.71, 0.21]), { outline: false });
  add('chest', 'red', B(0.62, 0.92, 0.05, [0, 0.66, -0.22], [0.14, 0, 0]));            // cape
  add('chest', 'red', B(0.62, 0.08, 0.14, [0, 1.12, -0.16]));
  for (const [L, s] of SIDES) {
    add(`foreArm${L}`, 'red', B(0.19, 0.07, 0.2, [0.365 * s, 0.77, 0]));               // wristbands
    add(`foreArm${L}`, 'gold', B(0.185, 0.03, 0.195, [0.365 * s, 0.715, 0]), { outline: false });
    add(`foreArm${L}`, 'mask', B(0.19, 0.08, 0.2, [0.365 * s, 0.655, 0]));
    add(`upperArm${L}`, 'gold', B(0.19, 0.05, 0.2, [0.36 * s, 0.85, 0]), { outline: false });
    add(`thigh${L}`, 'red', B(0.05, 0.24, 0.2, [(0.13 + 0.09) * s, 0.46, 0]), { outline: false });   // trunk side stripe
    add(`thigh${L}`, 'white', B(0.06, 0.06, 0.06, [(0.13 + 0.095) * s, 0.5, 0.08], [0, 0, PI / 4]), { outline: false });
    add(`shin${L}`, 'gold', B(0.22, 0.07, 0.24, [0.135 * s, 0.32, 0.01]));            // knee pads
    add(`foot${L}`, 'red', B(0.23, 0.05, 0.31, [0.14 * s, 0.135, 0.035]), { outline: false });
    add(`foot${L}`, 'gold', B(0.225, 0.03, 0.305, [0.14 * s, 0.1, 0.035]), { outline: false });
  }
};
WEAPON.brutus = (add) => {
  for (const [L, s] of SIDES) add(`hand${L}`, 'mask', B(0.3, 0.07, 0.31, [0.37 * s, 0.62, 0]));   // big fists with blue cuffs
  return ['handR', -0.37, 0.4, 0.1];
};

// ------------------------------------------------------------------ BOOMIX (explosive inventor)
BLOCK_PALETTES.boomix = { ...COMMON, skin: 0xf2c49a, hair: 0xe8e4f0, beard: 0xf0eef6, top: 0xff8a1c, top2: 0xd96a10, sleeve: 0xff8a1c, shirt: 0xf4ede4, strap: 0x3a2a24, bottom: 0x4a3326, boots: 0x6b4a32, glove: 0x4a3326, goggle: 0x7a5530, glowLens: 0xffc93a, dynamite: 0xd9333f, fuse: 0x2a2028, glowSpark: 0xffe36b, bomb: 0x2a2630, belt: 0x4a3326, sole: 0x3a2a24, rope: 0xc8a06a };
HERO.boomix = {
  eyes: 'square', mouth: 'open', brow: 0.2, gloves: 1.05, decalFace: true,
  decals: ({ hide, costume }) => [
    !hide.face && { key: 'face', bone: 'head', w: FACE.w, h: FACE.h, pos: [0, 1.47, FACE_Z + 0.004], paint: paintBoomixFace },
    { key: 'skull', bone: 'handL', w: 0.16, h: 0.16, pos: [0.37, 0.42, 0.135], paint: paintSkull },
    !costume && { key: 'packSkull', bone: 'chest', w: 0.16, h: 0.16, pos: [0, 0.95, -0.36], rot: [0, PI, 0], paint: paintSkull },
  ],
};
function paintBoomixFace(g, W, H) {
  const X = fx(W), Y = fy(H);
  for (const s of [1, -1]) {
    eye(g, X, Y, 0.135 * s, 1.5, { w: 0.12, h: 0.11, iris: '#3a2a1a', side: s, look: 0.4 });
    poly(g, [[X(0.04 * s), Y(1.585)], [X(0.25 * s), Y(1.6)], [X(0.27 * s), Y(1.64)], [X(0.05 * s), Y(1.625)]], '#f0eef6', '#b8b4c8', 3);   // bushy white brows
    g.strokeStyle = 'rgba(150,90,60,0.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(0.21 * s), Y(1.45)); g.lineTo(X(0.26 * s), Y(1.42)); g.stroke();   // wrinkle
  }
  // big laughing mouth above the beard
  g.fillStyle = '#6e1d22'; rr(g, X(-0.11), Y(1.37), X(0.11) - X(-0.11), Y(1.27) - Y(1.37), 16);
  g.fillStyle = '#ffffff'; rr(g, X(-0.1), Y(1.365), X(0.1) - X(-0.1), Y(1.335) - Y(1.365), 6);
  g.fillStyle = '#e0505a'; rr(g, X(-0.06), Y(1.305), X(0.06) - X(-0.06), Y(1.275) - Y(1.305), 10);
}
function paintSkull(g, W, H) {
  g.fillStyle = '#f4f4f4';
  rr(g, W * 0.18, H * 0.12, W * 0.64, H * 0.52, 18); rr(g, W * 0.3, H * 0.55, W * 0.4, H * 0.28, 10);
  g.fillStyle = '#2a2630';
  rr(g, W * 0.28, H * 0.3, W * 0.17, H * 0.17, 8); rr(g, W * 0.55, H * 0.3, W * 0.17, H * 0.17, 8);
  for (const x of [0.38, 0.48, 0.58]) rr(g, W * x, H * 0.66, W * 0.05, H * 0.14, 3);
}
HAIR.boomix = (add) => {
  add('head', 'hair', B(0.66, 0.14, 0.64, [0, 1.79, -0.02]));
  for (const [x, z, rx, rz, h] of [[-0.22, 0.02, 0.2, 0.7, 0.26], [0.22, 0.02, 0.2, -0.7, 0.26], [-0.08, -0.1, -0.4, 0.3, 0.3], [0.1, -0.12, -0.5, -0.35, 0.3], [0, -0.26, -0.9, 0, 0.26], [-0.3, -0.15, -0.2, 1.1, 0.24], [0.3, -0.15, -0.2, -1.1, 0.24]]) add('head', 'hair', B(0.13, h, 0.13, [x, 1.88, z], [rx, PI / 4, rz]));
  add('head', 'hair', B(0.68, 0.32, 0.1, [0, 1.6, -0.31]));
  for (const s of [1, -1]) add('head', 'beard', B(0.08, 0.3, 0.32, [0.32 * s, 1.38, 0.1]));      // sideburns
  add('head', 'beard', B(0.58, 0.14, 0.1, [0, 1.235, FACE_Z + 0.02]));                            // beard
  add('head', 'beard', B(0.48, 0.16, 0.12, [0, 1.12, FACE_Z - 0.02]));
  add('head', 'beard', B(0.26, 0.12, 0.1, [0, 1.0, FACE_Z - 0.06]));
  for (const s of [1, -1]) add('head', 'beard', B(0.15, 0.06, 0.05, [0.08 * s, 1.395, FACE_Z + 0.03], [0, 0, -0.25 * s]));   // moustache
  add('head', 'strap', B(0.68, 0.07, 0.66, [0, 1.68, 0]));                                         // goggles on the forehead
  for (const s of [1, -1]) { add('head', 'goggle', B(0.18, 0.15, 0.07, [0.13 * s, 1.69, FACE_Z + 0.04])); add('head', 'glowLens', B(0.13, 0.1, 0.03, [0.13 * s, 1.69, FACE_Z + 0.08]), { outline: false }); }
};
OUTFIT.boomix = (add) => {
  add('chest', 'top', B(0.56, 0.34, 0.33, [0, 0.98, 0]));
  add('chest', 'shirt', B(0.16, 0.32, 0.03, [0, 0.98, 0.165]), { outline: false });
  for (const s of [1, -1]) { add('chest', 'strap', B(0.06, 0.34, 0.03, [0.13 * s, 0.98, 0.172]), { outline: false }); add('chest', 'gold', B(0.07, 0.06, 0.03, [0.13 * s, 0.94, 0.18]), { outline: false }); }
  for (const [L, s] of SIDES) {
    add(`upperArm${L}`, 'top2', B(0.21, 0.1, 0.22, [0.36 * s, 1.02, 0]));
    add(`upperArm${L}`, 'shirt', B(0.18, 0.05, 0.19, [0.36 * s, 0.8, 0]), { outline: false });
    add(`foreArm${L}`, 'strap', B(0.18, 0.07, 0.19, [0.365 * s, 0.65, 0]));
    add(`thigh${L}`, 'belt', B(0.1, 0.12, 0.08, [0.24 * s, 0.56, 0.06]));                         // pouches
    add(`shin${L}`, 'metal', B(0.15, 0.1, 0.04, [0.135 * s, 0.3, 0.11]));                          // knee plates
    add(`foot${L}`, 'metal', B(0.16, 0.08, 0.05, [0.14 * s, 0.09, 0.17]));
  }
  add('hips', 'belt', B(0.54, 0.09, 0.33, [0, 0.7, 0]));
  add('hips', 'gold', B(0.12, 0.1, 0.04, [0, 0.7, 0.17]));
  // backpack: dynamite crate on a frame, sticks poking out, rope coil
  add('chest', 'strap', B(0.42, 0.44, 0.18, [0, 0.95, -0.26]));
  for (const [x, y] of [[-0.19, 1.15], [0.19, 1.15], [-0.19, 0.75], [0.19, 0.75]]) add('chest', 'metal', B(0.07, 0.07, 0.19, [x, y, -0.26]), { outline: false });
  for (let k = 0; k < 4; k++) { add('chest', 'dynamite', B(0.08, 0.3, 0.08, [-0.13 + k * 0.087, 1.25, -0.27])); add('chest', 'fuse', B(0.02, 0.06, 0.02, [-0.13 + k * 0.087, 1.43, -0.27]), { outline: false }); }
  add('chest', 'rope', cylinder(0.09, 0.09, 0.07, [0.24, 0.9, -0.3], [0, 0, PI / 2], [1, 1, 1], 10));
};
WEAPON.boomix = (add) => {
  for (const dx of [-0.05, 0, 0.05]) add('handR', 'dynamite', B(0.06, 0.3, 0.06, [-0.37 + dx, 0.45, 0.04]));
  add('handR', 'fuse', B(0.17, 0.04, 0.08, [-0.37, 0.48, 0.04]), { outline: false });
  add('handR', 'glowSpark', B(0.06, 0.06, 0.06, [-0.37, 0.27, 0.04], [PI / 4, PI / 4, 0]), { outline: false });
  add('handL', 'bomb', B(0.24, 0.24, 0.24, [0.37, 0.42, 0.02], [0, 0, 0], 0.1));                 // skull bomb in the other hand
  add('handL', 'fuse', B(0.05, 0.06, 0.05, [0.37, 0.56, 0.02]));
  return ['handR', -0.37, 0.28, 0.06];
};

// ------------------------------------------------------------------ BLAZE (energy gunslinger)
BLOCK_PALETTES.blaze = { ...COMMON, skin: 0xf2b98c, hair: 0xc81e2a, hairDark: 0x8a121c, top: 0xc8202c, top2: 0x2a3a78, sleeve: 0xc8202c, shirt: 0xf4f4f4, scarf: 0x2a4fa8, star: 0xffd23f, bottom: 0x2a3a78, boots: 0xd9333f, glove: 0x2a2a33, strap: 0x2a3050, goggle: 0x4a5070, glowLens: 0xffb52a, glowPad: 0x4fe0ff, gun: 0x9aa0c8, gunDark: 0x3a3f5a, glowGun: 0x4fc8ff, glowLight: 0xffa52a, belt: 0x5a3a26, pouch: 0x7a5530, sole: 0xf4f4f4 };
HERO.blaze = {
  eyes: 'square', mouth: 'smile', brow: 0.2, gloves: 1.0, decalFace: true,
  decals: ({ hide, costume }) => [
    !hide.face && { key: 'face', bone: 'head', w: FACE.w, h: FACE.h, pos: [0, 1.47, FACE_Z + 0.004], paint: paintBlazeFace },
    !costume && { key: 'star', bone: 'chest', w: 0.13, h: 0.13, pos: [0.16, 1.03, 0.168], paint: paintStar('#ffd23f') },
    !costume && { key: 'bolt', bone: 'chest', w: 0.3, h: 0.3, pos: [0, 0.98, -0.168], rot: [0, PI, 0], paint: paintBolt },
  ],
};
function paintBlazeFace(g, W, H) {
  const X = fx(W), Y = fy(H);
  for (const s of [1, -1]) {
    eye(g, X, Y, 0.135 * s, 1.49, { w: 0.12, h: 0.12, iris: '#c81e2a', side: s, squint: 0.12 });
    brow(g, X, Y, 0.135 * s, 1.6, { w: 0.16, h: 0.035, tilt: 0.03, side: s, color: '#8a121c' });
  }
  g.strokeStyle = '#6e1d22'; g.lineWidth = 6; g.beginPath(); g.moveTo(X(-0.07), Y(1.33)); g.quadraticCurveTo(X(0.02), Y(1.3), X(0.09), Y(1.35)); g.stroke();   // smirk
  g.fillStyle = '#f4f4f4'; rr(g, X(0.17), Y(1.4), X(0.25) - X(0.17), Y(1.37) - Y(1.4), 4);    // band-aid
  g.fillStyle = '#ffd0c0'; rr(g, X(-0.26), Y(1.4), X(-0.18) - X(-0.26), Y(1.38) - Y(1.4), 4);
}
function paintStar(color) {
  return (g, W, H) => { g.fillStyle = color; g.strokeStyle = '#8a5a10'; g.lineWidth = W * 0.05; g.beginPath(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * PI * 2 - PI / 2, r = (i % 2 ? 0.2 : 0.47) * W; const x = W / 2 + Math.cos(a) * r, y = H / 2 + Math.sin(a) * r; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); g.fill(); g.stroke(); };
}
function paintBolt(g, W, H) { poly(g, [[W * 0.58, H * 0.05], [W * 0.22, H * 0.55], [W * 0.46, H * 0.55], [W * 0.36, H * 0.95], [W * 0.8, H * 0.4], [W * 0.54, H * 0.4]], '#ffd23f', '#a8760a', W * 0.03); }
HAIR.blaze = (add) => {
  add('head', 'hair', B(0.66, 0.14, 0.64, [0, 1.79, -0.01]));
  add('head', 'hair', B(0.68, 0.36, 0.1, [0, 1.6, -0.31]));
  for (const s of [1, -1]) add('head', 'hair', B(0.08, 0.24, 0.5, [0.32 * s, 1.64, -0.04]));
  for (const [x, z, rx, rz, h, m] of [[0, 0.18, 0.9, 0, 0.3, 'hair'], [-0.17, 0.14, 0.8, 0.35, 0.28, 'hair'], [0.17, 0.14, 0.8, -0.35, 0.28, 'hair'], [-0.1, -0.08, 0.2, 0.4, 0.3, 'hairDark'], [0.12, -0.08, 0.2, -0.4, 0.3, 'hairDark'], [0, -0.25, -0.8, 0, 0.28, 'hair']]) add('head', m, B(0.14, h, 0.14, [x, 1.88, z], [rx, PI / 4, rz]));
  add('head', 'strap', B(0.68, 0.07, 0.66, [0, 1.7, 0]));                                          // goggles
  for (const s of [1, -1]) { add('head', 'goggle', B(0.18, 0.14, 0.07, [0.13 * s, 1.72, FACE_Z + 0.04])); add('head', 'glowLens', B(0.13, 0.09, 0.03, [0.13 * s, 1.72, FACE_Z + 0.08]), { outline: false }); }
};
OUTFIT.blaze = (add) => {
  add('chest', 'top', B(0.56, 0.34, 0.33, [0, 0.98, 0]));
  add('chest', 'shirt', B(0.16, 0.32, 0.03, [0, 0.97, 0.165]), { outline: false });
  add('chest', 'scarf', B(0.42, 0.1, 0.35, [0, 1.12, 0]));
  add('chest', 'scarf', B(0.12, 0.14, 0.05, [0, 1.04, 0.17], [0, 0, PI / 4]));
  for (const [L, s] of SIDES) {
    add(`upperArm${L}`, 'star', B(0.19, 0.04, 0.2, [0.36 * s, 0.98, 0]), { outline: false });      // yellow sleeve stripe
    add(`upperArm${L}`, 'top', B(0.22, 0.1, 0.23, [0.37 * s, 1.03, 0]));
    add(`foreArm${L}`, 'glove', B(0.18, 0.08, 0.19, [0.365 * s, 0.66, 0]));
    add(`thigh${L}`, s > 0 ? 'glowPad' : 'pouch', B(0.08, 0.12, 0.1, [0.24 * s, 0.48, 0.04]), { outline: false });
    add(`shin${L}`, 'metal', B(0.2, 0.08, 0.06, [0.135 * s, 0.31, 0.1]));
    add(`foot${L}`, 'shirt', B(0.22, 0.05, 0.3, [0.14 * s, 0.155, 0.035]), { outline: false });
  }
  add('hips', 'belt', B(0.54, 0.09, 0.33, [0, 0.7, 0]));
  add('hips', 'gold', B(0.12, 0.1, 0.04, [0, 0.7, 0.17]));
  for (const s of [1, -1]) add('hips', 'pouch', B(0.1, 0.1, 0.08, [0.2 * s, 0.68, 0.14]));
};
WEAPON.blaze = (add) => {
  for (const [L, s] of SIDES) {
    const x = 0.37 * s;
    add(`hand${L}`, 'gunDark', B(0.08, 0.14, 0.1, [x, 0.55, 0.02]));                                // grip
    add(`hand${L}`, 'gun', B(0.11, 0.34, 0.15, [x, 0.42, 0.1]));                                     // body (points forward when aimed)
    add(`hand${L}`, 'glowGun', B(0.12, 0.2, 0.04, [x, 0.42, 0.18]), { outline: false });
    add(`hand${L}`, 'glowLight', B(0.12, 0.05, 0.05, [x, 0.5, 0.18]), { outline: false });
    add(`hand${L}`, 'gunDark', B(0.08, 0.08, 0.1, [x, 0.23, 0.1]));
    add(`hand${L}`, 'glowGun', B(0.06, 0.03, 0.08, [x, 0.19, 0.1]), { outline: false });
  }
  return ['handR', -0.37, 0.17, 0.1];
};

// ------------------------------------------------------------------ VEX (hooded ninja)
BLOCK_PALETTES.vex = { ...COMMON, skin: 0xf2b98c, hood: 0x1fa79a, hoodDark: 0x0f5f5a, hair: 0xe8e6f4, top: 0x23202c, top2: 0x23202c, sleeve: 0x23202c, bottom: 0x1a1820, boots: 0x16141c, glove: 0x16141c, mask: 0x16141c, teal: 0x1fc8b8, purple: 0x8a3fd9, purpleDark: 0x3a1a66, steel: 0xc9ccd6, glowStar: 0xc77dff, belt: 0x5a2a9a, sole: 0xf4f4f4 };
HERO.vex = {
  eyes: 'narrow', mouth: 'none', brow: 0.3, gloves: 1.0, decalFace: true,
  decals: ({ hide }) => [!hide.face && { key: 'face', bone: 'head', w: FACE.w, h: FACE.h, pos: [0, 1.47, FACE_Z + 0.004], paint: paintVexFace }],
};
function paintVexFace(g, W, H) {
  const X = fx(W), Y = fy(H);
  for (const s of [1, -1]) {
    eye(g, X, Y, 0.135 * s, 1.47, { w: 0.13, h: 0.1, iris: '#8a3fd9', side: s, squint: 0.25 });
    brow(g, X, Y, 0.135 * s, 1.565, { w: 0.16, h: 0.03, tilt: 0.03, side: s, color: '#3a3448' });
  }
}
HAIR.vex = (add) => {
  // hood with two little ears on top, open at the face, purple emblem on the side
  add('head', 'hood', B(0.74, 0.14, 0.7, [0, 1.81, -0.03], [0, 0, 0], 0.06));
  add('head', 'hood', B(0.74, 0.7, 0.14, [0, 1.48, -0.33], [0, 0, 0], 0.06));
  for (const s of [1, -1]) add('head', 'hood', B(0.12, 0.66, 0.64, [0.365 * s, 1.48, -0.03], [0, 0, 0], 0.05));
  add('head', 'hood', B(0.5, 0.24, 0.2, [0, 1.42, -0.42], [0.25, 0, 0], 0.08));                      // hood drape at the back
  add('head', 'hoodDark', B(0.7, 0.06, 0.08, [0, 1.79, 0.31]));
  for (const s of [1, -1]) { add('head', 'hoodDark', B(0.06, 0.6, 0.08, [0.335 * s, 1.5, 0.31])); add('head', 'hood', B(0.12, 0.1, 0.12, [0.2 * s, 1.9, -0.08], [0, PI / 4, 0], 0.03)); }
  add('head', 'purple', B(0.16, 0.16, 0.05, [0.43, 1.6, -0.02], [0, PI / 2, PI / 4]));
  add('head', 'purpleDark', B(0.08, 0.08, 0.06, [0.44, 1.6, -0.02], [0, PI / 2, 0]), { outline: false });
  for (const [x, rz, h] of [[-0.18, 0.5, 0.22], [-0.04, 0.2, 0.26], [0.1, -0.2, 0.24], [0.22, -0.5, 0.2]]) add('head', 'hair', B(0.12, h, 0.08, [x, 1.66, FACE_Z + 0.02], [0.3, 0, rz]));   // white hair spikes
  add('head', 'mask', B(0.62, 0.2, 0.06, [0, 1.33, FACE_Z + 0.025]));                              // face mask
};
OUTFIT.vex = (add) => {
  add('chest', 'top', B(0.56, 0.33, 0.33, [0, 0.98, 0]));
  add('chest', 'purpleDark', B(0.58, 0.07, 0.35, [0, 0.98, 0], [0, 0, 0.55]));                      // cross strap
  add('chest', 'steel', B(0.08, 0.08, 0.04, [0.02, 1.0, 0.18], [0, 0, PI / 4]), { outline: false });
  add('chest', 'purpleDark', B(0.5, 0.8, 0.04, [0, 0.72, -0.2], [0.1, 0, 0]));                       // tattered cape
  for (let k = 0; k < 5; k++) add('chest', 'purple', B(0.08, 0.14 + (k % 2) * 0.08, 0.04, [-0.2 + k * 0.1, 0.3, -0.24], [0.1, 0, 0]));
  add('hips', 'belt', B(0.54, 0.08, 0.33, [0, 0.7, 0]));
  add('hips', 'steel', B(0.1, 0.08, 0.04, [0, 0.7, 0.17]), { outline: false });
  add('hips', 'purple', B(0.1, 0.12, 0.08, [-0.2, 0.62, 0.14]));
  for (const [L, s] of SIDES) {
    add(`upperArm${L}`, 'teal', B(0.19, 0.06, 0.2, [0.36 * s, 0.96, 0]));
    add(`foreArm${L}`, 'teal', B(0.18, 0.05, 0.19, [0.365 * s, 0.74, 0]));
    add(`foreArm${L}`, 'purple', B(0.18, 0.05, 0.19, [0.365 * s, 0.66, 0]));
    add(`shin${L}`, 'teal', B(0.21, 0.05, 0.23, [0.135 * s, 0.32, 0]));
    add(`thigh${L}`, 'purple', B(0.05, 0.2, 0.2, [(0.13 + 0.09) * s, 0.46, 0]), { outline: false });
    add(`foot${L}`, 'teal', B(0.22, 0.04, 0.3, [0.14 * s, 0.13, 0.035]), { outline: false });
  }
};
WEAPON.vex = (add) => {
  add('handR', 'steel', B(0.26, 0.03, 0.08, [-0.37, 0.42, 0.06], [0, 0, PI / 4]));
  add('handR', 'steel', B(0.26, 0.03, 0.08, [-0.37, 0.42, 0.06], [0, 0, -PI / 4]));
  add('handR', 'glowStar', B(0.08, 0.04, 0.09, [-0.37, 0.42, 0.06], [0, 0, PI / 4]), { outline: false });
  return ['handR', -0.37, 0.4, 0.08];
};

// ------------------------------------------------------------------ LUNA (moon sniper)
BLOCK_PALETTES.luna = { ...COMMON, skin: 0xf8d0b0, hair: 0xf5b52a, hairLight: 0xffd35a, bow: 0x6a2fb0, bowDark: 0x4a1f80, moon: 0xffc23a, top: 0x7a2fb8, top2: 0x262a6a, sleeve: 0x7a2fb8, coatDark: 0x4a1f80, white: 0xf6f2ff, bottom: 0x262a6a, boots: 0x5a2a9a, glove: 0xf8d0b0, rifle: 0x6a2fb0, rifleDark: 0x2a1f44, glowLens: 0x4fc8ff, belt: 0xffc23a, sole: 0x2a1a44, garter: 0x16141c };
HERO.luna = {
  eyes: 'big', mouth: 'smile', brow: 0.1, gloves: 0.95, decalFace: true, noHand: 'R', thighMat: 'skin', shinMat: 'boots',
  decals: ({ hide, costume }) => [
    !hide.face && { key: 'face', bone: 'head', w: FACE.w, h: FACE.h, pos: [0, 1.47, FACE_Z + 0.004], paint: paintLunaFace },
    !costume && { key: 'moonBack', bone: 'chest', w: 0.32, h: 0.32, pos: [0, 0.62, -0.25], rot: [0.12, PI, 0], paint: paintMoon, double: true },
  ],
};
function paintLunaFace(g, W, H) {
  const X = fx(W), Y = fy(H);
  for (const s of [1, -1]) {
    eye(g, X, Y, 0.135 * s, 1.48, { w: 0.13, h: 0.14, iris: '#d9339a', side: s, lashes: true });
    brow(g, X, Y, 0.135 * s, 1.61, { w: 0.13, h: 0.022, tilt: 0.012, side: s, color: '#b8781a' });
    g.fillStyle = 'rgba(255,120,150,0.45)'; rr(g, X(0.2 * s - 0.04), Y(1.4), X(0.08) - X(0), Y(1.38) - Y(1.4), 6);
  }
  g.strokeStyle = '#6e1d22'; g.lineWidth = 5; g.beginPath(); g.moveTo(X(-0.06), Y(1.335)); g.quadraticCurveTo(X(0), Y(1.3), X(0.06), Y(1.335)); g.stroke();
  g.fillStyle = '#4a2a1a'; g.beginPath(); g.arc(X(-0.2), Y(1.36), 4, 0, PI * 2); g.fill();        // beauty mark
}
function paintMoon(g, W, H) {
  g.fillStyle = '#ffc23a'; g.beginPath(); g.arc(W / 2, H / 2, W * 0.4, 0, PI * 2); g.fill();
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(W * 0.62, H * 0.42, W * 0.34, 0, PI * 2); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#ffd96a'; for (const [x, y, r] of [[0.78, 0.75, 0.05], [0.86, 0.22, 0.035]]) { g.beginPath(); g.arc(W * x, H * y, W * r, 0, PI * 2); g.fill(); }
}
HAIR.luna = (add) => {
  add('head', 'hair', B(0.7, 0.16, 0.68, [0, 1.8, -0.01]));
  add('head', 'hair', B(0.74, 0.7, 0.14, [0, 1.42, -0.32]));                                        // back volume
  for (const s of [1, -1]) { add('head', 'hair', B(0.14, 0.62, 0.5, [0.36 * s, 1.45, -0.05])); add('head', 'hairLight', B(0.14, 0.34, 0.18, [0.4 * s, 1.18, -0.05], [0, 0, 0.15 * s])); }
  add('head', 'hair', B(0.66, 0.6, 0.16, [0, 0.98, -0.36], [-0.12, 0, 0]));                         // long hair down the back
  add('head', 'hairLight', B(0.5, 0.26, 0.14, [0, 0.66, -0.4], [-0.15, 0, 0]));
  add('head', 'hair', B(0.38, 0.14, 0.1, [-0.12, 1.71, 0.3], [0.2, 0, 0.25]));                      // bangs
  add('head', 'hairLight', B(0.26, 0.12, 0.1, [0.16, 1.72, 0.3], [0.2, 0, -0.3]));
  // big purple bow at the back of the head and a gold crescent clip
  add('head', 'bow', B(0.3, 0.24, 0.12, [0.17, 1.72, -0.38], [0, 0, -0.35]));
  add('head', 'bow', B(0.3, 0.24, 0.12, [-0.17, 1.72, -0.38], [0, 0, 0.35]));
  add('head', 'bowDark', B(0.12, 0.12, 0.14, [0, 1.72, -0.39]));
  for (const [x, y, rz] of [[-0.25, 1.82, 0.6], [-0.3, 1.74, 0], [-0.25, 1.66, -0.6]]) add('head', 'moon', B(0.05, 0.09, 0.05, [x, y, 0.22], [0, 0, rz]));
};
OUTFIT.luna = (add) => {
  add('chest', 'top', B(0.56, 0.34, 0.33, [0, 0.98, 0]));
  add('chest', 'white', B(0.16, 0.3, 0.03, [0, 0.98, 0.165]), { outline: false });
  add('chest', 'bow', B(0.16, 0.08, 0.05, [0, 1.08, 0.18]));
  add('chest', 'moon', B(0.56, 0.04, 0.34, [0, 0.83, 0]), { outline: false });
  add('chest', 'top', B(0.6, 0.72, 0.05, [0, 0.58, -0.2], [0.12, 0, 0]));                           // long coat tail with the moon
  add('chest', 'moon', B(0.6, 0.04, 0.06, [0, 0.23, -0.245], [0.12, 0, 0]), { outline: false });
  add('hips', 'top2', B(0.54, 0.2, 0.36, [0, 0.55, 0]));                                            // skirt
  add('hips', 'white', B(0.56, 0.05, 0.38, [0, 0.46, 0]), { outline: false });
  add('hips', 'belt', B(0.54, 0.06, 0.34, [0, 0.69, 0]), { outline: false });
  for (const [L, s] of SIDES) {
    add(`upperArm${L}`, 'top', B(0.21, 0.12, 0.22, [0.36 * s, 1.02, 0]));
    add(`foreArm${L}`, 'white', B(0.2, 0.07, 0.21, [0.365 * s, 0.64, 0]));                           // ruffled cuffs
    add(`foreArm${L}`, 'coatDark', B(0.18, 0.05, 0.19, [0.365 * s, 0.7, 0]), { outline: false });
    add(`shin${L}`, 'moon', B(0.21, 0.04, 0.23, [0.135 * s, 0.33, 0]), { outline: false });
    add(`foot${L}`, 'moon', B(0.22, 0.04, 0.3, [0.14 * s, 0.13, 0.035]), { outline: false });
  }
  add('thighR', 'garter', B(0.21, 0.035, 0.23, [-0.13, 0.45, 0]), { outline: false });
};
WEAPON.luna = (add) => {
  const x = -0.37;
  add('foreArmR', 'rifle', B(0.13, 0.52, 0.15, [x, 0.6, 0.04]));
  add('foreArmR', 'rifleDark', B(0.11, 0.22, 0.13, [x, 0.88, 0.02]));                                // stock
  add('foreArmR', 'rifle', B(0.08, 0.6, 0.08, [x, 0.12, 0.06]));                                     // long barrel
  add('foreArmR', 'moon', B(0.1, 0.06, 0.1, [x, -0.16, 0.06]));
  add('foreArmR', 'rifleDark', B(0.09, 0.26, 0.09, [x, 0.6, 0.17]));                                 // scope
  add('foreArmR', 'glowLens', B(0.07, 0.03, 0.07, [x, 0.46, 0.17]), { outline: false });
  for (const [y, rz] of [[0.7, 0.6], [0.64, 0], [0.58, -0.6]]) add('foreArmR', 'moon', B(0.04, 0.07, 0.04, [x - 0.08, y, 0.04], [0, 0, rz]));
  return ['foreArmR', x, -0.2, 0.06];
};
