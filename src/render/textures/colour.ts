import { lerp } from '../../engine/math';

export type RGB = [number, number, number];
export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export const steps = (v: number, colors: RGB[], cuts: number[]) => {
  let i = 0;
  while (i < cuts.length && v > cuts[i]) i++;
  return colors[i];
};
