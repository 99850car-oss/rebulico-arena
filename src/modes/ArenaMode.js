// Arena Infinita — roguelike survival. Waves of bots that grow stronger; after every cleared wave the
// player picks 1 of 3 upgrades (they stack for the rest of the run); every 5th wave brings the boss.
// One life: the run ends when the hero falls, and the score is the number of waves cleared.
import { applyDamage, heal } from '../combat/Damage.js';
import { PLAYABLE, getDef } from '../characters/CharacterDefs.js';

/** Upgrades. `apply` changes the player's fighter (its def is copied first, never shared). */
export const PERKS = [
  { id: 'hp', name: 'Couraça', icon: '❤', desc: '+20% de vida máxima.', max: 6,
    apply: (f) => { const extra = Math.round(f.maxHp * 0.2); f.maxHp += extra; f.hp += extra; } },
  { id: 'dmg', name: 'Fúria', icon: '✊', desc: '+15% de dano em tudo.', max: 6, apply: (f) => { f.damageMul += 0.15; } },
  { id: 'speed', name: 'Tênis Turbo', icon: '⚡', desc: '+10% de velocidade de movimento.', max: 4, apply: (f) => { f.def.speed *= 1.1; } },
  { id: 'reload', name: 'Gatilho Leve', icon: '↻', desc: 'Munição recarrega 20% mais rápido.', max: 4,
    apply: (f) => { f.def.ammo = { ...f.def.ammo, reloadTime: f.def.ammo.reloadTime * 0.8 }; } },
  { id: 'ammo', name: 'Bolsos Fundos', icon: '▮', desc: '+1 de munição.', max: 2,
    apply: (f) => { f.def.ammo = { ...f.def.ammo, max: f.def.ammo.max + 1 }; f.ammo += 1; } },
  { id: 'super', name: 'Carga Rápida', icon: '★', desc: 'O especial enche 35% mais rápido.', max: 3,
    apply: (f) => { f.def.superCharge = { ...f.def.superCharge, damageToFill: f.def.superCharge.damageToFill * 0.65 }; } },
  { id: 'regen', name: 'Fôlego', icon: '✚', desc: 'Regenera 60% mais rápido e começa antes.', max: 3,
    apply: (f) => { f.def.regen = { delay: Math.max(0.6, f.def.regen.delay - 0.8), perSecond: f.def.regen.perSecond * 1.6 }; } },
  { id: 'vamp', name: 'Vampiro', icon: '♥', desc: 'Cura 10% do dano que você causa.', max: 3, apply: () => {} },
  { id: 'shield', name: 'Barreira', icon: '◆', desc: 'Começa cada onda com escudo de 30% da vida.', max: 3, apply: () => {} },
  { id: 'range', name: 'Mira Longa', icon: '➶', desc: '+12% de alcance do ataque.', max: 3,
    apply: (f) => {
      const a = f.def.attack;
      f.def.attack = { ...a, range: (a.range ?? 6) * 1.12, ...(a.aimRange ? { aimRange: a.aimRange * 1.12 } : {}) };
    } },
  { id: 'thorns', name: 'Espinhos', icon: '✷', desc: 'Quem te acerta leva 25% do dano de volta.', max: 3, apply: () => {} },
  { id: 'snack', name: 'Lanche', icon: '◉', desc: 'Cura total agora e +8% de vida máxima.', max: 99,
    apply: (f) => { f.maxHp += Math.round(f.maxHp * 0.08); f.hp = f.maxHp; } },
];
const PERK = Object.fromEntries(PERKS.map((p) => [p.id, p]));

/** Builds the class once BaseMode is known (avoids a circular import with Modes.js). */
export function makeArenaMode(BaseMode, MODE_INFO) {
  return class Arena extends BaseMode {
    setup(rand) {
      const m = this.match, map = m.map;
      this.rand = rand;
      m.addPlayer(map.spawns[0], 'player');
      this.sim.respawnEnabled = false;
      this.sim.getRespawnPoint = () => map.spawns[0];
      this.wave = 0;
      this.cleared = 0;
      this.bossKills = 0;
      this.perks = {};             // id -> stacks
      this.state = 'countdown';    // countdown → fight → clear → choice → countdown …
      this.stateTime = 2.5;
      this.enemies = [];
      this.boss = null;
      this.choice = null;
      // floor tiles far enough from the centre to spawn enemies on
      this.spawnTiles = [];
      for (let j = 1; j < map.h - 1; j++) for (let i = 1; i < map.w - 1; i++) {
        if (map.tiles[j][i] !== '.') continue;
        const x = map.ox + i + 0.5, z = map.oz + j + 0.5;
        if (Math.hypot(x, z) > 8) this.spawnTiles.push({ x, z });
      }
      // upgrade hooks
      m.events.on('damage', (e) => {
        const p = this.player;
        if (e.source === p && e.target !== p && this.perks.vamp) heal(this.sim, p, e.amount * 0.1 * this.perks.vamp);
        if (e.target === p && e.source && e.source !== p && e.source.alive && this.perks.thorns && e.kind !== 'thorns') {
          applyDamage(this.sim, e.source, e.amount * 0.25 * this.perks.thorns, null, 'thorns');
        }
      });
    }

    get awaitingChoice() { return this.state === 'choice'; }

    /** Waves: more enemies, higher levels and extra stats as the run goes on. Every 5th wave: the boss. */
    spawnWave() {
      this.wave++;
      const w = this.wave, m = this.match, p = this.player;
      const level = Math.min(11, 1 + Math.floor((w - 1) / 2));
      const over = Math.max(0, w - 10);  // past level 11 enemies keep getting tougher
      const count = w % 5 === 0 ? 1 + Math.floor(w / 10) : Math.min(7, 1 + Math.ceil(w * 0.5));
      const ramp = Math.min(1, 0.45 + 0.09 * w); // early waves are softer: full strength from wave 6
      const far = this.spawnTiles.filter((t) => Math.hypot(t.x - p.pos.x, t.z - p.pos.z) > 7);
      const pool = far.length ? far : this.spawnTiles;
      this.enemies = [];
      for (let k = 0; k < count; k++) {
        const s = pool[Math.floor(this.rand() * pool.length)];
        const id = PLAYABLE[Math.floor(this.rand() * PLAYABLE.length)];
        const elite = w >= 3 && k === 0 && w % 5 !== 0 && this.rand() < 0.5 + w * 0.03;
        const f = m.addBot(id, 'horde', s, elite ? `ELITE ${getDef(id).name}` : this.botName(), level);
        const hpMul = ramp * (1 + over * 0.1) * (elite ? 1.6 : 1);
        f.maxHp = f.hp = Math.round(f.maxHp * hpMul);
        f.damageMul *= ramp * (1 + over * 0.06) * (elite ? 1.25 : 1);
        f.elite = elite;
        f.invulnTimer = 1;
        f.def = { ...f.def, regen: { delay: Infinity, perSecond: 0 } }; // enemies never regenerate in the arena
        f.noHeal = true;                                                 // …nor heal with abilities
        this.enemies.push(f);
      }
      if (w % 5 === 0) {
        const hpMul = 0.09 + 0.035 * (w / 5) + over * 0.01;
        this.boss = m.addBossFighter({ x: 0, z: -7 }, hpMul);
        this.boss.canRespawn = false;
        this.boss.def = { ...this.boss.def, regen: { delay: Infinity, perSecond: 0 } };
        this.boss.noHeal = true;
        this.boss.damageMul = 0.55 + 0.08 * (w / 5);
        this.enemies.push(this.boss);
      }
      const shield = this.perks.shield ?? 0;
      if (shield) { p.shield.hp = Math.round(p.maxHp * 0.3 * shield); p.shield.timer = 12; }
      m.events.emit('waveStart', { wave: w, boss: w % 5 === 0 });
    }

    /** Called by the HUD/screens (or automatically for a bot-controlled player). */
    choosePerk(index) {
      if (this.state !== 'choice') return;
      const perk = PERK[this.choice[index]?.id ?? this.choice[0].id];
      this.player.def = { ...this.player.def };
      perk.apply(this.player);
      this.perks[perk.id] = (this.perks[perk.id] ?? 0) + 1;
      heal(this.sim, this.player, this.player.maxHp * 0.4);
      this.choice = null;
      this.state = 'countdown';
      this.stateTime = 2.5;
      this.match.events.emit('perkChosen', { perk: perk.id, stacks: this.perks[perk.id] });
    }

    offerPerks() {
      const avail = PERKS.filter((p) => (this.perks[p.id] ?? 0) < p.max);
      const picks = [];
      while (picks.length < 3 && avail.length) picks.push(avail.splice(Math.floor(this.rand() * avail.length), 1)[0]);
      this.choice = picks.map((p) => ({ id: p.id, name: p.name, icon: p.icon, desc: p.desc, stacks: this.perks[p.id] ?? 0 }));
      this.state = 'choice';
      this.match.events.emit('perkChoice', { options: this.choice, wave: this.wave });
    }

    removeFallen() {
      for (const f of this.enemies) {
        if (f.alive) continue;
        if (f === this.boss) { this.bossKills++; this.boss = null; this.match.bossBrain = null; }
        const i = this.match.brains.findIndex((b) => b.f === f);
        if (i >= 0) this.match.brains.splice(i, 1);
        f.removeAt ??= this.time + 1.2;   // let the knock-out animation play
      }
      for (const f of this.enemies) if (!f.alive && this.time >= f.removeAt) this.sim.removeFighter(f);
      this.enemies = this.enemies.filter((f) => f.alive || this.time < f.removeAt);
    }

    update(dt) {
      super.update(dt);
      if (this.ended) return;
      this.removeFallen();
      if (!this.player.alive) {
        this.finish({ won: false, wave: this.wave, cleared: this.cleared, bossKills: this.bossKills, score: `Onda ${this.wave}` });
        return;
      }
      this.stateTime -= dt;
      if (this.state === 'countdown' && this.stateTime <= 0) { this.spawnWave(); this.state = 'fight'; }
      else if (this.state === 'fight' && !this.enemies.some((f) => f.alive)) {
        this.cleared = this.wave;
        this.state = 'clear'; this.stateTime = 1.4;
        this.match.events.emit('waveClear', { wave: this.wave });
      } else if (this.state === 'clear' && this.stateTime <= 0) this.offerPerks();
    }

    botObjective(f) { return f.team === 'horde' && this.player.alive ? { x: this.player.pos.x, z: this.player.pos.z, radius: f.def.preferredRange ?? 5, priority: 0.6 } : null; }
    roamPoint() { return { x: this.player.pos.x, z: this.player.pos.z }; }

    status() {
      const left = this.enemies.filter((f) => f.alive).length;
      const owned = Object.entries(this.perks).map(([id, n]) => `${PERK[id].icon}${n > 1 ? n : ''}`).join(' ');
      return {
        title: MODE_INFO.arena.name, timer: this.time,
        boss: this.boss?.alive ? this.boss : null,
        lines: [this.wave ? `Onda ${this.wave} · ${left} inimigo${left === 1 ? '' : 's'}` : 'Prepare-se!', owned].filter(Boolean),
        alert: this.state === 'countdown' ? ((this.wave + 1) % 5 === 0 ? `CHEFÃO na onda ${this.wave + 1}!` : `Onda ${this.wave + 1} em ${Math.ceil(this.stateTime)} s`)
          : this.state === 'clear' ? `Onda ${this.wave} vencida!` : null,
      };
    }
  };
}
