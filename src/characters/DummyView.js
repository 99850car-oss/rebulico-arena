// Characters/DummyView — training dummy (a prop, not a playable character): spring base,
// stitched burlap body and target rings. Reacts to hits with a damped wobble, topples on death.
import * as THREE from 'three';
import { toon, outlineMaterial, ellipsoid, capsule, cylinder, torus, roundedBox, lathe, mergeGeometries } from '../effects/ToonKit.js';

let shared = null;
function sharedAssets() {
  if (shared) return shared;
  const mats = {
    base: toon(0xe0473c), pole: toon(0x8a96a8), burlap: toon(0xe6c48e), stitch: toon(0x7a4f2c),
    ringRed: toon(0xf04a4a), ringWhite: toon(0xfff6e6), eye: new THREE.MeshBasicMaterial({ color: 0x2b1d14 }),
    wheel: toon(0x3a3f4d),
  };
  const g = (list) => mergeGeometries(list);
  const geos = {
    base: g([lathe([[0, 0], [0.42, 0], [0.48, 0.08], [0.42, 0.2], [0.2, 0.26], [0, 0.26]])]),
    pole: g([cylinder(0.07, 0.07, 0.5, [0, 0.45, 0]), torus(0.1, 0.03, [0, 0.32, 0], [Math.PI / 2, 0, 0]), torus(0.1, 0.03, [0, 0.42, 0], [Math.PI / 2, 0, 0]), torus(0.1, 0.03, [0, 0.52, 0], [Math.PI / 2, 0, 0])]),
    body: g([ellipsoid(0.38, [0, 1.0, 0], [1, 1.15, 0.85]), ellipsoid(0.3, [0, 1.62, 0], [1, 0.95, 0.95]),
      capsule(0.09, 0.32, [0.42, 1.1, 0], [0, 0, Math.PI / 2 - 0.3]), capsule(0.09, 0.32, [-0.42, 1.1, 0], [0, 0, -Math.PI / 2 + 0.3])]),
    stitch: g([
      roundedBox(0.12, 0.03, 0.03, 0.012, [0.1, 1.66, 0.27], [0, 0, 0.7]), roundedBox(0.12, 0.03, 0.03, 0.012, [0.1, 1.66, 0.27], [0, 0, -0.7]),
      roundedBox(0.12, 0.03, 0.03, 0.012, [-0.1, 1.66, 0.27], [0, 0, 0.7]), roundedBox(0.12, 0.03, 0.03, 0.012, [-0.1, 1.66, 0.27], [0, 0, -0.7]),
      torus(0.08, 0.016, [0, 1.52, 0.26], [0.2, 0, Math.PI], [1, 1, 1], Math.PI),
      torus(0.39, 0.02, [0, 1.3, 0], [Math.PI / 2, 0, 0], [1, 0.85, 1]),
    ]),
    ringRed: g([torus(0.24, 0.045, [0, 1.0, 0.3], [0.05, 0, 0]), cylinder(0.07, 0.07, 0.04, [0, 1.0, 0.32], [Math.PI / 2 + 0.05, 0, 0])]),
    ringWhite: g([torus(0.155, 0.045, [0, 1.0, 0.31], [0.05, 0, 0])]),
    wheel: g([cylinder(0.12, 0.12, 0.08, [0.3, 0.12, 0], [0, 0, Math.PI / 2]), cylinder(0.12, 0.12, 0.08, [-0.3, 0.12, 0], [0, 0, Math.PI / 2])]),
  };
  shared = { mats, geos, outline: outlineMaterial(0.022) };
  return shared;
}

export class DummyView {
  constructor(fighter, scene, effects) {
    this.fighter = fighter;
    this.effects = effects;
    const { mats, geos, outline } = sharedAssets();
    this.group = new THREE.Group();
    this.group.name = `dummy_${fighter.id}`;
    this.tilt = new THREE.Group();          // spring pivot at the base top
    this.tilt.position.y = 0.2;
    this.group.add(this.tilt);
    // per-instance clones of the materials that flash
    this.flashMats = [mats.burlap.clone(), mats.ringRed.clone(), mats.ringWhite.clone()];
    const add = (parent, geo, mat, { o = true, y = 0 } = {}) => {
      const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; parent.add(m);
      if (o) { const h = new THREE.Mesh(geo, outline); h.position.y = y; parent.add(h); }
      return m;
    };
    add(this.group, geos.base, mats.base);
    if (fighter.patrol) add(this.group, geos.wheel, mats.wheel);
    add(this.tilt, geos.pole, mats.pole, { y: -0.2 });
    add(this.tilt, geos.body, this.flashMats[0], { y: -0.2 });
    add(this.tilt, geos.stitch, mats.stitch, { o: false, y: -0.2 });
    add(this.tilt, geos.ringRed, this.flashMats[1], { y: -0.2 });
    add(this.tilt, geos.ringWhite, this.flashMats[2], { o: false, y: -0.2 });
    scene.add(this.group);

    this.wob = { x: 0, z: 0, vx: 0, vz: 0 };
    this.flash = 0;
    this.fall = 0;
    this.pop = 1;
    this.group.rotation.y = Math.PI; // faces the player spawn (south)
  }

  onDamaged(e) {
    this.flash = 1;
    // push the spring away from the attacker
    const src = e.source;
    let dx = 0, dz = -1;
    if (src) { dx = this.fighter.pos.x - src.pos.x; dz = this.fighter.pos.z - src.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const k = Math.min(1.6, 0.5 + e.amount / 600);
    this.wob.vx += dz * 4.5 * k;
    this.wob.vz += -dx * 4.5 * k;
  }

  onDeath() { this.fall = 0.0001; }

  onRespawn() {
    this.fall = 0; this.pop = 0;
    this.group.visible = true;
    this.effects.spawnRing(new THREE.Vector3(this.fighter.pos.x, 0.05, this.fighter.pos.z));
  }

  update(dt, alpha) {
    const f = this.fighter;
    this.group.position.set(f.prev.x + (f.pos.x - f.prev.x) * alpha, 0, f.prev.z + (f.pos.z - f.prev.z) * alpha);

    // damped spring wobble (local tilt)
    const w = this.wob, K = 55, D = 5.5;
    w.vx += (-K * w.x - D * w.vx) * dt; w.vz += (-K * w.z - D * w.vz) * dt;
    w.x += w.vx * dt; w.z += w.vz * dt;
    // convert world-space tilt to the group's rotated frame (group is rotated by PI)
    this.tilt.rotation.set(-w.x, 0, -w.z);

    this.flash = Math.max(0, this.flash - dt * 7);
    for (const m of this.flashMats) m.emissive.setRGB(this.flash, this.flash * 0.9, this.flash * 0.8);

    if (this.fall > 0) {
      this.fall += dt;
      const k = Math.min(1, this.fall / 0.45);
      this.tilt.rotation.x = -k * k * 1.45;
      if (this.fall > 1.0 && this.group.visible) {
        this.group.visible = false;
        this.effects.poof(this.group.position.x, this.group.position.z);
      }
    }
    if (this.pop < 1) {
      this.pop = Math.min(1, this.pop + dt * 2.6);
      const p = this.pop, s = 1 + Math.sin(p * Math.PI) * 0.25 * (1 - p);
      this.group.scale.set(s, p < 1 ? Math.max(0.01, 1 - (1 - p) ** 3) * s : 1, s);
    } else {
      this.group.scale.set(1, 1, 1);
    }
  }

  dispose() {
    for (const m of this.flashMats) m.dispose();
    this.group.removeFromParent();
  }
}
