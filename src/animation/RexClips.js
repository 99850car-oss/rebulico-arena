// Animation/RexClips — all 15 required animations for REX, authored as keyframed poses.
// Timing of the attack clip is derived from the gameplay definition so recoil matches the shells.
import { bakeClip, ease } from './ClipBuilder.js';

const TAU = Math.PI * 2;
const { smooth, kick, bump, inQuad, outQuad } = ease;
const max0 = (v) => (v > 0 ? v : 0);

// Combat-ready stance: cannon forearm level and pointing forward, left fist in guard.
export const READY = {
  rot: {
    spine: [0.04, 0, 0], chest: [0, -0.12, 0], neck: [0, 0.05, 0], head: [-0.04, 0.07, 0],
    upperArmR: [-0.35, 0, -0.12], foreArmR: [-1.2, 0, 0],
    upperArmL: [-0.45, 0, 0.2], foreArmL: [-1.15, 0, 0.1], handL: [0.1, 0, 0],
    thighL: [-0.04, 0, 0.05], thighR: [-0.04, 0, -0.05], shinL: [0.08, 0, 0], shinR: [0.08, 0, 0],
    footL: [-0.04, 0, -0.05], footR: [-0.04, 0, 0.05],
  },
  pos: {},
};

/** Base pose + additive euler offsets. */
function R(adds) {
  const out = {};
  for (const k in READY.rot) out[k] = READY.rot[k].slice();
  for (const k in adds) {
    const b = out[k] || [0, 0, 0];
    out[k] = [b[0] + adds[k][0], b[1] + adds[k][1], b[2] + adds[k][2]];
  }
  return out;
}

function lerpRot(a, b, k) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const n of keys) {
    const x = a[n] || [0, 0, 0], y = b[n] || [0, 0, 0];
    out[n] = [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k];
  }
  return out;
}

function legCycle(p, amp, knee, lean) {
  const s = Math.sin(TAU * p), c = Math.cos(TAU * p);
  const thL = -amp * s - 0.04, thR = amp * s - 0.04;
  const shL = 0.12 + knee * max0(c), shR = 0.12 + knee * max0(-c);
  return {
    thighL: [thL, 0, 0.05], thighR: [thR, 0, -0.05],
    shinL: [shL, 0, 0], shinR: [shR, 0, 0],
    footL: [-0.45 * (thL + shL) + 0.1, 0, -0.04], footR: [-0.45 * (thR + shR) + 0.1, 0, 0.04],
    spine: [lean, 0, 0],
  };
}

export function buildRexClips(bones, attackDef) {
  const B = bones;
  const clips = {};
  const mk = (name, dur, fn, opts = {}) => { clips[name] = bakeClip(name, dur, fn, B, { basePose: READY, ...opts }); };

  // 1. Idle with breathing
  mk('idle', 2.4, (t, p) => {
    const b = Math.sin(TAU * p);
    return {
      rot: R({
        spine: [0.02 * b, 0, 0], chest: [-0.015 * b, 0, 0], head: [0.03 * Math.sin(TAU * p + 1), 0.04 * Math.sin(TAU * p), 0],
        upperArmL: [0.04 * b, 0, 0.02 * b], upperArmR: [0.03 * b, 0, 0], shinL: [0.03 * (1 + b), 0, 0], shinR: [0.03 * (1 + b), 0, 0],
        thighL: [-0.015 * (1 + b), 0, 0], thighR: [-0.015 * (1 + b), 0, 0],
      }),
      pos: { hips: [0, -0.008 * (1 + b), 0] },
      scale: { chest: [1 + 0.012 * (1 + b), 1 + 0.018 * (1 + b), 1 + 0.012 * (1 + b)] },
    };
  }, { loop: true });

  // 2. Walk (phase-driven by actual ground speed)
  mk('walk', 1.0, (t, p) => {
    const s = Math.sin(TAU * p), c = Math.cos(TAU * p);
    const leg = legCycle(p, 0.42, 0.6, 0.06);
    return {
      rot: R({ ...leg, hips: [0, 0.1 * s, 0], chest: [0, -0.09 * s, 0], head: [0, 0.05 * s, 0],
        upperArmL: [0.35 * s, 0, 0], upperArmR: [0.05 * s, 0, 0] }),
      pos: { hips: [0, -0.03 + 0.03 * Math.abs(c), 0] },
    };
  }, { loop: true });

  // 3. Run
  mk('run', 1.0, (t, p) => {
    const s = Math.sin(TAU * p), c = Math.cos(TAU * p);
    const leg = legCycle(p, 0.78, 1.1, 0.2);
    return {
      rot: R({ ...leg, hips: [0, 0.16 * s, 0], chest: [0.04, -0.17 * s, 0], head: [-0.12, 0.12 * s, 0],
        upperArmL: [0.75 * s, 0, 0.05], foreArmL: [-0.2, 0, 0], upperArmR: [0.08 * s, 0, 0] }),
      pos: { hips: [0, -0.05 + 0.065 * Math.abs(c), 0] },
    };
  }, { loop: true });

  // Running backwards: reversed leg cycle, slight back lean, cannon held steady
  mk('runBack', 1.0, (t, p) => {
    const q = 1 - p;
    const s = Math.sin(TAU * q), c = Math.cos(TAU * q);
    const leg = legCycle(q, 0.55, 0.9, -0.07);
    return {
      rot: R({ ...leg, hips: [0, 0.1 * s, 0], chest: [0, -0.1 * s, 0], upperArmL: [0.35 * s, 0, 0.1] }),
      pos: { hips: [0, -0.04 + 0.05 * Math.abs(c), 0] },
    };
  }, { loop: true });

  // 4. Lateral movement (side-steps). d = +1 → toward the character's left (+X local)
  const strafe = (d) => (t, p) => {
    const s = Math.sin(TAU * p), c = Math.cos(TAU * p);
    const lead = d > 0 ? 'L' : 'R', trail = d > 0 ? 'R' : 'L';
    const liftLead = max0(s), liftTrail = max0(-s);
    const rot = R({
      [`thigh${lead}`]: [-0.4 * liftLead, 0, d * (0.08 + 0.3 * liftLead)],
      [`thigh${trail}`]: [-0.4 * liftTrail, 0, d * (-0.08 + 0.3 * liftTrail)],
      [`shin${lead}`]: [0.15 + 0.8 * liftLead, 0, 0],
      [`shin${trail}`]: [0.15 + 0.8 * liftTrail, 0, 0],
      [`foot${lead}`]: [-0.3 * liftLead, 0, -d * 0.15 * liftLead],
      [`foot${trail}`]: [-0.3 * liftTrail, 0, -d * 0.15 * liftTrail],
      hips: [0, 0, -0.07 * d], spine: [0.08, 0, 0.05 * d], head: [0, 0, 0.03 * d],
      upperArmL: [0.1 * c, 0, 0.15 + 0.1 * liftLead],
    });
    return { rot, pos: { hips: [0, -0.045 + 0.04 * Math.abs(c), 0] } };
  };
  mk('strafeLeft', 1.0, strafe(1), { loop: true });
  mk('strafeRight', 1.0, strafe(-1), { loop: true });

  // 5. Basic attack (additive upper-body layer) — 3 recoil kicks timed exactly like the shells
  const a = attackDef;
  const shotTimes = Array.from({ length: a.projectiles }, (_, k) => a.windup + k * a.burstInterval);
  const atkDur = shotTimes[shotTimes.length - 1] + 0.32;
  clips.attack = bakeClip('attack', atkDur, (t) => {
    let K = 0;
    for (const tk of shotTimes) K += kick(t - tk, 0.02, 16);
    K = Math.min(K, 1.3);
    const anticip = smooth(t / a.windup) * (1 - smooth((t - shotTimes[shotTimes.length - 1]) / 0.28));
    return {
      rot: {
        upperArmR: [-0.12 * anticip + 0.12 * K, 0, -0.05 * anticip], foreArmR: [-0.3 * K, 0, 0],
        spine: [-0.07 * K, 0, 0], chest: [-0.03 * anticip, -0.06 * anticip, 0], head: [-0.06 * K, 0, 0],
        upperArmL: [0.08 * K, 0, 0.06 * K],
      },
      pos: { hips: [0, -0.012 * K, -0.035 * K] },
    };
  }, B, { additive: true, fps: 60 });
  clips.attack.userData.shotTimes = shotTimes;

  // 6. Reload (additive): pump the cannon, left hand taps it
  clips.reload = bakeClip('reload', 0.45, (t) => {
    const up = bump(t, 0, 0.24), tap = bump(t, 0.12, 0.42);
    return {
      rot: {
        upperArmR: [0.14 * up, 0, 0], foreArmR: [-0.22 * up, 0, 0], chest: [0, 0.1 * tap, 0],
        upperArmL: [-0.15 * tap, 0, -0.3 * tap], foreArmL: [-0.2 * tap, 0, -0.25 * tap], head: [0.1 * tap, -0.08 * tap, 0],
      },
    };
  }, B, { additive: true });

  // Shield cast (additive): brace, chest out, shout
  clips.shieldCast = bakeClip('shieldCast', 0.5, (t) => {
    const b = bump(t, 0, 0.5), k = kick(t, 0.06, 5);
    return {
      rot: {
        upperArmL: [-0.35 * b, 0, 0.55 * k], foreArmL: [-0.3 * b, 0, 0], upperArmR: [-0.2 * b, 0, -0.35 * k],
        spine: [-0.14 * k, 0, 0], chest: [-0.08 * k, 0, 0], head: [-0.22 * k, 0, 0],
      },
      pos: { hips: [0, -0.04 * b, 0] },
    };
  }, B, { additive: true });

  // 9. Taking damage (additive flinch)
  clips.hit = bakeClip('hit', 0.36, (t) => {
    const k = kick(t, 0.03, 9);
    return {
      rot: { spine: [-0.26 * k, 0, 0.06 * k], head: [-0.32 * k, 0, 0.1 * k], upperArmL: [0, 0, 0.35 * k], upperArmR: [0.1 * k, 0, -0.25 * k] },
      pos: { hips: [0, -0.025 * k, -0.06 * k] },
    };
  }, B, { additive: true });

  // 7. Special preparation (charging, trembling)
  const prepRot = (tr) => R({
    thighL: [-0.5, 0, 0.12], thighR: [0.25, 0, -0.14], shinL: [0.75, 0, 0], shinR: [0.4, 0, 0],
    footL: [-0.25, 0, 0], footR: [-0.55, 0, 0],
    spine: [0.12 + tr, 0, 0], chest: [-0.05, -0.25, 0], head: [-0.1, -0.12, 0],
    upperArmR: [-0.55, 0, 0.02], foreArmR: [-0.1, 0, 0],            // cannon aimed ~35° above horizon
    upperArmL: [-0.35, -0.25, -0.3], foreArmL: [-0.5, 0, -0.2],
  });
  mk('specialPrep', 1.0, (t, p) => {
    const tr = 0.018 * Math.sin(TAU * 12 * p);
    return { rot: prepRot(tr), pos: { hips: [0.01 * Math.sin(TAU * 9 * p), -0.12, -0.04] } };
  }, { loop: true });

  // 8. Special execution (big launch recoil, then back to ready)
  mk('specialExec', 0.85, (t) => {
    const K = kick(t - 0.06, 0.03, 6);
    const back = smooth((t - 0.32) / 0.5);
    const blast = prepRot(0);
    blast.spine[0] -= 0.35 * K; blast.upperArmR[0] += 0.25 * K; blast.foreArmR[0] -= 0.4 * K; blast.head[0] -= 0.2 * K;
    blast.upperArmL[2] += 0.5 * K;
    return {
      rot: lerpRot(blast, READY.rot, back),
      pos: { hips: [0, -0.12 * (1 - back), (-0.04 - 0.2 * K) * (1 - back)] },
    };
  });

  // 10. Stunned (dizzy head circles, dangling arms)
  mk('stun', 1.2, (t, p) => {
    const w = TAU * p;
    return {
      rot: {
        ...READY.rot,
        head: [0.22 * Math.cos(w), 0, 0.25 * Math.sin(w)], neck: [0.05, 0, 0.06 * Math.sin(w)],
        spine: [0.14 + 0.05 * Math.sin(w), 0, 0.08 * Math.sin(w)], chest: [0.05, 0, 0],
        upperArmL: [0.15 + 0.1 * Math.sin(w + 1), 0, 0.14], foreArmL: [-0.25, 0, 0],
        upperArmR: [0.05, 0, -0.12], foreArmR: [-0.35, 0, 0],
        hips: [0, 0, 0.06 * Math.sin(w)], shinL: [0.3 + 0.08 * Math.sin(w), 0, 0], shinR: [0.3 - 0.08 * Math.sin(w), 0, 0],
        thighL: [-0.15, 0, 0.06], thighR: [-0.15, 0, -0.06],
      },
      pos: { hips: [0, -0.06 + 0.02 * Math.sin(2 * w), 0] },
    };
  }, { loop: true });

  // 11. Death (stagger, fall on the back, small bounce, held)
  mk('death', 1.3, (t) => {
    const st = smooth(t / 0.22);
    const f = inQuad((t - 0.18) / 0.5);
    const bounce = bump(t, 0.68, 0.9) * 0.6;
    const fall = Math.min(1, f) - bounce * 0.08;
    return {
      rot: {
        ...READY.rot,
        root: [-(Math.PI / 2 - 0.1) * fall, 0, 0],
        spine: [-0.3 * st + 0.2 * fall, 0, 0], head: [-0.4 * st + 0.3 * fall, 0.2 * fall, 0],
        upperArmL: [0.3 * fall, 0, 0.7 * st + 0.6 * fall], foreArmL: [-0.3, 0, 0],
        upperArmR: [0.2 * fall, 0, -0.6 * st - 0.5 * fall], foreArmR: [-0.6, 0, 0],
        thighL: [-0.5 * fall, 0, 0.15], thighR: [-0.25 * fall, 0, -0.15], shinL: [0.5 * fall, 0, 0], shinR: [0.2, 0, 0],
      },
      pos: { root: [0, 0.3 * Math.min(1, f) + bounce * 0.1, -0.12 * st], hips: [0, 0, -0.06 * st] },
    };
  });

  // 12. Victory (cannon to the sky, double hop, fist pump)
  mk('victory', 2.0, (t, p) => {
    const hop = Math.abs(Math.sin(TAU * p * 2));
    const pump = Math.sin(TAU * p * 2);
    return {
      rot: R({
        upperArmR: [-2.35 + 0.12 * pump, 0, -0.05], foreArmR: [0.95, 0, 0], // with READY → cannon near vertical
        upperArmL: [-0.2 - 0.25 * pump, 0, 0.15], foreArmL: [-0.85, 0, -0.2],
        head: [-0.2, 0.12 * Math.sin(TAU * p), 0], chest: [-0.12, 0.2 * Math.sin(TAU * p), 0],
        thighL: [-0.25 * hop, 0, 0], thighR: [-0.25 * hop, 0, 0], shinL: [0.45 * hop, 0, 0], shinR: [0.45 * hop, 0, 0],
      }),
      pos: { hips: [0, 0.1 * hop - 0.03, 0] },
      scale: { chest: [1.04, 1.04, 1.04] },
    };
  }, { loop: true });

  // 13. Defeat (slumped, heavy breathing, cannon dragging)
  mk('defeat', 2.4, (t, p) => {
    const b = Math.sin(TAU * p);
    return {
      rot: {
        ...READY.rot,
        spine: [0.38 + 0.03 * b, 0, 0], chest: [0.1, 0, 0], head: [0.42 + 0.04 * Math.sin(TAU * p + 1), 0.12 * b, 0],
        upperArmL: [0.12, 0, 0.08], foreArmL: [-0.15, 0, 0], upperArmR: [0.18, 0, -0.08], foreArmR: [-0.2, 0, 0],
        thighL: [-0.12, 0, 0.05], thighR: [-0.12, 0, -0.05], shinL: [0.25, 0, 0], shinR: [0.25, 0, 0],
      },
      pos: { hips: [0, -0.05 - 0.01 * b, 0] },
      scale: { chest: [1 + 0.02 * b, 1 + 0.025 * b, 1 + 0.02 * b] },
    };
  }, { loop: true });

  // 14. Arena entry (drop in, squash landing, flex)
  mk('spawn', 1.25, (t) => {
    const fall = t < 0.3 ? 1 - inQuad(t / 0.3) : 0;
    const k = kick(t - 0.3, 0.05, 6);
    const flex = bump(t, 0.5, 1.2);
    return {
      rot: R({
        upperArmL: [-0.4 * fall, 0, 1.1 * fall + 0.3 * flex], upperArmR: [-0.3 * fall - 1.5 * flex, 0, -0.9 * fall], foreArmR: [0.6 * flex, 0, 0],
        thighL: [-0.3 * fall - 0.6 * k, 0, 0.1], thighR: [0.2 * fall - 0.6 * k, 0, -0.1], shinL: [0.6 * fall + 0.95 * k, 0, 0], shinR: [0.3 * fall + 0.95 * k, 0, 0],
        footL: [-0.35 * k, 0, 0], footR: [-0.35 * k, 0, 0],
        spine: [0.3 * k - 0.1 * flex, 0, 0], head: [-0.25 * fall - 0.15 * flex, 0, 0], chest: [0, 0.15 * flex, 0],
      }),
      pos: { root: [0, 3.2 * fall, 0], hips: [0, -0.22 * k, 0] },
    };
  });

  // 15. Menu showcase (cannon twirl, flex, proud hop) — loops cleanly
  mk('showcase', 3.4, (t) => {
    const twirl = smooth((t - 0.2) / 0.8) * TAU;
    const raise = bump(t, 0.1, 1.2);
    const flex = bump(t, 1.2, 2.4);
    const hop = Math.abs(Math.sin(Math.PI * smooth((t - 2.4) / 0.7) * 2));
    return {
      rot: R({
        upperArmR: [-0.9 * raise - 1.6 * flex, 0, -0.15 * raise], foreArmR: [0.2 * raise + 0.8 * flex, twirl, 0],
        upperArmL: [-0.4 * flex, 0, -0.3 * flex + 0.2 * raise], foreArmL: [-0.9 * flex, 0, -0.5 * flex],
        chest: [-0.12 * flex, -0.3 * raise + 0.25 * flex, 0], head: [-0.1 * flex, -0.2 * raise + 0.3 * flex, 0.12 * flex],
        thighL: [-0.3 * hop, 0, 0], thighR: [-0.3 * hop, 0, 0], shinL: [0.5 * hop, 0, 0], shinR: [0.5 * hop, 0, 0],
      }),
      pos: { hips: [0, 0.12 * hop, 0] },
      scale: { chest: [1 + 0.05 * flex, 1 + 0.05 * flex, 1 + 0.05 * flex] },
    };
  }, { loop: true });

  return clips;
}

export const REX_LOCOMOTION = {
  walkStride: 1.15, // meters per full walk cycle
  runStride: 1.55,  // meters per full run cycle
};
