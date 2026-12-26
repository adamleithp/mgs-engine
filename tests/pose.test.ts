import { describe, expect, it } from 'vitest';
import { byLowness } from '../src/engine/stance';
import { TUNING } from '../src/engine/player/tuning';
import { BONES } from '../src/render/character/skeleton';
import type { PoseInput } from '../src/render/character/poseInput';
import { PoseSolver } from '../src/render/character/poseSolver';

const diveAt = (time: number) => ({ time, progress: time / 0.95, sinceLanding: time > 0.43 ? time - 0.43 : null });
const still: PoseInput = {
  lowness: 0, speed: 0, travel: { x: 0, z: 1 }, gait: 0, time: 0, lookYaw: 0, lookPitch: 0, lean: 0,
  landing: 0, air: 0, cover: 0, dive: null, aim: 0, peer: 0, sinceThrow: 99, sincePickup: 99, vault: null, floor: () => 0,
};

const cycleLength = (low: number, v: number) => byLowness(low, [0.75 + 0.475 * v, 0.6 + 0.45 * v, 0.95]);

describe('animation', () => {
  it.each([
    ['walking', 0, TUNING.slowSpeed[0], 0.1],
    ['jogging', 0, TUNING.normalSpeed[0], 0.1],
    ['crouch walking', 1, TUNING.normalSpeed[1], 0.1],
  ])('keeps the planted foot planted while %s', (_name, lowness, speed, limit) => {
    const s = new PoseSolver();
    const dt = 1 / 60;
    let gait = 0;
    let z = 0;
    let slid = 0;
    let travelled = 0;
    let planted: number | null = null;
    for (let i = 0; i < 600; i++) {
      gait = (gait + (speed * dt) / cycleLength(lowness, speed)) % 1;
      z += speed * dt;
      s.solve({ ...still, lowness, speed, gait }, dt);
      const foot = s.pos.footL;
      if (gait > 0.08 && gait < 0.24 && foot.y < 0.13) {
        const at = z + foot.z;
        if (planted !== null) {
          slid += Math.abs(at - planted);
          travelled += speed * dt;
        }
        planted = at;
      } else planted = null;
    }
    expect(travelled).toBeGreaterThan(1);
    expect(slid / travelled).toBeLessThan(limit);
  });

  it('never produces a broken pose, whatever is mixed together', () => {
    const s = new PoseSolver();
    for (const lowness of [0, 0.3, 1, 1.5, 2])
      for (const speed of [0, 1, 4, 7])
        for (const air of [0, 0.5, 1])
          for (const cover of [0, 1])
            for (const dive of [null, diveAt(0.05), diveAt(0.3), diveAt(0.6)])
              for (const aim of [0, 1])
              for (const gait of [0, 0.3, 0.7]) {
                s.solve({ ...still, lowness, speed, air, cover, dive, aim, sinceThrow: aim ? gait * 0.5 : 99, sincePickup: gait * 0.6, gait, floor: (x, z) => x * 0.4 - z * 0.3 }, 1 / 60);
                for (const b of BONES) {
                  const n = [...s.pos[b].toArray(), ...s.rot[b].toArray()];
                  expect(n.every(Number.isFinite), b).toBe(true);
                  expect(Math.abs(s.rot[b].length() - 1)).toBeLessThan(1e-3);
                  expect(s.pos[b].length()).toBeLessThan(2.5);
                }
              }
  });
});
