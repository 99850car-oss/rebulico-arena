// Core/MatchLogic — one match without any rendering: map, collision, simulation, mode rules and bots.
// The browser wraps it with views (Match.js); tests run it headless in Node.
import { EventBus } from './EventBus.js';
import { CombatSimulation, SIM_DT } from '../combat/CombatSimulation.js';
import { Fighter } from '../characters/Fighter.js';
import { getDef, makeDef, ULT_UNLOCK_LEVEL } from '../characters/CharacterDefs.js';
import { generateMap, buildWorldFromTiles, clearDestroyedTile, attachMapHelpers } from '../maps/MapGen.js';
import { TRAINING_GROUND, buildCollisionWorld } from '../maps/TrainingGroundData.js';
import { NavGrid } from '../ai/NavGrid.js';
import { BotBrain } from '../ai/BotBrain.js';
import { BossBrain } from '../ai/BossBrain.js';
import { createMode, MODE_INFO } from '../modes/Modes.js';
import { SKINS } from '../characters/Skins.js';

export class MatchLogic {
  /**
   * @param {{mode:string, theme?:string, character:string, level?:number, skin?:string, difficulty?:string,
   *          playerName?:string, ultUnlocked?:boolean, playerIsBot?:boolean, seed?:number}} opts
   */
  constructor(opts) {
    this.opts = { theme: 'desert', level: 1, skin: 'default', difficulty: 'normal', playerName: 'Você', seed: Date.now() & 0xffff, ...opts };
    this.rand = seeded(this.opts.seed);
    const info = MODE_INFO[this.opts.mode];
    if (!info) throw new Error(`Unknown mode ${this.opts.mode}`);
    this.events = new EventBus();
    if (info.layout === 'training') {
      this.map = { ...TRAINING_GROUND, theme: 'training', layout: 'training', tiles: null };
      this.world = buildCollisionWorld(TRAINING_GROUND);
      this.tileMap = null;
    } else {
      this.map = generateMap(this.opts.theme, info.layout);
      this.world = buildWorldFromTiles(this.map);
      this.tileMap = this.map;
    }
    this.sim = new CombatSimulation(this.world, this.events, this.tileMap);
    this.nav = this.tileMap ? new NavGrid(this.tileMap, this.world) : null;
    this.brains = [];
    this.bossBrain = null;
    this.player = null;
    this.result = null;
    this.onEnd = null;
    this.mode = createMode(this, this.opts);
    // keep tiles (bushes / nav) in sync with destroyed obstacles; forward events to the mode
    this.events.on('obstaclesDestroyed', (e) => { if (this.tileMap) for (const c of e.colliders) clearDestroyedTile(this.tileMap, c.id); });
    this.events.on('death', (e) => this.mode.onEvent('death', e));
    this.opts.beforeSetup?.(this);
    this.mode.setup(this.rand);
    this.acc = 0;
  }

  addPlayer(spawn, team) {
    const o = this.opts;
    const f = new Fighter(makeDef(o.character, o.level), { team, x: spawn.x, z: spawn.z, isPlayer: true, name: o.playerName, skin: o.skin });
    f.ultUnlocked = o.ultUnlocked ?? o.level >= ULT_UNLOCK_LEVEL;
    f.yaw = Math.atan2(-spawn.x, -spawn.z) || Math.PI;
    this.player = this.sim.addFighter(f);
    if (o.playerIsBot) this.brains.push(new BotBrain(this.sim, f, this.nav, o.difficulty, this.mode));
    return f;
  }

  addBot(charId, team, spawn, name, level = 1) {
    // bots dress up too: half default, the rest a themed skin or a random costume
    const r = this.rand(), costumes = (SKINS[charId] ?? []).filter((s) => s.costume);
    const skin = r < 0.5 || !costumes.length ? 'default' : r < 0.65 ? 'themed' : costumes[Math.floor(this.rand() * costumes.length)].id;
    const f = new Fighter(makeDef(charId, level), { team, x: spawn.x, z: spawn.z, isBot: true, name, skin });
    f.ultUnlocked = level >= ULT_UNLOCK_LEVEL;
    f.yaw = Math.atan2(-spawn.x, -spawn.z);
    this.sim.addFighter(f);
    this.brains.push(new BotBrain(this.sim, f, this.nav, this.opts.difficulty, this.mode));
    return f;
  }

  addStructure(defId, team, pos) {
    const f = new Fighter(getDef(defId), { team, x: pos.x, z: pos.z });
    f.canRespawn = false;
    return this.sim.addFighter(f);
  }

  addStructureLike(defId, team, pos, name) {
    return this.sim.addFighter(new Fighter(getDef(defId), { team, x: pos.x, z: pos.z, name }));
  }

  addBossFighter(pos, hpMul = 1) {
    const d = getDef('boss');
    const f = new Fighter({ ...d, maxHp: Math.round(d.maxHp * hpMul) }, { team: 'boss', x: pos.x, z: pos.z, name: d.name });
    f.yaw = 0;
    this.sim.addFighter(f);
    this.bossBrain = new BossBrain(this.sim, f, this.opts.difficulty);
    return f;
  }

  onModeEnd(result) {
    this.result = result;
    this.onEnd?.(result);
  }

  /** One fixed simulation step: bots decide, the world advances, mode rules apply. */
  fixedStep() {
    // Arena Infinita: the world waits while the player picks an upgrade (a bot player picks at once)
    if (this.mode.awaitingChoice) {
      if (this.opts.playerIsBot) this.mode.choosePerk(Math.floor(this.rand() * 3));
      else return;
    }
    for (const b of this.brains) b.update(SIM_DT);
    this.bossBrain?.update(SIM_DT);
    this.sim.step(SIM_DT);
    this.mode.update(SIM_DT);
  }

  /** Advance by real time; returns the interpolation factor for rendering. */
  advance(dt) {
    this.acc += dt;
    let n = 0;
    while (this.acc >= SIM_DT && n < 5) { this.fixedStep(); this.acc -= SIM_DT; n++; }
    if (n === 5) this.acc = 0;
    return this.acc / SIM_DT;
  }

  dispose() {
    this.sim.dispose();
    this.events.clear();
    this.brains.length = 0;
  }
}

export function seeded(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export { attachMapHelpers };
