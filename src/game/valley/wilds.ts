import { createRng, smoothstep } from '../../engine/math';
import type { LevelBuilder } from '../levelBuilder';
import { BRIDGE_X, inYard, streamZ } from './ground';

export function buildWilds(kit: LevelBuilder) {
  kit.box('fieldwall', 'rock', 3, 15.5, 6.5, 0.95, 0.6, { yaw: 0.18, sink: 0.7 });
  kit.box('fieldwall', 'rock', -9.5, 14.5, 4.5, 0.95, 0.6, { yaw: -0.22, sink: 0.7 });
  kit.box('fieldwall', 'rock', 20, 12.5, 6, 0.95, 0.6, { yaw: 0.5, sink: 0.8 });
  kit.box('fieldwall', 'rock', 14, -13.5, 5, 0.95, 0.6, { yaw: 0.1, sink: 0.6 });
  kit.box('fieldwall', 'rock', -10, -14, 4.5, 0.95, 0.6, { yaw: -0.3, sink: 0.6 });

  const rocks: [number, number, number][] = [
    [-32, 8, 2.4], [-36, 1, 1.7], [-30, -6, 2], [-38, -12, 2.8], [-31, -19, 1.8], [-36, -27, 2.3], [-29, -33, 1.6],
    [-33, -42, 2.6], [-41, -36, 2], [-43, 10, 2.6], [-45, -4, 2.2], [-27, 1, 1.3], [-26, -45, 1.4], [-44, -22, 2.4],
    [8, 1.5, 1], [-7, 3.5, 1.2], [24, 3, 1.3], [35, 7, 1.6], [18, 28, 1.3], [-12, 30, 1.1], [31, -24, 1.4], [38, -45, 2],
  ];
  rocks.forEach(([x, z, r], i) => kit.rock(x, z, r, 500 + i, i % 3 === 0 ? 0.95 : 0.7));

  kit.log(4, 33.5, 5.5, 0.34, 0.35);
  kit.log(-9, 42, 6, 0.38, -0.7);
  kit.log(24, 36, 5, 0.33, 1.2);
  kit.log(-4, 0.8, 7, 0.36, 1.35);

  buildWoodland(kit);
  buildMeadow(kit);
  buildStream(kit);
  buildRocks(kit);
  buildEast(kit);
}

export function plantTrees(kit: LevelBuilder, spawn: { x: number; z: number }) {
  const rnd = createRng(91);
  const placed: { x: number; z: number }[] = [];
  const goodSpot = (x: number, z: number, gap: number) =>
    placed.every((p) => Math.hypot(p.x - x, p.z - z) > gap) &&
    kit.solids.every((s) => s.look === 'tree' || Math.hypot(s.pos.x - x, s.pos.z - z) > 3.4) &&
    Math.hypot(x - spawn.x, z - spawn.z) > 3.5 &&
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
    kit.tree(x, z, 0.85 + rnd() * 0.5);
  }
}

function buildWoodland(kit: LevelBuilder) {
  kit.pipe('hollowlog', 7.6, 40, 5.4, 0.5);
  kit.pipe('hollowlog', -12.5, 33.4, 5.8, 1.9);
  kit.pipe('hollowlog', 19.5, 31, 5, -0.4);
  kit.pipe('hollowlog', -26.5, 46, 5.4, 2);
  kit.box('woodpile', 'leaves', -4.6, 35.8, 3, 1.05, 0.95, { yaw: 0.2 });
  kit.box('woodpile', 'leaves', 13.6, 44.5, 2.6, 0.95, 0.95, { yaw: -0.6 });
  kit.box('woodpile', 'leaves', 28.5, 30, 3, 1.05, 0.95, { yaw: 1.2 });
  for (const [x, z, r] of [
    [5.6, 45.6, 0.36], [-3.4, 41.6, 0.42], [10.4, 35.4, 0.34], [-8.2, 36.4, 0.45], [16.4, 40.6, 0.38], [-17.4, 41.4, 0.4], [1.4, 30.4, 0.36], [22.4, 33.8, 0.42], [-24, 44, 0.4],
  ]) kit.drum('stump', 'leaves', x, z, r, 0.5);
  const timber = (x: number, z: number, w: number, h: number, d: number) => kit.box('timber', 'leaves', x, z, w, h, d, { sink: 0.6 });
  timber(-24, 29.4, 5.4, 2.2, 0.24);
  timber(-26.6, 31.6, 0.24, 2.2, 4.2);
  timber(-21.4, 32.4, 0.24, 1.1, 2.6);
  timber(-25.4, 33.6, 2.2, 1.7, 0.24);
  kit.box('woodpile', 'leaves', -25.4, 30.2, 2, 0.8, 0.8);
  kit.rock(9.4, 48.6, 1.1, 610, 0.7);
  kit.rock(-6, 45.6, 0.9, 611, 0.8);
  kit.rock(14.6, 34.4, 1, 612, 0.7);
  kit.rock(-19.8, 35.6, 1.2, 613, 0.75);
}

function buildMeadow(kit: LevelBuilder) {
  const stone = (x: number, z: number, w: number, h: number, d: number, yaw = 0) => kit.box('fieldwall', 'rock', x, z, w, h, d, { yaw, sink: 0.8 });
  stone(-24, 18.6, 7, 2.1, 0.55);
  stone(-27.3, 15.6, 0.55, 2.1, 5.5);
  stone(-25.4, 12.8, 4.3, 0.95, 0.55);
  stone(-20.7, 17.3, 0.55, 2.1, 2.2);
  stone(-20.7, 13.6, 0.55, 1, 1.9);
  kit.rock(-22.2, 12.5, 0.6, 620, 0.7);
  kit.drum('well', 'rock', 12.6, 20.6, 0.78, 0.85, 0.5);
  for (const [x, z, yaw] of [[9, 12.6, 0.4], [10.6, 13.1, 1.7], [25.4, 14.4, 0.2], [32.6, 20.4, 1.1], [-3.2, 21.6, 2.2], [-16.6, 14.4, 0.7]])
    kit.roller('bale', 'grass', x, z, 0.68, 1.25, yaw);
  kit.box('cart', 'leaves', 29.4, 17.4, 3, 0.62, 1.5, { raise: 0.5, yaw: 0.5 });
  const wattle = (x: number, z: number, w: number, yaw: number) => kit.box('wattle', 'grass', x, z, w, 0.98, 0.14, { yaw, sink: 0.4 });
  wattle(-14, 24.6, 4.6, 0.12);
  wattle(-9, 23.7, 4, 0.24);
  wattle(35, 12.4, 5, -0.4);
  wattle(16.4, 7, 3.6, 0.5);
  wattle(-13.4, 5.6, 4, -0.25);
  stone(31.6, 7.6, 5, 0.95, 0.6, 0.3);
}

function buildStream(kit: LevelBuilder) {
  const z = streamZ(BRIDGE_X);
  const deck = Math.max(kit.height(BRIDGE_X, z - 4), kit.height(BRIDGE_X, z + 4)) + 0.04;
  kit.solids.push({ look: 'bridge', surface: 'leaves', pos: { x: BRIDGE_X, y: deck, z }, yaw: 0, shape: { type: 'box', hx: 1, hy: 0.08, hz: 4 } });
  kit.pipe('drain', 21, streamZ(21) + 0.2, 3.4, 0.35);
  kit.pipe('drain', -17.5, streamZ(-17.5) - 0.2, 3.4, -0.1);
  kit.log(11.5, streamZ(11.5) + 1.6, 3.4, 0.24, 0.5);
  kit.log(-27.5, streamZ(-27.5) + 1.2, 3, 0.22, -0.9);
  [[15.4, 0.5, 0.5], [16.6, -1.2, 0.4], [-9.6, 1.1, 0.55], [-10.6, -0.8, 0.4], [5.6, -1.8, 0.45], [27.4, 1.4, 0.6], [33.4, -1.2, 0.5], [-22.4, 0.6, 0.55]].forEach(([x, dz, r], i) =>
    kit.rock(x, streamZ(x) + dz, r, 640 + i, 0.6),
  );
}

function buildRocks(kit: LevelBuilder) {
  const more: [number, number, number, number][] = [
    [-34.5, 4.4, 1, 0.7], [-28.6, -1.6, 0.8, 0.6], [-33.4, -8.4, 1.1, 0.9], [-41.6, -8, 1.3, 0.7], [-34.4, -15.6, 1.2, 1.1], [-28.2, -15.4, 0.8, 0.7], [-41.4, -17, 1.5, 0.8],
    [-32.4, -23, 1, 0.7], [-40.4, -29.4, 1.6, 0.9], [-32, -37.6, 1.2, 0.7], [-37.4, -40.4, 1.4, 1], [-26, -38.6, 0.9, 0.7], [-46.6, 2.6, 1.8, 0.9], [-47, -13, 2, 1], [-26.8, 6.4, 0.7, 0.6], [-25.4, -26.4, 1, 0.8],
  ];
  more.forEach(([x, z, r, k], i) => kit.rock(x, z, r, 660 + i, k));
  const slab = (x: number, z: number, w: number, yaw: number) => kit.box('fieldwall', 'rock', x, z, w, 0.95, 0.8, { yaw, sink: 1 });
  slab(-28.4, -9.4, 3.4, 1.2);
  slab(-34, -32.4, 4, 0.3);
  slab(-39.6, 5.4, 3.6, -0.5);
  kit.pipe('hollowlog', -30.5, -26, 4.6, 2);
  for (const [x, z] of [[-33, -3], [-39.4, -23.6], [-29.4, -40.6], [-43.6, -30], [-37.8, 13.4]]) kit.drum('snag', 'leaves', x, z, 0.17, 4.4, 0.6);
}

function buildEast(kit: LevelBuilder) {
  kit.box('truck', 'metal', 33.4, -11.6, 5.6, 1.5, 2.2, { raise: 0.78, yaw: 0.7 });
  kit.pipe('drain', 32.6, -37.6, 4.4, 1.35);
  kit.pipe('drain', 34.7, -37.2, 3.4, 1.35);
  const stone = (x: number, z: number, w: number, h: number, yaw: number) => kit.box('fieldwall', 'rock', x, z, w, h, 0.6, { yaw, sink: 0.8 });
  stone(31.4, -27.6, 5, 0.95, 1.45);
  stone(36.6, -19.6, 5, 1.6, 0.35);
  stone(37.6, -41, 4.4, 0.95, 1.2);
  for (const [x, z, h, yaw] of [[29.4, -48.6, 0.95, 0.3], [30.6, -48.9, 0.95, 0.1], [30, -47.4, 1.6, 0.6], [35.4, -8.4, 0.95, 0.9]]) kit.box('crate', 'metal', x, z, 1.15, h, 1.15, { yaw });
  for (const [x, z] of [[31.8, -46.9], [32.3, -47.6], [30.2, -13.4], [29.7, -12.8], [36.2, -34.6]]) kit.drum('barrel', 'metal', x, z, 0.31, 0.92, 0);
  kit.roller('reel', 'metal', 35.6, -45, 0.62, 0.7, 0.9);
  kit.roller('bale', 'grass', 29.6, -6.6, 0.68, 1.25, 0.4);
}
