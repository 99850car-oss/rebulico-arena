// Characters/StructureViews — Tesla turret (VOLT's summon) and Showdown crystal boxes.
import * as THREE from 'three';
import { toon, outlineMaterial, roundedBox, cylinder, torus, lathe, mergeGeometries, place } from '../effects/ToonKit.js';

class StructureBase {
  constructor(fighter, scene, effects) {
    this.fighter = fighter; this.effects = effects;
    this.group = new THREE.Group();
    this.group.name = `struct_${fighter.id}`;
    scene.add(this.group);
    this.flash = 0; this.wob = 0; this.wobV = 0; this.pop = 0; this.hidden = false;
    this.mats = [];
    this.disposables = [];
  }
  mesh(geo, mat, outline = true, parent = this.group) {
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m);
    this.disposables.push(geo);
    if (outline) { const h = new THREE.Mesh(geo, this.outline ??= outlineMaterial(0.025)); parent.add(h); }
    return m;
  }
  get height() { return 1.6; }
  onDamaged(e) { this.flash = 1; this.wobV += Math.min(6, 2 + e.amount / 400); }
  onDeath() { const f = this.fighter; this.effects.debris(f.pos.x, f.pos.z, this.debrisA, this.debrisB); this.group.visible = false; }
  onRespawn() { this.group.visible = true; this.pop = 0; }
  setVisibility(v) { this.hidden = v === 'hidden'; }
  update(dt, alpha) {
    const f = this.fighter;
    this.group.position.set(f.pos.x, 0, f.pos.z);
    this.group.visible = f.alive && !this.hidden;
    this.wobV += (-60 * this.wob - 6 * this.wobV) * dt; this.wob += this.wobV * dt;
    this.body.rotation.z = this.wob * 0.06;
    this.flash = Math.max(0, this.flash - dt * 7);
    for (const m of this.mats) m.emissive?.setRGB(this.flash, this.flash, this.flash);
    this.pop = Math.min(1, this.pop + dt * 3);
    const s = this.pop < 1 ? 1 - Math.pow(1 - this.pop, 3) * 1.0 + Math.sin(this.pop * Math.PI) * 0.15 : 1;
    this.group.scale.setScalar(Math.max(0.01, s));
  }
  dispose() {
    for (const d of this.disposables) d.dispose();
    for (const m of this.mats) m.dispose();
    this.outline?.dispose();
    this.group.removeFromParent();
  }
}

export class TurretView extends StructureBase {
  constructor(f, scene, effects) {
    super(f, scene, effects);
    this.body = new THREE.Group(); this.group.add(this.body);
    const metal = toon(0x5d6577), accent = toon(0xff9f1c), dark = toon(0x2d3340);
    this.mats.push(metal, accent, dark);
    this.mesh(lathe([[0.001, 0], [0.45, 0], [0.5, 0.08], [0.38, 0.22], [0.2, 0.28], [0.001, 0.28]]), dark, true, this.body);
    this.mesh(cylinder(0.12, 0.16, 0.7, [0, 0.6, 0]), metal, true, this.body);
    for (let k = 0; k < 3; k++) this.mesh(torus(0.18 - k * 0.03, 0.04, [0, 0.55 + k * 0.17, 0], [Math.PI / 2, 0, 0]), accent, false, this.body);
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0x9ff8ff });
    this.orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), this.orbMat);
    this.orb.position.y = 1.15; this.body.add(this.orb); this.disposables.push(this.orb.geometry); this.mats.push(this.orbMat);
    this.debrisA = 0x5d6577; this.debrisB = 0xff9f1c;
    this.t = 0;
  }
  get height() { return 1.7; }
  update(dt, alpha) {
    super.update(dt, alpha);
    this.t += dt;
    this.orb.scale.setScalar(1 + 0.15 * Math.sin(this.t * 10));
    if (Math.random() < dt * 6 && this.group.visible) this.effects.spark(this.fighter.pos.x, 1.15, this.fighter.pos.z, 0x9ff8ff);
    const left = this.fighter.expires;
    if (left > 0 && left < 1.2) this.group.visible = this.group.visible && Math.sin(this.t * 30) > -0.2;
  }
}

export class CrystalBoxView extends StructureBase {
  constructor(f, scene, effects) {
    super(f, scene, effects);
    this.body = new THREE.Group(); this.group.add(this.body);
    const wood = toon(0x7a5adf), frame = toon(0x3b2a7a), crystal = toon(0x6bffb0, { emissive: 0x1a5a3a });
    this.mats.push(wood, frame, crystal);
    this.mesh(roundedBox(1.0, 1.0, 1.0, 0.12, [0, 0.5, 0]), wood, true, this.body);
    this.mesh(mergeGeometries([
      roundedBox(1.04, 0.14, 1.04, 0.05, [0, 0.07, 0]), roundedBox(1.04, 0.14, 1.04, 0.05, [0, 0.93, 0]),
      roundedBox(0.14, 1.0, 0.14, 0.05, [0.46, 0.5, 0.46]), roundedBox(0.14, 1.0, 0.14, 0.05, [-0.46, 0.5, 0.46]),
      roundedBox(0.14, 1.0, 0.14, 0.05, [0.46, 0.5, -0.46]), roundedBox(0.14, 1.0, 0.14, 0.05, [-0.46, 0.5, -0.46]),
    ]), frame, false, this.body);
    const cr = place(new THREE.OctahedronGeometry(0.28, 0), [0, 1.25, 0], [0, 0, 0], [0.8, 1.4, 0.8]);
    this.crystal = this.mesh(cr, crystal, true, this.body);
    this.debrisA = 0x7a5adf; this.debrisB = 0x6bffb0;
    this.t = Math.random() * 6;
  }
  get height() { return 1.9; }
  update(dt, alpha) {
    super.update(dt, alpha);
    this.t += dt;
    this.crystal.rotation.y = this.t * 1.5;
    this.crystal.position.y = Math.sin(this.t * 2) * 0.06;
    const k = this.fighter.hp / this.fighter.maxHp;
    this.body.scale.y = 0.85 + 0.15 * k;
  }
}
