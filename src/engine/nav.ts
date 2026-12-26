import type { Level, Solid } from './level';

const CELL = 0.8;
const CLEARANCE = 0.45;
export interface Point {
  x: number;
  z: number;
}

/** Walkable grid with A* and line-of-walk shortcuts. Built once from the level. */
export class NavGrid {
  readonly size: number;
  private readonly half: number;
  private readonly open: Uint8Array;
  private readonly cost: Float32Array;
  private readonly from: Int32Array;
  private readonly stamp: Int32Array;
  private readonly closed: Int32Array;
  private run = 0;

  constructor(level: Level) {
    this.half = level.halfSize;
    this.size = Math.floor((level.halfSize * 2) / CELL);
    const n = this.size * this.size;
    this.open = new Uint8Array(n);
    this.cost = new Float32Array(n);
    this.from = new Int32Array(n);
    this.stamp = new Int32Array(n);
    this.closed = new Int32Array(n);
    for (let j = 0; j < this.size; j++) {
      for (let i = 0; i < this.size; i++) {
        const x = this.centre(i);
        const z = this.centre(j);
        const edge = Math.max(Math.abs(x), Math.abs(z)) > this.half - 5;
        const gx = level.height(x + 0.4, z) - level.height(x - 0.4, z);
        const gz = level.height(x, z + 0.4) - level.height(x, z - 0.4);
        this.open[j * this.size + i] = !edge && Math.hypot(gx, gz) / 0.8 < 0.9 ? 1 : 0;
      }
    }
    for (const s of level.solids) this.block(level, s);
  }

  private centre(i: number) {
    return -this.half + (i + 0.5) * CELL;
  }
  private index(v: number) {
    return Math.max(0, Math.min(this.size - 1, Math.floor((v + this.half) / CELL)));
  }

  private block(level: Level, s: Solid) {
    const sh = s.shape;
    let hx: number;
    let hz: number;
    let hy: number;
    if (sh.type === 'box') [hx, hy, hz] = [sh.hx, sh.hy, sh.hz];
    else if (sh.type === 'pipe') [hx, hy, hz] = [sh.halfLength, sh.radius, sh.radius];
    else if (sh.type === 'cylinder')
      [hx, hy, hz] = sh.axis === 'x' ? [sh.halfHeight, sh.radius, sh.radius] : [sh.radius, sh.halfHeight, sh.radius];
    else {
      hx = hy = hz = 0;
      for (let i = 0; i < sh.points.length; i += 3) {
        hx = Math.max(hx, Math.abs(sh.points[i]));
        hy = Math.max(hy, Math.abs(sh.points[i + 1]));
        hz = Math.max(hz, Math.abs(sh.points[i + 2]));
      }
    }
    const c = Math.cos(s.yaw);
    const sn = Math.sin(s.yaw);
    const reach = Math.hypot(hx, hz) + CLEARANCE;
    for (let j = this.index(s.pos.z - reach); j <= this.index(s.pos.z + reach); j++) {
      for (let i = this.index(s.pos.x - reach); i <= this.index(s.pos.x + reach); i++) {
        const dx = this.centre(i) - s.pos.x;
        const dz = this.centre(j) - s.pos.z;
        if (Math.abs(dx * c - dz * sn) > hx + CLEARANCE || Math.abs(dx * sn + dz * c) > hz + CLEARANCE) continue;
        const ground = level.height(this.centre(i), this.centre(j));
        if (s.pos.y + hy < ground + 0.3 || s.pos.y - hy > ground + 1.8) continue;
        this.open[j * this.size + i] = 0;
      }
    }
  }

  walkable(x: number, z: number) {
    return this.open[this.index(z) * this.size + this.index(x)] === 1;
  }

  /** The nearest open cell to a point, searching outward. */
  nearest(p: Point, maxRing = 8): Point | null {
    const i0 = this.index(p.x);
    const j0 = this.index(p.z);
    for (let r = 0; r <= maxRing; r++) {
      let best: Point | null = null;
      let bestD = Infinity;
      for (let j = j0 - r; j <= j0 + r; j++) {
        for (let i = i0 - r; i <= i0 + r; i++) {
          if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue;
          if (i < 0 || j < 0 || i >= this.size || j >= this.size || !this.open[j * this.size + i]) continue;
          const c = { x: this.centre(i), z: this.centre(j) };
          const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
          if (d < bestD) [best, bestD] = [c, d];
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Whether you can walk straight from a to b. */
  straight(a: Point, b: Point) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(d / (CELL * 0.4));
    for (let k = 0; k <= steps; k++) {
      const t = steps ? k / steps : 0;
      if (!this.walkable(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  }

  /** Waypoints from `a` to the reachable cell nearest `b`, or null when there is no way. */
  path(a: Point, b: Point): Point[] | null {
    const start = this.nearest(a);
    const goal = this.nearest(b);
    if (!start || !goal) return null;
    if (this.straight(start, goal)) return [goal];
    const n = this.size;
    const s = this.index(start.z) * n + this.index(start.x);
    const g = this.index(goal.z) * n + this.index(goal.x);
    const gi = g % n;
    const gj = Math.floor(g / n);
    const run = ++this.run;
    const heap: [number, number][] = [[0, s]];
    this.cost[s] = 0;
    this.stamp[s] = run;
    this.from[s] = -1;
    while (heap.length) {
      const [, cur] = pop(heap);
      if (cur === g) break;
      if (this.closed[cur] === run) continue;
      this.closed[cur] = run;
      const ci = cur % n;
      const cj = Math.floor(cur / n);
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const i = ci + di;
          const j = cj + dj;
          if (i < 0 || j < 0 || i >= n || j >= n) continue;
          const k = j * n + i;
          if (!this.open[k] || this.closed[k] === run) continue;
          // No cutting across the corner of something solid.
          if (di && dj && (!this.open[cj * n + i] || !this.open[j * n + ci])) continue;
          const cost = this.cost[cur] + (di && dj ? Math.SQRT2 : 1);
          if (this.stamp[k] === run && cost >= this.cost[k]) continue;
          this.stamp[k] = run;
          this.cost[k] = cost;
          this.from[k] = cur;
          const ax = Math.abs(i - gi);
          const az = Math.abs(j - gj);
          push(heap, [cost + Math.max(ax, az) + (Math.SQRT2 - 1) * Math.min(ax, az), k]);
        }
      }
    }
    if (this.stamp[g] !== run) return null;
    const cells: Point[] = [];
    for (let k = g; k !== -1; k = this.from[k]) cells.push({ x: this.centre(k % n), z: this.centre(Math.floor(k / n)) });
    cells.reverse();
    const out: Point[] = [];
    let i = 0;
    while (i < cells.length - 1) {
      let j = Math.min(cells.length - 1, i + 24);
      while (j > i + 1 && !this.straight(cells[i], cells[j])) j--;
      out.push(cells[j]);
      i = j;
    }
    return out;
  }
}

function push(h: [number, number][], v: [number, number]) {
  let i = h.push(v) - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (h[p][0] <= h[i][0]) break;
    [h[p], h[i]] = [h[i], h[p]];
    i = p;
  }
}

function pop(h: [number, number][]) {
  const top = h[0];
  const last = h.pop()!;
  if (h.length) {
    h[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      let m = i;
      if (l < h.length && h[l][0] < h[m][0]) m = l;
      if (l + 1 < h.length && h[l + 1][0] < h[m][0]) m = l + 1;
      if (m === i) break;
      [h[m], h[i]] = [h[i], h[m]];
      i = m;
    }
  }
  return top;
}
