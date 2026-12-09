// Core/Match — one playable match in the browser: wraps MatchLogic (rules, bots, simulation) with
// rendering (map, fighters, effects, HUD), the camera and the local player's controls.
import * as THREE from 'three';
import { MatchLogic } from './MatchLogic.js';
import { SIM_DT } from '../combat/CombatSimulation.js';
import { FighterView } from '../characters/FighterView.js';
import { DummyView } from '../characters/DummyView.js';
import { TurretView, CrystalBoxView } from '../characters/StructureViews.js';
import { MapView } from '../maps/MapView.js';
import { TrainingGroundView } from '../maps/TrainingGround.js';
import { Effects } from '../effects/Effects.js';
import { WorldFx } from '../effects/WorldFx.js';
import { AimIndicator } from '../interface/AimIndicator.js';
import { skinFx, skinFxTheme } from '../characters/Skins.js';
import { MODE_INFO } from '../modes/Modes.js';

const SHELL_HEIGHT = 0.78;

export class Match {
  constructor(app, opts) {
    this.app = app;
    this.opts = opts;
    const scene = (this.scene = new THREE.Scene());
    app.stage.attachLights(scene);
    this.effects = new Effects(scene, { maxParticles: app.particleBudget });
    this.world = new WorldFx(scene, this.effects);
    this.views = new Map();
    this.shellOffsets = new Map();
    this.aiming = false;
    this.specialAiming = false;
    this.ultAiming = false;
    this.aimPoint = new THREE.Vector3();
    this.aimDir = { x: 0, z: -1, d: 4 };
    this.ended = false;
    this.endTimer = 0;
    this.counters = { obstacles: 0, specials: 0 };

    this.logic = new MatchLogic({ ...opts, beforeSetup: (l) => { this.logic = l; this.bindEvents(l.events); } });
    const l = this.logic;
    this.sim = l.sim;
    this.player = l.player;
    this.mapView = l.map.layout === 'training' ? new TrainingGroundView(scene, l.map) : new MapView(scene, l.map, app.stage);
    if (l.map.layout === 'training') { scene.background = new THREE.Color(0x9fdcff); scene.fog = new THREE.Fog(0x9fdcff, 55, 90); app.stage.resetLights(); }
    this.aim = new AimIndicator(scene);
    const mode = l.mode;
    if (opts.mode === 'domination') this.world.setObjectives('domination', mode.zones);
    if (opts.mode === 'crystals') this.world.setObjectives('mine', mode.center);
    if (opts.mode === 'showdown' || opts.mode === 'duo') this.world.setGas(true);
    for (const f of this.sim.fighters) this.createView(f);
    this.app.hud.buildDock(this.player);
    app.rig.setBounds(l.map.bounds);
    app.rig.snapTo(this.player.pos.x, this.player.pos.z);
    l.onEnd = (r) => this.onEnd(r);
    this.app.audio.playMusic(opts.mode === 'training' ? 'menu' : 'battle');
    this.app.hud.toast(MODE_INFO[opts.mode].name, 1.6, 'ready');
  }

  relation(f) {
    if (f === this.player) return 'player';
    if (f.team === 'neutral' || f.def.id === 'dummy') return 'neutral';
    return f.team === this.player.team ? 'ally' : 'enemy';
  }

  createView(f) {
    if (this.views.has(f.id)) return;
    const id = f.def.id, s = this.scene;
    const v = id === 'dummy' ? new DummyView(f, s, this.effects)
      : id === 'turret' ? new TurretView(f, s, this.effects)
        : id === 'crystalBox' ? new CrystalBoxView(f, s, this.effects)
          : new FighterView(f, s, this.effects, this.app.audio);
    this.views.set(f.id, v);
    this.app.hud.addFighter(f, this.relation(f), () => v.height ?? 2.1);
  }

  fxOf(f) { return f ? skinFx(f.def.id, f.skin) : null; }
  themeOf(f) { return f ? skinFxTheme(f.def.id, f.skin) : null; }

  bindEvents(ev) {
    const view = (f) => this.views.get(f?.id);
    const A = this.app.audio, H = this.app.hud, E = this.effects, W = this.world;
    const near = (x, z, r = 14) => Math.hypot(x - this.player.pos.x, z - this.player.pos.z) < r;
    ev.on('spawn', ({ fighter, first }) => {
      if (first) { if (this.player) this.createView(fighter); return; }
      view(fighter)?.onRespawn?.();
      if (fighter === this.player) A.play('spawn');
    });
    // Arena Infinita: pick an upgrade between waves (the world is frozen until a card is chosen)
    ev.on('perkChoice', (e) => this.app.showPerks(e));
    ev.on('waveStart', (e) => { A.play(e.boss ? 'superReady' : 'spawn'); });
    ev.on('despawn', ({ fighter }) => { view(fighter)?.dispose(); this.views.delete(fighter.id); H.removeFighter(fighter.id); });
    ev.on('attackStart', ({ fighter }) => view(fighter)?.onAttackStart?.());
    ev.on('shot', (e) => {
      const v = view(e.fighter);
      if (!v?.onShot) { if (e.projectile) this.shellOffsets.set(e.projectile.uid, new THREE.Vector3(0, 0.5, 0)); return; }
      v.group.updateMatrixWorld(true);
      if (!v.hidden) v.onShot(e);
      if (e.projectile && v.muzzleWorld) {
        const m = v.muzzleWorld;
        this.shellOffsets.set(e.projectile.uid, new THREE.Vector3(m.x - e.projectile.x, m.y - SHELL_HEIGHT, m.z - e.projectile.z));
      }
    });
    ev.on('abilityShot', (e) => {
      const v = view(e.fighter);
      if (e.projectile && v?.muzzleWorld) { v.group.updateMatrixWorld(true); const m = v.muzzleWorld; this.shellOffsets.set(e.projectile.uid, new THREE.Vector3(m.x - e.projectile.x, m.y - SHELL_HEIGHT, m.z - e.projectile.z)); }
    });
    ev.on('reloaded', ({ fighter }) => { if (fighter === this.player) view(fighter)?.onReloaded?.(); });
    ev.on('noAmmo', ({ fighter }) => { if (fighter === this.player) { H.toast('Sem munição!', 0.8, 'warn'); A.play('noAmmo'); } });
    ev.on('damage', (e) => {
      view(e.target)?.onDamaged?.(e);
      const visible = !view(e.target)?.hidden;
      if (visible && (near(e.x, e.z, 16))) {
        H.damageNumber(e.x, e.z, e.amount, e.target === this.player ? 'player' : e.kind, (view(e.target)?.height ?? 2) * 0.9);
        E.hitSparks(e.x, e.z);
        if (e.source === this.player || e.target === this.player) A.play('hit');
      }
    });
    ev.on('heal', (e) => { if (near(e.x, e.z) && e.amount >= 50) H.damageNumber(e.x, e.z, e.amount, 'heal', 2.2); });
    ev.on('death', (e) => {
      view(e.target)?.onDeath?.();
      const theme = this.themeOf(e.target);
      if (theme && near(e.x, e.z, 20) && E.skinFx.death(theme, e.target.pos.x, e.target.pos.z)) view(e.target)?.vanish?.();
      if (near(e.x, e.z, 18)) A.play('ko');
      if (e.target === this.player) {
        const canBack = this.sim.respawnEnabled && this.player.canRespawn;
        H.toast(canBack ? 'Nocauteado! Voltando já' : 'Nocauteado!', 2, 'ko');
      } else if (e.source === this.player && !e.target.def.structure) H.toast(`${e.target.name} derrubado!`, 1.1);
    });
    ev.on('projectileEnd', (e) => {
      this.shellOffsets.delete(e.p.uid);
      const fx = this.fxOf(e.p.owner);
      if (!near(e.x, e.z, 20)) return;
      if (e.style === 'missile') {
        E.bigExplosion(e.x, e.z, e.splashRadius, fx); A.play('bigBoom');
        const d = Math.hypot(e.x - this.player.pos.x, e.z - this.player.pos.z);
        this.app.rig.addShake(Math.max(0.2, 0.7 - d * 0.04));
      } else if (E.skinFx.impact(this.themeOf(e.p.owner), e.x, e.z, e.splashRadius)) {   // themed impact (costumes)
        if (e.splashRadius > 0) A.play('explosion', { volume: 0.7 });
      } else if (e.splashRadius > 0) { E.explosion(e.x, e.z, e.splashRadius, e.p.lob ? 0.5 : SHELL_HEIGHT, fx); A.play('explosion', { volume: 0.7 }); }
      else E.impact(e.style, e.x, e.z, fx);
    });
    ev.on('chain', (e) => E.lightning(e.from, e.to, this.fxOf(e.owner) ?? 0xbff8ff));
    ev.on('specialStart', (e) => view(e.fighter)?.onSpecialStart?.(e));
    ev.on('specialFire', (e) => {
      view(e.fighter)?.onSpecialFire?.(e);
      if (e.fighter === this.player) { this.counters.specials++; this.app.rig.addShake(e.tag === 'ultimate' ? 0.45 : 0.3); }
    });
    ev.on('secondaryUsed', (e) => view(e.fighter)?.onSecondary?.(e));
    ev.on('superReady', (e) => {
      if (e.fighter !== this.player) return;
      H.toast(`${e.fighter.def.special.name} pronto! Segure Espaço`, 1.6, 'ready');
      E.superReadyBurst(e.fighter.pos.x, e.fighter.pos.z); A.play('superReady');
    });
    ev.on('specialNotReady', (e) => { if (e.fighter === this.player) H.toast(`Especial carregando: ${Math.floor(e.fighter.superCharge * 100)}%`, 1.1, 'warn'); });
    ev.on('secondaryNotReady', (e) => { if (e.fighter === this.player) H.toast(`${e.fighter.def.secondary.name}: ${Math.ceil(e.remaining)} s`, 0.9, 'warn'); });
    ev.on('ultLocked', (e) => { if (e.fighter === this.player) H.toast('Suprema bloqueada: evolua o personagem até o nível 7', 1.6); });
    ev.on('ultNotReady', (e) => { if (e.fighter === this.player) H.toast(`Suprema em ${Math.ceil(e.remaining)} s`, 0.9, 'warn'); });
    ev.on('shieldUp', (e) => {});
    ev.on('shieldDown', (e) => view(e.fighter)?.onShieldDown?.(e));
    ev.on('shieldHit', (e) => { view(e.target)?.onShieldHit?.(); if (near(e.x, e.z)) H.damageNumber(e.x, e.z, e.absorbed, 'shield', 2.3); });
    ev.on('obstaclesDestroyed', (e) => {
      for (const c of e.colliders) {
        if (this.mapView.destroyProp(c.id)) { const [a, b] = this.mapView.propColor(c.id); E.debris(c.x, c.z, a, b); }
      }
      if (e.by === this.player) this.counters.obstacles += e.colliders.length;
      if (near(e.x, e.z, 18)) A.play('destroy');
    });
    ev.on('zoneStart', ({ zone }) => { W.addZone(zone); if (near(zone.x, zone.z, 18)) A.play(zone.type === 'heal' ? 'pickup' : 'zap'); });
    ev.on('zoneTick', ({ zone }) => W.zoneTick(zone));
    ev.on('zoneEnd', ({ zone }) => W.removeZone(zone.id));
    ev.on('meteorWarn', (e) => W.warn('circle', { x: e.x, z: e.z, r: e.radius }, e.delay, 0xff6a1a, true));
    ev.on('meteorImpact', (e) => { E.bigExplosion(e.x, e.z, e.radius, this.fxOf(e.owner)); if (near(e.x, e.z, 18)) { A.play('bigBoom'); this.app.rig.addShake(0.35); } });
    ev.on('telegraph', (e) => W.warn(e.shape, e, e.delay, 0xff3b3b));
    ev.on('bossImpact', (e) => { E.bigExplosion(e.x, e.z, e.r * 0.6, 0xff6a3a); A.play('bigBoom'); this.app.rig.addShake(0.4); });
    ev.on('bossPhase', (e) => { H.toast(`TROMBAZORD furioso! Fase ${e.phase}`, 1.8, 'ko'); this.app.rig.addShake(0.8); A.play('ultimate'); view(e.boss)?.onSpecialFire?.({ ability: { kind: 'zone' }, dirX: 0, dirZ: 1, tag: 'special' }); });
    ev.on('quake', (e) => { E.bigExplosion(e.x, e.z, e.radius * 0.7, 0xc8a878); E.ring(e.x, e.z, 0.3, e.radius, 0.4, 0xe9dcc0, 0.06); A.play('punch'); if (near(e.x, e.z)) this.app.rig.addShake(0.5); });
    ev.on('dashHit', (e) => { E.slash(e.x, e.z, Math.random() * 6, 0, this.fxOf(e.fighter) ?? 0xff4fd8, 1.4); A.play('slash'); });
    ev.on('iceWall', (e) => { W.iceWall(e); A.play('pop'); });
    ev.on('iceWallEnd', (e) => W.iceWallEnd(e));
    ev.on('pickupSpawn', ({ pickup }) => W.addPickup(pickup));
    ev.on('pickup', ({ pickup, fighter }) => {
      W.removePickup(pickup.id);
      E.burst(pickup.x, 0.8, pickup.z, 8, { speed: 2, up: 2, life: 0.4, s0: 0.1, s1: 0, color: 0xffffff, color2: pickup.type === 'gem' ? 0xc77dff : 0x5fffa0, drag: 3 });
      if (fighter === this.player) { A.play('pickup'); H.toast(pickup.type === 'gem' ? `Cristais: ${fighter.carried}` : `Força +10% (${fighter.power})`, 0.9); }
    });
    ev.on('zoneCaptured', (e) => H.toast(e.team === this.player.team ? 'Área dominada!' : 'O time rival dominou uma área', 1.2, e.team === this.player.team ? 'ready' : 'warn'));
    ev.on('roundEnd', (e) => H.toast(e.winner === this.player.team ? `Rodada vencida! ${e.rounds.blue} x ${e.rounds.red}` : e.winner ? `Rodada perdida. ${e.rounds.blue} x ${e.rounds.red}` : 'Empate na rodada', 2.4, e.winner === this.player.team ? 'ready' : 'ko'));
    ev.on('roundStart', (e) => { H.toast(`Rodada ${e.round}!`, 1.4, 'ready'); this.world.clear(); this.app.rig.snapTo(this.player.pos.x, this.player.pos.z); });
  }

  // ------------------------------------------------------------------ input
  playerCommand() {
    const p = this.player, input = this.app.input, m = input.mouse;
    if (m.inside) {
      this.app.rig.screenToPlane(m.ndcX, m.ndcY, SHELL_HEIGHT, this.aimPoint);
      const ax = this.aimPoint.x - p.pos.x, az = this.aimPoint.z - p.pos.z;
      const d = Math.hypot(ax, az);
      if (d > 0.2) this.aimDir = { x: ax / d, z: az / d, d };
    }
    let fire = false, special = false, secondary = false, ultimate = false;
    for (const e of input.consume()) {
      if (e.type === 'escape') { this.app.togglePause(); return; }
      if (e.type === 'leftDown' && !this.aiming) fire = true;
      if (e.type === 'rightDown') this.aiming = true;
      if (e.type === 'rightUp' && this.aiming) { this.aiming = false; fire = true; }
      if (e.type === 'rightCancel') this.aiming = false;
      if (e.type === 'key' && e.code === 'Space') { if (p.superCharge >= 1 && p.alive) this.specialAiming = true; else special = true; }
      if (e.type === 'keyUp' && e.code === 'Space' && this.specialAiming) { this.specialAiming = false; special = true; }
      if (e.type === 'key' && e.code === 'KeyQ') { if (p.ultUnlocked && p.ultCooldown <= 0 && p.alive) this.ultAiming = true; else ultimate = true; }
      if (e.type === 'keyUp' && e.code === 'KeyQ' && this.ultAiming) { this.ultAiming = false; ultimate = true; }
      if (e.type === 'keyCancel') { this.specialAiming = false; this.ultAiming = false; }
      if (e.type === 'key' && e.code === 'KeyE') secondary = true;
    }
    // touch controls (phones/tablets): drag a stick to aim, release to use, tap = auto-aim
    const touch = this.app.touch;
    let touchAiming = false;
    if (touch?.enabled) {
      const ablOf = (k) => (k === 'fire' ? p.def.attack : k === 'special' ? p.def.special : p.def.ultimate);
      const reach = (abl) => (abl.kind === 'dashChain' ? abl.searchRange : abl.aimRange ?? abl.range ?? 6);
      const ta = touch.aiming;
      if (this.touchAbilityAim) { this.specialAiming = false; this.ultAiming = false; this.touchAbilityAim = false; }
      if (ta && !ta.cancel) {
        const abl = ablOf(ta.kind);
        this.aimDir = { x: ta.x, z: ta.z, d: Math.max(1.2, ta.k * reach(abl)) };
        if (ta.kind === 'fire') touchAiming = true;
        else if (ta.kind === 'special' && p.superCharge >= 1) { this.specialAiming = true; this.touchAbilityAim = true; }
        else if (ta.kind === 'ultimate' && p.ultUnlocked && p.ultCooldown <= 0) { this.ultAiming = true; this.touchAbilityAim = true; }
      }
      for (const e of touch.consume()) {
        if (e.type === 'pause') { this.app.togglePause(); return; }
        if (e.type === 'secondary') { secondary = true; continue; }
        const abl = ablOf(e.type);
        if (e.aim) this.aimDir = { x: e.aim.x, z: e.aim.z, d: Math.max(1.2, e.aim.k * reach(abl)) };
        else if (abl.zone?.heal) this.aimDir = { ...this.aimDir, d: 0.5 }; // healing garden on yourself
        else this.autoAim(e.type === 'fire' ? reach(abl) * 1.05 : reach(abl), abl);
        if (e.type === 'fire') fire = true;
        if (e.type === 'special') special = true;
        if (e.type === 'ultimate') ultimate = true;
      }
    }
    if (!p.alive || this.ended) { this.aiming = this.specialAiming = this.ultAiming = false; fire = special = secondary = ultimate = false; }
    const tm = touch?.enabled ? touch.move : null;
    const mv = tm && (tm.x || tm.z) ? tm : input.moveVector();
    this.touchAiming = touchAiming;
    const cmd = { moveX: this.ended ? 0 : mv.x, moveZ: this.ended ? 0 : mv.z, aimX: this.aimDir.x * this.aimDir.d, aimZ: this.aimDir.z * this.aimDir.d, aiming: this.aiming || touchAiming };
    if (fire) cmd.fire = true;
    if (special) cmd.special = true;
    if (secondary) cmd.secondary = true;
    if (ultimate) cmd.ultimate = true;
    this.sim.setCommand(p.id, cmd);
  }

  /**
   * Auto-aim target (touch "tap to shoot"): the best enemy the player can see within reach.
   * Enemies in the open beat ones behind walls, real fighters beat boxes/turrets, closer and weaker
   * targets are preferred. Returns the fighter or null.
   */
  findAutoTarget(range, abl = this.player.def.attack) {
    const p = this.player, world = this.sim.world;
    let best = null, bestScore = Infinity;
    for (const f of this.sim.fighters) {
      if (!f.alive || f === p || f.team === p.team || f.airborne) continue;
      const d = Math.hypot(f.pos.x - p.pos.x, f.pos.z - p.pos.z);
      if (d > range + f.radius || !this.sim.canSee(p.team, f)) continue;
      let score = d;
      if (!abl.lob && !world.lineClear(p.pos.x, p.pos.z, f.pos.x, f.pos.z)) score += 4;
      if (f.team === 'neutral') score += 3;
      score -= (1 - f.hp / f.maxHp) * 1.5;
      if (score < bestScore) { bestScore = score; best = f; }
    }
    return best;
  }

  /** Points the aim at the auto-aim target, leading moving targets; with none in reach it shoots where you walk. */
  autoAim(range, abl = this.player.def.attack) {
    const p = this.player;
    const t = this.findAutoTarget(range, abl);
    if (t) {
      let tx = t.pos.x, tz = t.pos.z;
      const d0 = Math.hypot(tx - p.pos.x, tz - p.pos.z);
      if (abl.speed && t.speed > 0.1) { // lead: where the target will be when the shot arrives
        const time = Math.min(0.8, d0 / abl.speed);
        tx += t.vel.x * time * 0.85; tz += t.vel.z * time * 0.85;
      }
      const dx = tx - p.pos.x, dz = tz - p.pos.z, d = Math.hypot(dx, dz) || 1;
      this.aimDir = { x: dx / d, z: dz / d, d: Math.min(d, range) };
      return t;
    }
    const mv = this.app.touch?.move;
    const ml = mv ? Math.hypot(mv.x, mv.z) : 0;
    if (ml > 0.2) this.aimDir = { x: mv.x / ml, z: mv.z / ml, d: Math.min(range, 4) };
    return null;
  }

  // ------------------------------------------------------------------ frame
  frame(dt, paused) {
    const simDt = paused ? 0 : dt;
    if (!paused) this.playerCommand();
    let alpha = 0;
    if (!paused) {
      if (this.ended) {
        // the world keeps animating after the end, bots stop
        this.endTimer += dt;
        if (this.endTimer > 2.6 && !this.resultsShown) { this.resultsShown = true; this.app.showResults(this.result, this.rewards); }
      }
      alpha = this.logic.advance(simDt);
    }
    const p = this.player, team = p.team;
    for (const [id, v] of this.views) {
      const f = v.fighter;
      let vis = 'visible';
      if (f.team !== team && f.team !== 'neutral' && !this.sim.canSee(team, f)) vis = 'hidden';
      else if (f.team === team && (this.sim.map?.isBush(f.pos.x, f.pos.z) || f.status.invis > 0)) vis = 'faded';
      v.setVisibility?.(vis);
      this.app.hud.setHidden(id, vis === 'hidden');
      v.update(simDt, alpha, this.sim.time);
    }

    const px = p.prev.x + (p.pos.x - p.prev.x) * alpha, pz = p.prev.z + (p.pos.z - p.prev.z) * alpha;
    const lead = this.specialAiming || this.ultAiming ? 2.6 : this.aiming ? 1.8 : 0.8;
    this.app.rig.update(dt, { x: px, z: pz }, { x: this.aimDir.x * lead, z: this.aimDir.z * lead });

    // auto-aim marker (touch): shows who a quick tap on attack would hit
    if (this.app.touch?.enabled && p.alive && !this.ended && !this.touchAiming && !this.specialAiming && !this.ultAiming) {
      const atkR = (p.def.attack.aimRange ?? p.def.attack.range ?? 6) * 1.05;
      const tgt = this.findAutoTarget(atkR);
      this.autoTarget = tgt;
      this.aim.updateTarget(tgt ? { x: tgt.prev.x + (tgt.pos.x - tgt.prev.x) * alpha, z: tgt.prev.z + (tgt.pos.z - tgt.prev.z) * alpha } : null, tgt?.radius ?? 0.5, simDt);
    } else this.aim.updateTarget(null);

    // aim indicators
    const abl = this.specialAiming ? p.def.special : this.ultAiming ? p.def.ultimate : null;
    if (abl && (abl.kind === 'zone' || abl.kind === 'meteor' || abl.kind === 'leap' || abl.kind === 'dashChain')) {
      const d = Math.min(abl.aimRange ?? 6, Math.max(1, this.aimDir.d));
      const c = abl.kind === 'dashChain' ? { x: px, z: pz } : { x: px + this.aimDir.x * d, z: pz + this.aimDir.z * d };
      const r = abl.kind === 'dashChain' ? abl.searchRange : abl.zone?.radius ?? abl.radius ?? 2;
      this.aim.updateArea(c, r, p.alive, abl.zone?.heal ? 0x5fe07a : 0xff8a2a);
      this.aim.update(simDt, { x: px, z: pz }, this.aimDir, false, 1, 1, p.alive);
    } else {
      this.aim.updateArea({ x: 0, z: 0 }, 1, false);
      const atk = abl ?? p.def.attack;
      const range = atk.range ?? 6;
      const t = atk.lob ? null : this.sim.world.sweep(px, pz, px + this.aimDir.x * range, pz + this.aimDir.z * range, (atk.radius ?? 0.2) * 0.5);
      const len = atk.lob ? Math.min(range, Math.max(1.5, this.aimDir.d)) : t === null ? range : Math.max(0.3, t * range);
      this.aim.update(simDt, { x: px, z: pz }, this.aimDir, (this.aiming || this.touchAiming || !!abl) && p.alive, len, abl ? 1.3 : atk.kind === 'melee' ? 1.6 : 1.05, p.alive, abl ? (abl.splashRadius ?? 0.5) / 0.46 : false);
    }

    this.effects.syncShells(this.sim.projectiles.pool, simDt, alpha, this.shellOffsets, (pr) => this.fxOf(pr.owner), (pr) => this.themeOf(pr.owner));
    this.effects.update(simDt);
    this.world.update(simDt);
    const mode = this.logic.mode;
    if (mode.safeRect) this.world.updateGas(mode.safeRect(), this.sim.world.bounds, simDt);
    this.world.updateObjectives(mode);
    this.mapView.update?.(simDt, { x: px, z: pz }, this.effects);
    this.app.stage.followSun(this.app.rig.target);
    this.app.hud.setStatus(mode.status());
  }

  onEnd(result) {
    if (this.ended) return;
    this.ended = true;
    this.result = result;
    const won = !!result.won;
    for (const v of this.views.values()) {
      const f = v.fighter;
      if (f.alive && v.playEnd && f.def.id !== 'boss') v.playEnd(f.team === this.player.team ? won : !won);
    }
    this.logic.brains.length = 0; // bots stop acting
    if (this.logic.bossBrain) this.logic.bossBrain = null;
    this.app.audio.stopMusic();
    this.app.audio.play(won ? 'victory' : 'defeat');
    const title = result.draw ? 'Empate!' : won ? (result.placement ? `${result.placement}º lugar!` : 'Vitória!') : result.placement ? `${result.placement}º lugar` : 'Derrota';
    this.app.hud.toast(title, 2.6, won ? 'ready' : 'ko');
    const s = this.player.stats;
    this.rewards = this.app.profile.applyMatch(result, this.opts.character, { damageDealt: s.damageDealt, kills: s.kills, healing: s.healing, obstacles: this.counters.obstacles, specials: this.counters.specials });
  }

  dispose() {
    for (const v of this.views.values()) v.dispose();
    this.views.clear();
    this.logic.dispose();
    this.effects.dispose();
    this.world.dispose();
    this.aim.dispose();
    this.mapView.dispose();
    this.app.hud.removeAll();
    this.shellOffsets.clear();
  }
}
