// GameModes — rules of every mode. Modes create fighters through the Match, read/write only simulation
// state, and expose status() for the HUD plus hints for bots (botObjective / dangerAt / roamPoint).
import { applyDamage } from '../combat/Damage.js';
import { PLAYABLE } from '../characters/CharacterDefs.js';
import { makeArenaMode } from './ArenaMode.js';

export const MODE_INFO = {
  showdown: { id: 'showdown', name: 'Sobrevivência Solo', layout: 'showdown', desc: '10 lutadores, cristais de força e gás que fecha o mapa. Último de pé vence.', players: '1 vs 9 bots' },
  duo: { id: 'duo', name: 'Sobrevivência em Duplas', layout: 'showdown', desc: '5 duplas. Você renasce enquanto seu parceiro estiver vivo.', players: '5 duplas' },
  domination: { id: 'domination', name: 'Dominação 3x3', layout: 'teams', desc: 'Controle as 3 áreas: cada área dominada soma pontos. 100 pontos vencem.', players: '3 vs 3' },
  crystals: { id: 'crystals', name: 'Caça aos Cristais', layout: 'teams', desc: 'Junte 10 cristais do centro e segure por 15 s. Quem cai derruba os cristais.', players: '3 vs 3' },
  elimination: { id: 'elimination', name: 'Arena de Eliminação', layout: 'teams', desc: 'Sem renascer. Vence a rodada quem eliminar o time rival. Melhor de 3.', players: '3 vs 3' },
  arena: { id: 'arena', name: 'Arena Infinita', layout: 'arena', desc: 'Roguelike: ondas cada vez mais fortes, escolha 1 de 3 melhorias entre elas e enfrente o chefão a cada 5 ondas. Uma vida só.', players: 'solo · ondas' },
  boss: { id: 'boss', name: 'Batalha contra Chefão', layout: 'boss', desc: 'Três heróis contra o TROMBAZORD: fases, ataques sinalizados e recompensa especial.', players: '3 cooperando' },
  training: { id: 'training', name: 'Campo de Treino', layout: 'training', desc: 'Bonecos de treino para testar personagens sem pressão.', players: 'livre' },
};

const BOT_NAMES = ['Faísca', 'Trovão', 'Pipoca', 'Ferrugem', 'Bolota', 'Cometa', 'Rabisco', 'Pimenta', 'Zigue', 'Biruta', 'Tampinha', 'Sopro', 'Gelinho', 'Carvão', 'Mola'];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

class BaseMode {
  constructor(match, opts) {
    this.match = match;
    this.opts = opts;
    this.time = 0;
    this.ended = false;
    this.result = null;
    this.botIndex = 0;
  }
  get sim() { return this.match.sim; }
  get player() { return this.match.player; }

  randomChar(rand) { return PLAYABLE[Math.floor(rand() * PLAYABLE.length)]; }
  botName() { return `BOT ${BOT_NAMES[this.botIndex++ % BOT_NAMES.length]}`; }
  botLevel() {
    const lv = this.opts.level ?? 1;
    return Math.max(1, Math.min(11, lv + ({ easy: -1, normal: 0, hard: 1 }[this.opts.difficulty] ?? 0)));
  }
  finish(result) {
    if (this.ended) return;
    this.ended = true;
    this.result = { mode: this.opts.mode, ...result, time: this.time };
    this.match.onModeEnd(this.result);
  }
  update(dt) { this.time += dt; }
  onEvent() {}
  dangerAt() { return 0; }
  status() { return { title: MODE_INFO[this.opts.mode].name, lines: [] }; }
}

// =====================================================================================================
// Showdown (solo & duo): crystal boxes, power crystals, closing poison gas
// =====================================================================================================
export class ShowdownMode extends BaseMode {
  constructor(match, opts, duo = false) {
    super(match, opts);
    this.duo = duo;
    this.poisonStart = 35; this.poisonEnd = 200;
    this.calmTime = 16; // opening: bots go for crystal boxes before hunting
    this.tick = 0;
    this.placements = []; // team ids in elimination order
  }

  setup(rand) {
    const m = this.match, map = m.map;
    const spawns = [...map.spawns];
    const playerIdx = Math.floor(rand() * spawns.length);
    if (this.duo) {
      // pairs on neighbouring spawns
      // teams on every other ring spawn (≈19 m apart); partners side by side
      for (let t = 0; t < 5; t++) {
        const a = spawns[(playerIdx + t * 2) % 10];
        const l = Math.hypot(a.x, a.z) || 1;
        const b = { x: a.x - (a.z / l) * 1.6, z: a.z + (a.x / l) * 1.6 };
        const team = `team${t}`;
        if (t === 0) m.addPlayer(a, team); else m.addBot(this.randomChar(rand), team, a, this.botName(), this.botLevel());
        m.addBot(this.randomChar(rand), team, b, this.botName(), this.botLevel());
      }
    } else {
      spawns.forEach((s, k) => {
        if (k === playerIdx) m.addPlayer(s, 'team0');
        else m.addBot(this.randomChar(rand), `team${k + 1}`, s, this.botName(), this.botLevel());
      });
    }
    for (const b of map.objectives.crystalBoxes) m.addStructure('crystalBox', 'neutral', b);
    this.sim.respawnEnabled = this.duo;
    for (const f of this.sim.fighters) if (!this.duo) f.canRespawn = false;
    if (this.duo) {
      for (const f of this.sim.fighters) { if (f.def.structure) f.canRespawn = false; else { f.def = { ...f.def, respawn: { delay: 6, immunity: 2 } }; } }
      this.sim.getRespawnPoint = (f) => {
        const mate = this.sim.fighters.find((o) => o !== f && o.team === f.team && o.alive && !o.def.structure);
        return mate ? { x: mate.pos.x + 0.8, z: mate.pos.z } : null;
      };
    }
  }

  safeRect() {
    const b = this.sim.world.bounds;
    const k = Math.max(0, Math.min(1, (this.time - this.poisonStart) / (this.poisonEnd - this.poisonStart)));
    const half = (b.maxX - b.minX) / 2;
    const h = half - (half - 3) * k;
    return { minX: -h, maxX: h, minZ: -h, maxZ: h, shrinking: this.time > this.poisonStart && k < 1, k };
  }

  dangerAt(x, z) {
    if (this.time < this.poisonStart - 4) return 0;
    const r = this.safeRect();
    const m = 1.5;
    if (x < r.minX + m || x > r.maxX - m || z < r.minZ + m || z > r.maxZ - m) return x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ ? 5 : 1;
    return 0;
  }
  safePoint() { return { x: 0, z: 0 }; }
  roamPoint(f, rand) {
    const r = this.safeRect();
    const s = Math.max(2, (r.maxX - r.minX) / 2 - 3);
    return { x: (rand() - 0.5) * 2 * s * 0.8, z: (rand() - 0.5) * 2 * s * 0.8 };
  }

  aliveTeams() {
    const set = new Set();
    for (const f of this.sim.fighters) if (!f.def.structure && f.def.id !== 'turret' && (f.alive || (this.duo && f.canRespawn && this.teamHasAlive(f.team)))) set.add(f.team);
    return set;
  }
  teamHasAlive(team) { return this.sim.fighters.some((f) => f.team === team && f.alive && !f.def.structure); }

  onEvent(type, e) {
    if (type !== 'death') return;
    const f = e.target;
    if (f.def.id === 'crystalBox') { this.sim.addPickup('power', f.pos.x, f.pos.z); return; }
    if (f.def.structure || f.def.id === 'turret') return;
    // drop collected power crystals (at least one if it had any)
    for (let k = 0; k < Math.min(f.power, 6); k++) this.sim.addPickup('power', f.pos.x + Math.cos(k * 2.4) * 0.6, f.pos.z + Math.sin(k * 2.4) * 0.6);
    if (this.duo && this.teamHasAlive(f.team)) return; // partner will bring them back
    if (this.duo) for (const o of this.sim.fighters) if (o.team === f.team) o.canRespawn = false;
    if (!this.placements.includes(f.team)) this.placements.push(f.team);
  }

  update(dt) {
    super.update(dt);
    if (this.ended) return;
    // poison gas
    this.tick += dt;
    if (this.tick >= 0.5) {
      this.tick -= 0.5;
      const r = this.safeRect();
      const dps = 500 + Math.floor(Math.max(0, this.time - this.poisonStart) / 30) * 250;
      for (const f of this.sim.fighters) {
        if (!f.alive || f.def.structure) continue;
        if (f.pos.x < r.minX || f.pos.x > r.maxX || f.pos.z < r.minZ || f.pos.z > r.maxZ) applyDamage(this.sim, f, dps * 0.5, null, 'poison');
      }
    }
    const teams = this.aliveTeams();
    const total = this.duo ? 5 : 10;
    const playerTeam = this.player.team;
    if (!teams.has(playerTeam)) {
      const place = total - this.placements.indexOf(playerTeam);
      this.finish({ won: false, placement: place, of: total });
    } else if (teams.size <= 1) {
      this.finish({ won: true, placement: 1, of: total });
    }
  }

  status() {
    const r = this.safeRect();
    const teams = this.aliveTeams().size;
    const lines = [`${this.duo ? 'Duplas' : 'Lutadores'} restantes: ${teams}`, `Cristais: ${this.player.power}`];
    let alert = null;
    if (this.time < this.poisonStart) alert = this.poisonStart - this.time < 6 ? `Gás em ${Math.ceil(this.poisonStart - this.time)} s` : null;
    else if (r.shrinking) alert = 'O gás está fechando!';
    const p = this.player.pos;
    if (this.player.alive && (p.x < r.minX || p.x > r.maxX || p.z < r.minZ || p.z > r.maxZ)) alert = 'Você está no gás! Volte para a área segura';
    return { title: MODE_INFO[this.opts.mode].name, timer: this.time, lines, alert, remaining: teams };
  }
}

// =====================================================================================================
// Team modes (3v3)
// =====================================================================================================
class TeamMode extends BaseMode {
  setup(rand) {
    const m = this.match;
    const a = m.map.spawns.filter((s) => s.team === 0), b = m.map.spawns.filter((s) => s.team === 1);
    m.addPlayer(a[1], 'blue');
    m.addBot(this.randomChar(rand), 'blue', a[0], this.botName(), this.botLevel());
    m.addBot(this.randomChar(rand), 'blue', a[2], this.botName(), this.botLevel());
    for (const s of b) m.addBot(this.randomChar(rand), 'red', s, this.botName(), this.botLevel());
    this.bases = { blue: { x: a[1].x, z: a[1].z }, red: { x: b[1].x, z: b[1].z } };
    for (const f of this.sim.fighters) f.def = { ...f.def, respawn: { delay: 4, immunity: 2 } };
    this.sim.getRespawnPoint = (f) => this.bases[f.team];
  }
  roamPoint(f, rand) { return { x: (rand() - 0.5) * 10, z: (rand() - 0.5) * 8 }; }
  enemyTeam(t) { return t === 'blue' ? 'red' : 'blue'; }
}

export class DominationMode extends TeamMode {
  setup(rand) {
    super.setup(rand);
    this.zones = this.match.map.objectives.zones.map((z) => ({ x: z.x, z: z.z, radius: 2.3, value: 0, owner: null }));
    this.score = { blue: 0, red: 0 };
    this.limit = 100; this.duration = 150;
  }
  update(dt) {
    super.update(dt);
    if (this.ended) return;
    for (const z of this.zones) {
      let blue = 0, red = 0;
      for (const f of this.sim.fighters) {
        if (!f.alive || f.def.structure) continue;
        if (dist(f.pos, z) <= z.radius) { if (f.team === 'blue') blue++; else if (f.team === 'red') red++; }
      }
      if (blue && !red) z.value = Math.min(1, z.value + dt * 0.3 * blue);
      else if (red && !blue) z.value = Math.max(-1, z.value - dt * 0.3 * red);
      const prev = z.owner;
      z.owner = z.value >= 1 ? 'blue' : z.value <= -1 ? 'red' : (z.owner === 'blue' && z.value > 0) || (z.owner === 'red' && z.value < 0) ? z.owner : null;
      if (z.owner !== prev && z.owner) this.match.events.emit('zoneCaptured', { zone: z, team: z.owner });
      if (z.owner) this.score[z.owner] += dt;
    }
    const s = this.score;
    if (s.blue >= this.limit || s.red >= this.limit || this.time >= this.duration) {
      const won = s.blue > s.red, draw = Math.floor(s.blue) === Math.floor(s.red);
      this.finish({ won: won && !draw, draw, score: `${Math.floor(s.blue)} x ${Math.floor(s.red)}` });
    }
  }
  botObjective(f) {
    const mine = f.team;
    let best = null, bd = Infinity;
    for (const z of this.zones) {
      const need = z.owner !== mine ? 1 : 0;
      const d = dist(f.pos, z) - need * 8;
      if (d < bd) { bd = d; best = z; }
    }
    if (!best) return null;
    return { x: best.x, z: best.z, radius: best.radius, priority: best.owner === mine ? 1 : 2, hold: true };
  }
  status() {
    return {
      title: MODE_INFO.domination.name, timer: Math.max(0, this.duration - this.time), countdown: true,
      score: { blue: Math.floor(this.score.blue), red: Math.floor(this.score.red) },
      lines: [`Áreas: ${this.zones.map((z) => (z.owner === 'blue' ? 'Azul' : z.owner === 'red' ? 'Vermelho' : 'Livre')).join(' · ')}`],
    };
  }
}

export class CrystalHuntMode extends TeamMode {
  setup(rand) {
    super.setup(rand);
    this.center = this.match.map.objectives.center;
    this.spawnTimer = 3; this.goal = 10; this.hold = 15; this.countdown = null; this.leader = null;
  }
  teamGems(t) { return this.sim.fighters.reduce((n, f) => n + (f.team === t && f.alive ? f.carried : 0), 0); }
  onEvent(type, e) {
    if (type === 'death' && e.target.carried > 0) {
      const f = e.target;
      for (let k = 0; k < f.carried; k++) this.sim.addPickup('gem', f.pos.x + Math.cos(k * 1.7) * 0.8, f.pos.z + Math.sin(k * 1.7) * 0.8);
      f.carried = 0;
    }
  }
  update(dt) {
    super.update(dt);
    if (this.ended) return;
    this.spawnTimer -= dt;
    const onGround = this.sim.pickups.filter((p) => p.type === 'gem').length;
    if (this.spawnTimer <= 0 && onGround < 12) { this.spawnTimer = 6; this.sim.addPickup('gem', this.center.x + (Math.random() - 0.5), this.center.z + (Math.random() - 0.5)); }
    const blue = this.teamGems('blue'), red = this.teamGems('red');
    const leader = blue >= this.goal && blue > red ? 'blue' : red >= this.goal && red > blue ? 'red' : null;
    if (leader !== this.leader) { this.leader = leader; this.countdown = leader ? this.hold : null; }
    if (this.countdown !== null) {
      this.countdown -= dt;
      if (this.countdown <= 0) this.finish({ won: leader === 'blue', score: `${blue} x ${red}` });
    }
    if (this.time > 240) this.finish({ won: blue > red, draw: blue === red, score: `${blue} x ${red}` });
  }
  botObjective(f) {
    const myGems = this.teamGems(f.team);
    if (this.leader === f.team && f.carried > 0) return { ...this.bases[f.team], radius: 2, priority: 3, hold: true };
    if (f.carried >= 4 && myGems >= this.goal - 2) return { ...this.bases[f.team], radius: 2, priority: 2, hold: true };
    const gem = this.sim.pickups.filter((p) => p.type === 'gem').sort((a, b) => dist(f.pos, a) - dist(f.pos, b))[0];
    if (gem) return { x: gem.x, z: gem.z, radius: 0.3, priority: 2 };
    return { x: this.center.x, z: this.center.z, radius: 2.5, priority: 1, hold: true };
  }
  status() {
    const blue = this.teamGems('blue'), red = this.teamGems('red');
    return {
      title: MODE_INFO.crystals.name, timer: this.time, score: { blue, red },
      lines: [`Seus cristais: ${this.player.carried}`], alert: this.countdown !== null ? `${this.leader === 'blue' ? 'Seu time' : 'Time rival'} vence em ${Math.ceil(this.countdown)} s` : null,
    };
  }
}

export class EliminationMode extends TeamMode {
  setup(rand) {
    super.setup(rand);
    this.rounds = { blue: 0, red: 0 }; this.round = 1; this.between = 0; this.roundTime = 0;
    this.spawnsOf = new Map(this.sim.fighters.map((f) => [f.id, { ...f.spawn }]));
    this.sim.respawnEnabled = false;
  }
  dangerAt(x, z) {
    if (this.roundTime < 60) return 0;
    const b = this.sim.world.bounds, k = Math.min(1, (this.roundTime - 60) / 40);
    const hx = (b.maxX - b.minX) / 2 * (1 - 0.7 * k), hz = (b.maxZ - b.minZ) / 2 * (1 - 0.7 * k);
    return Math.abs(x) > hx || Math.abs(z) > hz ? 5 : 0;
  }
  update(dt) {
    super.update(dt);
    if (this.ended) return;
    if (this.between > 0) {
      this.between -= dt;
      if (this.between <= 0) this.resetRound();
      return;
    }
    this.roundTime += dt;
    if (this.roundTime > 60 && Math.floor(this.roundTime * 2) !== Math.floor((this.roundTime - dt) * 2)) {
      for (const f of this.sim.fighters) if (f.alive && this.dangerAt(f.pos.x, f.pos.z) > 0) applyDamage(this.sim, f, 600, null, 'poison');
    }
    const alive = (t) => this.sim.fighters.some((f) => f.team === t && f.alive && !f.def.structure);
    const b = alive('blue'), r = alive('red');
    if (!b || !r) {
      const w = b ? 'blue' : r ? 'red' : null;
      if (w) this.rounds[w]++;
      this.match.events.emit('roundEnd', { winner: w, rounds: { ...this.rounds }, round: this.round });
      if (this.rounds.blue >= 2 || this.rounds.red >= 2) this.finish({ won: this.rounds.blue >= 2, score: `${this.rounds.blue} x ${this.rounds.red}` });
      else { this.between = 3; this.round++; }
    }
  }
  resetRound() {
    this.roundTime = 0;
    for (const f of [...this.sim.fighters]) {
      if (f.def.id === 'turret') { this.sim.removeFighter(f); continue; }
      const s = this.spawnsOf.get(f.id);
      const wasDead = !f.alive;
      f.resetForRespawn(s.x, s.z);
      f.superCharge = 0;
      this.match.events.emit('spawn', { fighter: f, first: false, wasDead });
    }
    this.sim.zones.length = 0;
    this.sim.projectiles.clear();
    this.match.events.emit('roundStart', { round: this.round });
  }
  status() {
    return {
      title: MODE_INFO.elimination.name, timer: this.roundTime, score: this.rounds,
      lines: [`Rodada ${this.round} · melhor de 3`], alert: this.between > 0 ? `Próxima rodada em ${Math.ceil(this.between)} s` : this.roundTime > 55 && this.roundTime < 60 ? 'A arena vai fechar!' : null,
    };
  }
}

// =====================================================================================================
// Boss battle
// =====================================================================================================
export class BossMode extends BaseMode {
  setup(rand) {
    const m = this.match;
    const sp = m.map.spawns;
    m.addPlayer(sp[1], 'heroes');
    m.addBot(this.randomChar(rand), 'heroes', sp[0], this.botName(), this.botLevel());
    m.addBot(this.randomChar(rand), 'heroes', sp[2], this.botName(), this.botLevel());
    const hpMul = { easy: 0.7, normal: 1, hard: 1.4 }[this.opts.difficulty] ?? 1;
    this.boss = m.addBossFighter(m.map.objectives.boss, hpMul);
    for (const f of this.sim.fighters) if (f !== this.boss) f.def = { ...f.def, respawn: { delay: 7, immunity: 2 } };
    this.boss.canRespawn = false;
    this.sim.getRespawnPoint = () => sp[1];
    this.duration = 210;
  }
  update(dt) {
    super.update(dt);
    if (this.ended) return;
    if (!this.boss.alive) this.finish({ won: true, bossDefeated: true });
    else if (!this.sim.fighters.some((f) => f.team === 'heroes' && f.alive && !f.def.structure)) this.finish({ won: false });
    else if (this.time >= this.duration) this.finish({ won: false, timeout: true });
  }
  botObjective(f) { return this.boss.alive ? { x: this.boss.pos.x, z: this.boss.pos.z, radius: f.def.preferredRange + 1.5, priority: 1 } : null; }
  roamPoint() { return { ...this.boss.pos }; }
  status() {
    return { title: MODE_INFO.boss.name, timer: Math.max(0, this.duration - this.time), countdown: true, boss: this.boss, lines: [`Fase ${this.match.bossBrain?.phase ?? 1} de 3`] };
  }
}

// =====================================================================================================
// Training ground
// =====================================================================================================
export class TrainingMode extends BaseMode {
  setup() {
    const m = this.match, map = m.map;
    m.addPlayer(map.playerSpawn, 'player');
    this.dummies = map.dummies.map((d, i) => {
      const f = m.addStructureLike('dummy', 'dummies', d, `Boneco ${i + 1}`);
      f.patrol = d.patrol ? { ...d.patrol, toB: true } : null;
      f.yaw = Math.PI;
      return f;
    });
  }
  update(dt) {
    super.update(dt);
    for (const d of this.dummies) {
      if (!d.patrol || !d.alive) continue;
      const tx = d.patrol.toB ? d.patrol.bx : d.patrol.ax, tz = d.patrol.toB ? d.patrol.bz : d.patrol.az;
      const dx = tx - d.pos.x, dz = tz - d.pos.z, l = Math.hypot(dx, dz);
      if (l < 0.3) d.patrol.toB = !d.patrol.toB;
      this.sim.setCommand(d.id, { moveX: l > 0 ? dx / l : 0, moveZ: l > 0 ? dz / l : 0 });
    }
  }
  status() { return { title: MODE_INFO.training.name, timer: this.time, lines: ['Teste ataques, especial (Espaço), E e Q'] }; }
}

let ArenaMode = null;
export function createMode(match, opts) {
  switch (opts.mode) {
    case 'showdown': return new ShowdownMode(match, opts, false);
    case 'duo': return new ShowdownMode(match, opts, true);
    case 'domination': return new DominationMode(match, opts);
    case 'crystals': return new CrystalHuntMode(match, opts);
    case 'elimination': return new EliminationMode(match, opts);
    case 'boss': return new BossMode(match, opts);
    case 'arena': return new (ArenaMode ??= makeArenaMode(BaseMode, MODE_INFO))(match, opts);
    case 'training': return new TrainingMode(match, opts);
    default: throw new Error(`Unknown mode ${opts.mode}`);
  }
}
