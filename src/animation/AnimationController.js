// Animation/AnimationController — drives an AnimationMixer with three layers:
//  1) Locomotion blend (idle / walk / run / runBack / strafeLeft / strafeRight), phase-locked to the
//     real ground speed so feet never slide.
//  2) Full-body overrides (special, stun, death, victory, defeat, spawn, showcase) with crossfades.
//  3) Additive upper-body layers (attack, reload, hit) stacked on top of everything.
import * as THREE from 'three';

const LOCO = ['idle', 'walk', 'run', 'runBack', 'strafeLeft', 'strafeRight'];
const ADDITIVE = ['attack', 'reload', 'hit', 'shieldCast'];

export class AnimationController {
  constructor(root, clips, { walkStride, runStride }) {
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = clips;
    this.walkStride = walkStride;
    this.runStride = runStride;
    this.phase = 0;
    this.actions = {};
    this.overrides = new Map(); // name → {action, weight, target, fade}
    this.locoScale = 1;
    this.lastFootPhase = 0;
    this.onFootstep = null;

    for (const name of Object.keys(clips)) {
      const clip = clips[name];
      const action = this.mixer.clipAction(clip);
      if (clip.userData.additive) action.blendMode = THREE.AdditiveAnimationBlendMode;
      this.actions[name] = action;
    }
    for (const name of LOCO) {
      const a = this.req(name);
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.setEffectiveWeight(name === 'idle' ? 1 : 0);
      a.play();
      if (name !== 'idle') a.timeScale = 0; // time is set from the locomotion phase
    }
    for (const name of ADDITIVE) {
      const a = this.req(name);
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = false;
    }
    this.mixer.addEventListener('finished', (e) => {
      for (const [name, o] of this.overrides) {
        if (o.action === e.action && !o.hold) o.target = 0; // one-shot override ends → back to locomotion
      }
    });
  }

  req(name) {
    const a = this.actions[name];
    if (!a) throw new Error(`Animation "${name}" does not exist`);
    return a;
  }

  /** Play an additive layer from the start (attack recoil, reload pump, hit flinch). */
  playLayer(name, timeScale = 1) {
    const a = this.req(name);
    a.reset();
    a.timeScale = timeScale;
    a.setEffectiveWeight(1);
    a.play();
  }

  /**
   * Full-body override. loop: repeats until stopOverride; hold: one-shot clamped on last frame (death).
   */
  playOverride(name, { fade = 0.15, loop = false, hold = false } = {}) {
    const action = this.req(name);
    for (const [n, o] of this.overrides) if (n !== name) o.target = 0;
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = hold;
    action.play();
    const prev = this.overrides.get(name);
    this.overrides.set(name, { action, weight: prev ? prev.weight : 0, target: 1, fade, hold });
  }

  stopOverride(name, fade = 0.2) {
    const o = this.overrides.get(name);
    if (o) { o.target = 0; o.fade = fade; }
  }

  stopAllOverrides(fade = 0.2) { for (const n of this.overrides.keys()) this.stopOverride(n, fade); }

  isOverrideActive(name) { const o = this.overrides.get(name); return !!o && o.target > 0; }

  /**
   * @param {number} dt
   * @param {{speed:number, maxSpeed:number, localForward:number, localSide:number}} m
   *   localForward/localSide: unit direction of movement in the character's frame (+side = character's left)
   */
  update(dt, m) {
    // --- overrides weights
    let overrideSum = 0;
    for (const [name, o] of this.overrides) {
      const rate = dt / Math.max(0.001, o.fade);
      o.weight += Math.sign(o.target - o.weight) * Math.min(rate, Math.abs(o.target - o.weight));
      o.action.setEffectiveWeight(o.weight);
      if (o.weight <= 0 && o.target === 0) { o.action.stop(); this.overrides.delete(name); continue; }
      overrideSum += o.weight;
    }
    this.locoScale = 1 - Math.min(1, overrideSum);

    // --- locomotion blend
    const speed = m.speed;
    const move = THREE.MathUtils.clamp(speed / 0.6, 0, 1);
    const runMix = THREE.MathUtils.smoothstep(speed / m.maxSpeed, 0.35, 0.8);
    let f = m.localForward, s = m.localSide;
    const fl = Math.hypot(f, s) || 1; f /= fl; s /= fl;
    let wF = Math.max(f, 0), wB = Math.max(-f, 0), wL = Math.max(s, 0), wR = Math.max(-s, 0);
    const sum = wF + wB + wL + wR || 1;
    wF /= sum; wB /= sum; wL /= sum; wR /= sum;
    const L = this.locoScale;
    this.actions.idle.setEffectiveWeight((1 - move) * L);
    this.actions.walk.setEffectiveWeight(move * wF * (1 - runMix) * L);
    this.actions.run.setEffectiveWeight(move * wF * runMix * L);
    this.actions.runBack.setEffectiveWeight(move * wB * L);
    this.actions.strafeLeft.setEffectiveWeight(move * wL * L);
    this.actions.strafeRight.setEffectiveWeight(move * wR * L);

    // Phase advances by distance travelled / stride length → no foot sliding.
    const stride = THREE.MathUtils.lerp(this.walkStride, this.runStride, runMix * wF + (1 - wF));
    const prevPhase = this.phase;
    this.phase = (this.phase + (speed * dt) / stride) % 1;
    for (const n of ['walk', 'run', 'runBack', 'strafeLeft', 'strafeRight']) {
      const a = this.actions[n];
      a.time = this.phase * a.getClip().duration;
    }
    // Foot contacts happen at phase 0.25 (left) and 0.75 (right) of the leg cycle.
    if (this.onFootstep && speed > 1.2 && L > 0.5) {
      for (const [mark, foot] of [[0.25, 'L'], [0.75, 'R']]) {
        const crossed = prevPhase <= this.phase ? (prevPhase < mark && this.phase >= mark) : (prevPhase < mark || this.phase >= mark);
        if (crossed) this.onFootstep(foot, speed);
      }
    }

    this.mixer.update(dt);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
