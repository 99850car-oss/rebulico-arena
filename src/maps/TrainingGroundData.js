// Maps/TrainingGroundData — layout data for the training ground ("Campo de Treino").
// Pure data: the collision world and the visual builder are both derived from this list,
// so what you see is exactly what collides.

import { CollisionWorld } from '../physics/Collision.js';

export const TRAINING_GROUND = {
  id: 'training',
  name: 'Campo de Treino',
  bounds: { minX: -16, maxX: 16, minZ: -12, maxZ: 12 },
  playerSpawn: { x: 0, z: 8 },
  dummies: [
    { x: -5.5, z: -3.5 },
    { x: 0, z: -5.5 },
    { x: 5.5, z: -3.5 },
    { x: -6, z: -9, patrol: { ax: -7, az: -9, bx: 7, bz: -9 } },
  ],
  // type, center x/z, size w (x) / d (z) / h, or radius r
  props: [
    // central stone wall (cover between spawn and targets)
    { type: 'stone', x: 0, z: 1.9, w: 5.2, d: 0.9, h: 1.3 },
    // side stone walls
    { type: 'stone', x: -12.2, z: -1, w: 0.9, d: 5.5, h: 1.3 },
    { type: 'stone', x: 12.2, z: -1, w: 0.9, d: 5.5, h: 1.3 },
    // crate clusters
    { type: 'crate', x: -8.5, z: 3, w: 1, d: 1, h: 1 },
    { type: 'crate', x: -7.5, z: 3, w: 1, d: 1, h: 1 },
    { type: 'crate', x: -8.5, z: 4, w: 1, d: 1, h: 1 },
    { type: 'crate', x: 8.5, z: 3, w: 1, d: 1, h: 1 },
    { type: 'crate', x: 7.5, z: 3, w: 1, d: 1, h: 1 },
    { type: 'crate', x: 8.5, z: 2, w: 1, d: 1, h: 1 },
    { type: 'crate', x: -2.5, z: -9.6, w: 1, d: 1, h: 1 },
    { type: 'crate', x: 2.5, z: -9.6, w: 1, d: 1, h: 1 },
    // barrels
    { type: 'barrel', x: -3.4, z: -0.6, r: 0.42, h: 1.0 },
    { type: 'barrel', x: 4.2, z: 5.6, r: 0.42, h: 1.0 },
    { type: 'barrel', x: -10.5, z: 7.5, r: 0.42, h: 1.0 },
    // rocks
    { type: 'rock', x: 11.2, z: -8.2, r: 0.95, h: 1.1 },
    { type: 'rock', x: -12, z: -8.6, r: 0.8, h: 0.9 },
    { type: 'rock', x: 12.6, z: 7.8, r: 0.7, h: 0.8 },
    // trees inside the field (trunk collides)
    { type: 'tree', x: -13.2, z: 10, r: 0.45, h: 3.2 },
    { type: 'tree', x: 13.6, z: 3.2, r: 0.45, h: 3.0 },
  ],
};

// Crates and barrels can be destroyed by special attacks; stone, rocks and trees are permanent.
export const DESTRUCTIBLE = new Set(['crate', 'barrel']);
export const propId = (p, i) => `${p.type}${i}`;

export function buildCollisionWorld(map) {
  const world = new CollisionWorld(map.bounds);
  map.props.forEach((p, i) => {
    const id = propId(p, i);
    const destructible = DESTRUCTIBLE.has(p.type);
    if (p.w !== undefined) {
      world.addBox(p.x - p.w / 2, p.x + p.w / 2, p.z - p.d / 2, p.z + p.d / 2, { id, destructible });
    } else {
      world.addCircle(p.x, p.z, p.r, { id, destructible });
    }
  });
  return world;
}
