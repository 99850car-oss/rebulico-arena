// Full headless matches: every mode runs to the end with bots on all sides (including the "player").
import test from 'node:test';
import assert from 'node:assert/strict';
import { MatchLogic } from '../src/core/MatchLogic.js';
import { SIM_DT } from '../src/combat/CombatSimulation.js';
import { PLAYABLE } from '../src/characters/CharacterDefs.js';

function play(opts, maxSeconds) {
  const m = new MatchLogic({ playerIsBot: true, difficulty: 'normal', level: 5, ...opts });
  const stats = { steps: 0, shots: 0, deaths: 0, damage: 0 };
  m.events.on('shot', () => stats.shots++);
  m.events.on('death', () => stats.deaths++);
  m.events.on('damage', (e) => { stats.damage += e.amount; });
  const start = new Map(m.sim.fighters.map((f) => [f.id, { ...f.pos }]));
  const maxSteps = Math.round(maxSeconds / SIM_DT);
  while (!m.result && stats.steps < maxSteps) { m.fixedStep(); stats.steps++; }
  const moved = m.sim.fighters.filter((f) => !f.def.structure && f.def.id !== 'boss' && start.has(f.id) && Math.hypot(f.pos.x - start.get(f.id).x, f.pos.z - start.get(f.id).z) > 2).length;
  const unstuck = m.brains.reduce((n, b) => n + (b.unstuckCount ?? 0), 0);
  return { m, stats, moved, unstuck, seconds: stats.steps * SIM_DT };
}

for (const [mode, theme, limit] of [['showdown', 'desert', 260], ['duo', 'forest', 260], ['domination', 'lab', 200], ['crystals', 'frozen', 300], ['elimination', 'desert', 400], ['boss', 'lab', 260]]) {
  test(`${mode} on ${theme}: plays to a result with fighting bots`, () => {
    const char = PLAYABLE[Math.floor(Math.random() * PLAYABLE.length)];
    const r = play({ mode, theme, character: char }, limit);
    const bots = r.m.brains.length;
    console.log(`  ${mode}/${theme} (${char}): ${r.m.result ? JSON.stringify(r.m.result) : 'NO RESULT'} in ${r.seconds.toFixed(0)}s, shots ${r.stats.shots}, deaths ${r.stats.deaths}, dmg ${Math.round(r.stats.damage)}, moved ${r.moved}/${bots}, unstuck ${r.unstuck}`);
    assert.ok(r.m.result, 'match must end');
    assert.ok(r.stats.shots > 20, 'bots attack');
    assert.ok(r.stats.damage > 5000, 'bots deal damage');
    assert.ok(r.moved >= Math.ceil(bots * 0.6), 'most bots move around');
  });
}

test('bots never target what they cannot see (no shots at hidden enemies through walls)', () => {
  const m = new MatchLogic({ mode: 'showdown', theme: 'lab', character: 'pix', playerIsBot: true, difficulty: 'hard', level: 5 });
  let bad = 0, checked = 0;
  for (let i = 0; i < 60 * 40; i++) {
    m.fixedStep();
    for (const b of m.brains) {
      if (b.state !== 'attack' || !b.f.alive || b.f.attack.phase !== 'windup' || b.f.attack.timer < b.f.def.attack.windup - 1e-9) continue;
      checked++;
      const t = b.target;
      if (t && t.alive && !m.sim.world.lineClear(b.f.pos.x, b.f.pos.z, t.pos.x, t.pos.z) && !m.sim.canSee(b.f.team, t)) bad++;
    }
  }
  assert.equal(bad, 0, `${bad} of ${checked} attacks were at hidden targets`);
});

test('crystal boxes break into power crystals that fighters collect', () => {
  const r = play({ mode: 'showdown', theme: 'desert', character: 'rex' }, 120);
  const power = r.m.sim.fighters.reduce((n, f) => n + f.power, 0);
  const boxesLeft = r.m.sim.fighters.filter((f) => f.def.id === 'crystalBox' && f.alive).length;
  assert.ok(boxesLeft < 12, `boxes broken (${12 - boxesLeft})`);
  assert.ok(power > 0 || r.m.sim.pickups.length > 0, 'crystals exist');
});
