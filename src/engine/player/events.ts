import type { Surface } from '../surface';

export type TraverseKind = 'vault' | 'mantle' | 'climb';

export type PlayerEvent =
  | { type: 'step'; loudness: number; surface: Surface; foot: 0 | 1 }
  | { type: 'land'; speed: number }
  | { type: 'blocked'; reason: 'no-headroom' | 'no-floor-room' }
  | { type: 'traverse'; kind: TraverseKind }
  | { type: 'dive' }
  | { type: 'roll' };
