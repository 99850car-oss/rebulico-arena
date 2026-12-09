// Animation/ClipBuilder — bakes pose functions into real THREE.AnimationClip keyframe tracks
// (quaternion per bone, position for hips/root, scale for breathing). The resulting clips are
// played by AnimationMixer exactly like clips imported from a GLB, with crossfades and additive layers.
import * as THREE from 'three';

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();

/**
 * @param {string} name
 * @param {number} duration seconds
 * @param {(t:number, p:number)=>object} poseFn returns { rot:{bone:[x,y,z]}, pos:{bone:[dx,dy,dz]}, scale:{bone:[x,y,z]} }
 *        rotations are absolute euler offsets from bind pose (bind rotation is identity), positions are offsets.
 * @param {object} bones name → THREE.Bone (for bind positions)
 * @param {{fps?:number, additive?:boolean, basePose?:object, loop?:boolean}} opts
 */
export function bakeClip(name, duration, poseFn, bones, opts = {}) {
  const fps = opts.fps ?? 30;
  const frames = Math.max(2, Math.round(duration * fps) + 1);
  const times = new Float32Array(frames);
  const rotData = {}, posData = {}, scaleData = {};
  const base = opts.basePose ?? { rot: {}, pos: {}, scale: {} };

  for (let f = 0; f < frames; f++) {
    // For loops, the last frame equals the first one (p = 1 → same as p = 0).
    const t = (f / (frames - 1)) * duration;
    times[f] = t;
    const pose = poseFn(t, t / duration) || {};
    const rot = opts.additive ? (pose.rot || {}) : { ...base.rot, ...(pose.rot || {}) };
    const pos = opts.additive ? (pose.pos || {}) : { ...base.pos, ...(pose.pos || {}) };
    const scl = pose.scale || {};
    for (const bn in rot) (rotData[bn] ??= []).push(rot[bn]);
    for (const bn in pos) (posData[bn] ??= []).push(pos[bn]);
    for (const bn in scl) (scaleData[bn] ??= []).push(scl[bn]);
  }

  const tracks = [];
  const boneNames = opts.additive ? Object.keys(rotData) : Object.keys(bones);
  for (const bn of boneNames) {
    if (!bones[bn]) throw new Error(`Clip "${name}" animates unknown bone "${bn}"`);
    const arr = rotData[bn];
    if (arr && arr.length !== frames) throw new Error(`Clip "${name}": bone "${bn}" rotation missing on some frames`);
    const values = new Float32Array(frames * 4);
    for (let f = 0; f < frames; f++) {
      const r = arr ? arr[f] : [0, 0, 0];
      _e.set(r[0], r[1], r[2], 'XYZ');
      _q.setFromEuler(_e);
      // keep quaternion hemisphere continuous to avoid flips while interpolating
      if (f > 0) {
        const o = (f - 1) * 4;
        const dot = values[o] * _q.x + values[o + 1] * _q.y + values[o + 2] * _q.z + values[o + 3] * _q.w;
        if (dot < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
      }
      values.set([_q.x, _q.y, _q.z, _q.w], f * 4);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bn}.quaternion`, times, values));
  }
  for (const bn in posData) {
    if (!bones[bn]) throw new Error(`Clip "${name}" moves unknown bone "${bn}"`);
    const bp = bones[bn].userData.bindPosition;
    const values = new Float32Array(frames * 3);
    if (posData[bn].length !== frames) throw new Error(`Clip "${name}": bone "${bn}" position missing on some frames`);
    posData[bn].forEach((d, f) => values.set([bp.x + d[0], bp.y + d[1], bp.z + d[2]], f * 3));
    tracks.push(new THREE.VectorKeyframeTrack(`${bn}.position`, times, values));
  }
  // Non-additive clips always own hips/root position so blending never leaves stale offsets.
  if (!opts.additive) {
    for (const bn of ['root', 'hips']) {
      if (posData[bn] || !bones[bn]) continue;
      const bp = bones[bn].userData.bindPosition;
      tracks.push(new THREE.VectorKeyframeTrack(`${bn}.position`, [0, duration], [bp.x, bp.y, bp.z, bp.x, bp.y, bp.z]));
    }
    if (!scaleData.chest && bones.chest) {
      tracks.push(new THREE.VectorKeyframeTrack('chest.scale', [0, duration], [1, 1, 1, 1, 1, 1]));
    }
  }
  for (const bn in scaleData) {
    const values = new Float32Array(frames * 3);
    scaleData[bn].forEach((s, f) => values.set(s, f * 3));
    tracks.push(new THREE.VectorKeyframeTrack(`${bn}.scale`, times, values));
  }

  let clip = new THREE.AnimationClip(name, duration, tracks);
  if (opts.additive) {
    // Frame 0 of an additive clip is the neutral reference (all deltas zero).
    clip = THREE.AnimationUtils.makeClipAdditive(clip, 0, clip, fps);
  }
  clip.userData = { loop: !!opts.loop, additive: !!opts.additive };
  return clip;
}

// Small easing helpers for pose functions
export const ease = {
  clamp01: (x) => (x < 0 ? 0 : x > 1 ? 1 : x),
  smooth: (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); },
  outBack: (x) => { const c1 = 1.70158, c3 = c1 + 1; x = x < 0 ? 0 : x > 1 ? 1 : x; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; },
  outQuad: (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return 1 - (1 - x) * (1 - x); },
  inQuad: (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x; },
  /** 0 → 1 → 0 bump between a and b */
  bump: (t, a, b) => { if (t <= a || t >= b) return 0; const x = (t - a) / (b - a); return Math.sin(x * Math.PI); },
  /** fast attack, exponential decay */
  kick: (u, rise = 0.025, decay = 20) => (u < 0 ? 0 : u < rise ? u / rise : Math.exp(-(u - rise) * decay)),
};

export function lerpPose(a, b, k) { return a.map((v, i) => v + (b[i] - v) * k); }
