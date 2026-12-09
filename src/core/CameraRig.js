// Core/CameraRig — tilted top-down orthographic camera.
// Smooth follow with a small lead toward the aim, clamped to the map, never rotates.
// Shake is applied *after* the aim ray is computed, so it can never disturb aiming.
import * as THREE from 'three';

export class CameraRig {
  constructor({ viewHeight = 15, pitchDeg = 56, distance = 40 } = {}) {
    this.viewHeight = viewHeight;
    this.pitch = THREE.MathUtils.degToRad(pitchDeg);
    this.distance = distance;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.5, 120);
    this.target = new THREE.Vector3();
    this.offset = new THREE.Vector3(0, Math.sin(this.pitch), Math.cos(this.pitch)).multiplyScalar(distance);
    this.trauma = 0;
    this.time = 0;
    this.bounds = null;
    this.margin = 1.6; // how much scenery beyond the field edge may be shown
    this.resize(window.innerWidth, window.innerHeight);
  }

  setBounds(b) { this.bounds = b; }

  resize(w, h) {
    this.aspect = w / h;
    const hh = this.viewHeight / 2;
    this.camera.left = -hh * this.aspect; this.camera.right = hh * this.aspect;
    this.camera.top = hh; this.camera.bottom = -hh;
    this.camera.updateProjectionMatrix();
  }

  snapTo(x, z) { this.target.set(x, 0, z); this.applyBase(); }

  /** @param focus {x,z} player position  @param lead {x,z} extra offset (aim look-ahead) */
  update(dt, focus, lead) {
    this.time += dt;
    const desired = new THREE.Vector3(focus.x + lead.x, 0, focus.z + lead.z);
    const k = 1 - Math.exp(-dt * 7);
    this.target.lerp(desired, k);
    this.clampTarget();
    this.applyBase();
  }

  clampTarget() {
    if (!this.bounds) return;
    const b = this.bounds, m = this.margin;
    const halfW = (this.viewHeight / 2) * this.aspect;
    const halfDepthNear = (this.viewHeight / 2) / Math.sin(this.pitch);
    const clampAxis = (v, min, max, half) => (max - min + 2 * m <= 2 * half ? (min + max) / 2 : THREE.MathUtils.clamp(v, min - m + half, max + m - half));
    this.target.x = clampAxis(this.target.x, b.minX, b.maxX, halfW);
    this.target.z = clampAxis(this.target.z, b.minZ, b.maxZ, halfDepthNear * 0.92);
  }

  applyBase() {
    this.camera.position.copy(this.target).add(this.offset);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld(true);
  }

  addShake(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  /** Called after aim has been computed for this frame. */
  applyShake(dt) {
    if (this.trauma <= 0) return;
    const s = this.trauma * this.trauma * 0.28;
    const t = this.time * 40;
    const right = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(0, Math.cos(this.pitch), -Math.sin(this.pitch));
    this.camera.position.addScaledVector(right, Math.sin(t * 1.3) * s).addScaledVector(up, Math.cos(t * 1.7) * s);
    this.camera.updateMatrixWorld(true);
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
  }

  /** Screen (NDC) → point on the horizontal plane y = planeY. */
  screenToPlane(ndcX, ndcY, planeY, out = new THREE.Vector3()) {
    this._ray ??= new THREE.Raycaster();
    this._ray.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    const r = this._ray.ray;
    const t = (planeY - r.origin.y) / r.direction.y;
    return out.copy(r.origin).addScaledVector(r.direction, t);
  }
}
