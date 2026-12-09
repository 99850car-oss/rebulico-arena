// Interface/MenuScene — 3D backdrop of the menus: the selected character on a pedestal playing its
// idle/showcase animations, a slowly turning sunburst, drifting clouds and confetti. The model can be
// rotated by dragging (character screen).
import * as THREE from 'three';
import { buildCharacterModel, MODEL_SCALE } from '../characters/Models.js';
import { disposeCharacter } from '../characters/SkinnedBuilder.js';
import { buildStyleClips } from '../animation/StyleClips.js';
import { AnimationController } from '../animation/AnimationController.js';
import { getDef } from '../characters/CharacterDefs.js';
import { toon, outlineMaterial, lathe, torus } from '../effects/ToonKit.js';

export class MenuScene {
  constructor(stage) {
    this.stage = stage;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2a7a8c);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.camera.position.set(0, 2.3, 7.2);
    this.camera.lookAt(0, 1.15, 0);
    this.offsetX = 0;
    this.disposables = [];
    const track = (x) => { this.disposables.push(x); return x; };

    // sunburst background
    const rays = new THREE.Group();
    for (let k = 0; k < 16; k++) {
      const g = track(new THREE.CircleGeometry(30, 1, (k / 16) * Math.PI * 2, Math.PI / 16));
      const m = new THREE.Mesh(g, track(new THREE.MeshBasicMaterial({ color: k % 2 ? 0x2f8a9c : 0x267485 })));
      rays.add(m);
    }
    rays.position.set(0, 1.5, -12);
    this.rays = rays;
    this.scene.add(rays);
    // pedestal
    const ped = new THREE.Group();
    const pg = track(lathe([[0.001, 0], [1.6, 0], [1.7, 0.12], [1.55, 0.32], [0.001, 0.32]], [0, -0.32, 0], [0, 0, 0], [1, 1, 1], 40));
    ped.add(new THREE.Mesh(pg, track(toon(0xffd23f))));
    ped.add(new THREE.Mesh(pg, track(outlineMaterial(0.03))));
    ped.add(new THREE.Mesh(track(torus(1.62, 0.05, [0, -0.1, 0], [Math.PI / 2, 0, 0])), track(toon(0xff6b5a))));
    ped.children.forEach((c) => { c.receiveShadow = true; });
    this.pedestal = ped;
    this.scene.add(ped);
    // clouds
    const cloudGeo = track(new THREE.IcosahedronGeometry(1, 2));
    const cloudMat = track(toon(0xffffff));
    this.clouds = [];
    for (let k = 0; k < 7; k++) {
      const c = new THREE.Group();
      for (let b = 0; b < 4; b++) { const m = new THREE.Mesh(cloudGeo, cloudMat); m.position.set(b * 0.7 - 1, Math.sin(b * 2) * 0.2, 0); m.scale.setScalar(0.5 + Math.sin(b * 3.1) * 0.15 + 0.2); c.add(m); }
      c.position.set(-12 + k * 4, 3.5 + (k % 3) * 1.6, -8 - (k % 2) * 2);
      c.userData.speed = 0.25 + (k % 3) * 0.12;
      this.clouds.push(c); this.scene.add(c);
    }
    // confetti
    const cg = track(new THREE.PlaneGeometry(0.08, 0.14));
    const cm = track(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    this.confetti = new THREE.InstancedMesh(cg, cm, 80);
    this.confData = [];
    const cols = [0xffd23f, 0xff6b5a, 0x52f3ff, 0x9bff6b, 0xff7fd0];
    for (let i = 0; i < 80; i++) {
      this.confetti.setColorAt(i, new THREE.Color(cols[i % 5]));
      this.confData.push({ x: (Math.random() - 0.5) * 14, y: Math.random() * 8, z: -2 - Math.random() * 6, s: 0.4 + Math.random() * 0.6, r: Math.random() * 6 });
    }
    this.scene.add(this.confetti);

    stage.attachLights(this.scene);
    this.model = null;
    this.yaw = 0.35; this.yawTarget = 0.35;
    this.t = 0;
    this.nextShowcase = 3;
  }

  setCharacter(id, skin = 'default', playShowcase = true) {
    if (this.current === `${id}|${skin}`) { if (playShowcase) this.showcase(); return; }
    this.current = `${id}|${skin}`;
    this.clear();
    const m = buildCharacterModel(id, skin);
    const def = getDef(id);
    this.clips = buildStyleClips(m.bones, def, def.style ?? 'cannon');
    this.anim = new AnimationController(m.group, this.clips, { walkStride: 1.15, runStride: 1.55 });
    this.model = m;
    this.legendary = !!m.skin.legendary;
    m.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.holder = new THREE.Group();
    this.holder.add(m.group);
    const s = MODEL_SCALE[id] ?? 1;
    this.holder.scale.setScalar(s > 1.2 ? 1.05 / s * 1.15 : 1);
    this.scene.add(this.holder);
    if (playShowcase) this.showcase(); else this.anim.playOverride('spawn', { fade: 0.01 });
  }

  showcase() {
    if (!this.anim) return;
    this.anim.playOverride(this.legendary ? 'showcaseLegend' : 'showcase', { fade: 0.15 });
    this.nextShowcase = 9;
  }

  play(name) { this.anim?.playOverride(name, { fade: 0.15 }); }

  clear() {
    if (!this.model) return;
    this.anim.dispose();
    disposeCharacter(this.model);
    this.holder.removeFromParent();
    this.model = null;
  }

  rotateBy(dx) { this.yawTarget += dx * 0.012; }

  setLayout(offsetX) { this.offsetX = offsetX; }

  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  update(dt) {
    this.t += dt;
    this.rays.rotation.z += dt * 0.05;
    for (const c of this.clouds) { c.position.x += c.userData.speed * dt; if (c.position.x > 14) c.position.x = -14; }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    this.confData.forEach((d, i) => {
      d.y -= dt * d.s; d.r += dt * 2;
      if (d.y < -1) { d.y = 8; d.x = (Math.random() - 0.5) * 14; }
      m4.compose(new THREE.Vector3(d.x + Math.sin(this.t + i) * 0.3, d.y, d.z), q.setFromEuler(e.set(d.r, d.r * 0.7, 0)), new THREE.Vector3(1, 1, 1));
      this.confetti.setMatrixAt(i, m4);
    });
    this.confetti.instanceMatrix.needsUpdate = true;
    this.yaw += (this.yawTarget - this.yaw) * Math.min(1, dt * 8);
    this.pedestal.position.x = this.offsetX;
    if (this.holder) {
      this.holder.position.x = this.offsetX;
      this.model.group.rotation.y = this.yaw;
      this.pedestal.rotation.y = this.yaw;
      this.nextShowcase -= dt;
      if (this.nextShowcase <= 0) this.showcase();
      this.anim.update(dt, { speed: 0, maxSpeed: 1, localForward: 1, localSide: 0 });
    }
    this.stage.sun.position.set(-4, 8, 6); this.stage.sun.target.position.set(0, 0, 0);
  }

  render() { this.stage.renderer.render(this.scene, this.camera); }

  dispose() {
    this.clear();
    for (const d of this.disposables) d.dispose();
    this.confetti.dispose();
  }
}
