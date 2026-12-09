// SaveSystem — versioned, validated local save (localStorage). Invalid or incompatible data is never
// trusted: it is reported in the console with the reason and replaced field by field with defaults.
// v1 (settings only) saves are migrated to v2 (settings + full profile) keeping the settings.
import { defaultProfile } from '../progression/Profile.js';
import { PLAYABLE, MAX_LEVEL } from '../characters/CharacterDefs.js';
import { SKINS } from '../characters/Skins.js';

export const SAVE_VERSION = 2;
/** Graphics-defaults revision: older saves made on phones (Low, no shadows) are moved up once. */
export const GFX_DEFAULTS = 2;
const KEY = 'rebulico.save';

const isTouchDevice = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function defaultSave() {
  const phone = isTouchDevice(); // phones start on Medium with shadows; App lowers it by itself if the phone can't keep up
  return {
    version: SAVE_VERSION,
    settings: { quality: 'medium', shadows: true, resolution: 1, sfxVolume: 0.8, musicVolume: 0.5, showFps: !phone, gfx: GFX_DEFAULTS },
    stats: { trainingShots: 0, trainingKOs: 0 },
    profile: defaultProfile(),
  };
}

const num = (min, max, int = false) => (v) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max && (!int || Number.isInteger(v));
const SETTINGS = {
  quality: (v) => ['low', 'medium', 'high'].includes(v), shadows: (v) => typeof v === 'boolean',
  resolution: num(0.5, 1), sfxVolume: num(0, 1), musicVolume: num(0, 1), showFps: (v) => typeof v === 'boolean', gfx: num(0, 100, true),
};
const PROFILE = {
  name: (v) => typeof v === 'string' && v.length > 0 && v.length <= 16,
  xp: num(0, 1e9, true), coins: num(0, 1e9, true), gems: num(0, 1e9, true),
  selected: (v) => PLAYABLE.includes(v),
  lastMode: (v) => typeof v === 'string', lastTheme: (v) => ['desert', 'lab', 'forest', 'frozen'].includes(v),
  difficulty: (v) => ['easy', 'normal', 'hard'].includes(v),
};

export function validateSave(raw) {
  const problems = [];
  const out = defaultSave();
  if (!raw || typeof raw !== 'object') { problems.push('save is not an object'); return { data: out, problems }; }
  if (raw.version === 1) { problems.push('migrated save v1 → v2'); raw = { ...raw, version: 2, profile: defaultProfile() }; }
  if (raw.version !== SAVE_VERSION) { problems.push(`incompatible version ${raw.version} (expected ${SAVE_VERSION})`); return { data: out, problems }; }
  for (const [f, ok] of Object.entries(SETTINGS)) {
    const v = raw.settings?.[f];
    if (v === undefined) continue;
    if (ok(v)) out.settings[f] = v; else problems.push(`invalid settings.${f}`);
  }
  if ((raw.settings?.gfx ?? 0) < GFX_DEFAULTS) { // one-time upgrade to the richer graphics defaults
    if (out.settings.quality === 'low') out.settings.quality = 'medium';
    out.settings.shadows = true;
    out.settings.resolution = Math.max(out.settings.resolution, 0.85);
    out.settings.gfx = GFX_DEFAULTS;
    problems.push('graphics defaults upgraded');
  }
  for (const f of ['trainingShots', 'trainingKOs']) if (num(0, 1e9, true)(raw.stats?.[f])) out.stats[f] = raw.stats[f];
  const p = raw.profile;
  if (p && typeof p === 'object') {
    for (const [f, ok] of Object.entries(PROFILE)) {
      if (p[f] === undefined) continue;
      if (ok(p[f])) out.profile[f] = p[f]; else problems.push(`invalid profile.${f}`);
    }
    for (const id of PLAYABLE) {
      const c = p.chars?.[id];
      if (!c) continue;
      const d = out.profile.chars[id];
      if (typeof c.unlocked === 'boolean') d.unlocked = c.unlocked || d.unlocked;
      if (num(1, MAX_LEVEL, true)(c.level)) d.level = c.level; else if (c.level !== undefined) problems.push(`invalid level for ${id}`);
      if (num(0, 1e7, true)(c.trophies)) d.trophies = c.trophies;
      if (num(0, 1e7, true)(c.best)) d.best = c.best;
      const valid = new Set((SKINS[id] ?? []).map((s) => s.id));
      if (Array.isArray(c.skins)) d.skins = [...new Set(['default', ...c.skins.filter((s) => valid.has(s))])];
      if (d.skins.includes(c.skin)) d.skin = c.skin;
    }
    out.profile.chars[PLAYABLE[0]].unlocked = true; // the starter hero is always available
    if (!out.profile.chars[out.profile.selected].unlocked) out.profile.selected = PLAYABLE[0];
    if (p.pass && num(0, 1e9, true)(p.pass.xp)) {
      out.profile.pass.xp = p.pass.xp;
      out.profile.pass.claimed = Array.isArray(p.pass.claimed) ? [...new Set(p.pass.claimed.filter((t) => Number.isInteger(t) && t >= 1 && t <= 30))] : [];
    }
    if (p.challenges && typeof p.challenges.day === 'string' && Array.isArray(p.challenges.list)) {
      out.profile.challenges = { day: p.challenges.day, list: p.challenges.list.filter((c) => c && typeof c.id === 'string' && num(0, 1e9)(c.progress) && num(1, 1e9)(c.goal)).slice(0, 3) };
    }
    if (Array.isArray(p.history)) out.profile.history = p.history.filter((h) => h && typeof h.mode === 'string').slice(0, 20);
    if (p.records && typeof p.records === 'object') for (const k of Object.keys(out.profile.records)) if (num(0, 1e9, true)(p.records[k])) out.profile.records[k] = p.records[k];
  }
  return { data: out, problems };
}

export class SaveSystem {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage ?? null;
    this.available = true;
    this.data = this.load();
  }

  load() {
    let text = null;
    try {
      if (!this.storage) throw new Error('localStorage not present');
      text = this.storage.getItem(KEY);
    } catch (err) {
      this.available = false;
      console.warn('[SaveSystem] storage unavailable, progress will not persist:', err.message);
      return defaultSave();
    }
    if (text === null) return defaultSave();
    let parsed;
    try { parsed = JSON.parse(text); } catch (err) {
      console.warn('[SaveSystem] corrupted save (invalid JSON) — using defaults:', err.message);
      return defaultSave();
    }
    const { data, problems } = validateSave(parsed);
    if (problems.length) console.warn('[SaveSystem] save repaired:', problems.join('; '));
    return data;
  }

  save() {
    if (!this.available) return false;
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); return true; } catch (err) {
      console.warn('[SaveSystem] could not write save:', err.message);
      return false;
    }
  }

  get settings() { return this.data.settings; }

  setSetting(field, value) {
    const ok = SETTINGS[field];
    if (!ok) throw new Error(`Unknown setting "${field}"`);
    if (!ok(value)) throw new Error(`Invalid value for setting "${field}": ${value}`);
    this.data.settings[field] = value;
    this.save();
  }

  addStat(field, n = 1) { if (field in this.data.stats) this.data.stats[field] += n; }
}
