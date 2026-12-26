import { clamp } from './math';

export const SURFACES = ['grass', 'leaves', 'mud', 'gravel', 'rock', 'concrete', 'metal'] as const;
export type Surface = (typeof SURFACES)[number];

export const UNIFORM_IDS = ['fieldcoat', 'strawgrass', 'dapplewood', 'siltwash', 'scree', 'slab', 'dusk'] as const;
export type UniformId = (typeof UNIFORM_IDS)[number];

export interface UniformSpec {
  name: string;
  note: string;
  /** Points added to the hidden percentage on each surface. */
  match: Record<Surface, number>;
  /** Extra points when out of direct sun. */
  shade: number;
}

export const UNIFORMS: Record<UniformId, UniformSpec> = {
  fieldcoat: {
    name: 'Fieldcoat',
    note: 'Plain olive. Passable anywhere, great nowhere.',
    match: { grass: 14, leaves: 14, mud: 10, gravel: 4, rock: 4, concrete: 0, metal: 0 },
    shade: 0,
  },
  strawgrass: {
    name: 'Strawgrass',
    note: 'Dry stems and pale seed heads.',
    match: { grass: 40, leaves: 14, mud: -4, gravel: 10, rock: -6, concrete: -14, metal: -14 },
    shade: 0,
  },
  dapplewood: {
    name: 'Dapplewood',
    note: 'Leaf litter and broken light.',
    match: { grass: 12, leaves: 40, mud: 16, gravel: -4, rock: -6, concrete: -16, metal: 2 },
    shade: 2,
  },
  siltwash: {
    name: 'Siltwash',
    note: 'Wet clay, for ditches and stream beds.',
    match: { grass: -2, leaves: 16, mud: 40, gravel: 6, rock: 4, concrete: -10, metal: 12 },
    shade: 2,
  },
  scree: {
    name: 'Scree',
    note: 'Split stone and lichen.',
    match: { grass: -6, leaves: -6, mud: 2, gravel: 34, rock: 40, concrete: 14, metal: 0 },
    shade: 0,
  },
  slab: {
    name: 'Slab',
    note: 'Hard-edged greys for built ground.',
    match: { grass: -18, leaves: -18, mud: -10, gravel: 14, rock: 16, concrete: 40, metal: 24 },
    shade: 0,
  },
  dusk: {
    name: 'Dusk',
    note: 'Near-black blue. Only works out of the sun.',
    match: { grass: -12, leaves: 0, mud: 2, gravel: -14, rock: -8, concrete: -8, metal: 8 },
    shade: 26,
  },
};

export interface ConcealmentInput {
  uniform: UniformId;
  /** What the body reads against: the ground, or the wall when pressed to one. */
  surface: Surface;
  /** 0 standing, 1 crouched, 2 prone. Fractions while changing stance. */
  lowness: number;
  /** Actual horizontal speed in m/s. */
  speed: number;
  /** Seconds since the last movement. */
  stillFor: number;
  /** 0..1 density of tall grass around the body. */
  foliage: number;
  inShade: boolean;
  againstWall: boolean;
}

export type ConcealmentPart = 'base' | 'camo' | 'stance' | 'motion' | 'foliage' | 'shade' | 'wall';
export interface Concealment {
  /** 0..100. */
  hidden: number;
  parts: Record<ConcealmentPart, number>;
}

/** Piecewise-linear lookup over standing / crouched / prone. */
export const byLowness = (lowness: number, values: readonly [number, number, number]) =>
  lowness <= 1
    ? values[0] + (values[1] - values[0]) * clamp(lowness, 0, 1)
    : values[1] + (values[2] - values[1]) * clamp(lowness - 1, 0, 1);

export function computeConcealment(i: ConcealmentInput): Concealment {
  const spec = UNIFORMS[i.uniform];
  const parts = {
    base: 5,
    camo: spec.match[i.surface],
    stance: byLowness(i.lowness, [0, 12, 25]),
    motion: i.speed > 0.05 ? -Math.min(45, i.speed * 7) : 10 * clamp(i.stillFor / 1.2, 0, 1),
    foliage: i.foliage * byLowness(i.lowness, [4, 20, 28]),
    shade: i.inShade ? 8 + spec.shade : 0,
    wall: i.againstWall ? 8 : 0,
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return { hidden: clamp(total, 0, 100), parts };
}

/** How far away a calm guard looking straight at you can pick you out. */
export const sightDistance = (hidden: number) => 2 + 43 * Math.pow(1 - clamp(hidden, 0, 100) / 100, 1.35);
