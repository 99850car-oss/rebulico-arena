// Interface/AimIndicator — ground indicators: a small aim chevron under the player (always),
// and the full trajectory strip while the right mouse button is held. The strip stops exactly
// where the simulation says the shells would hit a wall.
import * as THREE from 'three';

export class AimIndicator {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'aimIndicator';
    scene.add(this.group);

    // trajectory strip (texture: soft body + three lanes for the three shells)
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 256;
    const g = cv.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.15, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.85, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 256);
    g.fillStyle = 'rgba(255,255,255,0.95)';
    for (const x of [14, 30, 46]) for (let y = 0; y < 256; y += 32) g.fillRect(x, y, 4, 18);
    this.tex = new THREE.CanvasTexture(cv);
    this.tex.wrapT = THREE.RepeatWrapping;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const stripGeo = new THREE.PlaneGeometry(1, 1);
    stripGeo.rotateX(-Math.PI / 2);
    stripGeo.translate(0, 0, 0.5); // origin at the strip start, extends along +Z
    this.strip = new THREE.Mesh(stripGeo, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, color: 0xfff2c0 }));
    this.strip.renderOrder = 3;
    this.group.add(this.strip);

    const endGeo = new THREE.RingGeometry(0.32, 0.46, 28);
    endGeo.rotateX(-Math.PI / 2);
    this.end = new THREE.Mesh(endGeo, new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.9, depthWrite: false }));
    this.end.renderOrder = 3;
    this.group.add(this.end);

    // chevron under the player
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.95); shape.lineTo(0.28, 0.62); shape.lineTo(0.14, 0.62); shape.lineTo(0, 0.78); shape.lineTo(-0.14, 0.62); shape.lineTo(-0.28, 0.62); shape.closePath();
    const chevGeo = new THREE.ShapeGeometry(shape);
    chevGeo.rotateX(-Math.PI / 2);
    chevGeo.scale(1, 1, -1); // shape +Y → world +Z
    this.chevron = new THREE.Mesh(chevGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    this.chevron.renderOrder = 3;
    this.group.add(this.chevron);
    const baseGeo = new THREE.RingGeometry(0.52, 0.6, 36);
    baseGeo.rotateX(-Math.PI / 2);
    this.base = new THREE.Mesh(baseGeo, new THREE.MeshBasicMaterial({ color: 0x52f3ff, transparent: true, opacity: 0.7, depthWrite: false }));
    this.base.renderOrder = 3;
    this.group.add(this.base);
  }

  /** Auto-aim marker: a pulsing red ring with four ticks under the enemy a tap would hit. */
  updateTarget(pos, radius = 0.5, dt = 0) {
    if (!this.target) {
      const g = new THREE.RingGeometry(0.82, 1, 40); g.rotateX(-Math.PI / 2);
      this.target = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.9, depthWrite: false }));
      const tick = new THREE.PlaneGeometry(0.12, 0.34); tick.rotateX(-Math.PI / 2);
      for (let k = 0; k < 4; k++) {
        const m = new THREE.Mesh(tick, this.target.material);
        const a = (k / 4) * Math.PI * 2;
        m.position.set(Math.sin(a) * 1.12, 0, Math.cos(a) * 1.12); m.rotation.y = a;
        this.target.add(m);
      }
      this.target.renderOrder = 4;
      this.targetT = 0;
      this.group.add(this.target);
    }
    this.target.visible = !!pos;
    if (!pos) return;
    this.targetT += dt;
    const r = (radius + 0.35) * (1 + Math.sin(this.targetT * 7) * 0.06);
    this.target.position.set(pos.x, 0.07, pos.z);
    this.target.scale.set(r, 1, r);
    this.target.rotation.y = this.targetT * 0.8;
  }

  /** Area abilities: a ring at the target point (zones, meteors, leaps) or around the player (dash chains). */
  updateArea(center, radius, visible, color = 0xff8a2a) {
    if (!this.area) {
      const g = new THREE.RingGeometry(0.9, 1, 48); g.rotateX(-Math.PI / 2);
      this.area = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
      const fg = new THREE.CircleGeometry(1, 48); fg.rotateX(-Math.PI / 2);
      this.areaFill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false }));
      this.area.renderOrder = this.areaFill.renderOrder = 3;
      this.group.add(this.area, this.areaFill);
    }
    this.area.visible = this.areaFill.visible = visible;
    if (!visible) return;
    this.area.material.color.set(color); this.areaFill.material.color.set(color);
    for (const m of [this.area, this.areaFill]) { m.position.set(center.x, 0.06, center.z); m.scale.set(radius, 1, radius); }
  }

  /**
   * @param pos player {x,z}  @param aim unit {x,z}  @param aiming right button held
   * @param length distance until range end or first wall
   */
  update(dt, pos, aim, aiming, length, width, visible, special = false) {
    this.group.visible = visible;
    if (!visible) return;
    const yaw = Math.atan2(aim.x, aim.z);
    this.chevron.position.set(pos.x, 0.04, pos.z);
    this.chevron.rotation.y = yaw;
    this.base.position.set(pos.x, 0.035, pos.z);
    this.strip.visible = this.end.visible = aiming;
    if (aiming) {
      this.strip.position.set(pos.x + aim.x * 0.4, 0.045, pos.z + aim.z * 0.4);
      this.strip.rotation.y = yaw;
      const L = Math.max(0.1, length - 0.4);
      this.strip.scale.set(width, 1, L);
      this.tex.repeat.set(1, L / 2);
      this.tex.offset.y -= dt * 1.5;
      this.end.position.set(pos.x + aim.x * length, 0.05, pos.z + aim.z * length);
      // special: orange strip and a blast-radius ring at the impact point
      this.strip.material.color.set(special ? 0xff8a2a : 0xfff2c0);
      this.end.material.color.set(special ? 0xff6a1a : 0xffe066);
      const r = special ? special : 1;
      this.end.scale.set(r, 1, r);
    }
  }

  dispose() {
    this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    this.tex.dispose();
    this.group.removeFromParent();
  }
}
