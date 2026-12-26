import type { LevelBuilder } from '../levelBuilder';
import { YARD } from './ground';

export function buildStation(kit: LevelBuilder) {
  const T = 0.35;
  const H = 2.5;
  const wall = (x0: number, z0: number, x1: number, z1: number, h = H, raise = 0) => {
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    kit.box('wall', 'concrete', (x0 + x1) / 2, (z0 + z1) / 2, along ? x1 - x0 + T : T, h, along ? T : z1 - z0 + T, {
      raise,
      sink: raise ? 0 : 0.6,
    });
  };
  const { x0, x1, z0, z1 } = YARD;
  wall(x0, z1, -4, z1);
  wall(2, z1, 10.5, z1);
  wall(10.5, z1, 14, z1, 0.95);
  wall(14, z1, x1, z1);
  wall(x0, z0, x0, -39);
  wall(x0, -39, x0, -35.6, H - 0.78, 0.78);
  wall(x0, -35.6, x0, z1);
  wall(x1, z0, x1, -46);
  wall(x1, -43.6, x1, z1);
  wall(x0, z0, x1, z0);

  kit.box('bunker', 'concrete', 9, -40, 10, 3.4, 7, { sink: 0.3 });
  kit.box('step', 'concrete', 9, -35.6, 4, 0.3, 1.8);
  kit.box('hut', 'metal', -10.5, -33, 7, 2.5, 5, { raise: 0.82 });
  for (const sx of [-13.7, -10.5, -7.3]) for (const sz of [-35.2, -30.8]) kit.box('post', 'metal', sx, sz, 0.22, 0.9, 0.22);
  kit.box('container', 'metal', -13, -46.5, 6, 2.5, 2.4, { yaw: 0.08 });
  kit.box('container', 'metal', 14.5, -28, 2.4, 2.5, 6, { yaw: -0.05 });
  kit.box('platform', 'concrete', -1.5, -48.5, 5, 0.25, 5);
  for (const mx of [-3.6, 0.6]) for (const mz of [-50.6, -46.4]) kit.box('mastleg', 'metal', mx, mz, 0.2, 2.6, 0.2);
  kit.box('terminal', 'metal', -1.5, -46.9, 1.1, 1.5, 0.6);

  for (const [x, z, h, yaw] of [
    [-5.4, -26, 0.95, 0.1], [-4.2, -26.2, 0.95, -0.2], [4.2, -31.5, 0.95, 0.3], [4.3, -32.8, 0.95, 0], [5.6, -32.4, 0.95, 0.2],
    [-3.5, -41, 0.95, 0.5], [-4.9, -41.4, 0.95, 0.1], [-4.2, -40.1, 0.95, 0.9], [15.8, -36, 0.95, 0.2], [2.2, -52, 0.95, 0],
  ]) kit.box('crate', 'metal', x, z, 1.15, h, 1.15, { yaw });
  kit.box('crate', 'metal', -9.6, -46.6, 1.15, 1.7, 1.15, { yaw: 0.2 });
  for (const [x, z, w, yaw] of [
    [-3.8, -17.2, 3, 0.15], [2.4, -17.4, 3, -0.15], [8, -26, 3.4, 0.05], [-1.5, -36, 3.6, 0], [17, -49, 2.6, 1.4],
  ]) kit.box('sandbags', 'gravel', x, z, w, 0.88, 0.7, { yaw, sink: 0.25 });
  const barrier = (x: number, z: number, yaw: number) => kit.box('barrier', 'concrete', x, z, 2.4, 0.95, 0.5, { yaw, sink: 0.1 });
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
  ]) kit.drum('barrel', 'metal', x, z, 0.31, 0.92, 0);
  kit.roller('reel', 'metal', -18, -30.2, 0.62, 0.7, 0.5);
  kit.roller('reel', 'metal', 7, -46.2, 0.62, 0.7, 1.7);
  for (const [x, z, h, yaw] of [[-7.2, -36.6, 0.55, 0.2], [18.1, -23, 0.85, 0.1], [-2.4, -30.6, 0.55, 0.7]]) kit.box('pallets', 'leaves', x, z, 1.25, h, 1.05, { yaw });
  kit.box('generator', 'metal', 5.2, -42.4, 1, 1.15, 1.7);
  kit.box('truck', 'metal', -15, -24, 5.6, 1.5, 2.2, { raise: 0.78, yaw: 0.04 });
  kit.pipe('drain', 10, -47.6, 4.6, 0.06);
  kit.box('awning', 'metal', -16.8, -51.2, 4.4, 0.12, 3.2, { raise: 2.25 });
  for (const x of [-18.7, -14.9]) kit.box('post', 'metal', x, -49.8, 0.12, 2.3, 0.12);
  for (const [x, z] of [[-6.5, -20.8], [18.6, -32.6], [-19, -43.2], [3, -53]]) kit.drum('lamppost', 'metal', x, z, 0.07, 4.6);
}
