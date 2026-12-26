import { clamp } from './math';

export type Stance = 'stand' | 'crouch' | 'prone';
export type ByStance = readonly [stand: number, crouch: number, prone: number];

export const LOWNESS: Record<Stance, number> = { stand: 0, crouch: 1, prone: 2 };

export const byLowness = (lowness: number, values: ByStance) =>
  lowness <= 1
    ? values[0] + (values[1] - values[0]) * clamp(lowness, 0, 1)
    : values[1] + (values[2] - values[1]) * clamp(lowness - 1, 0, 1);

export const strideLength = (lowness: number, speed: number) =>
  byLowness(lowness, [0.75 + 0.475 * speed, 0.6 + 0.45 * speed, 0.95]);
