import type { ItemKind } from '../items';
import type { Vec3 } from '../math';
import type { GroundWeights, Surface } from '../surface';

export interface Point {
  x: number;
  z: number;
}

export type SolidShape =
  | { type: 'box'; hx: number; hy: number; hz: number }
  | { type: 'cylinder'; halfHeight: number; radius: number; axis: 'x' | 'y' }
  | { type: 'pipe'; halfLength: number; radius: number; thickness: number }
  | { type: 'hull'; points: Float32Array };

export interface Solid {
  look: string;
  shape: SolidShape;
  pos: Vec3;
  yaw: number;
  surface: Surface;
}

export interface Canopy {
  pos: Vec3;
  radius: number;
}

export const PLANT_KINDS = ['bramble', 'gorse', 'fern', 'pine'] as const;
export type PlantKind = (typeof PLANT_KINDS)[number];

export interface Plant extends Point {
  kind: PlantKind;
  size: number;
}

export interface PatrolStop extends Point {
  wait?: number;
}

export type PatrolRoute = readonly PatrolStop[];

export interface PlacedItem extends Point {
  kind: ItemKind;
}

export interface Place extends Point {
  name: string;
}

export interface Level {
  name: string;
  halfSize: number;
  height(x: number, z: number): number;
  ground(x: number, z: number): GroundWeights;
  tallGrass(x: number, z: number): number;
  reeds(x: number, z: number): number;
  foliage(x: number, z: number): number;
  solids: readonly Solid[];
  canopies: readonly Canopy[];
  plants: readonly Plant[];
  sun: Vec3;
  spawn: Point & { yaw: number };
  goal: Point & { radius: number };
  patrols: readonly PatrolRoute[];
  places: readonly Place[];
  pickups: readonly PlacedItem[];
  carrying: Partial<Record<ItemKind, number>>;
}
