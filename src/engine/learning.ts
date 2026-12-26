import { clamp, dist2d } from './math';
import type { GuardOrders, Lesson, Orders } from './guards/orders';
import type { Level, PatrolRoute, PatrolStop, Point } from './world/level';
import type { NavGrid } from './world/nav';

interface HotSpot extends Point {
  heat: number;
}

export interface RunReport {
  readonly seconds: number;
  readonly trail: readonly Readonly<HotSpot>[];
  readonly spottedAt: readonly Point[];
  readonly lured: number;
  readonly crawled: number;
  readonly disguised: number;
}

export interface Experience {
  readonly runs: number;
  readonly hotSpots: readonly Readonly<HotSpot>[];
  readonly lures: number;
  readonly crawling: number;
  readonly sheep: number;
}

export const NO_EXPERIENCE: Experience = { runs: 0, hotSpots: [], lures: 0, crawling: 0, sheep: 0 };

export const LEARNING = {
  cell: 8,
  memory: 0.5,
  heatOfSighting: 14,
  coldBelow: 3,
  watchFrom: 7,
  watchedSpots: 2,
  spotSpacing: 16,
  keepClearOfSpawn: 16,
  keepClearOfGoal: 10,
  reachOfRoute: 32,
  alreadyWatched: 6,
  watchFor: 4,
  shortestRun: 10,
  lures: { some: 2, many: 5 },
  earshot: { some: 0.65, many: 0.45 },
  crawling: { some: 0.3, many: 0.6 },
  combing: { some: 6, many: 12 },
  combers: 2,
  sheepSeconds: 12,
  sheepDoubt: 14,
  sheepDoubtMax: 36,
};

const CELLS_ACROSS = 4096;

class HeatMap {
  private readonly cells = new Map<number, HotSpot>();

  warm(p: Point, heat: number) {
    const i = Math.floor(p.x / LEARNING.cell);
    const j = Math.floor(p.z / LEARNING.cell);
    const key = i * CELLS_ACROSS + j;
    const cell = this.cells.get(key);
    if (cell) cell.heat += heat;
    else this.cells.set(key, { x: (i + 0.5) * LEARNING.cell, z: (j + 0.5) * LEARNING.cell, heat });
  }

  clear() {
    this.cells.clear();
  }

  spots(): HotSpot[] {
    return Array.from(this.cells.values(), (c) => ({ ...c }));
  }
}

export class RunLog {
  private readonly trail = new HeatMap();
  private readonly spottedAt: Point[] = [];
  private seconds = 0;
  private lured = 0;
  private crawled = 0;
  private disguised = 0;

  reset() {
    this.trail.clear();
    this.spottedAt.length = 0;
    this.seconds = this.lured = this.crawled = this.disguised = 0;
  }

  observe(at: Point, crawling: boolean, disguised: boolean, dt: number) {
    this.seconds += dt;
    if (crawling) this.crawled += dt;
    if (disguised) this.disguised += dt;
    this.trail.warm(at, dt);
  }

  spotted(at: Point) {
    this.spottedAt.push({ x: at.x, z: at.z });
  }

  lure() {
    this.lured++;
  }

  report(): RunReport {
    const { seconds, lured, crawled, disguised } = this;
    return { seconds, lured, crawled, disguised, trail: this.trail.spots(), spottedAt: [...this.spottedAt] };
  }
}

export function learn(before: Experience, run: RunReport): Experience {
  if (run.seconds < LEARNING.shortestRun) return before;
  const map = new HeatMap();
  const fading = LEARNING.memory;
  for (const h of before.hotSpots) map.warm(h, h.heat * fading);
  for (const t of run.trail) map.warm(t, Math.min(t.heat, LEARNING.heatOfSighting));
  for (const s of run.spottedAt) map.warm(s, LEARNING.heatOfSighting);
  return {
    runs: before.runs + 1,
    hotSpots: map.spots().filter((h) => h.heat >= LEARNING.coldBelow).sort((a, b) => b.heat - a.heat || a.x - b.x || a.z - b.z),
    lures: before.lures * fading + run.lured,
    crawling: before.crawling * fading + (run.crawled / run.seconds) * (1 - fading),
    sheep: before.sheep * fading + (run.disguised >= LEARNING.sheepSeconds ? 1 : 0),
  };
}

const graded = (value: number, at: { some: number; many: number }, answer: { some: number; many: number }, otherwise: number) =>
  value >= at.many ? answer.many : value >= at.some ? answer.some : otherwise;

export function brief(level: Level, nav: NavGrid, known: Experience): Orders {
  const lessons: Lesson[] = [];
  const routes = [...level.patrols];
  const moved = new Set<number>();
  for (const spot of worthWatching(level, known)) {
    const stop = nav.nearest(spot);
    const guard = stop && nearestRoute(routes, stop, moved);
    if (!stop || guard === null) continue;
    const route = withStop(routes[guard], { ...stop, wait: LEARNING.watchFor }, nav);
    if (!route) continue;
    routes[guard] = route;
    moved.add(guard);
    lessons.push({ kind: 'watch', place: placeName(level, stop) });
  }

  const earshot = graded(known.lures, LEARNING.lures, LEARNING.earshot, 1);
  if (earshot < 1) lessons.push({ kind: 'noise' });
  const combing = graded(known.crawling, LEARNING.crawling, LEARNING.combing, 0);
  const combers = combing ? combersNear(level.patrols, known) : new Set<number>();
  if (combers.size) lessons.push({ kind: 'low' });
  const sheepDoubt = clamp(known.sheep * LEARNING.sheepDoubt, 0, LEARNING.sheepDoubtMax);
  if (sheepDoubt >= LEARNING.sheepDoubt / 2) lessons.push({ kind: 'sheep' });

  const guards = routes.map((route, i): GuardOrders => ({ route, earshot, combing: combers.has(i) ? combing : 0 }));
  return { guards, sheepDoubt, lessons };
}

function worthWatching(level: Level, known: Experience): Point[] {
  const chosen: Point[] = [];
  for (const h of known.hotSpots) {
    if (chosen.length === LEARNING.watchedSpots || h.heat < LEARNING.watchFrom) break;
    const openGround =
      dist2d(h, level.spawn) > LEARNING.keepClearOfSpawn && dist2d(h, level.goal) > level.goal.radius + LEARNING.keepClearOfGoal;
    if (openGround && chosen.every((c) => dist2d(c, h) >= LEARNING.spotSpacing)) chosen.push(h);
  }
  return chosen;
}

const distanceToRoute = (route: PatrolRoute, p: Point) => Math.min(...route.map((s) => dist2d(s, p)));

function nearestRoute(routes: readonly PatrolRoute[], p: Point, taken: ReadonlySet<number>): number | null {
  let best: number | null = null;
  let bestD = LEARNING.reachOfRoute;
  routes.forEach((route, i) => {
    const d = distanceToRoute(route, p);
    if (!taken.has(i) && d < bestD) [best, bestD] = [i, d];
  });
  return bestD < LEARNING.alreadyWatched ? null : best;
}

function withStop(route: PatrolRoute, stop: PatrolStop, nav: NavGrid): PatrolRoute | null {
  let at = 0;
  let least = Infinity;
  route.forEach((from, i) => {
    const to = route[(i + 1) % route.length];
    const detour = dist2d(from, stop) + dist2d(stop, to) - dist2d(from, to);
    if (detour < least) [at, least] = [i + 1, detour];
  });
  const before = route[at - 1];
  const after = route[at % route.length];
  if (!nav.path(before, stop) || !nav.path(stop, after)) return null;
  return [...route.slice(0, at), stop, ...route.slice(at)];
}

function combersNear(patrols: readonly PatrolRoute[], known: Experience): Set<number> {
  const heatNear = (route: PatrolRoute) => {
    let sum = 0;
    for (const h of known.hotSpots) if (distanceToRoute(route, h) < LEARNING.reachOfRoute / 2) sum += h.heat;
    return sum;
  };
  const ranked = patrols.map((route, i) => ({ i, heat: heatNear(route) })).sort((a, b) => b.heat - a.heat || a.i - b.i);
  return new Set(ranked.slice(0, LEARNING.combers).map((r) => r.i));
}

function placeName(level: Level, p: Point) {
  let best = level.places[0];
  for (const place of level.places) if (dist2d(place, p) < dist2d(best, p)) best = place;
  return best?.name ?? level.name;
}
