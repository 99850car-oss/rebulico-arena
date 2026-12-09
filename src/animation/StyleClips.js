// Animation/StyleClips — the full animation set for every fighting style:
// cannon (REX), dual (NYX), caster (VOLT, EMBER, BLOOM), brawler (BRUTUS), rifle (PIX), bow (FROST), boss.
// Same clip names for every character (idle, walk, run, runBack, strafeLeft/Right, attack, reload, hit,
// shieldCast, specialPrep, specialExec, stun, death, victory, victoryLegend, defeat, spawn, showcase,
// showcaseLegend). Attack recoil timing comes from each character's gameplay definition.
import { bakeClip, ease } from './ClipBuilder.js';
import { buildRexClips } from './RexClips.js';

const TAU = Math.PI * 2;
const { smooth, kick, bump, inQuad } = ease;
const max0 = (v) => (v > 0 ? v : 0);

const READY = {
  dual: {
    rot: { spine: [0.18, 0, 0], head: [-0.12, 0, 0], upperArmL: [-0.55, 0, 0.35], foreArmL: [-1.1, 0, 0], upperArmR: [-0.55, 0, -0.35], foreArmR: [-1.1, 0, 0],
      thighL: [-0.25, 0, 0.08], thighR: [-0.25, 0, -0.08], shinL: [0.45, 0, 0], shinR: [0.45, 0, 0], footL: [-0.2, 0, 0], footR: [-0.2, 0, 0] },
    hips: -0.06, swing: [0.35, 0.35],
  },
  caster: {
    rot: { spine: [0.03, 0, 0], chest: [0, -0.1, 0], upperArmR: [-0.5, 0, -0.25], foreArmR: [-0.7, 0, 0], handR: [-0.3, 0, 0], upperArmL: [-0.2, 0, 0.3], foreArmL: [-0.5, 0, 0.1],
      thighL: [-0.04, 0, 0.05], thighR: [-0.04, 0, -0.05], shinL: [0.08, 0, 0], shinR: [0.08, 0, 0] },
    hips: 0, swing: [0.7, 0.15],
  },
  brawler: {
    rot: { spine: [0.25, 0, 0], head: [-0.25, 0, 0], upperArmL: [-0.45, 0, 0.45], foreArmL: [-1.2, 0, 0], upperArmR: [-0.45, 0, -0.45], foreArmR: [-1.2, 0, 0],
      thighL: [-0.15, 0, 0.12], thighR: [-0.15, 0, -0.12], shinL: [0.3, 0, 0], shinR: [0.3, 0, 0], footL: [-0.15, 0, -0.1], footR: [-0.15, 0, 0.1] },
    hips: -0.04, swing: [0.45, 0.45],
  },
  rifle: {
    rot: { chest: [0, -0.25, 0], head: [0, 0.2, 0], upperArmR: [-0.35, 0, -0.1], foreArmR: [-1.22, 0, 0], upperArmL: [-1.0, -0.6, 0], foreArmL: [-0.7, 0, 0],
      thighL: [-0.04, 0, 0.05], thighR: [-0.04, 0, -0.05], shinL: [0.08, 0, 0], shinR: [0.08, 0, 0] },
    hips: 0, swing: [0.05, 0.04],
  },
  bow: {
    rot: { chest: [0, 0.35, 0], head: [0, -0.3, 0], upperArmL: [-1.45, 0, -0.05], foreArmL: [-0.08, 0, 0], upperArmR: [-1.3, 0, -0.35], foreArmR: [-1.8, 0, 0],
      thighL: [-0.04, 0, 0.08], thighR: [-0.04, 0, -0.08], shinL: [0.1, 0, 0], shinR: [0.1, 0, 0] },
    hips: 0, swing: [0.06, 0.06],
  },
  boss: {
    rot: { spine: [0.15, 0, 0], head: [-0.15, 0, 0], upperArmL: [-0.35, 0, 0.35], foreArmL: [-1.0, 0, 0], upperArmR: [-0.35, 0, -0.35], foreArmR: [-1.0, 0, 0],
      thighL: [-0.1, 0, 0.1], thighR: [-0.1, 0, -0.1], shinL: [0.2, 0, 0], shinR: [0.2, 0, 0] },
    hips: -0.02, swing: [0.3, 0.3],
  },
};

function plus(base, adds) {
  const out = {};
  for (const k in base) out[k] = base[k].slice();
  for (const k in adds) { const b = out[k] || [0, 0, 0]; out[k] = [b[0] + adds[k][0], b[1] + adds[k][1], b[2] + adds[k][2]]; }
  return out;
}

function lerpRot(a, b, k) {
  const out = {};
  for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[n] || [0, 0, 0], y = b[n] || [0, 0, 0];
    out[n] = [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k];
  }
  return out;
}

function legCycle(p, amp, knee, lean, base) {
  const s = Math.sin(TAU * p), c = Math.cos(TAU * p);
  const thL = -amp * s, thR = amp * s;
  const shL = 0.12 + knee * max0(c), shR = 0.12 + knee * max0(-c);
  return {
    thighL: [thL + (base.thighL?.[0] ?? 0) * 0.3, 0, base.thighL?.[2] ?? 0.05], thighR: [thR + (base.thighR?.[0] ?? 0) * 0.3, 0, base.thighR?.[2] ?? -0.05],
    shinL: [shL, 0, 0], shinR: [shR, 0, 0],
    footL: [-0.45 * (thL + shL) + 0.1, 0, -0.04], footR: [-0.45 * (thR + shR) + 0.1, 0, 0.04],
    spineLean: lean,
  };
}

export function buildStyleClips(bones, def, style, opts = {}) {
  if (style === 'cannon') return withLegendClips(buildRexClips(bones, def.attack), bones, 'cannon', READY_CANNON());
  const R = READY[style];
  if (!R) throw new Error(`Unknown animation style "${style}"`);
  const B = bones;
  const clips = {};
  const base = { rot: R.rot, pos: { hips: [0, R.hips, 0] } };
  const mk = (name, dur, fn, o = {}) => { clips[name] = bakeClip(name, dur, fn, B, { basePose: base, ...o }); };
  const add = (name, dur, fn) => { clips[name] = bakeClip(name, dur, fn, B, { additive: true, fps: 60 }); };
  const [swL, swR] = R.swing;

  mk('idle', 2.4, (t, p) => {
    const b = Math.sin(TAU * p);
    return {
      rot: plus(R.rot, { spine: [0.02 * b, 0, 0], head: [0.03 * Math.sin(TAU * p + 1), 0.04 * Math.sin(TAU * p), 0], upperArmL: [0.04 * b, 0, 0.02 * b], upperArmR: [0.04 * b, 0, -0.02 * b] }),
      pos: { hips: [0, R.hips - 0.008 * (1 + b), 0] },
      scale: { chest: [1 + 0.012 * (1 + b), 1 + 0.018 * (1 + b), 1 + 0.012 * (1 + b)] },
    };
  }, { loop: true });

  const loco = (amp, knee, lean, bob, armK, reverse = false) => (t, p) => {
    const q = reverse ? 1 - p : p;
    const s = Math.sin(TAU * q), c = Math.cos(TAU * q);
    const leg = legCycle(q, amp, knee, lean, R.rot);
    const lean0 = leg.spineLean; delete leg.spineLean;
    const rot = plus({ ...R.rot, ...leg }, { spine: [lean0, 0, 0], hips: [0, 0.12 * s, 0], chest: [0, -0.12 * s, 0], upperArmL: [swL * armK * s, 0, 0], upperArmR: [-swR * armK * s, 0, 0] });
    return { rot, pos: { hips: [0, R.hips - bob + bob * 1.2 * Math.abs(c), 0] } };
  };
  mk('walk', 1.0, loco(0.42, 0.6, 0.05, 0.03, 0.6), { loop: true });
  mk('run', 1.0, loco(0.78, 1.1, 0.18, 0.05, 1), { loop: true });
  mk('runBack', 1.0, loco(0.55, 0.9, -0.07, 0.04, 0.5, true), { loop: true });
  const strafe = (d) => (t, p) => {
    const s = Math.sin(TAU * p), c = Math.cos(TAU * p);
    const lead = d > 0 ? 'L' : 'R', trail = d > 0 ? 'R' : 'L';
    const lL = max0(s), lT = max0(-s);
    return {
      rot: plus(R.rot, {
        [`thigh${lead}`]: [-0.4 * lL, 0, d * (0.08 + 0.3 * lL)], [`thigh${trail}`]: [-0.4 * lT, 0, d * (-0.08 + 0.3 * lT)],
        [`shin${lead}`]: [0.15 + 0.8 * lL, 0, 0], [`shin${trail}`]: [0.15 + 0.8 * lT, 0, 0],
        hips: [0, 0, -0.07 * d], spine: [0.05, 0, 0.05 * d],
      }),
      pos: { hips: [0, R.hips - 0.045 + 0.04 * Math.abs(c), 0] },
    };
  };
  mk('strafeLeft', 1.0, strafe(1), { loop: true });
  mk('strafeRight', 1.0, strafe(-1), { loop: true });

  // ---- attack (additive), synced to the definition's windup/burst timing
  const a = def.attack;
  const n = a.kind === 'melee' ? a.slashes : a.projectiles;
  const shotTimes = Array.from({ length: n }, (_, k) => a.windup + k * a.burstInterval);
  const atkDur = shotTimes[n - 1] + 0.34;
  add('attack', atkDur, (t) => {
    let K = 0;
    for (const tk of shotTimes) K += kick(t - tk, 0.025, 14);
    K = Math.min(K, 1.3);
    const an = smooth(t / a.windup) * (1 - smooth((t - shotTimes[n - 1]) / 0.3));
    const rot = ATTACK_POSES[style](t, K, an, shotTimes);
    return { rot, pos: { hips: [0, -0.01 * K, style === 'brawler' ? 0.1 * K : -0.02 * K] } };
  });
  clips.attack.userData.shotTimes = shotTimes;

  add('reload', 0.45, (t) => {
    const up = bump(t, 0, 0.25), tap = bump(t, 0.1, 0.42);
    return { rot: { chest: [0, 0.08 * tap, 0], head: [0.1 * tap, -0.08 * tap, 0], upperArmR: [0.12 * up, 0, 0], handR: [-0.3 * up, 0, 0], upperArmL: [-0.12 * tap, 0, 0.15 * tap] } };
  });
  add('hit', 0.36, (t) => {
    const k = kick(t, 0.03, 9);
    return { rot: { spine: [-0.26 * k, 0, 0.06 * k], head: [-0.32 * k, 0, 0.1 * k], upperArmL: [0, 0, 0.35 * k], upperArmR: [0.1 * k, 0, -0.25 * k] }, pos: { hips: [0, -0.025 * k, -0.06 * k] } };
  });
  add('shieldCast', 0.5, (t) => {
    const b = bump(t, 0, 0.5), k = kick(t, 0.06, 5);
    return { rot: { upperArmL: [-0.5 * b, 0, 0.5 * k], upperArmR: [-0.5 * b, 0, -0.5 * k], spine: [-0.14 * k, 0, 0], head: [-0.22 * k, 0, 0] }, pos: { hips: [0, -0.04 * b, 0] } };
  });

  // ---- special
  const prep = PREP_POSES[style](R);
  mk('specialPrep', 1.0, (t, p) => {
    const tr = 0.018 * Math.sin(TAU * 12 * p);
    return { rot: plus(prep.rot, { spine: [tr, 0, 0] }), pos: { hips: [0.01 * Math.sin(TAU * 9 * p), prep.hips, -0.03] } };
  }, { loop: true });
  mk('specialExec', 0.85, (t) => {
    const K = kick(t - 0.06, 0.04, 6);
    const back = smooth((t - 0.35) / 0.5);
    const blast = plus(prep.rot, EXEC_DELTA[style](K));
    return { rot: lerpRot(blast, R.rot, back), pos: { hips: [0, prep.hips * (1 - back) + R.hips * back, (-0.04 + (style === 'dual' ? 0.25 : -0.12) * K) * (1 - back)] } };
  });

  // ---- states
  mk('stun', 1.2, (t, p) => {
    const w = TAU * p;
    return {
      rot: { ...R.rot, head: [0.22 * Math.cos(w), 0, 0.25 * Math.sin(w)], spine: [0.14 + 0.05 * Math.sin(w), 0, 0.08 * Math.sin(w)],
        upperArmL: [0.15 + 0.1 * Math.sin(w + 1), 0, 0.14], foreArmL: [-0.25, 0, 0], upperArmR: [0.05, 0, -0.12], foreArmR: [-0.35, 0, 0],
        hips: [0, 0, 0.06 * Math.sin(w)], shinL: [0.3 + 0.08 * Math.sin(w), 0, 0], shinR: [0.3 - 0.08 * Math.sin(w), 0, 0], thighL: [-0.15, 0, 0.06], thighR: [-0.15, 0, -0.06] },
      pos: { hips: [0, -0.06 + 0.02 * Math.sin(2 * w), 0] },
    };
  }, { loop: true });

  mk('death', 1.3, (t) => {
    const st = smooth(t / 0.22), f = inQuad((t - 0.18) / 0.5), bounce = bump(t, 0.68, 0.9) * 0.6;
    const fall = Math.min(1, f) - bounce * 0.08;
    return {
      rot: { ...R.rot, root: [-(Math.PI / 2 - 0.1) * fall, 0, 0], spine: [-0.3 * st + 0.2 * fall, 0, 0], head: [-0.4 * st + 0.3 * fall, 0.2 * fall, 0],
        upperArmL: [0.3 * fall, 0, 0.7 * st + 0.6 * fall], foreArmL: [-0.3, 0, 0], upperArmR: [0.2 * fall, 0, -0.6 * st - 0.5 * fall], foreArmR: [-0.6, 0, 0],
        thighL: [-0.5 * fall, 0, 0.15], thighR: [-0.25 * fall, 0, -0.15], shinL: [0.5 * fall, 0, 0], shinR: [0.2, 0, 0] },
      pos: { root: [0, 0.3 * Math.min(1, f) + bounce * 0.1, -0.12 * st], hips: [0, 0, -0.06 * st] },
    };
  });

  mk('victory', 2.0, (t, p) => {
    const hop = Math.abs(Math.sin(TAU * p * 2)), pump = Math.sin(TAU * p * 2);
    return { rot: plus(R.rot, VICTORY_DELTA[style](p, hop, pump)), pos: { hips: [0, R.hips + 0.1 * hop - 0.03, 0] }, scale: { chest: [1.04, 1.04, 1.04] } };
  }, { loop: true });

  mk('defeat', 2.4, (t, p) => {
    const b = Math.sin(TAU * p);
    return {
      rot: { ...R.rot, spine: [0.38 + 0.03 * b, 0, 0], chest: [0.1, 0, 0], head: [0.42 + 0.04 * Math.sin(TAU * p + 1), 0.12 * b, 0],
        upperArmL: [0.12, 0, 0.08], foreArmL: [-0.15, 0, 0], upperArmR: [0.18, 0, -0.08], foreArmR: [-0.2, 0, 0],
        thighL: [-0.12, 0, 0.05], thighR: [-0.12, 0, -0.05], shinL: [0.25, 0, 0], shinR: [0.25, 0, 0] },
      pos: { hips: [0, -0.05 - 0.01 * b, 0] },
    };
  }, { loop: true });

  mk('spawn', 1.25, (t) => {
    const fall = t < 0.3 ? 1 - inQuad(t / 0.3) : 0, k = kick(t - 0.3, 0.05, 6), flex = bump(t, 0.5, 1.2);
    return {
      rot: plus(R.rot, { upperArmL: [-0.4 * fall - 1.2 * flex, 0, 1.1 * fall], upperArmR: [-0.3 * fall - 1.2 * flex, 0, -0.9 * fall],
        thighL: [-0.3 * fall - 0.6 * k, 0, 0], thighR: [0.2 * fall - 0.6 * k, 0, 0], shinL: [0.6 * fall + 0.95 * k, 0, 0], shinR: [0.3 * fall + 0.95 * k, 0, 0],
        spine: [0.3 * k - 0.1 * flex, 0, 0], head: [-0.25 * fall - 0.15 * flex, 0, 0] }),
      pos: { root: [0, 3.2 * fall, 0], hips: [0, R.hips - 0.22 * k, 0] },
    };
  });

  mk('showcase', 3.4, (t) => {
    const wave = bump(t, 0.1, 1.3), twirl = smooth((t - 1.3) / 0.9) * TAU, flex = bump(t, 1.2, 2.5);
    const hop = Math.abs(Math.sin(Math.PI * smooth((t - 2.5) / 0.7) * 2));
    return {
      rot: plus(R.rot, {
        upperArmL: [-2.3 * wave, 0, 0.3 * wave + 0.15 * Math.sin(t * 18) * wave], foreArmL: [0.6 * wave, 0, 0],
        foreArmR: [0, twirl, 0], upperArmR: [-0.5 * flex, 0, 0], chest: [-0.1 * flex, 0.25 * flex, 0], head: [-0.1 * flex, -0.15 * wave + 0.25 * flex, 0.12 * wave],
        thighL: [-0.3 * hop, 0, 0], thighR: [-0.3 * hop, 0, 0], shinL: [0.5 * hop, 0, 0], shinR: [0.5 * hop, 0, 0],
      }),
      pos: { hips: [0, R.hips + 0.12 * hop, 0] },
    };
  }, { loop: true });

  return withLegendClips(clips, bones, style, R);
}

function READY_CANNON() {
  return { rot: { spine: [0.04, 0, 0], chest: [0, -0.12, 0], upperArmR: [-0.35, 0, -0.12], foreArmR: [-1.2, 0, 0], upperArmL: [-0.45, 0, 0.2], foreArmL: [-1.15, 0, 0.1] }, hips: 0 };
}

/** Legendary skins get their own victory (full spin + jump + pose) and showcase (spin + power pose). */
function withLegendClips(clips, bones, style, R) {
  const base = { rot: R.rot, pos: { hips: [0, R.hips, 0] } };
  clips.victoryLegend = bakeClip('victoryLegend', 2.4, (t) => {
    const spin = smooth(t / 0.8) * TAU, jump = bump(t, 0.1, 0.8), pose = smooth((t - 0.8) / 0.3);
    const breath = Math.sin(TAU * t / 2.4);
    return {
      rot: plus(R.rot, { root: [0, spin, 0], upperArmL: [-2.6 * pose, 0, 0.5 * pose], upperArmR: [-2.6 * pose, 0, -0.5 * pose], foreArmL: [0.4 * pose, 0, 0], foreArmR: [0.4 * pose, 0, 0], head: [-0.3 * pose + 0.03 * breath, 0, 0], spine: [-0.15 * pose, 0, 0],
        thighL: [-0.6 * jump, 0, 0], thighR: [-0.6 * jump, 0, 0], shinL: [1.0 * jump, 0, 0], shinR: [1.0 * jump, 0, 0] }),
      pos: { root: [0, 1.1 * jump, 0], hips: [0, R.hips, 0] },
      scale: { chest: [1 + 0.06 * pose, 1 + 0.06 * pose, 1 + 0.06 * pose] },
    };
  }, bones, { basePose: base, loop: true });
  clips.showcaseLegend = bakeClip('showcaseLegend', 3.0, (t) => {
    const spin = smooth((t - 0.2) / 1.0) * TAU, flex = bump(t, 1.2, 2.8);
    return {
      rot: plus(R.rot, { hips: [0, spin, 0], upperArmL: [-1.4 * flex, 0, 0.9 * flex], foreArmL: [-1.3 * flex, 0, 0], upperArmR: [-1.4 * flex, 0, -0.9 * flex], foreArmR: [-1.3 * flex, 0, 0], head: [-0.2 * flex, 0, 0], spine: [-0.1 * flex, 0, 0] }),
      pos: { hips: [0, R.hips + 0.05 * flex, 0] },
      scale: { chest: [1 + 0.07 * flex, 1 + 0.07 * flex, 1 + 0.07 * flex] },
    };
  }, bones, { basePose: base, loop: true });
  return clips;
}

// ---------------------------------------------------------------- style tables
const ATTACK_POSES = {
  dual: (t, K, an, shots) => {
    let r = 0, l = 0;
    shots.forEach((tk, k) => { const e = bump(t, tk - 0.04, tk + 0.18); if (k % 2 === 0) r += e; else l += e; });
    return { upperArmR: [-0.5 * r, 0, 1.0 * r], foreArmR: [0.5 * r, 0, 0], upperArmL: [-0.5 * l, 0, -1.0 * l], foreArmL: [0.5 * l, 0, 0], chest: [0, 0.45 * r - 0.45 * l, 0], spine: [0.1 * (r + l), 0, 0] };
  },
  caster: (t, K, an) => ({ upperArmR: [0.3 * an - 0.7 * K, 0, 0.1 * K], foreArmR: [0.6 * K, 0, 0], handR: [0.4 * K, 0, 0], chest: [0, -0.25 * K + 0.1 * an, 0], spine: [-0.05 * K, 0, 0] }),
  brawler: (t, K, an) => ({ upperArmR: [0.5 * an - 0.9 * K, 0, -0.2 * an], foreArmR: [1.0 * K, 0, 0], chest: [0, 0.4 * an - 0.55 * K, 0], spine: [0.08 * K, 0, 0], upperArmL: [0.2 * K, 0, 0] }),
  rifle: (t, K) => ({ upperArmR: [0.1 * K, 0, 0], foreArmR: [-0.18 * K, 0, 0], chest: [-0.05 * K, 0, 0], head: [-0.08 * K, 0, 0], upperArmL: [0.08 * K, 0, 0] }),
  bow: (t, K, an) => ({ foreArmR: [-0.2 * an + 0.9 * K, 0, 0], upperArmR: [0.1 * an - 0.3 * K, 0, 0.4 * K], upperArmL: [0.1 * K, 0, 0], chest: [0, -0.1 * K, 0] }),
  boss: (t, K, an) => ({ upperArmL: [-0.5 * an + 0.3 * K, 0, 0], upperArmR: [-0.5 * an + 0.3 * K, 0, 0], spine: [-0.15 * K, 0, 0], head: [-0.3 * K + 0.1 * an, 0, 0] }),
};

const PREP_POSES = {
  dual: (R) => ({ rot: plus(R.rot, { spine: [0.25, 0, 0], upperArmL: [0.9, 0, 0.4], upperArmR: [0.9, 0, -0.4], foreArmL: [0.5, 0, 0], foreArmR: [0.5, 0, 0], thighL: [-0.3, 0, 0], thighR: [-0.3, 0, 0], shinL: [0.4, 0, 0], shinR: [0.4, 0, 0] }), hips: -0.16 }),
  caster: (R) => ({ rot: plus(R.rot, { upperArmL: [-2.3, 0, 0], upperArmR: [-2.1, 0, 0], foreArmL: [0.2, 0, 0], foreArmR: [0.5, 0, 0], head: [-0.3, 0, 0], spine: [-0.12, 0, 0] }), hips: -0.02 }),
  brawler: (R) => ({ rot: plus(R.rot, { spine: [0.2, 0, 0], thighL: [-0.5, 0, 0], thighR: [-0.5, 0, 0], shinL: [0.9, 0, 0], shinR: [0.9, 0, 0], footL: [-0.4, 0, 0], footR: [-0.4, 0, 0], upperArmL: [0.5, 0, 0.2], upperArmR: [0.5, 0, -0.2] }), hips: -0.2 }),
  rifle: (R) => ({ rot: plus(R.rot, { thighL: [-0.6, 0, 0], shinL: [1.0, 0, 0], thighR: [0.3, 0, 0], shinR: [1.3, 0, 0], footR: [0.3, 0, 0], head: [0.1, 0.1, 0] }), hips: -0.22 }),
  bow: (R) => ({ rot: plus(R.rot, { upperArmL: [-0.35, 0, 0], foreArmR: [-0.35, 0, 0], upperArmR: [-0.2, 0, 0], spine: [-0.1, 0, 0], thighL: [-0.2, 0, 0.1], thighR: [0.1, 0, -0.15] }), hips: -0.08 }),
  boss: (R) => ({ rot: plus(R.rot, { upperArmL: [-1.6, 0, 0.2], upperArmR: [-1.6, 0, -0.2], spine: [-0.2, 0, 0], head: [-0.35, 0, 0] }), hips: -0.05 }),
};

const EXEC_DELTA = {
  dual: (K) => ({ spine: [0.3 * K, 0, 0], upperArmL: [-2.0 * K, 0, 0], upperArmR: [-2.0 * K, 0, 0] }),
  caster: (K) => ({ upperArmL: [1.0 * K, 0, 0], upperArmR: [1.0 * K, 0, 0], spine: [0.15 * K, 0, 0], head: [0.2 * K, 0, 0] }),
  brawler: (K) => ({ upperArmL: [-2.8 * K, 0, 0], upperArmR: [-2.8 * K, 0, 0], spine: [-0.3 * K, 0, 0], thighL: [0.4 * K, 0, 0], thighR: [0.4 * K, 0, 0], shinL: [-0.6 * K, 0, 0], shinR: [-0.6 * K, 0, 0] }),
  rifle: (K) => ({ upperArmR: [0.2 * K, 0, 0], foreArmR: [-0.35 * K, 0, 0], chest: [-0.1 * K, 0, 0] }),
  bow: (K) => ({ foreArmR: [1.2 * K, 0, 0], upperArmR: [-0.4 * K, 0, 0.6 * K], spine: [-0.1 * K, 0, 0] }),
  boss: (K) => ({ upperArmL: [1.8 * K, 0, 0], upperArmR: [1.8 * K, 0, 0], spine: [0.4 * K, 0, 0] }),
};

const VICTORY_DELTA = {
  dual: (p, hop) => ({ hips: [0, TAU * p, 0], upperArmL: [-0.6, 0, 0.9], upperArmR: [-0.6, 0, -0.9], foreArmL: [-0.8, 0, 0], foreArmR: [-0.8, 0, 0], head: [-0.15, 0, 0] }),
  caster: (p, hop, pump) => ({ upperArmL: [-2.4 + 0.2 * pump, 0, 0.2], upperArmR: [-2.4 - 0.2 * pump, 0, -0.2], foreArmL: [0.4, 0, 0], foreArmR: [0.4, 0, 0], head: [-0.25, 0, 0], thighL: [-0.25 * hop, 0, 0], thighR: [-0.25 * hop, 0, 0], shinL: [0.45 * hop, 0, 0], shinR: [0.45 * hop, 0, 0] }),
  brawler: (p, hop, pump) => ({ upperArmL: [-0.4 + 0.5 * Math.max(0, pump), 0, -0.3], upperArmR: [-0.4 + 0.5 * Math.max(0, -pump), 0, 0.3], foreArmL: [-0.9, 0, 0], foreArmR: [-0.9, 0, 0], head: [-0.35, 0, 0], spine: [-0.1, 0, 0] }),
  rifle: (p, hop) => ({ upperArmL: [-2.6, 0, 0.3], foreArmL: [0.3, 0, 0], upperArmR: [-0.6, 0, 0], chest: [0, 0.15, 0], head: [-0.2, -0.2, 0.15], thighL: [-0.3 * hop, 0, 0], shinL: [0.6 * hop, 0, 0] }),
  bow: (p, hop) => ({ upperArmL: [-1.4, 0, 0], upperArmR: [0.4, 0, -0.2], foreArmR: [1.2, 0, 0], head: [-0.3, 0.2, 0], thighL: [-0.25 * hop, 0, 0], thighR: [-0.25 * hop, 0, 0], shinL: [0.45 * hop, 0, 0], shinR: [0.45 * hop, 0, 0] }),
  boss: (p, hop, pump) => ({ upperArmL: [-2.4 + 0.3 * pump, 0, 0.3], upperArmR: [-2.4 - 0.3 * pump, 0, -0.3], head: [-0.4, 0, 0] }),
};
