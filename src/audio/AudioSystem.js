// Audio/AudioSystem — Web Audio API. All sounds are synthesized at runtime (original, no licensing issues).
// Each sound has a minimum retrigger interval and a voice cap, so events can never stack duplicates.

const SOUNDS = {
  shot:      { minGap: 0.03, voices: 4 },
  explosion: { minGap: 0.05, voices: 4 },
  hit:       { minGap: 0.04, voices: 3 },
  reload:    { minGap: 0.1,  voices: 1 },
  noAmmo:    { minGap: 0.25, voices: 1 },
  step:      { minGap: 0.12, voices: 2 },
  ko:        { minGap: 0.2,  voices: 2 },
  spawn:     { minGap: 0.2,  voices: 1 },
  ui:        { minGap: 0.05, voices: 2 },
  charge:    { minGap: 0.3,  voices: 1 },
  missile:   { minGap: 0.2,  voices: 1 },
  bigBoom:   { minGap: 0.2,  voices: 2 },
  shield:    { minGap: 0.2,  voices: 1 },
  shieldBreak: { minGap: 0.2, voices: 1 },
  superReady: { minGap: 0.5, voices: 1 },
  destroy:   { minGap: 0.08, voices: 3 },
  slash:     { minGap: 0.05, voices: 3 },
  zap:       { minGap: 0.04, voices: 3 },
  punch:     { minGap: 0.05, voices: 3 },
  laser:     { minGap: 0.04, voices: 3 },
  fire:      { minGap: 0.04, voices: 3 },
  pop:       { minGap: 0.04, voices: 3 },
  bow:       { minGap: 0.04, voices: 3 },
  dash:      { minGap: 0.1,  voices: 2 },
  ultimate:  { minGap: 0.3,  voices: 1 },
  pickup:    { minGap: 0.05, voices: 2 },
  victory:   { minGap: 1,    voices: 1 },
  defeat:    { minGap: 1,    voices: 1 },
};

// Music: small original step-sequenced loops (bass, lead, drums). Only one track ever plays.
const TRACKS = {
  menu: { bpm: 112, root: 60, bass: [0, 0, 7, 7, 5, 5, 7, 4], lead: [12, 14, 16, 19, 16, 14, 12, -1, 9, 12, 14, 12, 7, 9, 12, -1], kick: '1000100010001000', hat: '0010001000100011', snare: '0000100000001000' },
  battle: { bpm: 138, root: 57, bass: [0, 0, 3, 3, 5, 5, 7, 10], lead: [12, -1, 15, 12, 17, -1, 15, 19, 12, -1, 15, 17, 19, 22, 19, 15], kick: '1000101010001010', hat: '1111111111111111', snare: '0000100000001001' },
};


export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.sfxVolume = 0.8;
    this.last = {};
    this.active = {};
    this.noise = null;
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { console.warn('[Audio] Web Audio API not supported — game runs muted'); return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.sfxVolume;
    this.comp = this.ctx.createDynamicsCompressor();
    this.master.connect(this.comp).connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume ?? 0.5;
    this.musicGain.connect(this.ctx.destination);
    if (this.pendingMusic) { const m = this.pendingMusic; this.pendingMusic = null; this.playMusic(m); }
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setMusicVolume(v) {
    this.musicVolume = v;
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(v * 0.55, this.ctx.currentTime, 0.05);
  }

  /** Starts a music track (stopping any other first). Safe to call repeatedly with the same name. */
  playMusic(name) {
    if (this.musicName === name && this.musicTimer) return;
    this.stopMusic();
    this.musicName = name;
    if (!this.ctx) { this.pendingMusic = name; return; }
    const tr = TRACKS[name];
    if (!tr) throw new Error(`Unknown music "${name}"`);
    this.setMusicVolume(this.musicVolume ?? 0.5);
    const stepDur = 60 / tr.bpm / 4;
    let step = 0, next = this.ctx.currentTime + 0.1;
    const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
    this.musicTimer = setInterval(() => {
      if (!this.ctx) return;
      while (next < this.ctx.currentTime + 0.12) {
        const i = step % 16, bar = Math.floor(step / 16);
        const out = this.musicGain;
        if (tr.kick[i] === '1') this._mOsc('sine', 140, 45, next, 0.14, out, 0.5);
        if (tr.snare[i] === '1') this._mNoise(next, 0.1, out, 0.18, 1800);
        if (tr.hat[i] === '1') this._mNoise(next, 0.03, out, 0.05, 7000);
        if (i % 2 === 0) { const b = tr.bass[(i / 2 + bar * 2) % tr.bass.length]; this._mOsc('triangle', hz(tr.root - 12 + b), hz(tr.root - 12 + b), next, stepDur * 1.8, out, 0.22); }
        const l = tr.lead[i];
        if (l >= 0 && bar % 4 !== 3) this._mOsc('square', hz(tr.root + l), hz(tr.root + l), next, stepDur * 0.9, out, 0.045);
        next += stepDur; step++;
      }
    }, 25);
  }

  stopMusic() {
    clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.musicName = null;
    this.pendingMusic = null;
  }

  _mOsc(type, f0, f1, t, dur, out, vol) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
  _mNoise(t, dur, out, vol, hp) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  setVolume(v) {
    this.sfxVolume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  play(name, opts = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const cfg = SOUNDS[name];
    if (!cfg) throw new Error(`Unknown sound "${name}"`);
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < cfg.minGap) return;
    if ((this.active[name] ?? 0) >= cfg.voices) return;
    this.last[name] = now;
    this.active[name] = (this.active[name] ?? 0) + 1;
    const dur = this[`_${name}`](now, opts.volume ?? 1);
    setTimeout(() => { this.active[name]--; }, dur * 1000 + 30);
  }

  // ---------------- synth helpers
  _env(t, attack, decay, peak) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(this.master);
    return g;
  }
  _osc(type, f0, f1, t, dur, out) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  _noise(t, dur, out, filterType = 'lowpass', f0 = 2000, f1 = 300) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    s.connect(f).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  // ---------------- sounds (return duration)
  _shot(t, v) {
    this._osc('sine', 190, 55, t, 0.16, this._env(t, 0.004, 0.16, 0.7 * v));
    this._noise(t, 0.09, this._env(t, 0.002, 0.09, 0.35 * v), 'bandpass', 2400, 600);
    return 0.2;
  }
  _explosion(t, v) {
    this._noise(t, 0.45, this._env(t, 0.005, 0.45, 0.6 * v), 'lowpass', 1800, 120);
    this._osc('sine', 120, 38, t, 0.35, this._env(t, 0.005, 0.35, 0.6 * v));
    return 0.5;
  }
  _hit(t, v) { this._osc('square', 900, 420, t, 0.06, this._env(t, 0.002, 0.07, 0.12 * v)); return 0.08; }
  _reload(t, v) {
    this._osc('square', 1400, 1200, t, 0.025, this._env(t, 0.001, 0.03, 0.08 * v));
    this._osc('square', 900, 800, t + 0.07, 0.03, this._env(t + 0.07, 0.001, 0.035, 0.08 * v));
    return 0.12;
  }
  _noAmmo(t, v) { this._osc('triangle', 300, 200, t, 0.06, this._env(t, 0.002, 0.06, 0.15 * v)); return 0.08; }
  _step(t, v) { this._noise(t, 0.05, this._env(t, 0.002, 0.05, 0.06 * v), 'lowpass', 900, 300); return 0.06; }
  _ko(t, v) {
    this._osc('triangle', 700, 160, t, 0.4, this._env(t, 0.005, 0.4, 0.25 * v));
    this._noise(t, 0.25, this._env(t, 0.003, 0.25, 0.25 * v), 'highpass', 3000, 900);
    return 0.45;
  }
  _spawn(t, v) { this._osc('sine', 300, 900, t, 0.25, this._env(t, 0.01, 0.25, 0.18 * v)); return 0.3; }
  _ui(t, v) { this._osc('sine', 660, 990, t, 0.05, this._env(t, 0.003, 0.06, 0.15 * v)); return 0.08; }

  _charge(t, v) { this._osc('sawtooth', 120, 520, t, 0.38, this._env(t, 0.05, 0.36, 0.08 * v)); return 0.42; }
  _missile(t, v) {
    this._osc('sine', 140, 40, t, 0.4, this._env(t, 0.005, 0.4, 0.8 * v));
    this._noise(t, 0.5, this._env(t, 0.01, 0.5, 0.4 * v), 'bandpass', 900, 200);
    return 0.55;
  }
  _bigBoom(t, v) {
    this._noise(t, 0.9, this._env(t, 0.005, 0.9, 0.85 * v), 'lowpass', 2400, 70);
    this._osc('sine', 90, 28, t, 0.7, this._env(t, 0.005, 0.7, 0.9 * v));
    return 0.95;
  }
  _shield(t, v) {
    this._osc('triangle', 300, 760, t, 0.25, this._env(t, 0.01, 0.3, 0.18 * v));
    this._osc('sine', 600, 1200, t + 0.05, 0.2, this._env(t + 0.05, 0.01, 0.25, 0.1 * v));
    return 0.35;
  }
  _shieldBreak(t, v) { this._noise(t, 0.3, this._env(t, 0.002, 0.3, 0.35 * v), 'highpass', 5000, 1500); return 0.35; }
  _superReady(t, v) {
    [523, 659, 784].forEach((f, i) => this._osc('triangle', f, f, t + i * 0.07, 0.12, this._env(t + i * 0.07, 0.005, 0.14, 0.14 * v)));
    return 0.4;
  }
  _destroy(t, v) {
    this._noise(t, 0.35, this._env(t, 0.003, 0.35, 0.4 * v), 'bandpass', 1400, 250);
    this._osc('square', 160, 60, t, 0.15, this._env(t, 0.003, 0.15, 0.1 * v));
    return 0.4;
  }

  _slash(t, v) { this._noise(t, 0.12, this._env(t, 0.003, 0.12, 0.3 * v), 'bandpass', 4000, 1500); return 0.15; }
  _zap(t, v) { this._osc('sawtooth', 1800, 300, t, 0.12, this._env(t, 0.002, 0.12, 0.12 * v)); this._noise(t, 0.08, this._env(t, 0.002, 0.08, 0.15 * v), 'highpass', 4000, 2000); return 0.15; }
  _punch(t, v) { this._osc('sine', 120, 40, t, 0.2, this._env(t, 0.003, 0.2, 0.7 * v)); this._noise(t, 0.12, this._env(t, 0.002, 0.12, 0.3 * v), 'lowpass', 1200, 200); return 0.22; }
  _laser(t, v) { this._osc('square', 1400, 220, t, 0.18, this._env(t, 0.002, 0.18, 0.1 * v)); return 0.2; }
  _fire(t, v) { this._noise(t, 0.25, this._env(t, 0.01, 0.25, 0.3 * v), 'bandpass', 900, 300); this._osc('sine', 300, 120, t, 0.2, this._env(t, 0.005, 0.2, 0.15 * v)); return 0.28; }
  _pop(t, v) { this._osc('sine', 700, 200, t, 0.1, this._env(t, 0.002, 0.1, 0.25 * v)); return 0.12; }
  _bow(t, v) { this._osc('triangle', 500, 1100, t, 0.1, this._env(t, 0.002, 0.1, 0.18 * v)); this._noise(t, 0.08, this._env(t, 0.002, 0.08, 0.1 * v), 'highpass', 3000, 2000); return 0.12; }
  _dash(t, v) { this._noise(t, 0.2, this._env(t, 0.01, 0.2, 0.3 * v), 'bandpass', 600, 2400); return 0.22; }
  _ultimate(t, v) {
    [392, 523, 659, 784].forEach((f, i) => this._osc('sawtooth', f, f * 1.01, t + i * 0.05, 0.25, this._env(t + i * 0.05, 0.01, 0.25, 0.08 * v)));
    this._osc('sine', 90, 30, t + 0.2, 0.6, this._env(t + 0.2, 0.005, 0.6, 0.7 * v));
    return 0.85;
  }
  _pickup(t, v) { this._osc('triangle', 880, 1320, t, 0.12, this._env(t, 0.003, 0.14, 0.15 * v)); return 0.15; }
  _victory(t, v) { [523, 659, 784, 1046].forEach((f, i) => this._osc('triangle', f, f, t + i * 0.12, 0.3, this._env(t + i * 0.12, 0.01, 0.3, 0.2 * v))); return 0.8; }
  _defeat(t, v) { [392, 349, 311, 262].forEach((f, i) => this._osc('triangle', f, f * 0.97, t + i * 0.18, 0.35, this._env(t + i * 0.18, 0.01, 0.35, 0.18 * v))); return 1.0; }

  dispose() { this.stopMusic(); this.ctx?.close(); this.ctx = null; }
}
