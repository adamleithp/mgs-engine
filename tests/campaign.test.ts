import { afterEach, describe, expect, it, vi } from 'vitest';
import { Campaign } from '../src/app/campaign';
import { NO_EXPERIENCE } from '../src/engine/learning';
import { Sim } from '../src/engine/sim';
import { valley } from '../src/game/valley/valley';

const KEY = `understory/1/${valley.name}`;

function browserHolding(saved?: string) {
  const store = new Map(saved === undefined ? [] : [[KEY, saved]]);
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('what is remembered between visits', () => {
  it.each([
    ['nothing', undefined],
    ['text that is not JSON', '{"runs":'],
    ['null', 'null'],
    ['another shape', '{"runs":3,"hotSpots":"many"}'],
    ['a broken hot spot', JSON.stringify({ ...NO_EXPERIENCE, hotSpots: [{ x: 1, z: null, heat: 20 }] })],
  ])('starts fresh from %s', async (_, saved) => {
    browserHolding(saved);
    expect(new Campaign(await Sim.create(valley)).lessons).toEqual([]);
  });

  it('good notes set up the next run, and forgetting clears them', async () => {
    const store = browserHolding(JSON.stringify({ ...NO_EXPERIENCE, runs: 4, sheep: 2 }));
    const sim = await Sim.create(valley);
    const campaign = new Campaign(sim);
    expect(campaign.lessons).toEqual(['It has been pointed out that nobody keeps sheep here.']);
    expect(sim.orders.sheepDoubt).toBeGreaterThan(0);
    campaign.forget();
    campaign.startRun();
    expect(campaign.lessons).toEqual([]);
    expect(sim.orders.sheepDoubt).toBe(0);
    expect(JSON.parse(store.get(KEY) ?? '')).toEqual(NO_EXPERIENCE);
  });

  it('still plays when the browser refuses to store anything', async () => {
    const refuse = () => {
      throw new Error('denied');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    vi.spyOn(console, 'info').mockImplementation(() => {});
    const campaign = new Campaign(await Sim.create(valley));
    expect(() => campaign.finishRun()).not.toThrow();
    vi.restoreAllMocks();
  });
});
