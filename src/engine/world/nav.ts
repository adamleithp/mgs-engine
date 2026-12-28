import { clamp } from '../math';
import type { Level, Point } from './level';
import { MinHeap } from './minHeap';
import { Footprint } from './solids';

const CELL = 0.8;
const CLEARANCE = 0.45;
const MAX_SLOPE = 0.9;
const MAP_EDGE = 5;
const LONGEST_SHORTCUT = 24;
const NEIGHBOURS = 8;

export class NavGrid {
  readonly size: number;
  private readonly half: number;
  private readonly open: Uint8Array;
  private readonly cost: Float32Array;
  private readonly from: Int32Array;
  private readonly reachedIn: Int32Array;
  private readonly closedIn: Int32Array;
  private readonly frontier: MinHeap;
  private search = 0;

  constructor(level: Level) {
    this.half = level.halfSize;
    this.size = Math.floor((level.halfSize * 2) / CELL);
    const n = this.size * this.size;
    this.open = new Uint8Array(n);
    this.cost = new Float32Array(n);
    this.from = new Int32Array(n);
    this.reachedIn = new Int32Array(n);
    this.closedIn = new Int32Array(n);
    this.frontier = new MinHeap(n * NEIGHBOURS);
    this.openGround(level);
    for (const s of level.solids) this.block(level, new Footprint(s));
  }

  private openGround(level: Level) {
    for (let j = 0; j < this.size; j++) {
      for (let i = 0; i < this.size; i++) {
        const x = this.centre(i);
        const z = this.centre(j);
        if (Math.max(Math.abs(x), Math.abs(z)) > this.half - MAP_EDGE) continue;
        const gx = level.height(x + 0.4, z) - level.height(x - 0.4, z);
        const gz = level.height(x, z + 0.4) - level.height(x, z - 0.4);
        this.open[j * this.size + i] = Math.hypot(gx, gz) / 0.8 < MAX_SLOPE ? 1 : 0;
      }
    }
  }

  private block(level: Level, footprint: Footprint) {
    const { pos } = footprint.solid;
    const { y: hy } = footprint.half;
    const reach = footprint.reach + CLEARANCE;
    for (let j = this.index(pos.z - reach); j <= this.index(pos.z + reach); j++) {
      for (let i = this.index(pos.x - reach); i <= this.index(pos.x + reach); i++) {
        const x = this.centre(i);
        const z = this.centre(j);
        if (!footprint.covers(x, z, CLEARANCE)) continue;
        const ground = level.height(x, z);
        const underfoot = pos.y + hy < ground + 0.3;
        const overhead = pos.y - hy > ground + 1.8;
        if (!underfoot && !overhead) this.open[j * this.size + i] = 0;
      }
    }
  }

  private centre(i: number) {
    return -this.half + (i + 0.5) * CELL;
  }

  private index(v: number) {
    return clamp(Math.floor((v + this.half) / CELL), 0, this.size - 1);
  }

  private cellOf(p: Point) {
    return this.index(p.z) * this.size + this.index(p.x);
  }

  private pointOf(cell: number): Point {
    return { x: this.centre(cell % this.size), z: this.centre(Math.floor(cell / this.size)) };
  }

  private isOpen(i: number, j: number) {
    return i >= 0 && j >= 0 && i < this.size && j < this.size && this.open[j * this.size + i] === 1;
  }

  walkable(x: number, z: number) {
    return this.open[this.index(z) * this.size + this.index(x)] === 1;
  }

  nearest(p: Point, maxRing = 8): Point | null {
    const i0 = this.index(p.x);
    const j0 = this.index(p.z);
    for (let ring = 0; ring <= maxRing; ring++) {
      let best: Point | null = null;
      let bestD = Infinity;
      for (let j = j0 - ring; j <= j0 + ring; j++) {
        for (let i = i0 - ring; i <= i0 + ring; i++) {
          if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== ring || !this.isOpen(i, j)) continue;
          const c = { x: this.centre(i), z: this.centre(j) };
          const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
          if (d < bestD) [best, bestD] = [c, d];
        }
      }
      if (best) return best;
    }
    return null;
  }

  straight(a: Point, b: Point) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL * 0.4));
    for (let k = 0; k <= steps; k++) {
      const t = steps ? k / steps : 0;
      if (!this.walkable(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  }

  path(a: Point, b: Point): Point[] | null {
    const start = this.nearest(a);
    const goal = this.nearest(b);
    if (!start || !goal) return null;
    if (this.straight(start, goal)) return [goal];
    const end = this.cellOf(goal);
    return this.flood(this.cellOf(start), end) ? this.shorten(this.trace(end)) : null;
  }

  private flood(start: number, goal: number): boolean {
    const n = this.size;
    const search = ++this.search;
    this.frontier.clear();
    this.frontier.push(0, start);
    this.cost[start] = 0;
    this.reachedIn[start] = search;
    this.from[start] = -1;
    while (!this.frontier.empty) {
      const cur = this.frontier.pop();
      if (cur === goal) return true;
      if (this.closedIn[cur] === search) continue;
      this.closedIn[cur] = search;
      const ci = cur % n;
      const cj = Math.floor(cur / n);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di || dj) this.reach(cur, ci, cj, di, dj, goal);
        }
      }
    }
    return false;
  }

  private reach(cur: number, ci: number, cj: number, di: number, dj: number, goal: number) {
    const n = this.size;
    const i = ci + di;
    const j = cj + dj;
    const next = j * n + i;
    if (!this.isOpen(i, j) || this.closedIn[next] === this.search) return;
    const diagonal = di !== 0 && dj !== 0;
    const cutsCorner = diagonal && !(this.isOpen(i, cj) && this.isOpen(ci, j));
    if (cutsCorner) return;
    const cost = this.cost[cur] + (diagonal ? Math.SQRT2 : 1);
    if (this.reachedIn[next] === this.search && cost >= this.cost[next]) return;
    this.reachedIn[next] = this.search;
    this.cost[next] = cost;
    this.from[next] = cur;
    const ax = Math.abs(i - (goal % n));
    const az = Math.abs(j - Math.floor(goal / n));
    this.frontier.push(cost + Math.max(ax, az) + (Math.SQRT2 - 1) * Math.min(ax, az), next);
  }

  private trace(goal: number): Point[] {
    const cells: Point[] = [];
    for (let k = goal; k !== -1; k = this.from[k]) cells.push(this.pointOf(k));
    return cells.reverse();
  }

  private shorten(cells: Point[]): Point[] {
    const out: Point[] = [];
    let i = 0;
    while (i < cells.length - 1) {
      let j = Math.min(cells.length - 1, i + LONGEST_SHORTCUT);
      while (j > i + 1 && !this.straight(cells[i], cells[j])) j--;
      out.push(cells[j]);
      i = j;
    }
    return out;
  }
}
