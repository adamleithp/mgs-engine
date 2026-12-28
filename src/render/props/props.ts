import type { Solid } from '../../engine/world/level';
import { PropBatch } from './batch';
import * as farm from './farm';
import { PropKit, type PropBuilder } from './kit';
import * as nature from './nature';
import * as station from './station';

export const DRAWN_AS_PLANTS = new Set(['tree']);

export const PROPS: Readonly<Record<string, PropBuilder>> = {
  awning: station.awning,
  bale: farm.bale,
  barrel: station.barrel,
  barrier: station.barrier,
  bridge: farm.bridge,
  bunker: station.bunker,
  cart: farm.cart,
  container: station.container,
  crate: station.crate,
  drain: nature.drain,
  fieldwall: farm.fieldWall,
  generator: station.generator,
  hollowlog: nature.hollowLog,
  hut: station.hut,
  lamppost: station.lamppost,
  log: nature.log,
  mastleg: station.block,
  pallets: farm.pallets,
  platform: station.platform,
  post: station.block,
  reel: farm.reel,
  rock: nature.rock,
  sandbags: farm.sandbags,
  snag: nature.snag,
  step: station.block,
  stump: nature.stump,
  terminal: station.terminal,
  timber: farm.logWall,
  truck: station.truck,
  wall: station.wall,
  wattle: farm.wattle,
  well: nature.well,
  woodpile: farm.woodpile,
};

export function createProps(solids: readonly Solid[]) {
  const batch = new PropBatch();
  for (const solid of solids) {
    if (DRAWN_AS_PLANTS.has(solid.look)) continue;
    const build = PROPS[solid.look];
    if (!build) throw new Error(`Nothing knows how to draw a ${solid.look}`);
    const kit = new PropKit(solid);
    build(kit);
    batch.add(kit.parts, solid.pos, solid.yaw);
  }
  return batch.build();
}
