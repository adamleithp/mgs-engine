import type { Surface } from './concealment';
import type { ItemKind } from './items';
import type { Vec3 } from './math';

export type SolidShape =
  | { type: 'box'; hx: number; hy: number; hz: number }
  | { type: 'cylinder'; halfHeight: number; radius: number; axis: 'y' | 'x' }
  /** A hollow tube lying along local x, open at both ends. `radius` is the outside. */
  | { type: 'pipe'; halfLength: number; radius: number; thickness: number }
  | { type: 'hull'; points: Float32Array };

export interface Solid {
  /** Art key. The engine ignores it, the renderer uses it to pick a mesh. */
  look: string;
  shape: SolidShape;
  /** Centre in world space. */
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
/** Greenery you can push through. Whether it hides anyone is up to `Level.foliage`. */
export interface Plant {
  kind: PlantKind;
  x: number;
  z: number;
  size: number;
}

export interface PatrolRoute {
  points: { x: number; z: number; wait?: number }[];
}

/** Everything the simulation needs to know about a place. Pure data and pure functions. */
export interface Level {
  /** Half the side of the square playable area, in metres. */
  halfSize: number;
  height(x: number, z: number): number;
  surface(x: number, z: number): Surface;
  /** Tall-grass density in 0..1. */
  foliage(x: number, z: number): number;
  solids: Solid[];
  canopies: Canopy[];
  plants: Plant[];
  /** Unit vector pointing toward the sun. */
  sun: Vec3;
  spawn: { x: number; z: number; yaw: number };
  goal: { x: number; z: number; radius: number };
  patrols: PatrolRoute[];
  /** Things lying around to pick up and throw. */
  pickups: { kind: ItemKind; x: number; z: number }[];
  /** What you set out with. */
  carrying: Partial<Record<ItemKind, number>>;
}
