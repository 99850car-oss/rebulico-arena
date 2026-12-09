// Progression/Profile — everything the player owns and earns, persisted through SaveSystem (save v2).
// Pure logic (no DOM): rewards, level-ups, character upgrades, purchases, challenges, reward pass, ranking.
// All spending goes through spend(), which refuses when the balance is short, so currency can never go
// negative or be duplicated by repeated clicks.
import { PLAYABLE, getDef, MAX_LEVEL, ULT_UNLOCK_LEVEL } from '../characters/CharacterDefs.js';
import { SKINS } from '../characters/Skins.js';

export const UPGRADE_COST = [0, 40, 80, 140, 220, 340, 500, 720, 1000, 1350, 1800]; // coins to go from level n to n+1 (index = current level)

export const PASS_TIERS = Array.from({ length: 30 }, (_, i) => {
  const t = i + 1;
  const reward = t % 10 === 0 ? { gems: 60 } : t % 5 === 0 ? { gems: 20 } : t % 3 === 0 ? { coins: 150 } : { coins: 60 };
  return { tier: t, xpNeeded: t * 120, reward };
});

const CHALLENGE_POOL = [
  { id: 'damage', text: 'Cause 15.000 de dano', goal: 15000, stat: 'damage', reward: { coins: 120 } },
  { id: 'kos', text: 'Derrube 6 inimigos', goal: 6, stat: 'kills', reward: { coins: 120 } },
  { id: 'win', text: 'Vença 2 partidas', goal: 2, stat: 'wins', reward: { gems: 10 } },
  { id: 'boxes', text: 'Destrua 8 obstáculos', goal: 8, stat: 'obstacles', reward: { coins: 90 } },
  { id: 'heal', text: 'Cure 5.000 de vida', goal: 5000, stat: 'healing', reward: { coins: 100 } },
  { id: 'specials', text: 'Use 8 especiais', goal: 8, stat: 'specials', reward: { coins: 100 } },
  { id: 'showdown', text: 'Termine no top 3 da Sobrevivência', goal: 1, stat: 'top3', reward: { gems: 8 } },
  { id: 'play', text: 'Jogue 4 partidas', goal: 4, stat: 'matches', reward: { coins: 80 } },
];

export function playerLevelFromXp(xp) {
  let level = 1, need = 100, left = xp;
  while (left >= need) { left -= need; level++; need = 100 + (level - 1) * 50; }
  return { level, into: left, need };
}

export function defaultProfile() {
  const chars = {};
  for (const id of PLAYABLE) chars[id] = { unlocked: id === 'brutus' || id === 'blaze', level: 1, trophies: 0, skins: ['default'], skin: 'default', best: 0 };
  return {
    name: 'Jogador', xp: 0, coins: 300, gems: 20, selected: 'brutus',
    chars,
    pass: { xp: 0, claimed: [] },
    challenges: { day: '', list: [] },
    history: [], // last results (ranking/records)
    records: { bestShowdown: 0, wins: 0, matches: 0, kos: 0, bossKills: 0, bestArena: 0 },
    lastMode: 'showdown', lastTheme: 'desert', difficulty: 'normal',
  };
}

export class Profile {
  constructor(save) {
    this.save = save;
    this.data = save.data.profile;
  }

  get level() { return playerLevelFromXp(this.data.xp).level; }
  get totalTrophies() { return Object.values(this.data.chars).reduce((n, c) => n + c.trophies, 0); }
  char(id) { return this.data.chars[id]; }
  get selected() { return this.data.selected; }

  persist() { this.save.save(); }

  spend(cost) {
    const d = this.data;
    if (!cost) return true;
    if ((cost.coins ?? 0) > d.coins || (cost.gems ?? 0) > d.gems) return false;
    d.coins -= cost.coins ?? 0;
    d.gems -= cost.gems ?? 0;
    return true;
  }

  grant(r) {
    if (!r) return;
    this.data.coins += r.coins ?? 0;
    this.data.gems += r.gems ?? 0;
  }

  select(id) {
    if (!this.char(id)?.unlocked) return false;
    this.data.selected = id;
    this.persist();
    return true;
  }

  unlockCharacter(id) {
    const c = this.char(id);
    if (!c || c.unlocked) return { ok: false, reason: 'Já desbloqueado' };
    const cost = getDef(id).unlock;
    if (!this.spend(cost)) return { ok: false, reason: 'Moedas insuficientes' };
    c.unlocked = true;
    this.persist();
    return { ok: true };
  }

  upgradeCost(id) {
    const c = this.char(id);
    return c.level >= MAX_LEVEL ? null : UPGRADE_COST[c.level];
  }

  upgrade(id) {
    const c = this.char(id);
    if (!c?.unlocked) return { ok: false, reason: 'Personagem bloqueado' };
    const cost = this.upgradeCost(id);
    if (cost === null) return { ok: false, reason: 'Nível máximo' };
    if (!this.spend({ coins: cost })) return { ok: false, reason: 'Moedas insuficientes' };
    c.level++;
    this.persist();
    return { ok: true, level: c.level, ultUnlocked: c.level === ULT_UNLOCK_LEVEL };
  }

  ownsSkin(id, skin) { return this.char(id).skins.includes(skin); }

  buySkin(id, skinId) {
    const skin = SKINS[id]?.find((s) => s.id === skinId);
    if (!skin) return { ok: false, reason: 'Skin inexistente' };
    if (this.ownsSkin(id, skinId)) return { ok: false, reason: 'Você já tem esta skin' };
    if (!this.spend(skin.price)) return { ok: false, reason: skin.price?.gems ? 'Gemas insuficientes' : 'Moedas insuficientes' };
    this.char(id).skins.push(skinId);
    this.persist();
    return { ok: true };
  }

  equipSkin(id, skinId) {
    if (!this.ownsSkin(id, skinId)) return false;
    this.char(id).skin = skinId;
    this.persist();
    return true;
  }

  /** Gem → coin exchange offered in the shop (virtual currency only). */
  exchange(gems) {
    const table = { 10: 120, 30: 400, 80: 1200 };
    if (!table[gems] || !this.spend({ gems })) return false;
    this.data.coins += table[gems];
    this.persist();
    return true;
  }

  // ------------------------------------------------------------------ challenges & pass
  ensureChallenges(today = new Date()) {
    const day = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
    const ch = this.data.challenges;
    if (ch.day === day && ch.list.length) return ch.list;
    let seed = [...day].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
    const pool = [...CHALLENGE_POOL];
    const list = [];
    for (let k = 0; k < 3; k++) { seed = (seed * 1103515245 + 12345) >>> 0; list.push({ ...pool.splice(seed % pool.length, 1)[0], progress: 0, claimed: false }); }
    ch.day = day; ch.list = list;
    this.persist();
    return list;
  }

  claimChallenge(id) {
    const c = this.data.challenges.list.find((q) => q.id === id);
    if (!c || c.claimed || c.progress < c.goal) return false;
    c.claimed = true;
    this.grant(c.reward);
    this.persist();
    return true;
  }

  passTier() { return PASS_TIERS.filter((t) => this.data.pass.xp >= t.xpNeeded).length; }

  claimPass(tier) {
    const t = PASS_TIERS[tier - 1];
    if (!t || this.data.pass.xp < t.xpNeeded || this.data.pass.claimed.includes(tier)) return false;
    this.data.pass.claimed.push(tier);
    this.grant(t.reward);
    this.persist();
    return true;
  }

  // ------------------------------------------------------------------ match rewards
  /**
   * @param result mode result {mode, won, draw, placement, of, bossDefeated}
   * @param stats player's stats {damageDealt, kills, healing, obstacles, specials}
   */
  applyMatch(result, charId, stats) {
    const r = computeRewards(result, this.char(charId).trophies);
    const d = this.data;
    const levelBefore = this.level;
    d.xp += r.xp;
    d.pass.xp += r.xp;
    this.grant(r);
    const c = this.char(charId);
    c.trophies = Math.max(0, c.trophies + r.trophies);
    c.best = Math.max(c.best, c.trophies);
    d.records.matches++;
    if (result.won) d.records.wins++;
    d.records.kos += stats.kills ?? 0;
    if (result.bossDefeated) d.records.bossKills++;
    if (result.mode === 'arena') {
      d.records.bossKills += result.bossKills ?? 0;
      r.newRecord = (result.cleared ?? 0) > (d.records.bestArena ?? 0);
      d.records.bestArena = Math.max(d.records.bestArena ?? 0, result.cleared ?? 0);
      r.best = d.records.bestArena;
    }
    if (result.mode === 'showdown' || result.mode === 'duo') d.records.bestShowdown = d.records.bestShowdown ? Math.min(d.records.bestShowdown, result.placement) : result.placement;
    const inc = { damage: stats.damageDealt ?? 0, kills: stats.kills ?? 0, wins: result.won ? 1 : 0, obstacles: stats.obstacles ?? 0, healing: stats.healing ?? 0, specials: stats.specials ?? 0, top3: (result.placement ?? 99) <= 3 ? 1 : 0, matches: 1 };
    this.ensureChallenges();
    for (const ch of d.challenges.list) if (!ch.claimed) ch.progress = Math.min(ch.goal, ch.progress + (inc[ch.stat] ?? 0));
    d.history.unshift({ mode: result.mode, char: charId, won: !!result.won, placement: result.placement ?? null, trophies: r.trophies, when: Date.now() });
    d.history.length = Math.min(d.history.length, 20);
    this.persist();
    return { ...r, levelUp: this.level > levelBefore ? this.level : null };
  }

  ranking() {
    return PLAYABLE.map((id) => ({ id, name: getDef(id).name, trophies: this.char(id).trophies, best: this.char(id).best, level: this.char(id).level, unlocked: this.char(id).unlocked }))
      .sort((a, b) => b.trophies - a.trophies || b.level - a.level);
  }
}

/** Rewards table. Losing trophies is capped so a bad streak never wipes progress. */
export function computeRewards(result, currentTrophies = 0) {
  let trophies = 0, coins = 20, xp = 30, gems = 0;
  switch (result.mode) {
    case 'showdown': trophies = [10, 8, 6, 4, 2, 0, -1, -2, -3, -4][Math.max(0, (result.placement ?? 10) - 1)] ?? -4; coins += Math.max(0, 11 - (result.placement ?? 10)) * 4; break;
    case 'duo': trophies = [9, 7, 4, 0, -3][Math.max(0, (result.placement ?? 5) - 1)] ?? -3; coins += Math.max(0, 6 - (result.placement ?? 5)) * 6; break;
    case 'domination': case 'crystals': case 'elimination':
      trophies = result.draw ? 0 : result.won ? 8 : -4; coins += result.won ? 30 : 10; break;
    case 'arena': { // score = waves cleared
      const w = result.cleared ?? 0;
      trophies = Math.max(-2, Math.min(12, w - 3)); coins += w * 8; xp += w * 6; gems = (result.bossKills ?? 0) * 3; break;
    }
    case 'boss': trophies = 0; coins += result.won ? 120 : 20; gems = result.won ? 15 : 0; xp += result.won ? 60 : 10; break;
    default: coins = 0; xp = 5; break; // training
  }
  if (result.won) xp += 25;
  if (currentTrophies < 30 && trophies < 0) trophies = 0; // beginners never lose trophies
  return { trophies, coins, xp, gems };
}
