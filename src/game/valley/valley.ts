import type { Vec3 } from '../../engine/math';
import type { Level } from '../../engine/world/level';
import { LevelBuilder } from '../levelBuilder';
import { foliageOver, growThings } from './greenery';
import { ground, HALF, height, reeds, tallGrass } from './ground';
import { buildStation } from './station';
import { buildWilds, plantTrees } from './wilds';

const spawn = { x: 2, z: 47, yaw: Math.PI };
const kit = new LevelBuilder(height);
buildStation(kit);
buildWilds(kit);
plantTrees(kit, spawn);
growThings(kit, spawn);

const unit = ({ x, y, z }: Vec3): Vec3 => {
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
};

export const valley: Level = {
  name: 'Marrow Valley',
  halfSize: HALF,
  height,
  ground,
  tallGrass,
  reeds,
  foliage: foliageOver(kit.plants),
  solids: kit.solids,
  canopies: kit.canopies,
  plants: kit.plants,
  sun: unit({ x: 0.62, y: 0.4, z: 0.46 }),
  spawn,
  goal: { x: -1.5, z: -48.4, radius: 2 },
  carrying: { rock: 2 },
  places: [
    { name: 'the roofless hut', x: -24, z: 31 },
    { name: 'the hollow logs', x: 8, z: 38 },
    { name: 'the wood\'s edge', x: 2, z: 27 },
    { name: 'the old croft', x: -24, z: 15.6 },
    { name: 'the well', x: 12.6, z: 20.6 },
    { name: 'the hay cart', x: 30, z: 17 },
    { name: 'the plank bridge', x: -1.5, z: 2 },
    { name: 'the western drain', x: -17.5, z: -1 },
    { name: 'the eastern drain', x: 21, z: 6 },
    { name: 'the quarry', x: -34, z: -10 },
    { name: 'the quarry back path', x: -30, z: -36 },
    { name: 'the meadow walls', x: 2, z: -12 },
    { name: 'the gate', x: -1, z: -20 },
    { name: 'the collapsed wall', x: 12, z: -20 },
    { name: 'the washed-out footing', x: -20, z: -37 },
    { name: 'the yard', x: 0, z: -33 },
    { name: 'the bunker', x: 9, z: -40 },
    { name: 'the wrecked truck', x: 33, z: -12 },
    { name: 'the dump', x: 31, z: -46 },
    { name: 'the east wall', x: 24, z: -36 },
  ],
  pickups: [
    { kind: 'rock', x: 4.5, z: 43.5 }, { kind: 'bottle', x: 6.8, z: 34.8 }, { kind: 'rock', x: -5, z: 39 }, { kind: 'tin', x: -7.2, z: 40.2 },
    { kind: 'brick', x: 1.2, z: 17 }, { kind: 'brick', x: 5.6, z: 16.6 }, { kind: 'rock', x: -8, z: 15.8 }, { kind: 'brick', x: -11, z: 13.4 },
    { kind: 'rock', x: 18.4, z: 13 }, { kind: 'brick', x: 22, z: 10.6 }, { kind: 'rock', x: 8, z: 3.4 }, { kind: 'rock', x: -5.4, z: 2 },
    { kind: 'tin', x: 2.2, z: -4.2 }, { kind: 'rock', x: -25.6, z: 2.6 }, { kind: 'rock', x: -28.6, z: -12 }, { kind: 'rock', x: -27, z: -34 },
    { kind: 'brick', x: -9, z: -12.8 }, { kind: 'brick', x: 13, z: -12.4 }, { kind: 'tin', x: 7, z: -18.4 },
    { kind: 'brick', x: 11.4, z: -18.9 }, { kind: 'brick', x: 13.2, z: -18.6 }, { kind: 'bottle', x: -6.4, z: -26.6 }, { kind: 'tin', x: 5.6, z: -30.8 },
    { kind: 'bottle', x: -14.8, z: -31 }, { kind: 'brick', x: -18.6, z: -36 }, { kind: 'tin', x: -5.8, z: -40.4 }, { kind: 'bottle', x: 3.2, z: -36.4 },
    { kind: 'brick', x: 22, z: -44.8 }, { kind: 'bottle', x: 17.4, z: -30.4 },
  ],
  patrols: [
    [{ x: -11, z: -4.5, wait: 3 }, { x: 0, z: 6.5, wait: 1 }, { x: 16, z: 4, wait: 4 }, { x: 2, z: -11, wait: 2 }],
    [{ x: -1, z: -22.5, wait: 5 }, { x: -8, z: -24.5, wait: 2 }, { x: -1, z: -15, wait: 5 }, { x: 8, z: -22.8, wait: 3 }],
    [{ x: 1.5, z: -37.5, wait: 3 }, { x: -5, z: -30, wait: 2 }, { x: -16.5, z: -38.5, wait: 3 }, { x: -7.5, z: -43.8, wait: 4 }],
    [{ x: 23.5, z: -24, wait: 3 }, { x: 23.5, z: -48, wait: 4 }, { x: 16.8, z: -44.8, wait: 2 }, { x: 23.5, z: -40, wait: 1 }],
  ],
};
