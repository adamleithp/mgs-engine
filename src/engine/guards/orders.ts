import type { PatrolRoute } from '../world/level';

export interface GuardOrders {
  readonly route: PatrolRoute;
  readonly earshot: number;
  readonly combing: number;
}

export type Lesson =
  | { readonly kind: 'watch'; readonly place: string }
  | { readonly kind: 'noise' }
  | { readonly kind: 'low' }
  | { readonly kind: 'sheep' };

export interface Orders {
  readonly guards: readonly GuardOrders[];
  readonly sheepDoubt: number;
  readonly lessons: readonly Lesson[];
}

export const standingOrders = (patrols: readonly PatrolRoute[]): Orders => ({
  guards: patrols.map((route) => ({ route, earshot: 1, combing: 0 })),
  sheepDoubt: 0,
  lessons: [],
});
