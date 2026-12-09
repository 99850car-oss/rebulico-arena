// Characters/CharacterDefs — gameplay data only (no visuals). Values are initial and meant for balancing.
// Units: meters, seconds, m/s. Every playable character has: attack (left click), special (Space, charged
// by damage), secondary (E, cooldown) and ultimate (Q, unlocked at character level ULT_UNLOCK_LEVEL).

export const ULT_UNLOCK_LEVEL = 7;
export const MAX_LEVEL = 11;

const base = {
  radius: 0.48, accel: 34, decel: 46, turnRate: 16,
  regen: { delay: 3.0, perSecond: 0.13 },
  respawn: { delay: 3.0, immunity: 2.0 },
  superCharge: { damageToFill: 3000 },
};

export const CHARACTER_DEFS = {
  rex: {
    ...base, id: 'rex', name: 'REX', title: 'Destruidor', role: 'Tanque ofensivo', rarity: 'Comum', style: 'cannon',
    maxHp: 6800, speed: 4.1, preferredRange: 6, unlock: { coins: 0 },
    blurb: 'Guerreiro robusto de armadura laranja com um canhão pesado no braço.',
    ammo: { max: 3, reloadTime: 1.4 },
    attack: {
      kind: 'projectile', name: 'Rajada Explosiva', projectiles: 3, spread: 0.075, damage: 460,
      splashRadius: 1.05, splashFactor: 0.45, speed: 15, range: 8.4, radius: 0.18,
      windup: 0.09, burstInterval: 0.075, recovery: 0.2, style: 'shell',
    },
    special: {
      kind: 'projectile', name: 'Míssil Gigante', windup: 0.38, recovery: 0.45, moveFactor: 0.45,
      count: 1, speed: 10.5, range: 10.5, radius: 0.42, damage: 1500, splashRadius: 2.2, splashFactor: 0.7,
      knockback: 7.5, destroyRadius: 1.9, style: 'missile', aimRange: 10.5, shake: 0.6,
    },
    secondary: { kind: 'shield', name: 'Escudo', duration: 3.0, absorb: 1800, cooldown: 9.0 },
    ultimate: {
      kind: 'projectile', name: 'Barragem de Mísseis', cooldown: 24, windup: 0.5, recovery: 0.5, moveFactor: 0.4,
      count: 3, spread: 0.32, interval: 0.12, speed: 11, range: 10.5, radius: 0.42, damage: 1200, splashRadius: 2.0,
      splashFactor: 0.7, knockback: 6, destroyRadius: 1.7, style: 'missile', aimRange: 10.5, shake: 0.7,
    },
  },

  nyx: {
    ...base, id: 'nyx', name: 'NYX', title: 'Assassina', role: 'Assassina', rarity: 'Épica', style: 'dual',
    maxHp: 3600, speed: 4.6, radius: 0.44, preferredRange: 1.4, unlock: { coins: 1800 },
    blurb: 'Ninja futurista com máscara roxa e duas adagas de energia.',
    ammo: { max: 3, reloadTime: 1.0 },
    attack: {
      kind: 'melee', name: 'Cortes Gêmeos', slashes: 2, damage: 760, range: 1.95, arc: 2.0,
      windup: 0.06, burstInterval: 0.13, recovery: 0.16, lunge: 1.2,
    },
    special: { kind: 'dashChain', name: 'Dança das Sombras', windup: 0.12, recovery: 0.25, moveFactor: 0, targets: 3, searchRange: 5.5, damage: 1150, dashTime: 0.13, aimRange: 5.5 },
    secondary: { kind: 'invisibility', name: 'Véu Invisível', duration: 3.0, cooldown: 10 },
    ultimate: { kind: 'dashChain', name: 'Tempestade de Lâminas', cooldown: 22, windup: 0.15, recovery: 0.3, moveFactor: 0, targets: 6, searchRange: 7, damage: 1250, dashTime: 0.11, aimRange: 7 },
  },

  volt: {
    ...base, id: 'volt', name: 'VOLT', title: 'Inventor', role: 'Controle', rarity: 'Rara', style: 'caster',
    maxHp: 4200, speed: 4.2, preferredRange: 5.5, unlock: { coins: 900 },
    blurb: 'Jovem inventor com óculos tecnológicos, mochila elétrica e luvas energizadas.',
    ammo: { max: 3, reloadTime: 1.35 },
    attack: {
      kind: 'projectile', name: 'Descarga Encadeada', projectiles: 1, damage: 720, speed: 14, range: 7.6, radius: 0.22,
      windup: 0.08, burstInterval: 0.1, recovery: 0.28, chain: { count: 2, range: 3.2, factor: 0.6 }, style: 'bolt',
    },
    special: { kind: 'zone', name: 'Tempestade Elétrica', windup: 0.3, recovery: 0.3, moveFactor: 0.5, aimRange: 7.5, zone: { type: 'storm', radius: 2.6, duration: 3.5, tick: 0.5, damage: 270, slow: 0.25 } },
    secondary: { kind: 'turret', name: 'Torre Tesla', duration: 7, hp: 1600, cooldown: 12, range: 6.5, damage: 300, rate: 0.75 },
    ultimate: { kind: 'zone', name: 'Supercélula', cooldown: 24, windup: 0.4, recovery: 0.3, moveFactor: 0.4, aimRange: 8, zone: { type: 'storm', radius: 4.0, duration: 5, tick: 0.5, damage: 330, slow: 0.35 } },
  },

  brutus: {
    ...base, id: 'brutus', name: 'BRUTUS', title: 'Lutador Mascarado', role: 'Tanque', rarity: 'Comum', style: 'brawler',
    maxHp: 9200, speed: 3.75, radius: 0.62, preferredRange: 2.2, unlock: { coins: 0 },
    blurb: 'Lutador de luta livre com máscara azul, capa vermelha e punhos enormes.',
    ammo: { max: 3, reloadTime: 1.5 },
    attack: {
      kind: 'projectile', name: 'Soco Potente', projectiles: 1, damage: 1150, speed: 10, range: 3.5, radius: 0.75,
      windup: 0.14, burstInterval: 0.1, recovery: 0.3, pierce: true, style: 'wave',
    },
    special: { kind: 'leap', name: 'Salto Sísmico', windup: 0.2, recovery: 0.35, moveFactor: 0, aimRange: 6.5, airTime: 0.6, radius: 2.6, damage: 1400, stun: 1.0, knockback: 6, destroyRadius: 1.6 },
    secondary: { kind: 'harden', name: 'Pele de Aço', duration: 3.0, reduction: 0.6, cooldown: 11 },
    ultimate: { kind: 'leap', name: 'Pegada', cooldown: 24, windup: 0.25, recovery: 0.4, moveFactor: 0, aimRange: 7.5, airTime: 0.75, radius: 3.6, damage: 2100, stun: 1.6, knockback: 8, destroyRadius: 2.4 },
  },

  pix: {
    ...base, id: 'pix', name: 'PIX', title: 'Atiradora', role: 'Atiradora', rarity: 'Rara', style: 'rifle',
    maxHp: 3500, speed: 4.2, radius: 0.44, preferredRange: 8.5, unlock: { coins: 900 },
    blurb: 'Garota rebelde de cabelo rosa, jaqueta colorida e rifle futurista.',
    ammo: { max: 3, reloadTime: 1.6 },
    attack: {
      kind: 'projectile', name: 'Tiro de Precisão', projectiles: 1, damage: 1300, speed: 24, range: 11, radius: 0.15,
      windup: 0.12, burstInterval: 0.1, recovery: 0.35, style: 'laser',
    },
    special: { kind: 'projectile', name: 'Rajada Perfurante', windup: 0.15, recovery: 0.3, moveFactor: 0.6, count: 4, interval: 0.08, spread: 0, speed: 26, range: 12, radius: 0.2, damage: 900, pierce: true, style: 'laserBig', aimRange: 12 },
    secondary: { kind: 'dash', name: 'Salto para Trás', direction: 'back', distance: 4.2, time: 0.28, cooldown: 7 },
    ultimate: { kind: 'projectile', name: 'Leque Neon', cooldown: 20, windup: 0.2, recovery: 0.3, moveFactor: 0.5, count: 8, interval: 0.04, spread: 0.12, speed: 26, range: 12, radius: 0.2, damage: 850, pierce: true, style: 'laserBig', aimRange: 12 },
  },

  ember: {
    ...base, id: 'ember', name: 'EMBER', title: 'Piromante', role: 'Dano em área', rarity: 'Super Rara', style: 'caster',
    maxHp: 4600, speed: 4.1, radius: 0.44, preferredRange: 6, unlock: { coins: 1300 },
    blurb: 'Pequeno mago de cabelo flamejante e luvas de fogo.',
    ammo: { max: 3, reloadTime: 1.45 },
    attack: {
      kind: 'projectile', name: 'Bola de Fogo', projectiles: 1, damage: 760, speed: 12, range: 8, radius: 0.3,
      windup: 0.1, burstInterval: 0.1, recovery: 0.3, splashRadius: 0.9, splashFactor: 0.5, burn: { dps: 130, duration: 2.5 }, style: 'fireball',
    },
    special: { kind: 'meteor', name: 'Meteoro', windup: 0.3, recovery: 0.3, moveFactor: 0.6, aimRange: 8, count: 1, delay: 0.9, radius: 2.3, damage: 1600, burnZone: { type: 'fire', radius: 2.0, duration: 3, tick: 0.5, damage: 160 } },
    secondary: { kind: 'dash', name: 'Impulso de Fogo', direction: 'aim', distance: 4.5, time: 0.25, cooldown: 8, trail: { type: 'fire', radius: 0.8, duration: 2.5, tick: 0.5, damage: 110 } },
    ultimate: { kind: 'meteor', name: 'Chuva de Meteoros', cooldown: 24, windup: 0.4, recovery: 0.4, moveFactor: 0.5, aimRange: 8, count: 3, scatter: 2.2, delay: 0.9, radius: 2.1, damage: 1300, burnZone: { type: 'fire', radius: 1.8, duration: 3, tick: 0.5, damage: 150 } },
  },

  bloom: {
    ...base, id: 'bloom', name: 'BLOOM', title: 'Guardiã', role: 'Suporte', rarity: 'Rara', style: 'caster',
    maxHp: 5200, speed: 4.0, preferredRange: 5.5, unlock: { coins: 900 },
    blurb: 'Criatura vegetal amigável com flores na cabeça e braços de raízes.',
    ammo: { max: 3, reloadTime: 1.5 },
    attack: {
      kind: 'projectile', name: 'Sementes Explosivas', projectiles: 1, damage: 820, speed: 9, range: 7.5, radius: 0.25,
      windup: 0.12, burstInterval: 0.1, recovery: 0.3, splashRadius: 1.2, splashFactor: 1, lob: true, style: 'seed',
    },
    special: { kind: 'zone', name: 'Jardim Curativo', windup: 0.25, recovery: 0.3, moveFactor: 0.6, aimRange: 6, zone: { type: 'heal', radius: 2.8, duration: 4, tick: 0.5, heal: 320 } },
    secondary: { kind: 'projectile', name: 'Raízes', cooldown: 9, windup: 0.12, recovery: 0.2, speed: 13, range: 7, radius: 0.35, damage: 300, root: 1.6, style: 'root' },
    ultimate: { kind: 'zone', name: 'Floresta Viva', cooldown: 22, windup: 0.3, recovery: 0.3, moveFactor: 0.5, aimRange: 6, zone: { type: 'heal', radius: 4.2, duration: 5, tick: 0.5, heal: 420, cleanse: true } },
  },

  frost: {
    ...base, id: 'frost', name: 'FROST', title: 'Caçador Glacial', role: 'Controle', rarity: 'Épica', style: 'bow',
    maxHp: 4000, speed: 4.2, preferredRange: 7.5, unlock: { coins: 1800 },
    blurb: 'Caçador de casaco azul e cabelo branco com um arco de gelo.',
    ammo: { max: 3, reloadTime: 1.4 },
    attack: {
      kind: 'projectile', name: 'Flecha Congelante', projectiles: 1, damage: 720, speed: 18, range: 9.5, radius: 0.18,
      windup: 0.14, burstInterval: 0.1, recovery: 0.3, slow: { factor: 0.35, duration: 1.6 }, style: 'arrow',
    },
    special: { kind: 'zone', name: 'Nevasca', windup: 0.3, recovery: 0.3, moveFactor: 0.5, aimRange: 8, zone: { type: 'blizzard', radius: 3.2, duration: 4, tick: 0.5, damage: 150, slow: 0.5 } },
    secondary: { kind: 'iceWall', name: 'Muralha de Gelo', length: 3.4, distance: 2.3, duration: 5, cooldown: 10 },
    ultimate: { kind: 'zone', name: 'Era Glacial', cooldown: 24, windup: 0.4, recovery: 0.3, moveFactor: 0.4, aimRange: 8, zone: { type: 'blizzard', radius: 4.2, duration: 5, tick: 0.5, damage: 180, slow: 0.6, freezeOnCast: 1.2 } },
  },

  // ---------------- non-playable ----------------
  boomix: {
    ...base, id: 'boomix', name: 'BOOMIX', title: 'Inventor Explosivo', role: 'Dano em área', rarity: 'Rara', style: 'caster',
    maxHp: 4400, speed: 4.0, preferredRange: 6.5, unlock: { coins: 900 },
    blurb: 'Inventor de barba branca e óculos de solda que arremessa dinamite.',
    ammo: { max: 3, reloadTime: 1.6 },
    attack: {
      kind: 'projectile', name: 'Arremesso', projectiles: 2, spread: 0.12, damage: 560, speed: 9, range: 7.8, radius: 0.25,
      windup: 0.12, burstInterval: 0.08, recovery: 0.3, splashRadius: 1.3, splashFactor: 1, lob: true, destroyRadius: 0.8, style: 'dynamite',
    },
    special: {
      kind: 'projectile', name: 'Explosão em Área', windup: 0.3, recovery: 0.4, moveFactor: 0.5, count: 1, speed: 9, range: 8.5,
      radius: 0.4, damage: 1700, splashRadius: 2.6, splashFactor: 1, lob: true, knockback: 6, destroyRadius: 2.2, style: 'bomb', aimRange: 8.5, shake: 0.6,
    },
    secondary: { kind: 'dash', name: 'Impulso Explosivo', direction: 'aim', distance: 4.6, time: 0.3, cooldown: 9, trail: { type: 'fire', radius: 0.8, duration: 1.5, tick: 0.5, damage: 120 } },
    ultimate: { kind: 'meteor', name: 'Chuva de Dinamite', cooldown: 24, windup: 0.4, recovery: 0.4, moveFactor: 0.5, aimRange: 8, count: 4, scatter: 2.4, delay: 0.8, radius: 1.9, damage: 1250 },
  },

  blaze: {
    ...base, id: 'blaze', name: 'BLAZE', title: 'Pistoleiro de Energia', role: 'Atirador', rarity: 'Rara', style: 'rifle',
    maxHp: 4300, speed: 4.3, radius: 0.46, preferredRange: 7, unlock: { coins: 900 },
    blurb: 'Pistoleiro de cabelo vermelho e óculos de piloto, com duas pistolas de energia.',
    ammo: { max: 3, reloadTime: 1.4 },
    attack: {
      kind: 'projectile', name: 'Ataque Básico', projectiles: 4, spread: 0.03, damage: 340, speed: 20, range: 9, radius: 0.16,
      windup: 0.06, burstInterval: 0.07, recovery: 0.25, style: 'energy',
    },
    special: { kind: 'meteor', name: 'Especial', windup: 0.25, recovery: 0.3, moveFactor: 0.5, aimRange: 8, count: 1, delay: 0.5, radius: 2.6, damage: 1650 },
    secondary: { kind: 'dash', name: 'Dash', direction: 'aim', distance: 4.4, time: 0.24, cooldown: 7 },
    ultimate: { kind: 'projectile', name: 'Rajada Dupla', cooldown: 20, windup: 0.2, recovery: 0.3, moveFactor: 0.5, count: 10, interval: 0.05, spread: 0.1, speed: 24, range: 10, radius: 0.2, damage: 650, pierce: true, style: 'energy', aimRange: 10 },
  },

  vex: {
    ...base, id: 'vex', name: 'VEX', title: 'Ninja das Sombras', role: 'Assassino', rarity: 'Épica', style: 'caster',
    maxHp: 3800, speed: 4.6, radius: 0.44, preferredRange: 5, unlock: { coins: 1300 },
    blurb: 'Ninja de capuz verde-água e cabelo branco que some na fumaça.',
    ammo: { max: 3, reloadTime: 1.3 },
    attack: {
      kind: 'projectile', name: 'Ataque Básico', projectiles: 3, spread: 0.16, damage: 520, speed: 16, range: 7, radius: 0.2,
      windup: 0.07, burstInterval: 0.01, recovery: 0.25, style: 'shuriken',
    },
    special: { kind: 'zone', name: 'Bomba de Fumaça', windup: 0.2, recovery: 0.25, moveFactor: 0.6, aimRange: 6, zone: { type: 'smoke', radius: 2.8, duration: 4, tick: 0.5, damage: 200, slow: 0.4 } },
    secondary: { kind: 'invisibility', name: 'Invisibilidade', duration: 3.0, cooldown: 10 },
    ultimate: { kind: 'dashChain', name: 'Dash Ágil', cooldown: 22, windup: 0.15, recovery: 0.3, moveFactor: 0, targets: 5, searchRange: 7, damage: 1200, dashTime: 0.11, aimRange: 7 },
  },

  luna: {
    ...base, id: 'luna', name: 'LUNA', title: 'Atiradora da Lua', role: 'Atiradora', rarity: 'Épica', style: 'rifle',
    maxHp: 3500, speed: 4.2, radius: 0.44, preferredRange: 9, unlock: { coins: 1800 },
    blurb: 'Atiradora de cabelo dourado, laço roxo com lua e rifle de precisão.',
    ammo: { max: 3, reloadTime: 1.7 },
    attack: {
      kind: 'projectile', name: 'Tiro Lunar', projectiles: 1, damage: 1350, speed: 26, range: 11.5, radius: 0.15,
      windup: 0.12, burstInterval: 0.1, recovery: 0.35, style: 'moonShot',
    },
    special: { kind: 'projectile', name: 'Corte Crescente', windup: 0.15, recovery: 0.3, moveFactor: 0.6, count: 1, speed: 15, range: 10, radius: 0.7, damage: 1500, pierce: true, style: 'crescent', aimRange: 10 },
    secondary: { kind: 'dash', name: 'Salto para Trás', direction: 'back', distance: 4.2, time: 0.28, cooldown: 7 },
    ultimate: { kind: 'projectile', name: 'Mira da Lua', cooldown: 20, windup: 0.3, recovery: 0.3, moveFactor: 0.4, count: 3, interval: 0.25, spread: 0, speed: 30, range: 13, radius: 0.25, damage: 1400, pierce: true, style: 'moonShot', aimRange: 13 },
  },

  dummy: {
    ...base, id: 'dummy', name: 'Boneco', maxHp: 3200, speed: 2.2, radius: 0.5, accel: 12, decel: 12, turnRate: 6,
    ammo: { max: 0, reloadTime: 1 }, attack: null, superCharge: null,
    regen: { delay: 2.5, perSecond: 0.25 }, respawn: { delay: 2.5, immunity: 0.6 },
  },
  turret: {
    ...base, id: 'turret', name: 'Torre Tesla', maxHp: 1600, speed: 0, radius: 0.45, structure: true,
    ammo: { max: 0, reloadTime: 1 }, superCharge: null, regen: { delay: 999, perSecond: 0 }, respawn: { delay: 999, immunity: 0 },
    attack: { kind: 'projectile', projectiles: 1, damage: 300, speed: 15, range: 6.5, radius: 0.18, windup: 0.05, burstInterval: 0.1, recovery: 0.2, style: 'bolt' },
  },
  crystalBox: {
    ...base, id: 'crystalBox', name: 'Caixa de Cristal', maxHp: 3000, speed: 0, radius: 0.55, structure: true,
    ammo: { max: 0, reloadTime: 1 }, attack: null, superCharge: null, regen: { delay: 999, perSecond: 0 }, respawn: { delay: 999, immunity: 0 },
  },
  boss: {
    ...base, id: 'boss', name: 'TROMBAZORD', title: 'Robô Colossal', maxHp: 220000, speed: 2.6, radius: 1.5, accel: 10, decel: 14, turnRate: 3.2,
    style: 'boss', ammo: { max: 99, reloadTime: 1 }, superCharge: null,
    regen: { delay: 999, perSecond: 0 }, respawn: { delay: 999, immunity: 0 },
    attack: { kind: 'projectile', projectiles: 5, spread: 0.18, damage: 520, speed: 11, range: 11, radius: 0.35, windup: 0.3, burstInterval: 0.05, recovery: 0.6, splashRadius: 1.0, splashFactor: 0.5, style: 'shell' },
  },
};

/**
 * Game pace. The raw numbers above were tuned fast; these factors slow the whole game down evenly so
 * there is time to read the fight on a phone: heroes walk ~32% slower (≈2.8 tiles/s), shots fly 25%
 * slower (easier to see and dodge), ammo reloads 30% slower and attacks wind up 25% longer before
 * they fire (readable tells). Applied once, to every definition.
 */
export const PACE = { move: 0.68, projectile: 0.75, reload: 1.3, windup: 1.25 };
for (const d of Object.values(CHARACTER_DEFS)) {
  if (d.speed) d.speed = +(d.speed * PACE.move).toFixed(3);
  if (d.ammo?.reloadTime) d.ammo = { ...d.ammo, reloadTime: +(d.ammo.reloadTime * PACE.reload).toFixed(3) };
  for (const k of ['attack', 'special', 'ultimate', 'secondary']) {
    const a = d[k];
    if (!a) continue;
    const b = { ...a };
    if (b.kind === 'projectile' && b.speed) b.speed = +(b.speed * PACE.projectile).toFixed(3);
    if (b.windup) b.windup = +(b.windup * PACE.windup).toFixed(3);
    if (b.burstInterval) b.burstInterval = +(b.burstInterval * PACE.windup).toFixed(3);
    d[k] = b;
  }
}

/** The cast. Older characters (rex, nyx, volt, pix, ember, bloom, frost) stay defined for old saves/tests but are not playable. */
export const PLAYABLE = ['brutus', 'blaze', 'vex', 'luna', 'boomix'];

export function getDef(id) {
  const d = CHARACTER_DEFS[id];
  if (!d) throw new Error(`Unknown character definition "${id}"`);
  return d;
}

/**
 * Character power for a given level (1..11). +5% health and damage per level:
 * a level-11 character has +50%, which matters but never makes lower levels hopeless.
 */
export function levelMultiplier(level) {
  const l = Math.max(1, Math.min(MAX_LEVEL, level | 0));
  return 1 + (l - 1) * 0.05;
}

/** Shallow per-instance copy of a definition with level-scaled health (damage scales via damageMul). */
export function makeDef(id, level = 1) {
  const d = getDef(id);
  const m = levelMultiplier(level);
  return { ...d, maxHp: Math.round(d.maxHp * m), level, levelDamageMul: m };
}
