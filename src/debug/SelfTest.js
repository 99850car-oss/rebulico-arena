// Debug/SelfTest — checks executed inside the real browser, against the real game code.
// Results are only what actually ran here; nothing is assumed.
import { buildCharacterModel } from '../characters/Models.js';
import { disposeCharacter } from '../characters/SkinnedBuilder.js';
import { buildStyleClips } from '../animation/StyleClips.js';
import { getDef, PLAYABLE } from '../characters/CharacterDefs.js';
import { SKINS } from '../characters/Skins.js';
import { MatchLogic } from '../core/MatchLogic.js';

const REQUIRED = ['idle', 'walk', 'run', 'strafeLeft', 'attack', 'reload', 'specialPrep', 'specialExec', 'hit', 'stun', 'death', 'victory', 'defeat', 'spawn', 'showcase'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function runSelfTest(app) {
  const results = [];
  const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
  const errors0 = app.consoleErrors;

  // 1. every character / skin builds a rigged model with all animations
  let built = 0, problems = [];
  for (const id of [...PLAYABLE, 'boss']) for (const s of SKINS[id] ?? [{ id: 'default' }]) {
    try {
      const m = buildCharacterModel(id, s.id);
      const clips = buildStyleClips(m.bones, getDef(id), getDef(id).style ?? 'cannon');
      const missing = REQUIRED.filter((c) => !clips[c]);
      if (!m.meshes.every((x) => x.isSkinnedMesh) || m.skeleton.bones.length < 17 || missing.length) problems.push(`${id}/${s.id}: ${missing.join(',')}`);
      disposeCharacter(m);
      built++;
    } catch (e) { problems.push(`${id}/${s.id}: ${e.message}`); }
  }
  check('Modelos com esqueleto e 15 animações (8 personagens × 3 skins + chefão)', problems.length === 0, problems.length ? problems.join('; ') : `${built} modelos montados`);

  // 2. a headless Showdown with 10 bots runs 40 simulated seconds
  try {
    const m = new MatchLogic({ mode: 'showdown', theme: 'forest', character: 'brutus', playerIsBot: true, level: 4, seed: 77 });
    let shots = 0; m.events.on('shot', () => shots++);
    const start = m.sim.fighters.filter((f) => !f.def.structure).map((f) => ({ f, x: f.pos.x, z: f.pos.z }));
    for (let i = 0; i < 60 * 40 && !m.result; i++) m.fixedStep();
    const moved = start.filter((s) => Math.hypot(s.f.pos.x - s.x, s.f.pos.z - s.z) > 2).length;
    check('Bots jogam Sobrevivência (andam e atacam)', shots > 20 && moved >= 6, `${shots} disparos, ${moved}/${start.length} se moveram`);
    m.dispose();
  } catch (e) { check('Bots jogam Sobrevivência (andam e atacam)', false, e.message); }

  // 3. start and quit real matches: GPU memory must not grow
  const mem = app.stage.renderer.info.memory;
  const prevMode = app.profile.data.lastMode;
  const run = async (mode) => { app.startMatch({ mode: 'training' === mode ? 'training' : mode }); await wait(350); app.disposeMatch(); };
  await run('training'); await wait(50);
  const g0 = mem.geometries, t0 = mem.textures;
  for (const mode of ['domination', 'training', 'boss', 'training']) await run(mode);
  check('Partidas abrem e fecham sem vazar memória da GPU', mem.geometries <= g0 + 2 && mem.textures <= t0 + 1, `geometrias ${g0}→${mem.geometries}, texturas ${t0}→${mem.textures}`);
  app.profile.data.lastMode = prevMode;
  app.goHome();
  app.screens.show('settings', {});

  check('Nenhum erro no console durante o teste', app.consoleErrors === errors0, `${app.consoleErrors - errors0} erros novos`);
  const pass = results.filter((r) => r.ok).length;
  const text = results.map((r) => `${r.ok ? '✔' : '✘'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`).join('\n') + `\n\n${pass}/${results.length} verificações passaram (executadas agora neste navegador).`;
  console.table(results);
  return { results, text, pass, total: results.length };
}
