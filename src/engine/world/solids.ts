import type { Solid, SolidShape } from './level';

export interface Extents {
  x: number;
  y: number;
  z: number;
}

export function halfExtents(shape: SolidShape): Extents {
  switch (shape.type) {
    case 'box':
      return { x: shape.hx, y: shape.hy, z: shape.hz };
    case 'pipe':
      return { x: shape.halfLength, y: shape.radius, z: shape.radius };
    case 'cylinder':
      return shape.axis === 'x'
        ? { x: shape.halfHeight, y: shape.radius, z: shape.radius }
        : { x: shape.radius, y: shape.halfHeight, z: shape.radius };
    case 'hull': {
      const e = { x: 0, y: 0, z: 0 };
      for (let i = 0; i < shape.points.length; i += 3) {
        e.x = Math.max(e.x, Math.abs(shape.points[i]));
        e.y = Math.max(e.y, Math.abs(shape.points[i + 1]));
        e.z = Math.max(e.z, Math.abs(shape.points[i + 2]));
      }
      return e;
    }
  }
}

export class Footprint {
  readonly solid: Solid;
  readonly half: Extents;
  readonly reach: number;
  private readonly cos: number;
  private readonly sin: number;

  constructor(solid: Solid) {
    this.solid = solid;
    this.half = halfExtents(solid.shape);
    this.reach = Math.hypot(this.half.x, this.half.z);
    this.cos = Math.cos(solid.yaw);
    this.sin = Math.sin(solid.yaw);
  }

  covers(x: number, z: number, margin: number) {
    const dx = x - this.solid.pos.x;
    const dz = z - this.solid.pos.z;
    return (
      Math.abs(dx * this.cos - dz * this.sin) <= this.half.x + margin &&
      Math.abs(dx * this.sin + dz * this.cos) <= this.half.z + margin
    );
  }
}
