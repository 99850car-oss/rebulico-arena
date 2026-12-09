// Characters/FighterView — presentation of a playable fighter or the boss: rigged model, animation state
// machine, hit flash, status effects (stun stars, slow frost, burn flames, root vines), shield bubble,
// invisibility, airborne height and bush hiding. Reads simulation state, never writes it.
import * as THREE from 'three';
import { buildCharacterModel, MODEL_SCALE } from './Models.js';
import { disposeCharacter } from './SkinnedBuilder.js';
import { buildStyleClips } from '../animation/StyleClips.js';
import { AnimationController } from '../animation/AnimationController.js';
import { skinFx, skinFxTheme } from './Skins.js';

const _v = new THREE.Vector3();
const ADDITIVE = ['attack', 'reload', 'hit', 'shieldCast'];

export class FighterView {
  constructor(fighter, scene, effects, audio) {
    this.fighter = fighter;
    this.effects = effects;
    this.audio = audio;
    const id = fighter.def.id;
    this.model = buildCharacterModel(id, fighter.skin);
    this.scale = MODEL_SCALE[id] ?? 1;
    this.legendary = !!this.model.skin.legendary;
    this.fx = skinFx(id, fighter.skin);
    this.fxTheme = skinFxTheme(id, fighter.skin);
    this.group = new THREE.Group();
    this.group.name = `view_${fighter.id}`;
    this.group.add(this.model.group);
    scene.add(this.group);
    this.clips = buildStyleClips(this.model.bones, fighter.def, fighter.def.style ?? 'cannon');
    this.anim = new AnimationController(this.model.group, this.clips, { walkStride: 1.15 * this.scale, runStride: 1.55 * this.scale });
    this.anim.onFootstep = (foot) => this.footstep(foot);
    this.flash = 0;
    this.visualYaw = fighter.yaw;
    this.hidden = false;
    this.opacity = 1;
    this.anim.playOverride('spawn', { fade: 0.01 });
    this.effects.spawnRing(new THREE.Vector3(fighter.pos.x, 0.05, fighter.pos.z));
    this.buildStatusProps();
  }

  get muzzleWorld() { return this.model.muzzle.getWorldPosition(_v); }
  get height() { return 2.25 * this.scale; }

  buildStatusProps() {
    const s = this.scale;
    // shield bubble
    this.bubble = makeBubble(1.15 * Math.max(1, s * 0.9));
    this.bubble.position.y = 0.95 * s;
    this.bubble.visible = false;
    this.group.add(this.bubble);
    this.bubbleT = 0;
    // stun stars
    this.stars = new THREE.Group();
    const starGeo = new THREE.OctahedronGeometry(0.09, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffe14a });
    for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(starGeo, starMat); this.stars.add(m); }
    this.stars.position.y = 2.15 * s;
    this.stars.visible = false;
    this.group.add(this.stars);
    // root vines ring
    const vineGeo = new THREE.TorusGeometry(0.55 * s, 0.08, 6, 18);
    vineGeo.rotateX(Math.PI / 2);
    this.vines = new THREE.Mesh(vineGeo, new THREE.MeshToonMaterial({ color: 0x4f9a2a }));
    this.vines.position.y = 0.12;
    this.vines.visible = false;
    this.group.add(this.vines);
    this.statusT = 0;
  }

  // ------------------------------------------------------------------ events
  onAttackStart() { this.anim.playLayer('attack'); }

  onShot(e) {
    if (e.melee) {
      this.effects.slash(this.fighter.pos.x, this.fighter.pos.z, Math.atan2(e.dirX, e.dirZ), e.index, this.fx ?? 0xff4fd8, this.fighter.def.attack.range);
      if (this.fxTheme) { const r = this.fighter.def.attack.range * 0.7; this.effects.skinFx.impact(this.fxTheme, this.fighter.pos.x + e.dirX * r, this.fighter.pos.z + e.dirZ * r, 0.5); }
      this.audio?.play('slash'); return;
    }
    this.group.updateMatrixWorld(true);
    const mp = this.model.muzzle.getWorldPosition(new THREE.Vector3());
    this.effects.muzzleFlash(mp, e.dirX, e.dirZ, 1, this.fx);
    if (this.fxTheme) this.effects.skinFx.muzzle(this.fxTheme, mp, e.dirX, e.dirZ);
    this.audio?.play(SHOT_SOUND[this.fighter.def.attack.style] ?? 'shot');
  }

  onReloaded() { this.anim.playLayer('reload'); if (this.fighter.isPlayer) this.audio?.play('reload'); }

  onDamaged() {
    this.flash = 1;
    if (!this.anim.isOverrideActive('death')) this.anim.playLayer('hit');
  }

  onDeath() {
    this.anim.stopAllOverrides(0.05);
    this.anim.playOverride('death', { fade: 0.08, hold: true });
    this.deathTime = 0;
  }

  /** Themed knock-outs (robot explodes, ninja turns to smoke…): the body disappears at once. */
  vanish() { this.vanished = true; this.group.visible = false; }

  onRespawn() {
    this.anim.stopOverride('death', 0.01);
    this.anim.playOverride('spawn', { fade: 0.01 });
    this.group.visible = true;
    this.deathTime = undefined;
    this.vanished = false;
    this.effects.spawnRing(new THREE.Vector3(this.fighter.pos.x, 0.05, this.fighter.pos.z));
  }

  onSpecialStart() {
    this.anim.playOverride('specialPrep', { fade: 0.08, loop: true });
    this.audio?.play('charge');
  }

  onSpecialFire(e) {
    this.anim.playOverride('specialExec', { fade: 0.04 });
    this.group.updateMatrixWorld(true);
    const m = this.model.muzzle.getWorldPosition(new THREE.Vector3());
    if (e.ability.kind === 'projectile') this.effects.muzzleFlash(m, e.dirX, e.dirZ, 2, this.fx);
    else this.effects.castBurst(m.x, m.y, m.z, this.fx ?? ABILITY_COLOR[e.ability.kind] ?? 0xffe14a);
    if (this.fxTheme) this.effects.skinFx.special(this.fxTheme, this.fighter.pos.x, 1, this.fighter.pos.z);
    this.audio?.play(e.tag === 'ultimate' ? 'ultimate' : 'missile');
  }

  onSecondary(e) {
    this.anim.playLayer('shieldCast');
    const k = e.ability.kind;
    const f = this.fighter;
    if (k === 'shield') { this.bubble.visible = true; this.bubbleT = 0; this.audio?.play('shield'); }
    else if (k === 'invisibility') { this.effects.poof(f.pos.x, f.pos.z, 0x8a4fff); this.audio?.play('shield'); }
    else if (k === 'harden') { this.effects.castBurst(f.pos.x, 1, f.pos.z, 0x9aa3b5); this.audio?.play('shield'); }
    else if (k === 'dash') this.audio?.play('dash');
    else this.audio?.play('ui');
  }

  onShieldHit() { this.bubbleHit = 1; }

  onShieldDown(e) {
    this.bubble.visible = false;
    if (e.broken) { this.effects.shieldBreak(this.fighter.pos.x, this.fighter.pos.z); this.audio?.play('shieldBreak'); }
  }

  playEnd(won) {
    this.anim.stopAllOverrides(0.1);
    const name = won ? (this.legendary ? 'victoryLegend' : 'victory') : 'defeat';
    this.anim.playOverride(name, { fade: 0.25, loop: true });
  }

  footstep(foot) {
    if (this.hidden) return;
    const bone = this.model.bones[foot === 'L' ? 'footL' : 'footR'];
    bone.getWorldPosition(_v);
    this.effects.dust(_v.x, _v.z, this.fighter.vel.x, this.fighter.vel.z);
    if (this.fighter.isPlayer) this.audio?.play('step');
  }

  preview(name) {
    if (ADDITIVE.includes(name)) { this.anim.playLayer(name); return; }
    const loop = this.clips[name].userData.loop;
    this.anim.playOverride(name, { fade: 0.15, loop });
    if (loop) { clearTimeout(this._previewTimer); this._previewTimer = setTimeout(() => this.anim.stopOverride(name, 0.25), 2600); }
  }

  /** @param visibility 'visible' | 'faded' (ally in bush / invisible) | 'hidden' (enemy not seen) */
  setVisibility(v) {
    this.hidden = v === 'hidden';
    const target = v === 'faded' ? 0.45 : 1;
    if (target !== this.opacity) {
      this.opacity = target;
      for (const m of this.model.meshes) { m.material.transparent = target < 1; m.material.opacity = target; m.material.needsUpdate = true; }
      if (this.model.outlineMesh) this.model.outlineMesh.visible = target === 1;
    }
  }

  update(dt, alpha, simTime) {
    const f = this.fighter;
    const x = f.prev.x + (f.pos.x - f.prev.x) * alpha;
    const z = f.prev.z + (f.pos.z - f.prev.z) * alpha;
    this.group.position.set(x, f.height ?? 0, z);
    this.group.visible = !this.hidden && !this.vanished && (f.alive || this.deathTime !== undefined) && !(this.deathTime > 2.1);

    let d = f.yaw - this.visualYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.visualYaw += d * Math.min(1, dt * 25);
    this.model.group.rotation.y = this.visualYaw;

    const sy = Math.sin(this.visualYaw), cy = Math.cos(this.visualYaw);
    const speed = f.alive && !f.motion ? f.speed : 0;
    const lf = f.vel.x * sy + f.vel.z * cy, ls = f.vel.x * cy - f.vel.z * sy;
    if (!this.hidden || f.isPlayer) this.anim.update(dt, { speed, maxSpeed: f.def.speed || 1, localForward: lf, localSide: ls });

    // flashes and tints
    this.flash = Math.max(0, this.flash - dt * 7);
    const st = f.status;
    const immune = f.invulnTimer > 0 && f.alive;
    const m = this.model.bodyMat;
    if (this.flash > 0) m.emissive.setRGB(this.flash, this.flash, this.flash);
    else if (immune) { const p = 0.25 + 0.2 * Math.sin(simTime * 18); m.emissive.setRGB(0.1 * p, 0.6 * p, 0.8 * p); }
    else if (st.harden > 0) m.emissive.setRGB(0.18, 0.18, 0.2);
    else if (st.slowTimer > 0) m.emissive.setRGB(0.05, 0.15, 0.3);
    else if (st.burnTimer > 0) m.emissive.setRGB(0.3 * (0.6 + 0.4 * Math.sin(simTime * 20)), 0.08, 0);
    else m.emissive.setRGB(0, 0, 0);

    // status props
    this.statusT += dt;
    this.stars.visible = f.alive && st.stun > 0 && !this.hidden;
    if (this.stars.visible) this.stars.children.forEach((s, k) => { const a = this.statusT * 5 + (k / 3) * Math.PI * 2; s.position.set(Math.cos(a) * 0.35, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.35); s.rotation.y = a; });
    this.vines.visible = f.alive && st.root > 0 && !this.hidden;
    if (this.vines.visible) this.vines.scale.setScalar(0.9 + 0.1 * Math.sin(this.statusT * 8));
    if (f.alive && !this.hidden) {
      if (st.burnTimer > 0 && Math.random() < dt * 14) this.effects.flame(x, 0.6 + Math.random() * 0.8, z);
      if (st.slowTimer > 0 && Math.random() < dt * 8) this.effects.frost(x, 1 + Math.random() * 0.6, z);
      if (f.motion && Math.random() < dt * 40) this.effects.afterimage(x, (f.height ?? 0) + 0.8, z, this.fx ?? 0xd0c8ff);
    }

    // shield bubble
    if (this.bubble.visible) {
      this.bubbleT += dt;
      this.bubbleHit = Math.max(0, (this.bubbleHit || 0) - dt * 5);
      const pop = Math.min(1, this.bubbleT / 0.18);
      this.bubble.scale.setScalar((0.6 + 0.4 * pop) * (1 + 0.03 * Math.sin(this.bubbleT * 6)) * (1 + 0.08 * this.bubbleHit));
      const u = this.bubble.material.uniforms;
      u.uTime.value = this.bubbleT; u.uHit.value = this.bubbleHit;
      u.uAlpha.value = f.shield.timer < 0.8 && Math.sin(this.bubbleT * 40) > 0 ? 0.35 : 1;
      if (!f.alive || f.shield.hp <= 0) this.bubble.visible = false;
    }

    // death: sink and poof
    if (!f.alive && this.deathTime !== undefined) {
      this.deathTime += dt;
      if (this.deathTime > 1.6) {
        const k = Math.min(1, (this.deathTime - 1.6) / 0.5);
        this.group.position.y = -0.6 * k;
        if (k >= 1 && !this.poofed) { this.poofed = true; this.effects.poof(x, z); }
      }
    } else this.poofed = false;
  }

  dispose() {
    clearTimeout(this._previewTimer);
    this.anim.dispose();
    disposeCharacter(this.model);
    for (const o of [this.bubble, this.vines]) { o.geometry.dispose(); o.material.dispose(); }
    this.stars.children[0].geometry.dispose();
    this.stars.children[0].material.dispose();
    this.group.removeFromParent();
  }
}

const SHOT_SOUND = { shell: 'shot', bolt: 'zap', wave: 'punch', laser: 'laser', fireball: 'fire', seed: 'pop', arrow: 'bow' };
const ABILITY_COLOR = { zone: 0x9ff8ff, meteor: 0xff8a2a, leap: 0xb8a890, dashChain: 0xff4fd8 };

function makeBubble(r) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uHit: { value: 0 }, uAlpha: { value: 1 }, uColor: { value: new THREE.Color(0xffa23a) } },
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uTime; uniform float uHit; uniform float uAlpha; uniform vec3 uColor; varying vec3 vN; varying vec3 vP;
      void main(){ float rim = pow(1.0 - abs(vN.z), 2.2);
        float bands = smoothstep(0.82, 1.0, abs(sin(vP.y * 9.0 - uTime * 3.0))) * 0.35;
        float a = (0.08 + rim * 0.75 + bands + uHit * 0.5) * uAlpha;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), rim * 0.4 + uHit * 0.6), a); }`,
  });
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 4), mat);
  m.renderOrder = 4;
  return m;
}
