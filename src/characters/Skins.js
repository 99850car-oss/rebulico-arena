import { COSTUMES, COSTUME_ORDER } from './Costumes.js';
// Characters/Skins — three skins per character: default, themed (new colours + an accessory) and
// legendary (new model parts, weapon variant, effect colours, and its own victory/showcase animation).

const T = 'Temática', L = 'Lendária', D = 'Padrão';

export const SKINS = {
  blaze: [{ id: 'default', name: 'BLAZE', rarity: D }],
  vex: [{ id: 'default', name: 'VEX', rarity: D }],
  luna: [{ id: 'default', name: 'LUNA', rarity: D }],
  boomix: [{ id: 'default', name: 'BOOMIX', rarity: D }],
  rex: [
    { id: 'default', name: 'REX', rarity: D },
    { id: 'themed', name: 'REX Surfista', rarity: T, price: { coins: 600 }, accessory: 'sunglasses', palette: { armor: 0x1fb5a8, armorDark: 0x138a80, suit: 0xffe08a, hair: 0xffd23f, glow: 0xff6b9a }, extraMats: { shades: 0x1d1424 }, surface: { suit: { p: 'dots', s: 9, k: 1, c2: 0xff6b9a }, armor: { gloss: 1 }, hair: { p: 'gradient', s: 2.5, k: 0.8, c2: 0xfff6c8 } } },
    { id: 'legendary', name: 'REX Dragão Ancestral', rarity: L, price: { gems: 180 }, legendary: true, fx: 0x7dff4a, palette: { armor: 0xc8202c, armorDark: 0x7a1020, suit: 0x2a1d24, hair: 0x1d1416, metal: 0x3c3240, gold: 0xffd23f, glow: 0x7dff4a }, extraMats: { horn: 0xf3e6c8, tailMat: 0xc8202c, wing: 0x7a1020 }, surface: { armor: { p: 'scales', s: 11, k: 0.9, c2: 0x5a0a14, gloss: 0.9 }, armorDark: { p: 'scales', s: 11, k: 0.8, c2: 0x2a0408 }, wing: { p: 'gradient', s: 1.2, k: 0.8, c2: 0xff4a3a }, suit: { p: 'lava', s: 5, k: 0.55, c2: 0x3fbf2a, glow: true } } },
  ],
  nyx: [
    { id: 'default', name: 'NYX', rarity: D },
    { id: 'themed', name: 'NYX Cerejeira', rarity: T, price: { coins: 600 }, palette: { top: 0xffa3c7, sleeve: 0xffa3c7, hood: 0xff7fb0, mask: 0xffffff, accent: 0xd9433b, glowBlade: 0xff9fd0 }, surface: { top: { p: 'dots', s: 10, k: 1, c2: 0xffffff }, hood: { p: 'dots', s: 10, k: 1, c2: 0xffe3ef }, sleeve: { p: 'stripes', s: 14, k: 0.5, c2: 0xff7fb0 } } },
    { id: 'legendary', name: 'NYX Eclipse', rarity: L, price: { gems: 180 }, legendary: true, fx: 0xffd23f, palette: { top: 0x15121c, top2: 0x0b0a10, sleeve: 0x15121c, hood: 0x1e1a28, mask: 0x2a2436, accent: 0xffc93a, glowEye: 0xffe66b, glowBlade: 0xffe66b }, surface: { top: { p: 'stars', s: 10, k: 0.6, c2: 0xffd23f, glow: true }, hood: { p: 'stars', s: 10, k: 0.6, c2: 0xffd23f, glow: true }, sleeve: { p: 'stars', s: 10, k: 0.6, c2: 0xffd23f, glow: true }, mask: { gloss: 1 } } },
  ],
  volt: [
    { id: 'default', name: 'VOLT', rarity: D },
    { id: 'themed', name: 'VOLT Retrô', rarity: T, price: { coins: 600 }, accessory: 'headphones', palette: { top: 0xffe9c2, top2: 0xff8a3d, sleeve: 0xff8a3d, glove: 0x8a5a32, hair: 0x5b3a1e }, surface: { top: { p: 'stripes', s: 9, k: 1, c2: 0xff8a3d }, bottom: { p: 'checker', s: 7, k: 0.35, c2: 0x2a3a50 } } },
    { id: 'legendary', name: 'VOLT Mecha-Gênio', rarity: L, price: { gems: 180 }, legendary: true, fx: 0xb36bff, palette: { top: 0x3a3f4d, top2: 0x7a4fff, sleeve: 0x7a4fff, glove: 0x2a2f3a, metal: 0x9aa6b8, glowCore: 0xc89bff, glowLens: 0xe0c8ff }, surface: { top: { p: 'panels', s: 7, k: 1, c2: 0xc89bff, glow: true, gloss: 0.9 }, sleeve: { p: 'panels', s: 7, k: 1, c2: 0xc89bff, glow: true, gloss: 0.9 }, bottom: { p: 'panels', s: 7, k: 0.8, c2: 0x7a4fff, glow: true } } },
  ],
  brutus: [
    { id: 'default', name: 'BRUTUS', rarity: D },
  ],
  pix: [
    { id: 'default', name: 'PIX', rarity: D },
    { id: 'themed', name: 'PIX Arcade', rarity: T, price: { coins: 600 }, accessory: 'headphones', palette: { top: 0x2b2d42, sleeve: 0x2b2d42, top2: 0x9bff6b, hair: 0x9bff6b, glove: 0x9bff6b, glowGun: 0x9bff6b }, surface: { top: { p: 'checker', s: 9, k: 1, c2: 0x9bff6b }, sleeve: { p: 'checker', s: 9, k: 0.6, c2: 0x9bff6b }, glove: { gloss: 0.9 } } },
    { id: 'legendary', name: 'PIX Galáxia', rarity: L, price: { gems: 180 }, legendary: true, fx: 0xb36bff, palette: { top: 0x3b2a7a, sleeve: 0x3b2a7a, top2: 0x1a1440, hair: 0x7f6bff, glove: 0x52f3ff, accent: 0xffe66b, glowGun: 0xc89bff }, surface: { top: { p: 'stars', s: 9, k: 0.7, c2: 0xffffff, glow: true }, sleeve: { p: 'stars', s: 9, k: 0.7, c2: 0xffffff, glow: true }, top2: { p: 'stars', s: 9, k: 0.7, c2: 0x52f3ff, glow: true }, hair: { p: 'gradient', s: 3, k: 0.9, c2: 0x52f3ff } } },
  ],
  ember: [
    { id: 'default', name: 'EMBER', rarity: D },
    { id: 'themed', name: 'EMBER Junino', rarity: T, price: { coins: 600 }, accessory: 'strawHat', palette: { top: 0x3a7bd5, sleeve: 0x3a7bd5, top2: 0xd9433b, bottom: 0xd9433b, accent: 0xffffff }, surface: { top: { p: 'checker', s: 10, k: 1, c2: 0xffffff }, sleeve: { p: 'checker', s: 10, k: 1, c2: 0xffffff }, bottom: { p: 'dots', s: 9, k: 1, c2: 0xffffff } } },
    { id: 'legendary', name: 'EMBER Fênix Azul', rarity: L, price: { gems: 180 }, legendary: true, fx: 0x52c8ff, palette: { top: 0x1f3a8a, sleeve: 0x1f3a8a, top2: 0x142660, hair: 0x2f9bff, hair2: 0x9ff8ff, glove: 0x52c8ff, glowFlame: 0xbff6ff, accent: 0xe0f4ff, wing: 0x2f9bff }, surface: { top: { p: 'scales', s: 12, k: 0.8, c2: 0x52c8ff }, sleeve: { p: 'scales', s: 12, k: 0.8, c2: 0x52c8ff }, hair: { p: 'gradient', s: 3, k: 1, c2: 0xbff6ff }, wing: { p: 'gradient', s: 1.4, k: 1, c2: 0xe0fbff } } },
  ],
  bloom: [
    { id: 'default', name: 'BLOOM', rarity: D },
    { id: 'themed', name: 'BLOOM Outono', rarity: T, price: { coins: 600 }, palette: { skin: 0xd98a3a, top: 0xc46a2a, top2: 0xe39a4a, leaf: 0xb5452a, petal: 0xffd23f, petal2: 0x8a3a1a }, surface: { top: { p: 'blotch', s: 6, k: 0.9, c2: 0x8a3a1a }, top2: { p: 'blotch', s: 6, k: 0.7, c2: 0xb5452a }, leaf: { p: 'gradient', s: 2, k: 1, c2: 0xffd23f } } },
    { id: 'legendary', name: 'BLOOM Primavera Eterna', rarity: L, price: { gems: 180 }, legendary: true, fx: 0xff7fd0, palette: { skin: 0x9be6c8, top: 0x7fd8b0, top2: 0xb8f0d8, petal: 0xffffff, petal2: 0xff7fd0, leaf: 0x4fbf8a }, surface: { top: { p: 'dots', s: 9, k: 1, c2: 0xff7fd0 }, top2: { p: 'dots', s: 9, k: 1, c2: 0xffffff }, skin: { p: 'gradient', s: 1.2, k: 0.5, c2: 0xd8fff0 }, petal: { p: 'gradient', s: 3, k: 0.8, c2: 0xff7fd0 } } },
  ],
  frost: [
    { id: 'default', name: 'FROST', rarity: D },
    { id: 'themed', name: 'FROST Aurora', rarity: T, price: { coins: 600 }, palette: { top: 0x1fb58a, sleeve: 0x1fb58a, accent: 0xb36bff, hair: 0xd8fff0, bow: 0x9bffcf }, surface: { top: { p: 'gradient', s: 2.2, k: 1, c2: 0xb36bff }, sleeve: { p: 'gradient', s: 2.2, k: 1, c2: 0xb36bff }, hair: { p: 'gradient', s: 3, k: 0.8, c2: 0x9bffcf } } },
    { id: 'legendary', name: 'FROST Rei do Inverno', rarity: L, price: { gems: 180 }, legendary: true, fx: 0xd0b8ff, palette: { top: 0xeef2ff, sleeve: 0xeef2ff, top2: 0x9ab0ff, bottom: 0x3a3f7a, accent: 0xb8a8ff, bow: 0xd0c8ff, glowIce: 0xe0d0ff }, surface: { top: { p: 'frost', s: 6, k: 0.8, c2: 0x9ab0ff, glow: true, gloss: 0.8 }, sleeve: { p: 'frost', s: 6, k: 0.8, c2: 0x9ab0ff, glow: true }, bottom: { p: 'frost', s: 6, k: 0.6, c2: 0xb8a8ff, glow: true }, hair: { p: 'gradient', s: 3, k: 0.7, c2: 0xd0c8ff } } },
  ],
};

// Costumes: every hero can wear every costume (built on the same body, so it always fits).
for (const [charId, list] of Object.entries(SKINS)) {
  const hero = list[0].name;
  for (const key of COSTUME_ORDER) {
    const c = COSTUMES[key];
    list.push({ id: `c_${key}`, name: `${hero} ${c.name}`, rarity: c.rarity, price: c.price, costume: key, fx: c.fx, fxTheme: c.fxTheme });
  }
}

export function getSkin(charId, skinId = 'default') {
  const list = SKINS[charId];
  if (!list) return { id: 'default', name: charId.toUpperCase(), rarity: D };
  return list.find((s) => s.id === skinId) ?? list[0];
}

/** Effect colour for a fighter's projectiles/explosions (legendary skins recolour them). */
export function skinFx(charId, skinId) { return getSkin(charId, skinId).fx ?? null; }

/** Effects theme of a skin (costumes and legendaries have their own shots, impacts and knock-outs). */
export function skinFxTheme(charId, skinId) {
  const s = getSkin(charId, skinId);
  return s.fxTheme ?? (s.legendary ? 'legend' : null);
}
