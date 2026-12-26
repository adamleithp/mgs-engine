import { expect, it } from 'vitest';
import type { Level } from '../src/engine/level';
import { Sim, TICK } from '../src/engine/sim';
import { CameraRig } from '../src/render/cameraRig';
import { block, field, hold } from './helpers';

const LOW = { solids: [block(0, 2, 8, 1, 0.4)] };
const HIGH = { solids: [block(0, 2, 8, 2.5, 0.4)] };

/** Get behind the wall, then turn the camera all the way round at a steady rate. */
async function pan(over: Partial<Level>, slide = 0) {
  const sim = await Sim.create(field(over));
  const rig = new CameraRig();
  const p = sim.player;
  rig.yaw = 0;
  const draw = () => {
    const cover = p.mode === 'cover' ? { normal: p.coverNormal, top: p.coverLow ? p.coverTop : null } : null;
    rig.update({ pos: p.pos, lowness: p.lowness, speed: p.speed, cover, edge: p.edgeDirection }, sim.physics, TICK);
  };
  hold(sim, { moveY: 1 }, 1.5, draw);
  hold(sim, { moveX: slide }, slide ? 7 : 0, draw);
  hold(sim, {}, 1.5, draw);
  const seen = { nearest: 99, close: 0, jump: 0, inside: 0 };
  const last = rig.camera.position.clone();
  const turn = (Math.PI * 2) / 240;
  for (let i = 0; i < 480; i++) {
    rig.look(-turn, 0);
    draw();
    const c = rig.camera.position;
    const d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z);
    seen.nearest = Math.min(seen.nearest, d);
    if (d < 0.7) seen.close++;
    seen.jump = Math.max(seen.jump, c.distanceTo(last));
    if (!sim.physics.sphereClear(c, 0.12)) seen.inside++;
    last.copy(c);
  }
  return { sim, rig, ...seen };
}

it('floats freely all the way round someone behind a low wall', async () => {
  const r = await pan(LOW);
  expect(r.sim.player.mode).toBe('cover');
  expect(r.inside).toBe(0);
  expect(r.nearest).toBeGreaterThan(2);
  // A steady turn at this rate moves the camera about 8 cm a frame.
  expect(r.jump).toBeLessThan(0.13);
});

it('glides along a tall wall without entering it or snapping, and keeps the body in view nearly all the way round', async () => {
  const r = await pan(HIGH);
  expect(r.sim.player.mode).toBe('cover');
  expect(r.inside).toBe(0);
  // Only while looking straight out from the wall is there no room behind the shoulder.
  expect(r.close / 480).toBeLessThan(0.12);
  expect(r.jump).toBeLessThan(0.2);
});

it.each([['low', LOW], ['high', HIGH]] as const)('at the end of a %s wall it slides out past the edge', async (_n, over) => {
  for (const way of [1, -1]) {
    const r = await pan(over, way);
    r.rig.yaw = 0;
    for (let i = 0; i < 90; i++) {
      const p = r.sim.player;
      r.rig.update({ pos: p.pos, lowness: p.lowness, speed: 0, cover: { normal: p.coverNormal, top: p.coverLow ? p.coverTop : null }, edge: p.edgeDirection }, r.sim.physics, TICK);
    }
    // The wall ends 4 m out, and the body stops short of that.
    expect(r.rig.camera.position.x * -way).toBeGreaterThan(4.3);
    expect(r.inside).toBe(0);
  }
});
