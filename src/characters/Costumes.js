// Characters/Costumes — original costumes that fit any hero (they use the shared BODY measurements).
// Each costume also names an effects theme (fxTheme) used for its shots, impacts, specials and knock-out.
// All designs are original: inspired by genres (dinosaur, robot, ninja…), never by existing characters.
import * as THREE from 'three';
import { cone, cylinder, place } from '../effects/ToonKit.js';

const PI = Math.PI;

export const COSTUMES = {
  aura: {
    name: 'Lutador de Aura', rarity: 'Épica', price: { gems: 150 }, fx: 0xffe14a, fxTheme: 'aura',
    palette: { top: 0xff8a1c, top2: 0x2457c8, sleeve: 0xff8a1c, bottom: 0xff8a1c, glove: 0x2457c8, boots: 0x2457c8, belt: 0x2457c8, hair: 0xffd83a, auraHair: 0xffd83a, glowAura: 0xfff27a },
    hides: { hair: true, outfit: true },
    surface: { auraHair: { p: 'gradient', s: 2.2, k: 0.7, c2: 0xfff6c0, gloss: 0.5 } },
    build(add, { B, SIDES }) {
      // tall spiky golden hair (block spikes fanning up and back)
      add('head', 'auraHair', B(0.68, 0.16, 0.66, [0, 1.8, -0.01]));
      add('head', 'auraHair', B(0.68, 0.36, 0.12, [0, 1.6, -0.31]));
      for (const [x, y, z, rx, rz, h] of [[0, 1.98, 0.05, 0.25, 0, 0.42], [-0.2, 1.95, 0.02, 0.2, 0.55, 0.38], [0.2, 1.95, 0.02, 0.2, -0.55, 0.38], [-0.12, 1.94, -0.2, -0.5, 0.3, 0.4], [0.12, 1.94, -0.2, -0.5, -0.3, 0.4], [0, 1.9, -0.34, -0.9, 0, 0.36], [-0.3, 1.82, -0.05, 0, 1.1, 0.3], [0.3, 1.82, -0.05, 0, -1.1, 0.3]]) add('head', 'auraHair', B(0.14, h, 0.14, [x, y, z], [rx, PI / 4, rz]));
      add('head', 'auraHair', B(0.12, 0.26, 0.1, [0.05, 1.68, 0.31], [0.3, 0, -0.35]));          // front bang
      // training gi: wrapped top, wristbands, sash
      add('chest', 'top', B(0.56, 0.32, 0.33, [0, 0.98, 0]));
      add('chest', 'top2', B(0.24, 0.32, 0.03, [0, 0.98, 0.165]), { outline: false });
      add('hips', 'belt', B(0.54, 0.08, 0.33, [0, 0.7, 0]));
      add('hips', 'belt', B(0.08, 0.22, 0.04, [0.14, 0.58, 0.17], [0, 0, 0.2]));
      for (const [L, s] of SIDES) add(`foreArm${L}`, 'glove', B(0.19, 0.08, 0.2, [0.365 * s, 0.64, 0]));
      // aura flames rising from the shoulders and back
      for (const [x, z, h] of [[0.32, -0.12, 0.3], [-0.32, -0.12, 0.3], [0, -0.22, 0.42], [0.16, -0.24, 0.34], [-0.16, -0.24, 0.34]]) add('chest', 'glowAura', B(0.1, h, 0.04, [x, 1.2 + h / 2, z], [0, PI / 4, 0]), { outline: false });
    },
  },
  dino: {
    name: 'Dinossauro', rarity: 'Épica', price: { gems: 150 }, fx: 0x8dff4a, fxTheme: 'dino',
    palette: { top: 0x4fae3f, top2: 0xf3e6a0, sleeve: 0x4fae3f, bottom: 0x4fae3f, boots: 0x3d8a30, belt: 0x3d8a30, dinoHood: 0x4fae3f, dinoBelly: 0xf3e6a0, dinoSpike: 0xffa23a, teeth: 0xffffff },
    hides: { hair: true, outfit: true },
    surface: { top: { p: 'scales', s: 11, k: 0.5, c2: 0x3a8a30 }, sleeve: { p: 'scales', s: 11, k: 0.5, c2: 0x3a8a30 }, bottom: { p: 'scales', s: 11, k: 0.5, c2: 0x3a8a30 }, dinoHood: { p: 'scales', s: 11, k: 0.5, c2: 0x3a8a30 } },
    build(add, { B, SIDES, FACE_Z }) {
      // dino hood: skull on top of the head, snout with teeth over the forehead, eyes on top
      add('head', 'dinoHood', B(0.72, 0.2, 0.7, [0, 1.84, -0.02]));
      add('head', 'dinoHood', B(0.72, 0.6, 0.1, [0, 1.5, -0.33]));
      for (const [, s] of SIDES) add('head', 'dinoHood', B(0.1, 0.4, 0.64, [0.36 * s, 1.62, -0.02]));
      add('head', 'dinoHood', B(0.56, 0.16, 0.3, [0, 1.8, 0.4]));                                 // snout
      add('head', 'dinoHood', B(0.5, 0.06, 0.26, [0, 1.71, 0.4]));
      for (let k = 0; k < 6; k++) add('head', 'teeth', cone(0.028, 0.08, [-0.2 + k * 0.08, 1.66, FACE_Z + 0.19], [PI, 0, 0]));
      for (const [, s] of SIDES) { add('head', 'eyeWhite', B(0.12, 0.1, 0.1, [0.2 * s, 1.95, 0.12])); add('head', 'pupil', B(0.06, 0.07, 0.04, [0.2 * s, 1.95, 0.175]), { outline: false }); add('head', 'pupil', B(0.04, 0.03, 0.02, [0.12 * s, 1.84, 0.555]), { outline: false }); }
      // belly, back spikes and a tail
      add('chest', 'dinoBelly', B(0.3, 0.34, 0.03, [0, 0.94, 0.16]), { outline: false });
      for (let k = 0; k < 5; k++) add(k < 2 ? 'chest' : 'spine', 'dinoSpike', B(0.1, 0.14, 0.1, [0, 1.1 - k * 0.12, -0.2 - (k > 2 ? 0.02 : 0)], [PI / 4, 0, 0]));
      for (let k = 0; k < 5; k++) add('hips', k === 4 ? 'dinoSpike' : 'dinoHood', B(0.24 - k * 0.04, 0.22 - k * 0.035, 0.22, [0, 0.62 - k * 0.07, -0.24 - k * 0.17], [0.35, 0, 0]));
      for (const [L, s] of SIDES) for (let k = 0; k < 3; k++) add(`foot${L}`, 'teeth', B(0.04, 0.04, 0.06, [0.14 * s + (k - 1) * 0.06, 0.06, 0.2]), { outline: false });   // claws
    },
  },
  robot: {
    name: 'Robô', rarity: 'Épica', price: { gems: 150 }, fx: 0x52f3ff, fxTheme: 'robot',
    palette: { skin: 0xb8c4d6, top: 0x9aa8bf, top2: 0x5d6b82, sleeve: 0x9aa8bf, bottom: 0x5d6b82, glove: 0x5d6b82, boots: 0x3a4152, belt: 0x3a4152, robo: 0xc9d4e6, roboDark: 0x3a4152, glowVisor: 0x52f3ff, glowCore: 0x52f3ff },
    hides: { hair: true, face: true, outfit: true },
    foreMat: 'roboDark',
    surface: { robo: { p: 'panels', s: 5, k: 0.4, c2: 0x52f3ff, gloss: 0.9 }, top: { p: 'panels', s: 6, k: 0.5, c2: 0x7a8aa6, gloss: 0.8 }, sleeve: { gloss: 0.8 }, skin: { gloss: 0.9 } },
    build(add, { B, SIDES, FACE_Z }) {
      add('head', 'robo', B(0.68, 0.64, 0.64, [0, 1.48, 0], [0, 0, 0], 0.08));
      add('head', 'roboDark', B(0.56, 0.22, 0.04, [0, 1.5, FACE_Z + 0.04]));
      add('head', 'glowVisor', B(0.5, 0.08, 0.03, [0, 1.51, FACE_Z + 0.06]), { outline: false });
      for (let k = 0; k < 4; k++) add('head', 'roboDark', B(0.04, 0.04, 0.03, [-0.09 + k * 0.06, 1.32, FACE_Z + 0.04]), { outline: false });   // speaker grille
      for (const [, s] of SIDES) add('head', 'roboDark', B(0.08, 0.2, 0.2, [0.36 * s, 1.48, 0]));
      add('head', 'roboDark', B(0.04, 0.22, 0.04, [0.18, 1.88, -0.05]));
      add('head', 'glowCore', B(0.08, 0.08, 0.08, [0.18, 2.01, -0.05], [PI / 4, PI / 4, 0]), { outline: false });
      add('chest', 'robo', B(0.58, 0.34, 0.34, [0, 0.98, 0]));
      add('chest', 'roboDark', B(0.2, 0.2, 0.03, [0, 0.99, 0.17]));
      add('chest', 'glowCore', B(0.12, 0.12, 0.03, [0, 0.99, 0.185]), { outline: false });
      for (const [L, s] of SIDES) { add(`upperArm${L}`, 'robo', B(0.24, 0.14, 0.24, [0.37 * s, 1.03, 0])); add(`thigh${L}`, 'roboDark', B(0.22, 0.05, 0.24, [0.13 * s, 0.4, 0])); }
      add('chest', 'roboDark', B(0.3, 0.3, 0.14, [0, 0.98, -0.22]));
      for (const s of [1, -1]) add('chest', 'glowCore', B(0.04, 0.2, 0.03, [0.08 * s, 0.98, -0.295]), { outline: false });
    },
  },
  ninja: {
    name: 'Ninja', rarity: 'Temática', price: { coins: 900 }, fx: 0xff3b5c, fxTheme: 'ninja',
    palette: { top: 0x1f2233, top2: 0x2b2f45, sleeve: 0x1f2233, bottom: 0x1f2233, glove: 0x14161f, boots: 0x14161f, belt: 0xd9334f, wrap: 0x1f2233, band: 0xd9334f, steel: 0xc9d0dc },
    hides: { hair: true, mouth: true, outfit: true },
    build(add, { B, SIDES, FACE_Z }) {
      add('head', 'wrap', B(0.68, 0.16, 0.66, [0, 1.79, -0.01]));
      add('head', 'wrap', B(0.68, 0.62, 0.1, [0, 1.48, -0.31]));
      for (const [, s] of SIDES) add('head', 'wrap', B(0.08, 0.62, 0.6, [0.33 * s, 1.48, 0]));
      add('head', 'wrap', B(0.64, 0.24, 0.06, [0, 1.33, FACE_Z + 0.02]));                         // mask
      add('head', 'band', B(0.7, 0.08, 0.68, [0, 1.63, 0]));
      add('head', 'steel', B(0.16, 0.07, 0.03, [0, 1.63, FACE_Z + 0.05]), { outline: false });
      add('head', 'band', B(0.08, 0.3, 0.04, [0.06, 1.5, -0.38], [0.5, 0, 0.3]));
      add('head', 'band', B(0.08, 0.26, 0.04, [-0.06, 1.52, -0.38], [0.5, 0, -0.2]));
      add('chest', 'top2', B(0.58, 0.08, 0.34, [0, 1.1, 0], [0, 0, 0.5]));                          // cross strap
      add('chest', 'steel', B(0.2, 0.03, 0.2, [0, 0.98, -0.18], [PI / 2, 0, PI / 4]));              // shuriken on the back
      add('chest', 'steel', B(0.2, 0.03, 0.2, [0, 0.98, -0.18], [PI / 2, 0, 0]));
      add('hips', 'belt', B(0.54, 0.09, 0.33, [0, 0.7, 0]));
      for (const [L, s] of SIDES) add(`shin${L}`, 'band', B(0.21, 0.05, 0.23, [0.135 * s, 0.3, 0]), { outline: false });
    },
  },
  astro: {
    name: 'Astronauta', rarity: 'Épica', price: { gems: 150 }, fx: 0x9ab8ff, fxTheme: 'astro',
    palette: { top: 0xf4f6fa, top2: 0xd8dee8, sleeve: 0xf4f6fa, bottom: 0xf4f6fa, glove: 0xff8a3d, boots: 0xd8dee8, belt: 0x8a94a6, helmet: 0xf4f6fa, visorRim: 0xff8a3d, glowStar: 0xbfe0ff, patch: 0x2f6fd1 },
    hides: { hair: true, outfit: true },
    surface: { helmet: { gloss: 1 }, top: { p: 'fabric', s: 26, k: 0.12 } },
    build(add, { B, SIDES, FACE_Z }) {
      // helmet frame around the face (open front so the face shows), antenna and backpack
      add('head', 'helmet', B(0.76, 0.12, 0.72, [0, 1.82, -0.01]));
      add('head', 'helmet', B(0.76, 0.7, 0.1, [0, 1.48, -0.34]));
      for (const [, s] of SIDES) add('head', 'helmet', B(0.1, 0.7, 0.7, [0.37 * s, 1.48, -0.01]));
      add('head', 'helmet', B(0.76, 0.1, 0.7, [0, 1.14, -0.01]));
      add('head', 'visorRim', B(0.6, 0.05, 0.05, [0, 1.77, FACE_Z + 0.06]), { outline: false });
      add('head', 'visorRim', B(0.6, 0.05, 0.05, [0, 1.2, FACE_Z + 0.06]), { outline: false });
      for (const [, s] of SIDES) add('head', 'visorRim', B(0.05, 0.6, 0.05, [0.31 * s, 1.48, FACE_Z + 0.06]), { outline: false });
      add('head', 'glowStar', B(0.07, 0.07, 0.07, [0.3, 1.98, -0.05], [PI / 4, PI / 4, 0]), { outline: false });
      add('head', 'belt', B(0.03, 0.16, 0.03, [0.3, 1.88, -0.05]));
      add('chest', 'top', B(0.58, 0.34, 0.34, [0, 0.98, 0]));
      add('chest', 'top2', B(0.4, 0.44, 0.2, [0, 0.98, -0.26]));
      for (const s of [1, -1]) add('chest', 'glowStar', B(0.05, 0.05, 0.03, [0.1 * s, 1.1, -0.37]), { outline: false });
      add('chest', 'patch', B(0.12, 0.12, 0.03, [-0.15, 1.03, 0.17]), { outline: false });
      add('chest', 'visorRim', B(0.06, 0.06, 0.03, [0.13, 0.95, 0.175]), { outline: false });
      for (const [L, s] of SIDES) { add(`upperArm${L}`, 'visorRim', B(0.19, 0.04, 0.2, [0.36 * s, 0.82, 0]), { outline: false }); add(`thigh${L}`, 'visorRim', B(0.22, 0.04, 0.24, [0.13 * s, 0.37, 0]), { outline: false }); }
    },
  },
  pirate: {
    name: 'Pirata', rarity: 'Temática', price: { coins: 900 }, fx: 0xffc93a, fxTheme: 'pirate',
    palette: { top: 0x8a1f2a, top2: 0xf3ead8, sleeve: 0x8a1f2a, bottom: 0x2b2f45, boots: 0x2a1a14, belt: 0x3a2618, hat: 0x1d1a22, hatTrim: 0xffc93a, bandana: 0xd9334f },
    hides: { hair: true, outfit: true },
    build(add, { B, SIDES, FACE_Z }) {
      add('head', 'bandana', B(0.68, 0.14, 0.66, [0, 1.77, 0]));
      add('head', 'hat', B(0.9, 0.06, 0.62, [0, 1.86, 0]));                                          // tricorn brim
      for (const [, s] of SIDES) add('head', 'hat', B(0.12, 0.2, 0.5, [0.42 * s, 1.93, 0], [0, 0, -0.4 * s]));
      add('head', 'hat', B(0.86, 0.2, 0.12, [0, 1.93, -0.27], [0.4, 0, 0]));
      add('head', 'hat', B(0.5, 0.22, 0.44, [0, 1.98, 0]));
      add('head', 'hatTrim', B(0.52, 0.05, 0.46, [0, 1.9, 0]), { outline: false });
      add('head', 'top2', B(0.1, 0.1, 0.03, [0, 2.0, 0.23]), { outline: false });                     // skull badge
      add('head', 'hat', B(0.15, 0.12, 0.03, [0.135, 1.49, FACE_Z + 0.03]), { outline: false });       // eye patch
      add('head', 'hat', B(0.62, 0.025, 0.02, [0, 1.55, FACE_Z + 0.025], [0, 0, -0.35]), { outline: false });
      add('chest', 'top', B(0.58, 0.34, 0.34, [0, 0.98, 0]));
      add('chest', 'top2', B(0.18, 0.3, 0.03, [0, 0.99, 0.17]), { outline: false });
      for (const [, s] of SIDES) add('chest', 'hatTrim', B(0.04, 0.04, 0.03, [0.13 * s, 1.0, 0.175]), { outline: false });
      add('hips', 'belt', B(0.56, 0.1, 0.34, [0, 0.7, 0]));
      add('hips', 'hatTrim', B(0.12, 0.1, 0.03, [0, 0.7, 0.18]), { outline: false });
      add('hips', 'top', B(0.52, 0.26, 0.31, [0, 0.52, -0.02]));                                     // coat tails
    },
  },
  knight: {
    name: 'Cavaleiro', rarity: 'Temática', price: { coins: 900 }, fx: 0xe8eef8, fxTheme: 'knight',
    palette: { top: 0xb8c2d2, top2: 0x2f5fc8, sleeve: 0xb8c2d2, bottom: 0x8a94a6, glove: 0x8a94a6, boots: 0x8a94a6, belt: 0x5a3a26, steel: 0xc9d2e0, plume: 0xd9334f, tabard: 0x2f5fc8, emblem: 0xffc93a },
    hides: { hair: true, face: true, outfit: true },
    surface: { steel: { gloss: 1 }, top: { gloss: 0.9 }, sleeve: { gloss: 0.8 }, glove: { gloss: 0.8 } },
    build(add, { B, SIDES, FACE_Z }) {
      add('head', 'steel', B(0.68, 0.64, 0.64, [0, 1.48, 0], [0, 0, 0], 0.08));
      add('head', 'pupil', B(0.48, 0.05, 0.03, [0, 1.5, FACE_Z + 0.035]), { outline: false });       // visor slit
      for (let k = 0; k < 4; k++) add('head', 'pupil', B(0.03, 0.1, 0.03, [-0.09 + k * 0.06, 1.33, FACE_Z + 0.035]), { outline: false });
      add('head', 'steel', B(0.08, 0.5, 0.06, [0, 1.48, FACE_Z + 0.04]));
      add('head', 'plume', B(0.12, 0.3, 0.4, [0, 1.92, -0.1], [-0.3, 0, 0]));
      add('head', 'plume', B(0.1, 0.24, 0.3, [0, 1.84, -0.36], [-0.9, 0, 0]));
      add('chest', 'top', B(0.6, 0.36, 0.36, [0, 0.98, 0]));
      add('chest', 'tabard', B(0.36, 0.4, 0.03, [0, 0.9, 0.18]), { outline: false });
      add('chest', 'emblem', B(0.1, 0.14, 0.03, [0, 0.98, 0.19]), { outline: false });
      add('hips', 'tabard', B(0.36, 0.22, 0.03, [0, 0.58, 0.16]), { outline: false });
      for (const [L, s] of SIDES) { add(`upperArm${L}`, 'steel', B(0.28, 0.16, 0.28, [0.38 * s, 1.04, 0])); add(`shin${L}`, 'steel', B(0.22, 0.12, 0.24, [0.135 * s, 0.3, 0.01])); }
    },
  },
  zombie: {
    name: 'Zumbi', rarity: 'Temática', price: { coins: 900 }, fx: 0x9bff4a, fxTheme: 'zombie',
    palette: { skin: 0x8fbf6a, top: 0x5a7a8f, top2: 0x3f5a6a, sleeve: 0x5a7a8f, bottom: 0x4a3a6a, boots: 0x3a2e26, belt: 0x3a2e26, stitch: 0x2a2028, hair: 0x2f3a26, goo: 0x9bff4a },
    hides: { outfit: true },
    surface: { skin: { p: 'blotch', s: 5, k: 0.5, c2: 0x6f9a4f }, top: { p: 'blotch', s: 6, k: 0.6, c2: 0x3f5a6a } },
    build(add, { B, SIDES, FACE_Z }) {
      for (let k = 0; k < 4; k++) add('head', 'stitch', B(0.02, 0.07, 0.02, [-0.24 + k * 0.035, 1.66, FACE_Z + 0.015], [0, 0, 0.5]), { outline: false });
      add('head', 'stitch', B(0.14, 0.02, 0.02, [-0.2, 1.66, FACE_Z + 0.012]), { outline: false });
      add('head', 'goo', B(0.08, 0.1, 0.02, [0.2, 1.29, FACE_Z + 0.012]), { outline: false });
      add('chest', 'top', B(0.56, 0.32, 0.33, [0, 0.98, 0]));
      add('chest', 'top2', B(0.14, 0.12, 0.03, [0.15, 0.9, 0.17], [0, 0, 0.3]), { outline: false });   // torn patch
      add('chest', 'skin', B(0.12, 0.1, 0.03, [-0.14, 0.88, 0.17], [0, 0, -0.2]), { outline: false });
      for (const [L, s] of SIDES) add(`upperArm${L}`, 'top2', B(0.19, 0.06, 0.2, [0.36 * s, 0.8, 0], [0, 0, 0.25 * s]));
    },
  },
  hero: {
    name: 'Super-herói', rarity: 'Épica', price: { gems: 150 }, fx: 0xffd23f, fxTheme: 'hero',
    palette: { top: 0x2f5fd8, top2: 0xd9334f, sleeve: 0x2f5fd8, bottom: 0xd9334f, glove: 0xd9334f, boots: 0xd9334f, belt: 0xffd23f, heroMask: 0x14161f, cape: 0xd9334f, emblem: 0xffd23f },
    hides: { outfit: true },
    surface: { top: { gloss: 0.5 }, cape: { p: 'gradient', s: 1, k: 0.4, c2: 'darker' } },
    build(add, { B, SIDES, FACE_Z }) {
      add('head', 'heroMask', B(0.66, 0.12, 0.04, [0, 1.5, FACE_Z + 0.015]), { outline: false });
      for (const [, s] of SIDES) { add('head', 'eyeWhite', B(0.12, 0.07, 0.03, [0.14 * s, 1.5, FACE_Z + 0.03]), { outline: false }); }
      add('chest', 'top', B(0.56, 0.32, 0.33, [0, 0.98, 0]));
      add('chest', 'emblem', B(0.18, 0.18, 0.03, [0, 1.0, 0.17], [0, 0, PI / 4]), { outline: false });
      add('chest', 'top2', B(0.1, 0.1, 0.03, [0, 1.0, 0.18], [0, 0, PI / 4]), { outline: false });
      add('chest', 'cape', B(0.6, 0.06, 0.12, [0, 1.13, -0.13]));
      add('chest', 'cape', B(0.6, 0.9, 0.05, [0, 0.68, -0.22], [0.15, 0, 0]));
      add('hips', 'belt', B(0.54, 0.08, 0.33, [0, 0.7, 0]));
    },
  },
  mage: {
    name: 'Mago', rarity: 'Temática', price: { coins: 900 }, fx: 0xc77dff, fxTheme: 'mage',
    palette: { top: 0x5a2fb0, top2: 0x3d1f80, sleeve: 0x5a2fb0, bottom: 0x3d1f80, boots: 0x2a1a44, belt: 0xffc93a, wizHat: 0x5a2fb0, starGold: 0xffd23f, glowMagic: 0xe0a8ff },
    hides: { hair: false, outfit: true },
    surface: { top: { p: 'stars', s: 10, k: 0.6, c2: 0xffd23f, glow: true }, wizHat: { p: 'stars', s: 10, k: 0.6, c2: 0xffd23f, glow: true } },
    build(add, { B, SIDES }) {
      add('head', 'wizHat', B(0.92, 0.05, 0.92, [0, 1.84, 0]));
      for (let k = 0; k < 5; k++) add('head', 'wizHat', B(0.5 - k * 0.09, 0.14, 0.5 - k * 0.09, [-k * 0.03, 1.93 + k * 0.12, -k * 0.035], [-0.12 * k, 0, 0.06 * k]));
      add('head', 'starGold', B(0.1, 0.1, 0.03, [0.1, 1.98, 0.26], [0, 0, PI / 4]), { outline: false });
      add('head', 'belt', B(0.52, 0.05, 0.52, [0, 1.88, 0]), { outline: false });
      add('chest', 'top', B(0.58, 0.34, 0.34, [0, 0.98, 0]));
      add('hips', 'top', B(0.56, 0.3, 0.36, [0, 0.52, 0]));                                          // robe skirt
      add('hips', 'belt', B(0.58, 0.07, 0.37, [0, 0.69, 0]));
      for (const [L, s] of SIDES) add(`foreArm${L}`, 'top', B(0.22, 0.14, 0.22, [0.365 * s, 0.66, 0]));   // wide sleeves
      add('chest', 'glowMagic', B(0.08, 0.08, 0.08, [0, 1.0, 0.18], [PI / 4, PI / 4, 0]), { outline: false });
    },
  },
};

export const COSTUME_ORDER = ['aura', 'dino', 'robot', 'ninja', 'astro', 'pirate', 'knight', 'zombie', 'hero', 'mage'];
