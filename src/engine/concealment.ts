import { clamp } from './math';
import { byLowness } from './stance';
import type { Surface } from './surface';

export const UNIFORM_IDS = ['fieldcoat', 'strawgrass', 'dapplewood', 'siltwash', 'scree', 'slab', 'dusk'] as const;
export type UniformId = (typeof UNIFORM_IDS)[number];

export interface UniformSpec {
  name: string;
  note: string;
  match: Record<Surface, number>;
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
  surface: Surface;
  lowness: number;
  speed: number;
  stillFor: number;
  foliage: number;
  inShade: boolean;
  againstWall: boolean;
}

export interface SheepInput {
  surface: Surface;
  speed: number;
  alarmed: boolean;
  doubt: number;
}

export const CONCEALMENT_PARTS = ['base', 'camo', 'stance', 'motion', 'foliage', 'shade', 'wall', 'sheep', 'alarm', 'doubt'] as const;
export type ConcealmentPart = (typeof CONCEALMENT_PARTS)[number];

export interface Concealment {
  readonly hidden: number;
  readonly parts: Readonly<Partial<Record<ConcealmentPart, number>>>;
}

function total(parts: Concealment['parts']): Concealment {
  let sum = 0;
  for (const part of CONCEALMENT_PARTS) sum += parts[part] ?? 0;
  return { hidden: clamp(sum, 0, 100), parts };
}

export function computeConcealment(i: ConcealmentInput): Concealment {
  const spec = UNIFORMS[i.uniform];
  return total({
    base: 5,
    camo: spec.match[i.surface],
    stance: byLowness(i.lowness, [0, 12, 25]),
    motion: i.speed > 0.05 ? -Math.min(45, i.speed * 7) : 10 * clamp(i.stillFor / 1.2, 0, 1),
    foliage: i.foliage * byLowness(i.lowness, [4, 20, 28]),
    shade: i.inShade ? 8 + spec.shade : 0,
    wall: i.againstWall ? 8 : 0,
  });
}

const SHEEP_BELONG: Record<Surface, number> = { grass: 94, leaves: 84, mud: 84, gravel: 72, rock: 78, concrete: 44, metal: 20 };
const SHEEP_AMBLE = 1.3;

export function computeSheep(i: SheepInput): Concealment {
  return total({
    sheep: SHEEP_BELONG[i.surface],
    motion: i.speed < 0.05 ? 3 : -Math.min(40, Math.max(0, i.speed - SHEEP_AMBLE) * 45),
    alarm: i.alarmed ? -45 : 0,
    doubt: -i.doubt,
  });
}

export const sightDistance = (hidden: number) => 2 + 43 * Math.pow(1 - clamp(hidden, 0, 100) / 100, 1.35);
