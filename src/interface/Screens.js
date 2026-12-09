// Interface/Screens — menus built with HTML/CSS over the 3D canvas: home, mode selection, characters,
// abilities, shop, reward pass, challenges, ranking, settings, pause and results. Every button calls a
// real action on the App/Profile; purchases ask for confirmation in a custom dialog.
import { PLAYABLE, getDef, makeDef, MAX_LEVEL, ULT_UNLOCK_LEVEL } from '../characters/CharacterDefs.js';
import { SKINS, getSkin } from '../characters/Skins.js';
import { MODE_INFO } from '../modes/Modes.js';
import { THEMES } from '../maps/MapGen.js';
import { PASS_TIERS, playerLevelFromXp } from '../progression/Profile.js';
import { DIFFICULTY } from '../ai/BotBrain.js';
import { mapPreview } from './MapPreview.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.floor(n).toLocaleString('pt-BR');
const price = (p) => (!p ? 'Grátis' : p.gems ? `${p.gems} gemas` : `${fmt(p.coins)} moedas`);
/** One-tap graphics presets for phones (the advanced section still exposes each field). */
const GFX_PRESETS = [
  { id: 'light', label: 'Leve', quality: 'low', shadows: false, resolution: 1 },
  { id: 'balanced', label: 'Equilibrado', quality: 'medium', shadows: false, resolution: 1 },
  { id: 'pretty', label: 'Bonito', quality: 'high', shadows: true, resolution: 1 },
];
const MODE_ORDER = ['showdown', 'duo', 'arena', 'domination', 'crystals', 'elimination', 'boss', 'training'];
const ABILITY_TEXT = {
  projectile: 'Projétil', melee: 'Corpo a corpo', zone: 'Área persistente', meteor: 'Ataque em área atrasado', leap: 'Salto com impacto',
  dashChain: 'Investidas encadeadas', shield: 'Escudo', invisibility: 'Invisibilidade', turret: 'Torre', harden: 'Redução de dano', dash: 'Avanço rápido', iceWall: 'Parede temporária',
};

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  gear: svg('M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.2 2-.1 3-2.3.5-.6 1.4 1.3 2-2.1 2.1-2-1.3-1.4.6-.5 2.3h-3l-.5-2.3-1.4-.6-2 1.3-2.1-2.1 1.3-2-.6-1.4-2.3-.5v-3l2.3-.5.6-1.4-1.3-2 2.1-2.1 2 1.3 1.4-.6.5-2.3h3l.5 2.3 1.4.6 2-1.3 2.1 2.1-1.3 2 .6 1.4Z'),
  shop: svg('M5 8h14l-1 12H6L5 8Zm3 0V6a4 4 0 0 1 8 0v2'),
  heroes: svg('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.5 2.7-6 6-6s6 2.5 6 6Zm13-9a3 3 0 1 0 0-6m2 15h3c0-3-1.8-5.3-4.3-5.9'),
  pass: svg('M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7Z'),
  goals: svg('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-4.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0-3a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z'),
};

export class Screens {
  constructor(root, app) {
    this.app = app;
    this.root = root;
    this.layer = root.querySelector('#screens');
    this.modal = root.querySelector('#modal');
    this.current = null;
    this.layer.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      app.audio.unlock();
      app.audio.play('ui');
      this.act(b.dataset.act, b.dataset);
    });
    window.addEventListener('resize', () => { if (this.current) { const was = this.compact; if (Screens.isCompact() !== was) this.refresh(); else this.fit(); } });
    this.modal.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      app.audio.play('ui');
      this.act(b.dataset.act, b.dataset);
    });
  }

  get profile() { return this.app.profile; }

  /** Compact menus are laid out for a 390 px tall landscape screen and scaled down uniformly on shorter
   *  ones (e.g. the game inside an app with a toolbar), so nothing gets squeezed or cut. */
  fit() {
    const s = this.compact ? Math.min(1, window.innerHeight / 390, window.innerWidth / 700) : 1;
    this.scale = s;
    for (const el of [this.layer, this.modal]) {
      el.style.setProperty('--s', s.toFixed(4));
      el.classList.toggle('scaled', s < 1);
    }
  }

  /** Phones (touch screens or short landscape windows) get the clean, compact menus. */
  static isCompact() {
    if (typeof window === 'undefined') return false;
    return document.body.classList.contains('touch-on') || window.innerHeight <= 520;
  }

  show(name, data = {}) {
    this.current = name;
    this.data = data;
    this.layer.hidden = false;
    this.compact = Screens.isCompact();
    this.layer.className = `screens screen-${name}${this.compact ? ' compact' : ''}`;
    this.fit();
    this.layer.innerHTML = this[`render_${name}`](data);
    this.app.onScreen(name, data);
  }

  hide() { this.layer.hidden = true; this.layer.innerHTML = ''; this.current = null; }

  refresh() { if (this.current) this.show(this.current, this.data); }

  // ------------------------------------------------------------------ header shared by menu screens
  header(back = false, title = '') {
    const p = this.profile.data, lv = playerLevelFromXp(p.xp);
    if (this.compact) {
      const left = back
        ? `<div class="c-title"><button class="icon-btn back-btn" data-act="home" aria-label="Voltar">‹</button><b>${title}</b></div>`
        : `<button class="m-player c-player" data-act="ranking" aria-label="Perfil e ranking"><span class="m-lv">${lv.level}</span><div><b>${esc(p.name)}</b><span class="c-tro">${fmt(this.profile.totalTrophies)} troféus</span></div></button>`;
      return `<header class="m-top c-top">${left}<div class="m-res"><span class="res coin">${fmt(p.coins)}</span><span class="res gem">${fmt(p.gems)}</span><button class="icon-btn" data-act="settings" aria-label="Configurações">${ICON.gear}</button></div></header>`;
    }
    return `<header class="m-top">
      ${back ? '<button class="btn back" data-act="home">‹ Voltar</button>' : `<div class="m-player"><span class="m-lv">${lv.level}</span><div><b>${esc(p.name)}</b><div class="xpbar"><i style="width:${(lv.into / lv.need * 100).toFixed(0)}%"></i></div></div></div>`}
      <div class="m-res">
        <span class="res trophy" title="Troféus">${fmt(this.profile.totalTrophies)}</span>
        <span class="res coin" title="Moedas">${fmt(p.coins)}</span>
        <span class="res gem" title="Gemas">${fmt(p.gems)}</span>
        <button class="icon-btn" data-act="settings" aria-label="Configurações">⚙</button>
      </div>
    </header>`;
  }

  // ------------------------------------------------------------------ HOME
  render_home() {
    const p = this.profile.data, c = getDef(p.selected), pc = this.profile.char(p.selected);
    const mode = MODE_INFO[p.lastMode] ?? MODE_INFO.showdown;
    const events = MODE_ORDER.filter((m) => m !== 'training').map((m) => `<button class="ev ${m === p.lastMode ? 'on' : ''}" data-act="pickMode" data-mode="${m}"><b>${MODE_INFO[m].name}</b><span>${MODE_INFO[m].players}</span></button>`).join('');
    const unclaimed = this.profile.ensureChallenges().filter((x) => x.progress >= x.goal && !x.claimed).length;
    const passReady = PASS_TIERS.filter((t) => p.pass.xp >= t.xpNeeded && !p.pass.claimed.includes(t.tier)).length;
    if (this.compact) {
      const nav = [['shop', 'Loja', ICON.shop, 0], ['chars', 'Heróis', ICON.heroes, 0], ['pass', 'Passe', ICON.pass, passReady], ['challenges', 'Desafios', ICON.goals, unclaimed]];
      return `${this.header()}
        <nav class="c-nav">${nav.map(([a, l, ic, n]) => `<button data-act="${a}">${ic}<span>${l}</span>${n ? `<em>${n}</em>` : ''}</button>`).join('')}</nav>
        <button class="c-hero" data-act="chars"><b>${c.name}</b><span>Nv ${pc.level} · ${fmt(pc.trophies)} troféus</span></button>
        <div class="play-box c-play">
          <button class="mode-pick" data-act="modes"><b>${mode.name}</b><span>${p.lastMode === 'training' ? 'Campo de Treino' : THEMES[p.lastTheme].name} · ${DIFFICULTY[p.difficulty].label}</span></button>
          <button class="btn play" data-act="play">JOGAR</button>
        </div>`;
    }
    return `${this.header()}
      <aside class="events"><h3>Eventos disponíveis</h3>${events}</aside>
      <div class="hero-tag"><b>${c.name}</b><span>${c.title} · Nv ${pc.level} · ${fmt(pc.trophies)} troféus</span><button class="btn small" data-act="chars">Trocar</button></div>
      <div class="play-box">
        <button class="mode-pick" data-act="modes"><small>Modo</small><b>${mode.name}</b><span>${p.lastMode === 'training' ? 'Campo de Treino' : THEMES[p.lastTheme].name} · ${DIFFICULTY[p.difficulty].label}</span></button>
        <button class="btn play" data-act="play">JOGAR</button>
      </div>
      <nav class="m-nav">
        <button data-act="shop">Loja</button>
        <button data-act="chars">Personagens</button>
        <button data-act="abilities">Habilidades</button>
        <button data-act="pass">Passe${passReady ? `<em>${passReady}</em>` : ''}</button>
        <button data-act="challenges">Desafios${unclaimed ? `<em>${unclaimed}</em>` : ''}</button>
        <button data-act="ranking">Ranking</button>
      </nav>`;
  }

  // ------------------------------------------------------------------ MODES
  render_modes() {
    const p = this.profile.data;
    const cards = MODE_ORDER.map((m) => `<button class="mode-card ${m === p.lastMode ? 'on' : ''}" data-act="pickMode" data-mode="${m}" data-stay="1"><b>${MODE_INFO[m].name}</b><span>${MODE_INFO[m].desc}</span><small>${MODE_INFO[m].players}</small></button>`).join('');
    const maps = Object.values(THEMES).map((t) => `<button class="chip-btn ${t.id === p.lastTheme ? 'on' : ''}" data-act="pickTheme" data-theme="${t.id}" ${p.lastMode === 'training' ? 'disabled' : ''}>${t.name}</button>`).join('');
    const diffs = Object.entries(DIFFICULTY).map(([k, d]) => `<button class="chip-btn ${k === p.difficulty ? 'on' : ''}" data-act="pickDiff" data-diff="${k}">${d.label}</button>`).join('');
    if (this.compact) {
      const cc = MODE_ORDER.map((m) => `<button class="mode-card ${m === p.lastMode ? 'on' : ''}" data-act="pickMode" data-mode="${m}" data-stay="1"><b>${MODE_INFO[m].name}</b><small>${MODE_INFO[m].players}</small></button>`).join('');
      const layout = MODE_INFO[p.lastMode]?.layout ?? 'showdown';
      const training = layout === 'training';
      const mapCards = training
        ? '<p class="c-train">O Campo de Treino tem um mapa próprio, com bonecos para testar os heróis.</p>'
        : Object.values(THEMES).map((t) => `<button class="map-card ${t.id === p.lastTheme ? 'on' : ''}" data-act="pickTheme" data-theme="${t.id}"><img src="${mapPreview(t.id, layout)}" alt=""><b>${t.name}</b></button>`).join('');
      return `${this.header(true, 'Modo de jogo')}<section class="panel wide c-modes">
        <div class="mode-grid">${cc}</div>
        <div class="map-row">${mapCards}</div>
        <div class="c-bottom"><div class="c-line"><span>Bots</span><div class="chips">${diffs}</div></div><button class="btn primary" data-act="play">Jogar</button></div></section>`;
    }
    return `${this.header(true)}<section class="panel wide"><h2>Escolha o modo</h2><div class="mode-grid">${cards}</div>
      <h3>Mapa</h3><div class="chips">${maps}</div><h3>Dificuldade dos bots</h3><div class="chips">${diffs}</div>
      <p class="hint">As partidas são offline contra bots (marcados como BOT). Multijogador online ainda não está disponível.</p>
      <div class="row end"><button class="btn primary" data-act="play">Jogar</button></div></section>`;
  }

  // ------------------------------------------------------------------ CHARACTERS
  render_chars(d) {
    const sel = d.id ?? this.profile.selected;
    const cards = PLAYABLE.map((id) => {
      const def = getDef(id), c = this.profile.char(id);
      return `<button class="char-card ${id === sel ? 'on' : ''} ${c.unlocked ? '' : 'locked'} r-${def.rarity.replace(/\s/g, '')}" data-act="viewChar" data-id="${id}">
        <b>${def.name}</b><span>${def.role}</span><small>${c.unlocked ? `Nv ${c.level} · ${c.trophies} troféus` : price(def.unlock)}</small></button>`;
    }).join('');
    const def = getDef(sel), c = this.profile.char(sel), cur = makeDef(sel, c.level);
    const a = def.attack;
    const dmg = Math.round((a.damage ?? 0) * cur.levelDamageMul) * (a.projectiles ?? a.slashes ?? 1);
    const stat = (label, val, max) => `<div class="stat"><span>${label}</span><div class="bar"><i style="width:${Math.min(100, (val / max) * 100).toFixed(0)}%"></i></div><b>${val}</b></div>`;
    const skins = SKINS[sel].map((s) => {
      const owned = c.skins.includes(s.id), on = c.skin === s.id;
      return `<div class="skin ${on ? 'on' : ''} s-${s.id}"><b>${s.name}</b><small>${s.rarity}${s.legendary ? (this.compact ? ' · visual completo' : ' · muda modelo, arma, efeitos e vitória') : ''}</small>
        ${owned ? `<button class="btn small" data-act="equip" data-id="${sel}" data-skin="${s.id}" ${on ? 'disabled' : ''}>${on ? 'Equipada' : 'Equipar'}</button>` : `<button class="btn small buy" data-act="buySkin" data-id="${sel}" data-skin="${s.id}">${price(s.price)}</button>`}
        <button class="btn small ghost" data-act="previewSkin" data-id="${sel}" data-skin="${s.id}">Ver</button></div>`;
    }).join('');
    const cost = this.profile.upgradeCost(sel);
    const actions = c.unlocked ? `<button class="btn primary" data-act="selectChar" data-id="${sel}" ${this.profile.selected === sel ? 'disabled' : ''}>${this.profile.selected === sel ? 'Selecionado' : 'Selecionar'}</button>
            <button class="btn" data-act="train" data-id="${sel}">Treinar</button>
            <button class="btn buy" data-act="upgrade" data-id="${sel}" ${cost === null ? 'disabled' : ''}>${cost === null ? 'Nível máximo' : `Evoluir · ${fmt(cost)} moedas`}</button>`
      : `<button class="btn buy" data-act="unlock" data-id="${sel}">Desbloquear · ${price(def.unlock)}</button>`;
    if (this.compact) {
      const tab = d.tab ?? 'info';
      const cActions = c.unlocked ? `<button class="btn primary" data-act="selectChar" data-id="${sel}" ${this.profile.selected === sel ? 'disabled' : ''}>${this.profile.selected === sel ? 'Em uso' : 'Usar'}</button>
            <button class="btn" data-act="train" data-id="${sel}">Treinar</button>
            <button class="btn buy" data-act="upgrade" data-id="${sel}" ${cost === null ? 'disabled' : ''}>${cost === null ? 'Máx.' : `Evoluir ${fmt(cost)}`}</button>`
        : `<button class="btn buy" data-act="unlock" data-id="${sel}">Desbloquear · ${price(def.unlock)}</button>`;
      const list = PLAYABLE.map((id) => {
        const cd = this.profile.char(id);
        return `<button class="char-card ${id === sel ? 'on' : ''} ${cd.unlocked ? '' : 'locked'} r-${getDef(id).rarity.replace(/\s/g, '')}" data-act="viewChar" data-id="${id}"><b>${getDef(id).name}</b><small>${cd.unlocked ? `Nv ${cd.level}` : 'Bloqueado'}</small></button>`;
      }).join('');
      const ab = [['Ataque', a.name, ''], ['Especial', def.special.name, ''], ['Habilidade', def.secondary.name, `${def.secondary.cooldown} s`], ['Suprema', def.ultimate.name, c.level >= ULT_UNLOCK_LEVEL ? `${def.ultimate.cooldown} s` : `nível ${ULT_UNLOCK_LEVEL}`]];
      const info = `${stat('Vida', cur.maxHp, 13800)}${stat('Dano', dmg, 2400)}${stat('Velocidade', def.speed.toFixed(1), 5)}${stat('Alcance', (a.range ?? 0).toFixed(1), 12)}
        <ul class="abl c-abl">${ab.map(([k, n, x], i) => `<li class="${i === 3 && c.level < ULT_UNLOCK_LEVEL ? 'locked' : ''}"><span>${k}</span><b>${n}</b>${x ? `<small>${x}</small>` : ''}</li>`).join('')}</ul>`;
      const tabs = [['info', 'Info'], ['skins', 'Skins']].map(([k, l]) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="charTab" data-id="${sel}" data-tab="${k}">${l}</button>`).join('');
      return `${this.header(true, 'Heróis')}<section class="char-list">${list}</section>
        <section class="panel char-detail">
          <div class="cd-head"><h2>${def.name}</h2><span class="rar r-${def.rarity.replace(/\s/g, '')}">${def.rarity}</span></div>
          <p class="cd-sub">${def.role} · Nível ${c.level}/${MAX_LEVEL}</p>
          <div class="tabs">${tabs}</div>
          <div class="c-body">${tab === 'skins' ? `<div class="skins">${skins}</div>` : info}</div>
          <div class="row c-foot">${cActions}</div>
        </section>`;
    }
    return `${this.header(true)}<section class="char-list">${cards}</section>
      <section class="panel char-detail">
        <div class="cd-head"><h2>${def.name}</h2><span class="rar r-${def.rarity.replace(/\s/g, '')}">${def.rarity}</span></div>
        <p class="cd-sub">${def.title} · ${def.role} · Nível ${c.level}/${MAX_LEVEL}</p>
        <p class="cd-blurb">${def.blurb}</p>
        ${stat('Vida', cur.maxHp, 13800)}${stat('Dano por ataque', dmg, 2400)}${stat('Velocidade', def.speed.toFixed(1), 5)}${stat('Alcance', (a.range ?? 0).toFixed(1), 12)}
        <ul class="abl">
          <li><kbd>Clique</kbd><b>${a.name}</b> <span>${ABILITY_TEXT[a.kind]}</span></li>
          <li><kbd>Espaço</kbd><b>${def.special.name}</b> <span>${ABILITY_TEXT[def.special.kind]} · carrega causando dano</span></li>
          <li><kbd>E</kbd><b>${def.secondary.name}</b> <span>${ABILITY_TEXT[def.secondary.kind]} · recarga ${def.secondary.cooldown} s</span></li>
          <li class="${c.level >= ULT_UNLOCK_LEVEL ? '' : 'locked'}"><kbd>Q</kbd><b>${def.ultimate.name}</b> <span>${c.level >= ULT_UNLOCK_LEVEL ? `Suprema · recarga ${def.ultimate.cooldown} s` : `Desbloqueia no nível ${ULT_UNLOCK_LEVEL}`}</span></li>
        </ul>
        <h3>Animações</h3><div class="chips">${[['showcase', 'Apresentação'], ['victory', 'Vitória'], ['victoryLegend', 'Vitória lendária'], ['defeat', 'Derrota'], ['specialPrep', 'Especial'], ['stun', 'Atordoado'], ['death', 'Morte'], ['spawn', 'Entrada']].map(([n, l]) => `<button class="chip-btn" data-act="anim" data-name="${n}">${l}</button>`).join('')}</div>
        <h3>Skins</h3><div class="skins">${skins}</div>
        <div class="row">${actions}</div>
        <p class="hint">Arraste o personagem para girá-lo.</p>
      </section>`;
  }

  // ------------------------------------------------------------------ ABILITIES
  render_abilities() {
    const rows = PLAYABLE.map((id) => {
      const d = getDef(id), c = this.profile.char(id);
      const ab = [['Clique', d.attack], ['Espaço', d.special], ['E', d.secondary], ['Q', d.ultimate]];
      return `<div class="abl-row ${c.unlocked ? '' : 'locked'}"><b>${d.name}</b>${ab.map(([k, a], i) => `<span class="${i === 3 && c.level < ULT_UNLOCK_LEVEL ? 'locked' : ''}"><kbd>${k}</kbd>${a.name}</span>`).join('')}</div>`;
    }).join('');
    return `${this.header(true)}<section class="panel wide"><h2>Habilidades</h2>
      <p class="hint">A habilidade suprema (Q) de cada personagem desbloqueia quando ele chega ao nível ${ULT_UNLOCK_LEVEL}. O especial (Espaço) carrega causando dano; a habilidade E tem tempo de recarga.</p>${rows}</section>`;
  }

  // ------------------------------------------------------------------ SHOP
  render_shop() {
    const p = this.profile;
    const dayIdx = Math.floor(Date.now() / 86400000);
    const offers = [];
    for (let k = 0; k < PLAYABLE.length * 2 && offers.length < 3; k++) {
      const id = PLAYABLE[(dayIdx + k * 3) % PLAYABLE.length], list = SKINS[id];
      const skin = list[1 + ((dayIdx * 7 + k * 5) % (list.length - 1))];   // rotates through themed, legendary and costumes
      if (!p.ownsSkin(id, skin.id) && !offers.some((o) => o.id === id)) offers.push({ id, skin });
    }
    const chars = PLAYABLE.filter((id) => !p.char(id).unlocked).map((id) => `<div class="offer"><b>${getDef(id).name}</b><small>${getDef(id).role} · ${getDef(id).rarity}</small><button class="btn small buy" data-act="unlock" data-id="${id}">${price(getDef(id).unlock)}</button></div>`).join('') || '<p class="hint keep">Todos os personagens já estão desbloqueados.</p>';
    const skinOffer = ({ id, skin }) => `<div class="offer s-${skin.id}"><b>${skin.name}</b><small>${skin.rarity}</small><button class="btn small ghost" data-act="previewSkin" data-id="${id}" data-skin="${skin.id}">Ver</button><button class="btn small buy" data-act="buySkin" data-id="${id}" data-skin="${skin.id}">${price(skin.price)}</button></div>`;
    const shopHero = this.data?.hero ?? p.selected;   // the skins list shows one hero at a time
    const allSkins = SKINS[shopHero].filter((s) => s.price && !p.ownsSkin(shopHero, s.id)).map((skin) => ({ id: shopHero, skin }));
    const heroChips = `<div class="chips hero-chips">${PLAYABLE.map((id) => `<button class="chip-btn ${id === shopHero ? 'on' : ''}" data-act="shopHero" data-id="${id}">${getDef(id).name}</button>`).join('')}</div>`;
    if (this.compact) {
      // list on the left, the picked item shown in 3D on the right with its buy button
      const tab = this.data?.tab ?? 'offers';
      const tabs = [['offers', 'Ofertas'], ['skins', 'Skins'], ['heroes', 'Heróis'], ['exchange', 'Câmbio']].map(([k, l]) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="shopTab" data-tab="${k}">${l}</button>`).join('');
      let items = [];
      if (tab === 'offers') items = offers.map(({ id, skin }) => ({ kind: 'skin', id, skin: skin.id, name: skin.name, sub: `${getDef(id).name} · ${skin.rarity}`, legendary: skin.legendary, cost: skin.price }));
      if (tab === 'skins') items = allSkins.map(({ id, skin }) => ({ kind: 'skin', id, skin: skin.id, name: skin.name, sub: `${getDef(id).name} · ${skin.rarity}`, legendary: skin.legendary, cost: skin.price }));
      if (tab === 'heroes') items = PLAYABLE.filter((id) => !p.char(id).unlocked).map((id) => ({ kind: 'hero', id, skin: 'default', name: getDef(id).name, sub: `${getDef(id).role} · ${getDef(id).rarity}`, cost: getDef(id).unlock }));
      let pick = null, main = '';
      if (tab === 'exchange') {
        main = [[10, 120], [30, 400], [80, 1200]].map(([g, c]) => `<div class="srow"><div><b>${c} moedas</b><small>troca de gemas</small></div><button class="btn small buy" data-act="exchange" data-gems="${g}">${g} gemas</button></div>`).join('');
      } else {
        pick = items.find((it) => it.id === this.data?.pickId && it.skin === this.data?.pickSkin) ?? items[0] ?? null;
        main = items.map((it) => `<button class="srow ${it === pick ? 'on' : ''} ${it.legendary ? 'leg' : ''}" data-act="shopPick" data-tab="${tab}" data-id="${it.id}" data-skin="${it.skin}"><div><b>${it.name}</b><small>${it.sub}</small></div><span class="srow-price">${price(it.cost)}</span></button>`).join('')
          || `<p class="hint keep">${tab === 'heroes' ? 'Todos os heróis já estão desbloqueados.' : tab === 'skins' ? 'Você tem todas as skins!' : 'Sem ofertas hoje.'}</p>`;
      }
      this.shopPick = pick;
      const stage = pick ? `<div class="shop-stage"><b>${pick.name}</b><small>${pick.sub}</small>
          <button class="btn buy" data-act="${pick.kind === 'hero' ? 'unlock' : 'buySkin'}" data-id="${pick.id}" data-skin="${pick.skin}">Comprar · ${price(pick.cost)}</button></div>` : '';
      return `${this.header(true, 'Loja')}<section class="panel shop-list"><div class="tabs">${tabs}</div>${tab === 'skins' ? heroChips : ''}<div class="srows">${main}</div></section>${stage}`;
    }
    return `${this.header(true)}<section class="panel wide shop">
      <h2>Loja</h2><p class="hint">Tudo é comprado com moedas e gemas ganhas jogando. Não há pagamentos reais.</p>
      <h3>Ofertas do dia</h3><div class="offers">${offers.map(skinOffer).join('')}</div>
      <h3>Personagens</h3><div class="offers">${chars}</div>
      <h3>Skins e fantasias</h3>${heroChips}<div class="offers">${allSkins.map(skinOffer).join('') || '<p class="hint">Você tem todas as skins deste herói!</p>'}</div>
      <h3>Câmbio</h3><div class="offers">${[[10, 120], [30, 400], [80, 1200]].map(([g, c]) => `<div class="offer"><b>${c} moedas</b><button class="btn small buy" data-act="exchange" data-gems="${g}">${g} gemas</button></div>`).join('')}</div>
    </section>`;
  }

  // ------------------------------------------------------------------ PASS / CHALLENGES / RANKING
  render_pass() {
    const p = this.profile.data;
    const tiers = PASS_TIERS.map((t) => {
      const reached = p.pass.xp >= t.xpNeeded, claimed = p.pass.claimed.includes(t.tier);
      return `<div class="tier ${reached ? 'ok' : ''} ${claimed ? 'claimed' : ''}"><b>${t.tier}</b><span>${t.reward.gems ? `${t.reward.gems} gemas` : `${t.reward.coins} moedas`}</span>
        <button class="btn small" data-act="claimPass" data-tier="${t.tier}" ${!reached || claimed ? 'disabled' : ''}>${claimed ? 'Resgatado' : reached ? 'Resgatar' : `${t.xpNeeded} XP`}</button></div>`;
    }).join('');
    if (this.compact) return `${this.header(true, 'Passe')}<section class="panel wide"><p class="c-sub">Seu XP no passe: <b>${fmt(p.pass.xp)}</b></p><div class="tiers">${tiers}</div></section>`;
    return `${this.header(true)}<section class="panel wide"><h2>Passe de recompensas</h2><p class="hint">Experiência acumulada no passe: <b>${fmt(p.pass.xp)} XP</b>. Cada partida rende XP.</p><div class="tiers">${tiers}</div></section>`;
  }

  render_challenges() {
    const list = this.profile.ensureChallenges();
    const items = list.map((c) => `<div class="challenge ${c.claimed ? 'claimed' : ''}"><b>${c.text}</b><div class="bar"><i style="width:${(c.progress / c.goal * 100).toFixed(0)}%"></i></div><span>${fmt(c.progress)} / ${fmt(c.goal)}</span>
      <button class="btn small" data-act="claimChallenge" data-id="${c.id}" ${c.claimed || c.progress < c.goal ? 'disabled' : ''}>${c.claimed ? 'Resgatado' : c.reward.gems ? `${c.reward.gems} gemas` : `${c.reward.coins} moedas`}</button></div>`).join('');
    if (this.compact) return `${this.header(true, 'Desafios de hoje')}<section class="panel wide"><div class="c-grid">${items}</div></section>`;
    return `${this.header(true)}<section class="panel"><h2>Desafios de hoje</h2><p class="hint">Novos desafios todos os dias.</p>${items}</section>`;
  }

  render_ranking() {
    const p = this.profile, r = p.data.records;
    const rows = p.ranking().map((c, i) => `<tr class="${c.unlocked ? '' : 'locked'}"><td>${i + 1}</td><td>${c.name}</td><td class="num">${c.level}</td><td class="num">${fmt(c.trophies)}</td><td class="num">${fmt(c.best)}</td></tr>`).join('');
    const hist = p.data.history.slice(0, 8).map((h) => `<li>${MODE_INFO[h.mode]?.name ?? h.mode} · ${getDef(h.char).name} · ${h.placement ? `${h.placement}º` : h.won ? 'Vitória' : 'Derrota'} · <b class="${h.trophies >= 0 ? 'up' : 'down'}">${h.trophies >= 0 ? '+' : ''}${h.trophies}</b></li>`).join('') || '<li>Nenhuma partida ainda.</li>';
    if (this.compact) {
      const rec = [['Partidas', r.matches], ['Vitórias', r.wins], ['Derrubadas', r.kos], ['Chefões', r.bossKills]].map(([l, v]) => `<div class="rw"><span>${l}</span><b>${fmt(v)}</b></div>`).join('');
      return `${this.header(true, 'Perfil e ranking')}<section class="panel wide"><div class="rewards small">${rec}</div>
        <table class="rank"><thead><tr><th>#</th><th>Herói</th><th class="num">Nv</th><th class="num">Troféus</th></tr></thead><tbody>${p.ranking().map((c, i) => `<tr class="${c.unlocked ? '' : 'locked'}"><td>${i + 1}</td><td>${c.name}</td><td class="num">${c.level}</td><td class="num">${fmt(c.trophies)}</td></tr>`).join('')}</tbody></table></section>`;
    }
    return `${this.header(true)}<section class="panel wide"><h2>Ranking local</h2>
      <table class="rank"><thead><tr><th>#</th><th>Personagem</th><th class="num">Nível</th><th class="num">Troféus</th><th class="num">Recorde</th></tr></thead><tbody>${rows}</tbody></table>
      <h3>Recordes</h3><p>Partidas: <b>${r.matches}</b> · Vitórias: <b>${r.wins}</b> · Derrubadas: <b>${r.kos}</b> · Melhor colocação na Sobrevivência: <b>${r.bestShowdown ? `${r.bestShowdown}º` : '—'}</b> · Chefões derrotados: <b>${r.bossKills}</b></p>
      <h3>Últimas partidas</h3><ul class="hist">${hist}</ul></section>`;
  }

  // ------------------------------------------------------------------ SETTINGS
  render_settings(d) {
    const s = this.app.save.settings, p = this.profile.data;
    const seg = (field, opts) => opts.map(([v, l]) => `<button class="chip-btn ${s[field] === v ? 'on' : ''}" data-act="setting" data-field="${field}" data-value="${v}">${l}</button>`).join('');
    const tog = (field, label) => `<div class="field"><span>${label}</span><button class="switch" data-act="setting" data-field="${field}" data-value="${!s[field]}" data-on="${s[field] ? 1 : 0}" role="switch" aria-checked="${s[field]}"></button></div>`;
    const sl = (field, label) => `<div class="field"><span>${label}</span><input type="range" min="${field === 'resolution' ? 50 : 0}" max="100" value="${Math.round(s[field] * 100)}" data-slider="${field}"><output>${Math.round(s[field] * 100)}%</output></div>`;
    if (this.compact) {
      const preset = GFX_PRESETS.find((g) => g.quality === s.quality && g.shadows === s.shadows && g.resolution === s.resolution)?.id ?? 'custom';
      const gfx = GFX_PRESETS.map((g) => `<button class="chip-btn ${preset === g.id ? 'on' : ''}" data-act="gfx" data-preset="${g.id}">${g.label}</button>`).join('');
      const adv = d.advanced;
      return `${d.inMatch ? '' : this.header(true, 'Configurações')}<section class="panel c-settings${d.inMatch ? ' in-match' : ''}">
        ${d.inMatch ? '<h2>Configurações</h2>' : ''}
        <div class="field"><span>Gráficos</span><div class="chips">${gfx}</div></div>
        ${sl('sfxVolume', 'Efeitos')}${sl('musicVolume', 'Música')}
        <button class="adv-toggle" data-act="advSettings" data-in-match="${d.inMatch ? 1 : 0}" aria-expanded="${!!adv}">${adv ? '▾' : '▸'} Avançado</button>
        ${adv ? `<div class="field"><span>Nome</span><input class="name-in" maxlength="16" value="${esc(p.name)}" data-name></div>
          <div class="field"><span>Qualidade</span><div class="chips">${seg('quality', [['low', 'Baixa'], ['medium', 'Média'], ['high', 'Alta']])}</div></div>
          ${tog('shadows', 'Sombras')}${sl('resolution', 'Resolução')}${tog('showFps', 'Mostrar FPS')}
          <div class="row"><button class="btn small ghost" data-act="selfTest">Autoteste</button></div><pre class="selftest" hidden></pre>` : ''}
        ${d.inMatch ? '<div class="row end"><button class="btn primary" data-act="resume">Voltar ao jogo</button></div>' : ''}
      </section>`;
    }
    return `${d.inMatch ? '' : this.header(true)}<section class="panel"><h2>Configurações</h2>
      <div class="field"><span>Nome</span><input class="name-in" maxlength="16" value="${esc(p.name)}" data-name></div>
      <div class="field"><span>Qualidade gráfica</span><div class="chips">${seg('quality', [['low', 'Baixa'], ['medium', 'Média'], ['high', 'Alta']])}</div></div>
      ${tog('shadows', 'Sombras')}${sl('resolution', 'Resolução')}${sl('sfxVolume', 'Efeitos sonoros')}${sl('musicVolume', 'Música')}${tog('showFps', 'Mostrar FPS')}
      <div class="row end">${d.inMatch ? '<button class="btn primary" data-act="resume">Voltar</button>' : ''}<button class="btn ghost" data-act="selfTest">Executar autoteste</button></div>
      <pre class="selftest" hidden></pre></section>`;
  }

  // ------------------------------------------------------------------ PAUSE / RESULTS
  render_perks(d) {
    const cards = d.options.map((o, i) => `<button class="perk-card" data-act="pickPerk" data-i="${i}">
        <span class="perk-ico">${o.icon}</span><b>${o.name}</b><small>${o.desc}</small>${o.stacks ? `<em>Você tem: ${o.stacks}</em>` : ''}</button>`).join('');
    return `<section class="perks"><h2>Onda ${d.wave} vencida!</h2><p class="perks-sub">Escolha uma melhoria · ela vale até o fim da corrida</p>
      <div class="perk-row">${cards}</div></section>`;
  }

  render_pause(d) {
    return `<section class="panel pause"><h2>Pausa</h2>
      <div class="col"><button class="btn primary" data-act="resume">Retomar</button>
      <button class="btn" data-act="pauseSettings">Configurações</button>
      ${d.training ? '<button class="btn" data-act="restart">Reiniciar treino</button>' : ''}
      <button class="btn ghost" data-act="quit">${d.training ? 'Sair do treino' : 'Desistir da partida'}</button></div>
      ${d.training ? '' : '<p class="hint keep">Desistir conta como derrota.</p>'}</section>`;
  }

  render_results(d) {
    const r = d.result, w = d.rewards, s = d.stats;
    const line = (label, v, cls = '') => `<div class="rw ${cls}"><span>${label}</span><b>${v}</b></div>`;
    if (r.mode === 'arena') {
      const best = w.best ?? 0;
      return `<section class="panel results ${w.newRecord ? 'won' : 'lost'}"><h2>${w.newRecord ? 'Novo recorde!' : 'Fim da corrida'}</h2>
        <p class="cd-sub">${MODE_INFO.arena.name} · ${r.cleared} onda${r.cleared === 1 ? '' : 's'} vencida${r.cleared === 1 ? '' : 's'}${r.bossKills ? ` · ${r.bossKills} chefão derrotado${r.bossKills > 1 ? 's' : ''}` : ''} · recorde: ${best}</p>
        <div class="rewards">${line('Troféus', `${w.trophies >= 0 ? '+' : ''}${w.trophies}`, w.trophies >= 0 ? 'up' : 'down')}${line('Moedas', `+${w.coins}`)}${line('Experiência', `+${w.xp}`)}${w.gems ? line('Gemas', `+${w.gems}`) : ''}</div>
        ${w.levelUp ? `<p class="levelup">Você subiu para o nível ${w.levelUp}!</p>` : ''}
        <div class="row end"><button class="btn" data-act="home">Menu</button><button class="btn primary" data-act="play">Nova corrida</button></div></section>`;
    }
    const title = r.draw ? 'Empate' : r.won ? (r.placement ? `${r.placement}º lugar` : 'Vitória!') : r.placement ? `${r.placement}º lugar` : r.timeout ? 'Tempo esgotado' : 'Derrota';
    // (line helper defined above)
    return `<section class="panel results ${r.won ? 'won' : 'lost'}"><h2>${title}</h2><p class="cd-sub">${MODE_INFO[r.mode].name}${r.score ? ` · ${r.score}` : ''}${r.of ? ` · de ${r.of}` : ''}</p>
      <div class="rewards">${line('Troféus', `${w.trophies >= 0 ? '+' : ''}${w.trophies}`, w.trophies >= 0 ? 'up' : 'down')}${line('Moedas', `+${w.coins}`)}${line('Experiência', `+${w.xp}`)}${w.gems ? line('Gemas', `+${w.gems}`) : ''}</div>
      ${w.levelUp ? `<p class="levelup">Você subiu para o nível ${w.levelUp}!</p>` : ''}
      ${this.compact ? '' : `<div class="rewards small">${line('Dano causado', fmt(s.damageDealt))}${line('Derrubadas', s.kills)}${line('Cura', fmt(s.healing))}</div>`}
      <div class="row end"><button class="btn" data-act="home">Menu</button><button class="btn primary" data-act="play">Jogar de novo</button></div></section>`;
  }

  // ------------------------------------------------------------------ dialogs
  confirm(text, onYes) {
    this.pending = onYes;
    this.modal.hidden = false;
    this.modal.innerHTML = `<div class="panel dialog"><p>${esc(text)}</p><div class="row end"><button class="btn ghost" data-act="modalNo">Cancelar</button><button class="btn primary" data-act="modalYes">Confirmar</button></div></div>`;
  }
  notify(text) {
    this.pending = null;
    this.modal.hidden = false;
    this.modal.innerHTML = `<div class="panel dialog"><p>${esc(text)}</p><div class="row end"><button class="btn primary" data-act="modalNo">OK</button></div></div>`;
  }
  closeModal() { this.modal.hidden = true; this.modal.innerHTML = ''; }

  // ------------------------------------------------------------------ actions
  act(a, d) {
    const app = this.app, p = this.profile;
    const result = (r, okText) => { if (r.ok) { app.audio.play('pickup'); if (okText) app.toast(okText); } else this.notify(r.reason); this.refresh(); };
    switch (a) {
      // from the results screen the match is still alive: end it properly so its map is not left behind the menu
      case 'home': return app.match ? app.quitMatch() : this.show('home');
      case 'modes': return this.show('modes');
      case 'chars': return this.show('chars', { id: p.selected });
      case 'viewChar': return this.show('chars', { id: d.id });
      case 'abilities': return this.show('abilities');
      case 'shop': return this.show('shop');
      case 'pass': return this.show('pass');
      case 'challenges': return this.show('challenges');
      case 'ranking': return this.show('ranking');
      case 'settings': return this.show('settings', {});
      case 'pickMode': p.data.lastMode = d.mode; p.persist(); return d.stay ? this.refresh() : this.show('home');
      case 'pickTheme': p.data.lastTheme = d.theme; p.persist(); return this.refresh();
      case 'pickDiff': p.data.difficulty = d.diff; p.persist(); return this.refresh();
      case 'play': return app.startMatch({ mode: p.data.lastMode });
      case 'train': return app.startMatch({ mode: 'training', character: d.id });
      case 'selectChar': p.select(d.id); app.toast(`${getDef(d.id).name} selecionado`); return this.refresh();
      case 'equip': p.equipSkin(d.id, d.skin); app.menuScene.setCharacter(d.id, d.skin); return this.refresh();
      case 'previewSkin': app.menuScene.setCharacter(d.id, d.skin); return;
      case 'anim': app.menuScene.play(d.name); return;
      case 'upgrade': {
        const cost = p.upgradeCost(d.id);
        return this.confirm(`Evoluir ${getDef(d.id).name} para o nível ${p.char(d.id).level + 1} por ${fmt(cost)} moedas?`, () => {
          const r = p.upgrade(d.id);
          result(r, r.ultUnlocked ? `Suprema desbloqueada: ${getDef(d.id).ultimate.name}!` : `${getDef(d.id).name} agora é nível ${r.level}`);
          if (r.ok) app.menuScene.play('victory');
        });
      }
      case 'unlock': return this.confirm(`Desbloquear ${getDef(d.id).name} por ${price(getDef(d.id).unlock)}?`, () => result(p.unlockCharacter(d.id), `${getDef(d.id).name} desbloqueado!`));
      case 'buySkin': {
        const s = getSkin(d.id, d.skin);
        return this.confirm(`Comprar ${s.name} por ${price(s.price)}?`, () => result(p.buySkin(d.id, d.skin), `${s.name} é sua!`));
      }
      case 'exchange': return this.confirm(`Trocar ${d.gems} gemas por moedas?`, () => { const ok = p.exchange(+d.gems); result({ ok, reason: 'Gemas insuficientes' }, 'Troca feita'); });
      case 'claimPass': if (p.claimPass(+d.tier)) app.audio.play('pickup'); return this.refresh();
      case 'claimChallenge': if (p.claimChallenge(d.id)) app.audio.play('pickup'); return this.refresh();
      case 'charTab': return this.show('chars', { id: d.id, tab: d.tab });
      case 'shopTab': return this.show('shop', { tab: d.tab, hero: this.data?.hero });
      case 'shopPick': return this.show('shop', { ...this.data, tab: d.tab, pickId: d.id, pickSkin: d.skin });
      case 'shopHero': return this.show('shop', { ...this.data, hero: d.id, pickId: null, pickSkin: null });
      case 'advSettings': return this.show('settings', { ...this.data, advanced: !this.data.advanced });
      case 'gfx': {
        const g = GFX_PRESETS.find((x) => x.id === d.preset);
        if (!g) throw new Error(`Unknown graphics preset ${d.preset}`);
        app.save.setSetting('quality', g.quality); app.save.setSetting('shadows', g.shadows);
        app.applySetting('resolution', g.resolution);
        return this.refresh();
      }
      case 'setting': {
        const v = d.value === 'true' ? true : d.value === 'false' ? false : d.value;
        app.applySetting(d.field, v);
        return this.refresh();
      }
      case 'selfTest': return app.runSelfTest(this.layer.querySelector('.selftest'));
      case 'modalYes': { const f = this.pending; this.closeModal(); f?.(); return; }
      case 'modalNo': return this.closeModal();
      case 'resume': return app.setPaused(false);
      case 'pauseSettings': return this.show('settings', { inMatch: true });
      case 'restart': return app.startMatch(app.lastMatchOpts);
      case 'quit': return app.quitMatch();
      case 'pickPerk': return app.pickPerk(Number(d.i));
      default: throw new Error(`Unknown action ${a}`);
    }
  }

  /** Sliders and the name field are handled with input events (they update continuously). */
  bindInputs() {
    this.layer.addEventListener('input', (e) => {
      const t = e.target;
      if (t.dataset.slider) {
        t.nextElementSibling.textContent = `${t.value}%`;
        this.app.applySetting(t.dataset.slider, Number(t.value) / 100);
      }
    });
    this.layer.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.name !== undefined) {
        const v = t.value.trim().slice(0, 16);
        if (v) { this.profile.data.name = v; this.profile.persist(); }
      }
    });
  }
}
