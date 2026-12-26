import type { Surface } from '../engine/concealment';
import type { Canopy, Level, Plant, PlantKind, Solid } from '../engine/level';
import { clamp01, createRng, fbm2, lerp, noise2, smoothstep, type Vec3 } from '../engine/math';

/** Marrow Valley: wood in the south, meadow, stream bed, relay station in the north, rocks to the west. */
const HALF = 70;
const YARD = { x0: -20, x1: 20, z0: -54, z1: -20 };

const streamZ = (x: number) => 2 + Math.sin(x * 0.07) * 5 + Math.sin(x * 0.19 + 1) * 1.6;
const inYard = (x: number, z: number, margin: number) => {
  const dx = Math.max(YARD.x0 - x, 0, x - YARD.x1);
  const dz = Math.max(YARD.z0 - z, 0, z - YARD.z1);
  return 1 - smoothstep(0, margin, Math.hypot(dx, dz));
};

function height(x: number, z: number) {
  let h = (fbm2(x * 0.035 + 40, z * 0.035 + 12, 4) - 0.5) * 7;
  h += smoothstep(-24, -46, x) * (fbm2(x * 0.11 + 3, z * 0.11 + 8, 3) - 0.2) * 3.4;
  h = lerp(h, 0.4, inYard(x, z, 9));
  const s = (z - streamZ(x)) / 3.4;
  h -= 1.7 * Math.exp(-s * s);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  return h + Math.pow(smoothstep(55, 71, edge), 1.4) * (13 + fbm2(x * 0.06, z * 0.06, 3) * 10);
}

/** Soft ground weights. The renderer blends them; the simulation takes the strongest. */
export function groundWeights(x: number, z: number): Partial<Record<Surface, number>> {
  const wob = (fbm2(x * 0.16 + 7, z * 0.16 + 3, 3) - 0.5) * 9;
  const fine = (fbm2(x * 0.7, z * 0.7, 2) - 0.5) * 1.6;
  const yard = inYard(x, z, 0.01) * smoothstep(0, 2, Math.min(x - YARD.x0, YARD.x1 - x, z - YARD.z0, YARD.z1 - z) + fine);
  const gravel = Math.max(inYard(x, z, 5 + fine), 1 - smoothstep(1.4, 2.4, Math.abs(x + 1 + Math.sin(z * 0.09) * 3 + fine * 0.4) + (z > 14 ? 9 : 0)));
  const mud = 1 - smoothstep(2.2, 3.6, Math.abs(z - streamZ(x)) + fine * 0.6);
  const rock = smoothstep(-25, -29, x + wob);
  const leaves = smoothstep(24, 28, z + wob);
  let rest = 1;
  const take = (v: number) => {
    const t = rest * clamp01(v);
    rest -= t;
    return t;
  };
  return { concrete: take(yard), mud: take(mud), gravel: take(gravel), rock: take(rock), leaves: take(leaves), grass: rest };
}

function surface(x: number, z: number): Surface {
  let best: Surface = 'grass';
  let w = -1;
  for (const [k, v] of Object.entries(groundWeights(x, z)) as [Surface, number][]) if (v > w) [best, w] = [k, v];
  return best;
}

/** Tall-grass stands: x, z, radius. Placed so there is always a next one to crawl to. */
const STANDS: [number, number, number][] = [
  [6, 21, 6], [-6, 17, 5], [17, 17, 6], [-16, 21, 5], [27, 22, 6], [1, 11, 4.5], [12, 9, 5], [-13, 10, 5.5],
  [28, 10, 5], [38, 16, 6], [-3, -7, 4], [9, -9, 5], [-15, -9, 5.5], [21, -8, 5], [32, -4, 6], [-24, -16, 3.5],
  [27, -19, 4.5], [29, -31, 4.5], [27, -43, 4.5], [40, -14, 5], [42, -36, 6], [-20, 38, 4], [14, 38, 4], [-34, 26, 4],
];

/** Density of the tall dry grass alone, which is also what gets drawn as grass. */
export function tallGrass(x: number, z: number) {
  let d = 0;
  for (const [sx, sz, r] of STANDS) {
    const q = Math.hypot(x - sx, z - sz) + (noise2(x * 0.5, z * 0.5) - 0.5) * 3.4;
    d = Math.max(d, 1 - smoothstep(r * 0.72, r, q));
    if (d === 1) break;
  }
  if (d === 0) return 0;
  const w = groundWeights(x, z);
  return d * smoothstep(0.35, 0.75, (w.grass ?? 0) + (w.leaves ?? 0));
}

/** Reeds along both banks of the stream, in broken stretches. */
export function reeds(x: number, z: number) {
  const off = Math.abs(z - streamZ(x) + (noise2(x * 0.4, z * 0.4) - 0.5));
  const bank = smoothstep(1.7, 2.2, off) * (1 - smoothstep(3.1, 3.7, off));
  return bank * smoothstep(0.5, 0.6, fbm2(x * 0.13 + 20, z * 0.07 + 4, 2)) * smoothstep(1.6, 3, Math.abs(x - BRIDGE_X));
}
const BRIDGE_X = -1.5;

const plants: Plant[] = [];
/** How wide each kind is at size 1, and how well it hides someone low inside it. */
const COVERING: Record<PlantKind, { radius: number; hides: number }> = {
  bramble: { radius: 1.15, hides: 1 },
  gorse: { radius: 1, hides: 0.9 },
  fern: { radius: 0.75, hides: 0.5 },
  pine: { radius: 0.9, hides: 0.6 },
};
const HASH = 3;
const thicket = new Map<string, Plant[]>();
function plant(kind: PlantKind, x: number, z: number, size: number) {
  const p = { kind, x, z, size };
  plants.push(p);
  const key = `${Math.floor(x / HASH)},${Math.floor(z / HASH)}`;
  thicket.set(key, [...(thicket.get(key) ?? []), p]);
}

function foliage(x: number, z: number) {
  let d = Math.max(tallGrass(x, z), reeds(x, z) * 0.85);
  const i = Math.floor(x / HASH);
  const j = Math.floor(z / HASH);
  for (let a = i - 1; a <= i + 1 && d < 1; a++) {
    for (let b = j - 1; b <= j + 1; b++) {
      for (const p of thicket.get(`${a},${b}`) ?? []) {
        const { radius, hides } = COVERING[p.kind];
        d = Math.max(d, hides * (1 - smoothstep(radius * p.size * 0.75, radius * p.size * 1.15, Math.hypot(x - p.x, z - p.z))));
      }
    }
  }
  return d;
}

const solids: Solid[] = [];
const canopies: Canopy[] = [];

interface BoxOptions {
  yaw?: number;
  /** Height of the underside above ground. */
  raise?: number;
  /** How far the base is buried, to hide gaps on slopes. */
  sink?: number;
}

/** A box standing on the ground: full width, height and depth. */
function box(look: string, surf: Surface, x: number, z: number, w: number, h: number, d: number, o: BoxOptions = {}) {
  const { yaw = 0, raise = 0, sink = 0 } = o;
  const y = height(x, z) + raise + (h - sink) / 2;
  solids.push({ look, surface: surf, pos: { x, y, z }, yaw, shape: { type: 'box', hx: w / 2, hy: (h + sink) / 2, hz: d / 2 } });
}

function rock(x: number, z: number, r: number, seed: number, squash = 0.75) {
  const rnd = createRng(seed);
  const pts: number[] = [];
  // Points on a sphere pushed in and out, then flattened: reads as split stone once hulled.
  const n = 26;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.39996 + rnd() * 0.5;
    const s = Math.sqrt(1 - y * y);
    const k = r * (0.78 + rnd() * 0.32);
    pts.push(Math.cos(a) * s * k, y * k * squash, Math.sin(a) * s * k);
  }
  solids.push({
    look: 'rock',
    surface: 'rock',
    pos: { x, y: height(x, z) + r * squash * 0.35, z },
    yaw: rnd() * 6,
    shape: { type: 'hull', points: new Float32Array(pts) },
  });
}

function tree(x: number, z: number, scale: number) {
  const y = height(x, z);
  const hh = 4.5 * scale;
  solids.push({
    look: 'tree',
    surface: 'leaves',
    pos: { x, y: y + hh - 0.4, z },
    yaw: x * 7.3 + z,
    shape: { type: 'cylinder', halfHeight: hh, radius: 0.24 * scale, axis: 'y' },
  });
  canopies.push({ pos: { x, y: y + 5.6 * scale, z }, radius: 2.3 * scale });
}

function log(x: number, z: number, length: number, r: number, yaw: number) {
  solids.push({
    look: 'log',
    surface: 'leaves',
    pos: { x, y: height(x, z) + r * 0.72, z },
    yaw,
    shape: { type: 'cylinder', halfHeight: length / 2, radius: r, axis: 'x' },
  });
}

/** Something hollow to crawl through: a rotten trunk, a drain. Bedded so the ground is its floor. */
function pipe(look: 'hollowlog' | 'drain', x: number, z: number, length: number, yaw: number) {
  const drain = look === 'drain';
  const radius = drain ? 0.78 : 0.8;
  // Rest it on the highest ground along its length, or the floor would rise into the crawl space.
  let floor = -Infinity;
  for (let a = -length / 2; a <= length / 2; a += 0.5) floor = Math.max(floor, height(x + Math.cos(yaw) * a, z - Math.sin(yaw) * a));
  solids.push({
    look,
    surface: drain ? 'concrete' : 'leaves',
    pos: { x, y: floor + 0.3, z },
    yaw,
    shape: { type: 'pipe', halfLength: length / 2, radius, thickness: drain ? 0.11 : 0.13 },
  });
}

/** Upright cylinder: stump, barrel, post. */
function drum(look: string, surf: Surface, x: number, z: number, radius: number, h: number, sink = 0.15) {
  solids.push({
    look,
    surface: surf,
    pos: { x, y: height(x, z) + (h - sink) / 2, z },
    yaw: x * 3.1 + z,
    shape: { type: 'cylinder', halfHeight: (h + sink) / 2, radius, axis: 'y' },
  });
}

/** Cylinder on its side: bale, cable reel. */
function roller(look: string, surf: Surface, x: number, z: number, radius: number, width: number, yaw: number) {
  solids.push({ look, surface: surf, pos: { x, y: height(x, z) + radius * 0.94, z }, yaw, shape: { type: 'cylinder', halfHeight: width / 2, radius, axis: 'x' } });
}

function buildStation() {
  const T = 0.35;
  const H = 2.5;
  const wall = (x0: number, z0: number, x1: number, z1: number, h = H, raise = 0) => {
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    box('wall', 'concrete', (x0 + x1) / 2, (z0 + z1) / 2, along ? x1 - x0 + T : T, h, along ? T : z1 - z0 + T, {
      raise,
      sink: raise ? 0 : 0.6,
    });
  };
  const { x0, x1, z0, z1 } = YARD;
  // South side: gate in the middle, a collapsed stretch you can vault on the right.
  wall(x0, z1, -4, z1);
  wall(2, z1, 10.5, z1);
  wall(10.5, z1, 14, z1, 0.95);
  wall(14, z1, x1, z1);
  // West side: washed-out footing leaves a crawl gap.
  wall(x0, z0, x0, -39);
  wall(x0, -39, x0, -35.6, H - 0.78, 0.78);
  wall(x0, -35.6, x0, z1);
  // East side: open doorway near the back.
  wall(x1, z0, x1, -46);
  wall(x1, -43.6, x1, z1);
  wall(x0, z0, x1, z0);

  box('bunker', 'concrete', 9, -40, 10, 3.4, 7, { sink: 0.3 });
  box('step', 'concrete', 9, -35.6, 4, 0.3, 1.8);
  // Hut on stilts with a crawl space underneath.
  box('hut', 'metal', -10.5, -33, 7, 2.5, 5, { raise: 0.82 });
  for (const sx of [-13.7, -10.5, -7.3]) for (const sz of [-35.2, -30.8]) box('post', 'metal', sx, sz, 0.22, 0.9, 0.22);
  box('container', 'metal', -13, -46.5, 6, 2.5, 2.4, { yaw: 0.08 });
  box('container', 'metal', 14.5, -28, 2.4, 2.5, 6, { yaw: -0.05 });
  box('platform', 'concrete', -1.5, -48.5, 5, 0.25, 5);
  for (const mx of [-3.6, 0.6]) for (const mz of [-50.6, -46.4]) box('mastleg', 'metal', mx, mz, 0.2, 2.6, 0.2);
  box('terminal', 'metal', -1.5, -46.9, 1.1, 1.5, 0.6);

  for (const [x, z, h, yaw] of [
    [-5.4, -26, 0.95, 0.1], [-4.2, -26.2, 0.95, -0.2], [4.2, -31.5, 0.95, 0.3], [4.3, -32.8, 0.95, 0], [5.6, -32.4, 0.95, 0.2],
    [-3.5, -41, 0.95, 0.5], [-4.9, -41.4, 0.95, 0.1], [-4.2, -40.1, 0.95, 0.9], [15.8, -36, 0.95, 0.2], [2.2, -52, 0.95, 0],
  ]) box('crate', 'metal', x, z, 1.15, h, 1.15, { yaw });
  box('crate', 'metal', -9.6, -46.6, 1.15, 1.7, 1.15, { yaw: 0.2 });
  for (const [x, z, w, yaw] of [
    [-3.8, -17.2, 3, 0.15], [2.4, -17.4, 3, -0.15], [8, -26, 3.4, 0.05], [-1.5, -36, 3.6, 0], [17, -49, 2.6, 1.4],
  ]) box('sandbags', 'gravel', x, z, w, 0.88, 0.7, { yaw, sink: 0.25 });

  // Working clutter: things to slip between on the way across the yard.
  const barrier = (x: number, z: number, yaw: number) => box('barrier', 'concrete', x, z, 2.4, 0.95, 0.5, { yaw, sink: 0.1 });
  barrier(-7.6, -16.2, 0.25);
  barrier(6.2, -15, -0.3);
  barrier(-9.2, -28.4, 1.5);
  barrier(1.2, -28.2, 0.1);
  barrier(7.4, -33.9, 0.05);
  barrier(-9.4, -40.6, 0.2);
  barrier(16.6, -40.2, 1.45);
  for (const [x, z] of [
    [-5.9, -21.2], [-6.6, -21.5], [-6.1, -22], [12.8, -23.8], [12.2, -24.4], [15, -34.4], [15.6, -34.1], [3.1, -44.6], [2.5, -45.1],
    [-16.6, -34.6], [-17.2, -34.1], [-18.6, -47.9], [17.9, -37.2],
  ]) drum('barrel', 'metal', x, z, 0.31, 0.92, 0);
  roller('reel', 'metal', -18, -30.2, 0.62, 0.7, 0.5);
  roller('reel', 'metal', 7, -46.2, 0.62, 0.7, 1.7);
  for (const [x, z, h, yaw] of [[-7.2, -36.6, 0.55, 0.2], [18.1, -23, 0.85, 0.1], [-2.4, -30.6, 0.55, 0.7]]) box('pallets', 'leaves', x, z, 1.25, h, 1.05, { yaw });
  box('generator', 'metal', 5.2, -42.4, 1, 1.15, 1.7);
  box('truck', 'metal', -15, -24, 5.6, 1.5, 2.2, { raise: 0.78, yaw: 0.04 });
  pipe('drain', 10, -47.6, 4.6, 0.06);
  // Lean-to in the back corner.
  box('awning', 'metal', -16.8, -51.2, 4.4, 0.12, 3.2, { raise: 2.25 });
  for (const x of [-18.7, -14.9]) box('post', 'metal', x, -49.8, 0.12, 2.3, 0.12);
  for (const [x, z] of [[-6.5, -20.8], [18.6, -32.6], [-19, -43.2], [3, -53]]) drum('lamppost', 'metal', x, z, 0.07, 4.6);
}

function buildWilds() {
  // Fallen field walls in the meadow.
  box('fieldwall', 'rock', 3, 15.5, 6.5, 0.95, 0.6, { yaw: 0.18, sink: 0.7 });
  box('fieldwall', 'rock', -9.5, 14.5, 4.5, 0.95, 0.6, { yaw: -0.22, sink: 0.7 });
  box('fieldwall', 'rock', 20, 12.5, 6, 0.95, 0.6, { yaw: 0.5, sink: 0.8 });
  box('fieldwall', 'rock', 14, -13.5, 5, 0.95, 0.6, { yaw: 0.1, sink: 0.6 });
  box('fieldwall', 'rock', -10, -14, 4.5, 0.95, 0.6, { yaw: -0.3, sink: 0.6 });

  const rocks: [number, number, number][] = [
    [-32, 8, 2.4], [-36, 1, 1.7], [-30, -6, 2], [-38, -12, 2.8], [-31, -19, 1.8], [-36, -27, 2.3], [-29, -33, 1.6],
    [-33, -42, 2.6], [-41, -36, 2], [-43, 10, 2.6], [-45, -4, 2.2], [-27, 1, 1.3], [-26, -45, 1.4], [-44, -22, 2.4],
    [8, 1.5, 1], [-7, 3.5, 1.2], [24, 3, 1.3], [35, 7, 1.6], [18, 28, 1.3], [-12, 30, 1.1], [31, -24, 1.4], [38, -45, 2],
  ];
  rocks.forEach(([x, z, r], i) => rock(x, z, r, 500 + i, i % 3 === 0 ? 0.95 : 0.7));

  log(4, 33.5, 5.5, 0.34, 0.35);
  log(-9, 42, 6, 0.38, -0.7);
  log(24, 36, 5, 0.33, 1.2);
  log(-4, 0.8, 7, 0.36, 1.35);

  buildWoodland();
  buildMeadow();
  buildStream();
  buildRocks();
  buildEast();

  // Trees by rejection: thick in the wood, thinning out toward the meadow, none on the path or yard.
  const rnd = createRng(91);
  const placed: { x: number; z: number }[] = [];
  const goodSpot = (x: number, z: number, gap: number) =>
    placed.every((p) => Math.hypot(p.x - x, p.z - z) > gap) &&
    solids.every((s) => s.look === 'tree' || Math.hypot(s.pos.x - x, s.pos.z - z) > 3.4) &&
    Math.hypot(x - SPAWN.x, z - SPAWN.z) > 3.5 &&
    inYard(x, z, 7) === 0;
  for (let i = 0; i < 2600 && placed.length < 150; i++) {
    const x = (rnd() * 2 - 1) * 62;
    const z = (rnd() * 2 - 1) * 62;
    const rim = smoothstep(48, 56, Math.max(Math.abs(x), Math.abs(z)));
    const wood = smoothstep(22, 32, z);
    const odds = Math.max(wood * 0.9, rim * 0.8, 0.02);
    if (rnd() > odds || !goodSpot(x, z, wood > 0.5 ? 4.2 : 4.6)) continue;
    if (Math.abs(z - streamZ(x)) < 4) continue;
    placed.push({ x, z });
    tree(x, z, 0.85 + rnd() * 0.5);
  }
  growThings();
}

/** Old forestry in the south: rotten trunks, cut wood, a foresters' hut that lost its roof. */
function buildWoodland() {
  pipe('hollowlog', 7.6, 40, 5.4, 0.5);
  pipe('hollowlog', -12.5, 33.4, 5.8, 1.9);
  pipe('hollowlog', 19.5, 31, 5, -0.4);
  pipe('hollowlog', -26.5, 46, 5.4, 2);
  box('woodpile', 'leaves', -4.6, 35.8, 3, 1.05, 0.95, { yaw: 0.2 });
  box('woodpile', 'leaves', 13.6, 44.5, 2.6, 0.95, 0.95, { yaw: -0.6 });
  box('woodpile', 'leaves', 28.5, 30, 3, 1.05, 0.95, { yaw: 1.2 });
  for (const [x, z, r] of [
    [5.6, 45.6, 0.36], [-3.4, 41.6, 0.42], [10.4, 35.4, 0.34], [-8.2, 36.4, 0.45], [16.4, 40.6, 0.38], [-17.4, 41.4, 0.4], [1.4, 30.4, 0.36], [22.4, 33.8, 0.42], [-24, 44, 0.4],
  ]) drum('stump', 'leaves', x, z, r, 0.5);
  const timber = (x: number, z: number, w: number, h: number, d: number) => box('timber', 'leaves', x, z, w, h, d, { sink: 0.6 });
  timber(-24, 29.4, 5.4, 2.2, 0.24);
  timber(-26.6, 31.6, 0.24, 2.2, 4.2);
  timber(-21.4, 32.4, 0.24, 1.1, 2.6);
  timber(-25.4, 33.6, 2.2, 1.7, 0.24);
  box('woodpile', 'leaves', -25.4, 30.2, 2, 0.8, 0.8);
  rock(9.4, 48.6, 1.1, 610, 0.7);
  rock(-6, 45.6, 0.9, 611, 0.8);
  rock(14.6, 34.4, 1, 612, 0.7);
  rock(-19.8, 35.6, 1.2, 613, 0.75);
}

/** Small farms gave up on the meadow: a roofless croft, bales, a well, wattle fences. */
function buildMeadow() {
  const stone = (x: number, z: number, w: number, h: number, d: number, yaw = 0) => box('fieldwall', 'rock', x, z, w, h, d, { yaw, sink: 0.8 });
  // Croft, with a door to the east and one gable fallen in.
  stone(-24, 18.6, 7, 2.1, 0.55);
  stone(-27.3, 15.6, 0.55, 2.1, 5.5);
  stone(-25.4, 12.8, 4.3, 0.95, 0.55);
  stone(-20.7, 17.3, 0.55, 2.1, 2.2);
  stone(-20.7, 13.6, 0.55, 1, 1.9);
  rock(-22.2, 12.5, 0.6, 620, 0.7);
  drum('well', 'rock', 12.6, 20.6, 0.78, 0.85, 0.5);
  for (const [x, z, yaw] of [[9, 12.6, 0.4], [10.6, 13.1, 1.7], [25.4, 14.4, 0.2], [32.6, 20.4, 1.1], [-3.2, 21.6, 2.2], [-16.6, 14.4, 0.7]])
    roller('bale', 'grass', x, z, 0.68, 1.25, yaw);
  box('cart', 'leaves', 29.4, 17.4, 3, 0.62, 1.5, { raise: 0.5, yaw: 0.5 });
  const wattle = (x: number, z: number, w: number, yaw: number) => box('wattle', 'grass', x, z, w, 0.98, 0.14, { yaw, sink: 0.4 });
  wattle(-14, 24.6, 4.6, 0.12);
  wattle(-9, 23.7, 4, 0.24);
  wattle(35, 12.4, 5, -0.4);
  wattle(16.4, 7, 3.6, 0.5);
  wattle(-13.4, 5.6, 4, -0.25);
  stone(31.6, 7.6, 5, 0.95, 0.6, 0.3);
}

function buildStream() {
  // A plank bridge on the path, with room underneath.
  const z = streamZ(BRIDGE_X);
  const deck = Math.max(height(BRIDGE_X, z - 4), height(BRIDGE_X, z + 4)) + 0.04;
  solids.push({ look: 'bridge', surface: 'leaves', pos: { x: BRIDGE_X, y: deck, z }, yaw: 0, shape: { type: 'box', hx: 1, hy: 0.08, hz: 4 } });
  // Drain sections somebody never came back for.
  pipe('drain', 21, streamZ(21) + 0.2, 3.4, 0.35);
  pipe('drain', -17.5, streamZ(-17.5) - 0.2, 3.4, -0.1);
  log(11.5, streamZ(11.5) + 1.6, 3.4, 0.24, 0.5);
  log(-27.5, streamZ(-27.5) + 1.2, 3, 0.22, -0.9);
  [[15.4, 0.5, 0.5], [16.6, -1.2, 0.4], [-9.6, 1.1, 0.55], [-10.6, -0.8, 0.4], [5.6, -1.8, 0.45], [27.4, 1.4, 0.6], [33.4, -1.2, 0.5], [-22.4, 0.6, 0.55]].forEach(([x, dz, r], i) =>
    rock(x, streamZ(x) + dz, r, 640 + i, 0.6),
  );
}

/** Quarry side: more broken stone at every size, and dead trunks. */
function buildRocks() {
  const more: [number, number, number, number][] = [
    [-34.5, 4.4, 1, 0.7], [-28.6, -1.6, 0.8, 0.6], [-33.4, -8.4, 1.1, 0.9], [-41.6, -8, 1.3, 0.7], [-34.4, -15.6, 1.2, 1.1], [-28.2, -15.4, 0.8, 0.7], [-41.4, -17, 1.5, 0.8],
    [-32.4, -23, 1, 0.7], [-40.4, -29.4, 1.6, 0.9], [-32, -37.6, 1.2, 0.7], [-37.4, -40.4, 1.4, 1], [-26, -38.6, 0.9, 0.7], [-46.6, 2.6, 1.8, 0.9], [-47, -13, 2, 1], [-26.8, 6.4, 0.7, 0.6], [-25.4, -26.4, 1, 0.8],
  ];
  more.forEach(([x, z, r, k], i) => rock(x, z, r, 660 + i, k));
  const slab = (x: number, z: number, w: number, yaw: number) => box('fieldwall', 'rock', x, z, w, 0.95, 0.8, { yaw, sink: 1 });
  slab(-28.4, -9.4, 3.4, 1.2);
  slab(-34, -32.4, 4, 0.3);
  slab(-39.6, 5.4, 3.6, -0.5);
  pipe('hollowlog', -30.5, -26, 4.6, 2);
  for (const [x, z] of [[-33, -3], [-39.4, -23.6], [-29.4, -40.6], [-43.6, -30], [-37.8, 13.4]]) drum('snag', 'leaves', x, z, 0.17, 4.4, 0.6);
}

/** The unwatched-looking way in: scrub, wreckage and a dump along the station's east wall. */
function buildEast() {
  box('truck', 'metal', 33.4, -11.6, 5.6, 1.5, 2.2, { raise: 0.78, yaw: 0.7 });
  pipe('drain', 32.6, -37.6, 4.4, 1.35);
  pipe('drain', 34.7, -37.2, 3.4, 1.35);
  const stone = (x: number, z: number, w: number, h: number, yaw: number) => box('fieldwall', 'rock', x, z, w, h, 0.6, { yaw, sink: 0.8 });
  stone(31.4, -27.6, 5, 0.95, 1.45);
  stone(36.6, -19.6, 5, 1.6, 0.35);
  stone(37.6, -41, 4.4, 0.95, 1.2);
  for (const [x, z, h, yaw] of [[29.4, -48.6, 0.95, 0.3], [30.6, -48.9, 0.95, 0.1], [30, -47.4, 1.6, 0.6], [35.4, -8.4, 0.95, 0.9]]) box('crate', 'metal', x, z, 1.15, h, 1.15, { yaw });
  for (const [x, z] of [[31.8, -46.9], [32.3, -47.6], [30.2, -13.4], [29.7, -12.8], [36.2, -34.6]]) drum('barrel', 'metal', x, z, 0.31, 0.92, 0);
  roller('reel', 'metal', 35.6, -45, 0.62, 0.7, 0.9);
  roller('bale', 'grass', 29.6, -6.6, 0.68, 1.25, 0.4);
}

/** Scatter greenery that suits each area, clear of solid things, the patrols' feet and the way in. */
function growThings() {
  const r = createRng(404);
  const reachOf = (s: Solid) => {
    const h = s.shape;
    if (h.type === 'box') return Math.min(h.hx, h.hz) + 0.2;
    if (h.type === 'hull') return Math.abs(h.points[1]) * 0.9;
    return h.type === 'pipe' ? h.halfLength + 0.4 : h.radius + 0.25;
  };
  const clear = (x: number, z: number, gap: number) =>
    solids.every((s) => Math.hypot(s.pos.x - x, s.pos.z - z) > reachOf(s) + gap) && Math.hypot(x - SPAWN.x, z - SPAWN.z) > 2.5 && inYard(x, z, 0.8) === 0;
  const grow = (kind: PlantKind, count: number, gap: number, size: () => number, odds: (x: number, z: number) => number) => {
    let left = count;
    for (let i = 0; i < count * 60 && left > 0; i++) {
      const x = (r() * 2 - 1) * 60;
      const z = (r() * 2 - 1) * 60;
      const k = size();
      if (r() > odds(x, z) || !clear(x, z, gap)) continue;
      if (plants.some((p) => Math.hypot(p.x - x, p.z - z) < (kind === 'fern' ? 0.7 : 1.6))) continue;
      plant(kind, x, z, k);
      left--;
    }
  };
  // Growth comes in patches, not an even sprinkle.
  const patch = (x: number, z: number, seed: number) => smoothstep(0.5, 0.68, fbm2(x * 0.09 + seed, z * 0.09 + seed, 2));
  grow('bramble', 130, 0.2, () => 0.75 + r() * 0.5, (x, z) => {
    const w = groundWeights(x, z);
    return ((w.leaves ?? 0) * 0.9 + (w.grass ?? 0) * 0.5) * patch(x, z, 11);
  });
  grow('gorse', 80, 0.1, () => 0.65 + r() * 0.55, (x, z) => {
    const w = groundWeights(x, z);
    return ((w.rock ?? 0) + (w.grass ?? 0) * (x > 24 ? 0.7 : 0.08)) * (0.15 + patch(x, z, 31));
  });
  grow('fern', 420, 0, () => 0.7 + r() * 0.6, (x, z) => (groundWeights(x, z).leaves ?? 0) * (0.08 + patch(x, z, 51)));
  grow('pine', 46, 0.5, () => 0.7 + r() * 0.6, (x, z) => ((groundWeights(x, z).leaves ?? 0) * 0.5 + smoothstep(44, 54, Math.max(Math.abs(x), Math.abs(z)))) * 0.6);
}

const SPAWN = { x: 2, z: 47, yaw: Math.PI };
buildStation();
buildWilds();

const sunLength = Math.hypot(0.62, 0.4, 0.46);
const SUN: Vec3 = { x: 0.62 / sunLength, y: 0.4 / sunLength, z: 0.46 / sunLength };

export const valley: Level = {
  halfSize: HALF,
  height,
  surface,
  foliage,
  solids,
  canopies,
  plants,
  sun: SUN,
  spawn: SPAWN,
  goal: { x: -1.5, z: -48.4, radius: 2 },
  carrying: { rock: 2 },
  pickups: [
    // In the wood, on the way down.
    { kind: 'rock', x: 4.5, z: 43.5 }, { kind: 'bottle', x: 6.8, z: 34.8 }, { kind: 'rock', x: -5, z: 39 }, { kind: 'tin', x: -7.2, z: 40.2 },
    // Fallen stones along the field walls.
    { kind: 'brick', x: 1.2, z: 17 }, { kind: 'brick', x: 5.6, z: 16.6 }, { kind: 'rock', x: -8, z: 15.8 }, { kind: 'brick', x: -11, z: 13.4 },
    { kind: 'rock', x: 18.4, z: 13 }, { kind: 'brick', x: 22, z: 10.6 }, { kind: 'rock', x: 8, z: 3.4 }, { kind: 'rock', x: -5.4, z: 2 },
    { kind: 'tin', x: 2.2, z: -4.2 }, { kind: 'rock', x: -25.6, z: 2.6 }, { kind: 'rock', x: -28.6, z: -12 }, { kind: 'rock', x: -27, z: -34 },
    { kind: 'brick', x: -9, z: -12.8 }, { kind: 'brick', x: 13, z: -12.4 }, { kind: 'tin', x: 7, z: -18.4 },
    // Around the station.
    { kind: 'brick', x: 11.4, z: -18.9 }, { kind: 'brick', x: 13.2, z: -18.6 }, { kind: 'bottle', x: -6.4, z: -26.6 }, { kind: 'tin', x: 5.6, z: -30.8 },
    { kind: 'bottle', x: -14.8, z: -31 }, { kind: 'brick', x: -18.6, z: -36 }, { kind: 'tin', x: -5.8, z: -40.4 }, { kind: 'bottle', x: 3.2, z: -36.4 },
    { kind: 'brick', x: 22, z: -44.8 }, { kind: 'bottle', x: 17.4, z: -30.4 },
  ],
  patrols: [
    // Meadow walker, crossing the open ground between grass stands.
    { points: [{ x: -11, z: -4.5, wait: 3 }, { x: 0, z: 6.5, wait: 1 }, { x: 16, z: 4, wait: 4 }, { x: 2, z: -11, wait: 2 }] },
    // Gate.
    { points: [{ x: -1, z: -22.5, wait: 5 }, { x: -8, z: -24.5, wait: 2 }, { x: -1, z: -15, wait: 5 }, { x: 8, z: -22.8, wait: 3 }] },
    // Yard loop.
    { points: [{ x: 1.5, z: -37.5, wait: 3 }, { x: -5, z: -30, wait: 2 }, { x: -16.5, z: -38.5, wait: 3 }, { x: -7.5, z: -43.8, wait: 4 }] },
    // Outer beat on the east side.
    { points: [{ x: 23.5, z: -24, wait: 3 }, { x: 23.5, z: -48, wait: 4 }, { x: 16.8, z: -44.8, wait: 2 }, { x: 23.5, z: -40, wait: 1 }] },
  ],
};

export const TALL_GRASS_HEIGHT = 0.95;
export { streamZ };
