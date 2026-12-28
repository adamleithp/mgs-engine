import { describe, expect, it } from 'vitest';
import { valley } from '../src/game/valley/valley';
import { PropKit } from '../src/render/props/kit';
import { DRAWN_AS_PLANTS, PROPS } from '../src/render/props/props';

describe('everything in the valley', () => {
  const looks = new Map(valley.solids.map((s) => [s.look, s]));

  it.each([...looks.keys()].filter((l) => !DRAWN_AS_PLANTS.has(l)))('has a model: %s', (look) => {
    const kit = new PropKit(looks.get(look)!);
    PROPS[look](kit);
    expect(kit.parts.length).toBeGreaterThan(0);
    for (const { geometry } of kit.parts) {
      geometry.computeBoundingSphere();
      expect(geometry.boundingSphere!.radius).toBeGreaterThan(0);
    }
  });
});
