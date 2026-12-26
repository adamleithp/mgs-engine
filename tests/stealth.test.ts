import { describe, expect, it } from 'vitest';
import { computeConcealment, sightDistance, UNIFORM_IDS, UNIFORMS, type ConcealmentInput } from '../src/engine/concealment';
import { SURFACES } from '../src/engine/surface';
import { Sim } from '../src/engine/sim';
import { block, field, hold, standingGuard } from './helpers';

const base: ConcealmentInput = {
  uniform: 'fieldcoat',
  surface: 'grass',
  lowness: 0,
  speed: 0,
  stillFor: 5,
  foliage: 0,
  inShade: false,
  againstWall: false,
};
const hidden = (o: Partial<ConcealmentInput>) => computeConcealment({ ...base, ...o }).hidden;

describe('hidden percentage', () => {
  it('stays within 0 to 100 for every combination', () => {
    for (const uniform of UNIFORM_IDS)
      for (const surface of SURFACES)
        for (const lowness of [0, 0.5, 1, 1.5, 2])
          for (const speed of [0, 1, 3, 7])
            for (const foliage of [0, 1])
              for (const inShade of [false, true]) {
                const h = hidden({ uniform, surface, lowness, speed, foliage, inShade });
                expect(h).toBeGreaterThanOrEqual(0);
                expect(h).toBeLessThanOrEqual(100);
              }
  });

  it('rewards getting lower, going slower, and using grass and shade', () => {
    expect(hidden({ lowness: 1 })).toBeGreaterThan(hidden({ lowness: 0 }));
    expect(hidden({ lowness: 2 })).toBeGreaterThan(hidden({ lowness: 1 }));
    expect(hidden({ speed: 1 })).toBeLessThan(hidden({ speed: 0 }));
    expect(hidden({ speed: 5 })).toBeLessThan(hidden({ speed: 2 }));
    expect(hidden({ lowness: 1, foliage: 1 })).toBeGreaterThan(hidden({ lowness: 1 }));
    expect(hidden({ inShade: true })).toBeGreaterThan(hidden({}));
  });

  it('gives every uniform somewhere it is the best choice', () => {
    const wins = new Set<string>();
    for (const surface of SURFACES)
      for (const inShade of [false, true]) {
        const best = [...UNIFORM_IDS].sort((a, b) => hidden({ uniform: b, surface, inShade }) - hidden({ uniform: a, surface, inShade }))[0];
        wins.add(best);
      }
    const worst = (u: (typeof UNIFORM_IDS)[number]) => Math.min(...Object.values(UNIFORMS[u].match));
    expect([...UNIFORM_IDS].sort((a, b) => worst(b) - worst(a))[0]).toBe('fieldcoat');
    wins.add('fieldcoat');
    expect([...wins].sort()).toEqual([...UNIFORM_IDS].sort());
  });

  it('makes no uniform enough on its own', () => {
    expect(hidden({ uniform: 'strawgrass' })).toBeLessThan(70);
    expect(hidden({ uniform: 'strawgrass', lowness: 2, foliage: 1 })).toBe(100);
  });

  it('shortens the distance you are seen from', () => {
    for (let h = 1; h <= 100; h++) expect(sightDistance(h)).toBeLessThan(sightDistance(h - 1));
  });
});

describe('changing uniform', () => {
  it('works in any stance and mid-action, and matches the preview', async () => {
    const sim = await Sim.create(field({ solids: [block(0, 6, 8, 0.95, 0.5)] }));
    const moments: (() => void)[] = [
      () => {},
      () => hold(sim, { moveY: 1, sprint: true }, 0.7),
      () => hold(sim, { moveY: 1, action: true }, 0.2),
      () => hold(sim, {}, 1),
      () => hold(sim, { prone: true }, 0.2),
    ];
    for (const go of moments) {
      go();
      for (const u of UNIFORM_IDS) {
        const promised = sim.camouflage.previews()[u];
        sim.camouflage.wear(u);
        sim.camouflage.reset();
        expect(sim.camouflage.uniform).toBe(u);
        expect(sim.camouflage.hidden).toBeCloseTo(promised, 6);
      }
    }
    hold(sim, {}, 3);
    expect(sim.camouflage.hidden).toBeCloseTo(sim.camouflage.previews()[sim.camouflage.uniform], 1);
  });
});

describe('shade', () => {
  it('comes from a tree between you and the sun, or a roof, and is not lost on the dial', async () => {
    const canopies = [{ pos: { x: 6, y: 8, z: 0 }, radius: 2 }];
    const roof = [block(20, 0, 4, 0.2, 4, 3)];
    const sim = await Sim.create(field({ canopies, solids: roof }));
    const shadeAt = (x: number, z: number) => {
      sim.player.place(x, z, 0);
      hold(sim, {}, 0.1);
      return sim.camouflage.parts.shade ?? 0;
    };
    expect(shadeAt(0, 0)).toBeGreaterThan(0);
    expect(shadeAt(0, 6)).toBe(0);
    expect(shadeAt(12, 0)).toBe(0);
    sim.camouflage.wear('dusk');
    hold(sim, {}, 0.1);
    const { dusk, fieldcoat } = sim.camouflage.previews();
    expect(dusk).toBeLessThan(fieldcoat);
    expect(shadeAt(0, 0)).toBeGreaterThan(20);
  });
});

describe('guards', () => {
  const watcher = (z: number, over = {}) => field({ patrols: [standingGuard(0, z, 'here')], ...over });

  it('spot a runner in the open, and miss someone prone in matching grass at the same distance', async () => {
    const open = await Sim.create(watcher(20));
    hold(open, { moveY: 1, sprint: true }, 1.5);
    expect(open.guards[0].state).not.toBe('patrol');

    const low = await Sim.create(watcher(20, { foliage: () => 1 }));
    low.camouflage.wear('strawgrass');
    low.player.setStance('prone');
    hold(low, {}, 10);
    expect(low.guards[0].state).toBe('patrol');
    expect(low.guards[0].notice).toBe(0);
  });

  it('cannot see through walls or behind themselves', async () => {
    const walled = await Sim.create(watcher(14, { solids: [block(0, 7, 20, 3, 0.4)] }));
    hold(walled, {}, 5);
    expect(walled.guards[0].notice).toBe(0);
    const behind = await Sim.create(field({ patrols: [standingGuard(0, 14)] }));
    hold(behind, {}, 5);
    expect(behind.guards[0].notice).toBe(0);
  });

  it('chase, catch, and can be restarted', async () => {
    const sim = await Sim.create(watcher(9));
    hold(sim, {}, 12);
    expect(sim.phase).toBe('caught');
    sim.reset();
    expect(sim.phase).toBe('playing');
    expect(sim.guards[0].state).toBe('patrol');
  });

  it('lose you, search, then go back to their route', async () => {
    const sim = await Sim.create(watcher(18, { solids: [block(6, 0, 0.4, 3, 12), block(12, -6, 12, 3, 0.4)] }));
    hold(sim, { moveY: 1, sprint: true }, 0.8);
    hold(sim, {}, 1);
    const seen = new Set<string>();
    const watch = () => seen.add(sim.guards[0].state);
    hold(sim, { moveY: -1, sprint: true }, 2, watch);
    sim.player.place(20, -30, 0);
    hold(sim, { prone: true }, 45, watch);
    expect(seen.has('alert')).toBe(true);
    expect(seen.has('search')).toBe(true);
    expect(sim.guards[0].state).toBe('patrol');
  });

  it('announces what happens between ticks on the next one, exactly once', async () => {
    const sim = await Sim.create(field({ carrying: { rock: 1 } }));
    hold(sim, { aim: true }, 0.5);
    sim.camouflage.wear('scree');
    sim.hold('tin');
    const seen: string[] = [];
    hold(sim, {}, 0.1, () => seen.push(...sim.events.map((e) => e.type)));
    expect(seen).toEqual(['uniform', 'cancel']);
  });
});
