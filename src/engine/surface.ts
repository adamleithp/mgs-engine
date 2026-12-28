export const SURFACES = ['grass', 'leaves', 'mud', 'gravel', 'rock', 'concrete', 'metal'] as const;
export type Surface = (typeof SURFACES)[number];
export type GroundWeights = Record<Surface, number>;

const TIE_ORDER: readonly Surface[] = ['concrete', 'mud', 'gravel', 'rock', 'leaves', 'grass', 'metal'];

export function dominantSurface(weights: GroundWeights): Surface {
  let best = TIE_ORDER[0];
  for (const s of TIE_ORDER) if (weights[s] > weights[best]) best = s;
  return best;
}

export const pureGround = (surface: Surface): GroundWeights => ({
  grass: 0,
  leaves: 0,
  mud: 0,
  gravel: 0,
  rock: 0,
  concrete: 0,
  metal: 0,
  [surface]: 1,
});
