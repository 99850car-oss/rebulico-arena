// Combat/Visibility — bush and invisibility rules, shared by the player's view and the bots.
// A fighter inside a bush is hidden from a team unless: it attacked or was hit recently (reveal),
// or one of that team's living members is within REVEAL_RANGE. Invisibility works the same way but
// everywhere and with a shorter range. Bots additionally need a clear line of sight to target.

export const REVEAL_RANGE = 2.2;
export const INVIS_RANGE = 1.5;

export function canSee(sim, team, target) {
  if (!target.alive) return false;
  if (target.team === team) return true;
  const s = target.status;
  const hiddenByBush = sim.map ? sim.map.isBush(target.pos.x, target.pos.z) : false;
  const invisible = s.invis > 0;
  if (!hiddenByBush && !invisible) return true;
  if (s.reveal > 0 && !invisible) return true;
  const range = invisible ? INVIS_RANGE : REVEAL_RANGE;
  for (const f of sim.fighters) {
    if (!f.alive || f.team !== team || f.def.structure) continue;
    if (Math.hypot(f.pos.x - target.pos.x, f.pos.z - target.pos.z) <= range + f.radius) return true;
  }
  return false;
}

/** What a bot actually perceives: team visibility + its own line of sight. */
export function botCanSee(sim, bot, target) {
  return canSee(sim, bot.team, target) && sim.world.lineClear(bot.pos.x, bot.pos.z, target.pos.x, target.pos.z);
}
