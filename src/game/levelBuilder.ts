import type { Canopy, Plant, PlantKind, Solid } from '../engine/world/level';
import { createRng } from '../engine/math';
import type { Surface } from '../engine/surface';

interface BoxOptions {
  yaw?: number;
  raise?: number;
  sink?: number;
}

const PIPES = {
  hollowlog: { surface: 'leaves', radius: 0.8, thickness: 0.13 },
  drain: { surface: 'concrete', radius: 0.78, thickness: 0.11 },
} as const;
const GOLDEN_ANGLE = 2.39996;
const ROCK_POINTS = 26;

export class LevelBuilder {
  readonly solids: Solid[] = [];
  readonly canopies: Canopy[] = [];
  readonly plants: Plant[] = [];
  readonly height: (x: number, z: number) => number;

  constructor(height: (x: number, z: number) => number) {
    this.height = height;
  }

  box(look: string, surface: Surface, x: number, z: number, w: number, h: number, d: number, o: BoxOptions = {}) {
    const { yaw = 0, raise = 0, sink = 0 } = o;
    const y = this.height(x, z) + raise + (h - sink) / 2;
    this.solids.push({ look, surface, pos: { x, y, z }, yaw, shape: { type: 'box', hx: w / 2, hy: (h + sink) / 2, hz: d / 2 } });
  }

  rock(x: number, z: number, r: number, seed: number, squash = 0.75) {
    const rnd = createRng(seed);
    const points: number[] = [];
    for (let i = 0; i < ROCK_POINTS; i++) {
      const y = 1 - (2 * (i + 0.5)) / ROCK_POINTS;
      const a = i * GOLDEN_ANGLE + rnd() * 0.5;
      const s = Math.sqrt(1 - y * y);
      const k = r * (0.78 + rnd() * 0.32);
      points.push(Math.cos(a) * s * k, y * k * squash, Math.sin(a) * s * k);
    }
    this.solids.push({
      look: 'rock',
      surface: 'rock',
      pos: { x, y: this.height(x, z) + r * squash * 0.35, z },
      yaw: rnd() * 6,
      shape: { type: 'hull', points: new Float32Array(points) },
    });
  }

  tree(x: number, z: number, scale: number) {
    const y = this.height(x, z);
    const halfHeight = 4.5 * scale;
    this.solids.push({
      look: 'tree',
      surface: 'leaves',
      pos: { x, y: y + halfHeight - 0.4, z },
      yaw: x * 7.3 + z,
      shape: { type: 'cylinder', halfHeight, radius: 0.24 * scale, axis: 'y' },
    });
    this.canopies.push({ pos: { x, y: y + 5.6 * scale, z }, radius: 2.3 * scale });
  }

  log(x: number, z: number, length: number, radius: number, yaw: number) {
    this.lying('log', 'leaves', x, z, radius, length, yaw, 0.72);
  }

  roller(look: string, surface: Surface, x: number, z: number, radius: number, width: number, yaw: number) {
    this.lying(look, surface, x, z, radius, width, yaw, 0.94);
  }

  private lying(look: string, surface: Surface, x: number, z: number, radius: number, length: number, yaw: number, bedding: number) {
    const pos = { x, y: this.height(x, z) + radius * bedding, z };
    this.solids.push({ look, surface, pos, yaw, shape: { type: 'cylinder', halfHeight: length / 2, radius, axis: 'x' } });
  }

  drum(look: string, surface: Surface, x: number, z: number, radius: number, h: number, sink = 0.15) {
    this.solids.push({
      look,
      surface,
      pos: { x, y: this.height(x, z) + (h - sink) / 2, z },
      yaw: x * 3.1 + z,
      shape: { type: 'cylinder', halfHeight: (h + sink) / 2, radius, axis: 'y' },
    });
  }

  pipe(look: keyof typeof PIPES, x: number, z: number, length: number, yaw: number) {
    const { surface, radius, thickness } = PIPES[look];
    let highestGround = -Infinity;
    for (let a = -length / 2; a <= length / 2; a += 0.5) {
      highestGround = Math.max(highestGround, this.height(x + Math.cos(yaw) * a, z - Math.sin(yaw) * a));
    }
    this.solids.push({
      look,
      surface,
      pos: { x, y: highestGround + 0.3, z },
      yaw,
      shape: { type: 'pipe', halfLength: length / 2, radius, thickness },
    });
  }

  plant(kind: PlantKind, x: number, z: number, size: number) {
    this.plants.push({ kind, x, z, size });
  }
}
