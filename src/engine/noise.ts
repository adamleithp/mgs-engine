import { DISGUISE_TUNING } from './disguise';
import type { Vec3 } from './math';
import type { SimEvent } from './sim';

export interface Noise {
  pos: Vec3;
  radius: number;
  source: 'player' | 'object' | 'bleat';
}

interface Maker {
  readonly pos: Vec3;
  readonly muffled: boolean;
}

const DIVE_LOUDNESS = 7;
const LOUDEST_LANDING = 16;

export function noiseOf(event: SimEvent, { pos, muffled }: Maker): Noise | null {
  const byPlayer = (radius: number): Noise | null => (muffled || radius <= 0 ? null : { pos: { ...pos }, radius, source: 'player' });
  switch (event.type) {
    case 'step':
      return byPlayer(event.loudness);
    case 'land':
      return byPlayer(Math.min(LOUDEST_LANDING, 2 + event.speed));
    case 'dive':
      return byPlayer(DIVE_LOUDNESS);
    case 'bleat':
      return { pos: { ...pos }, radius: DISGUISE_TUNING.bleatHeard, source: 'bleat' };
    case 'impact':
      return { pos: event.pos, radius: event.heard, source: 'object' };
    default:
      return null;
  }
}
