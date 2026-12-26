import { createRng, fbm2, smoothstep } from '../../engine/math';
import type { Plant, PlantKind, Point, Solid } from '../../engine/world/level';
import { SpatialHash } from '../../engine/world/spatialHash';
import type { LevelBuilder } from '../levelBuilder';
import { ground, inYard, reeds, tallGrass } from './ground';

const COVERING: Record<PlantKind, { radius: number; hides: number }> = {
  bramble: { radius: 1.15, hides: 1 },
  gorse: { radius: 1, hides: 0.9 },
  fern: { radius: 0.75, hides: 0.5 },
  pine: { radius: 0.9, hides: 0.6 },
};
const FEATHER = 1.15;
const REEDS_HIDE = 0.85;
const TRIES_PER_PLANT = 60;
const SPREAD = 60;

interface Crop {
  kind: PlantKind;
  count: number;
  clearance: number;
  spacing: number;
  size: [least: number, range: number];
  odds(x: number, z: number): number;
}

const patch = (x: number, z: number, seed: number) => smoothstep(0.5, 0.68, fbm2(x * 0.09 + seed, z * 0.09 + seed, 2));

const CROPS: Crop[] = [
  {
    kind: 'bramble',
    count: 130,
    clearance: 0.2,
    spacing: 1.6,
    size: [0.75, 0.5],
    odds(x, z) {
      const w = ground(x, z);
      return (w.leaves * 0.9 + w.grass * 0.5) * patch(x, z, 11);
    },
  },
  {
    kind: 'gorse',
    count: 80,
    clearance: 0.1,
    spacing: 1.6,
    size: [0.65, 0.55],
    odds(x, z) {
      const w = ground(x, z);
      return (w.rock + w.grass * (x > 24 ? 0.7 : 0.08)) * (0.15 + patch(x, z, 31));
    },
  },
  {
    kind: 'fern',
    count: 420,
    clearance: 0,
    spacing: 0.7,
    size: [0.7, 0.6],
    odds: (x, z) => ground(x, z).leaves * (0.08 + patch(x, z, 51)),
  },
  {
    kind: 'pine',
    count: 46,
    clearance: 0.5,
    spacing: 1.6,
    size: [0.7, 0.6],
    odds: (x, z) => (ground(x, z).leaves * 0.5 + smoothstep(44, 54, Math.max(Math.abs(x), Math.abs(z)))) * 0.6,
  },
];

function rootSpace({ shape }: Solid) {
  switch (shape.type) {
    case 'box':
      return Math.min(shape.hx, shape.hz) + 0.2;
    case 'hull':
      return Math.abs(shape.points[1]) * 0.9;
    case 'pipe':
      return shape.halfLength + 0.4;
    case 'cylinder':
      return shape.radius + 0.25;
  }
}

export function growThings(kit: LevelBuilder, spawn: Point) {
  const r = createRng(404);
  const clear = (x: number, z: number, gap: number) =>
    kit.solids.every((s) => Math.hypot(s.pos.x - x, s.pos.z - z) > rootSpace(s) + gap) &&
    Math.hypot(x - spawn.x, z - spawn.z) > 2.5 &&
    inYard(x, z, 0.8) === 0;
  for (const crop of CROPS) {
    let left = crop.count;
    for (let i = 0; i < crop.count * TRIES_PER_PLANT && left > 0; i++) {
      const x = (r() * 2 - 1) * SPREAD;
      const z = (r() * 2 - 1) * SPREAD;
      const size = crop.size[0] + r() * crop.size[1];
      if (r() > crop.odds(x, z) || !clear(x, z, crop.clearance)) continue;
      if (kit.plants.some((p) => Math.hypot(p.x - x, p.z - z) < crop.spacing)) continue;
      kit.plant(crop.kind, x, z, size);
      left--;
    }
  }
}

export function foliageOver(plants: readonly Plant[]) {
  const thicket = new SpatialHash<Plant>(2);
  for (const p of plants) thicket.add(p, p.x, p.z, COVERING[p.kind].radius * p.size * FEATHER);
  return (x: number, z: number) => {
    let density = Math.max(tallGrass(x, z), reeds(x, z) * REEDS_HIDE);
    for (const p of thicket.at(x, z)) {
      const { radius, hides } = COVERING[p.kind];
      const reach = radius * p.size;
      density = Math.max(density, hides * (1 - smoothstep(reach * 0.75, reach * FEATHER, Math.hypot(x - p.x, z - p.z))));
    }
    return density;
  };
}
