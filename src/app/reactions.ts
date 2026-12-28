import { ITEMS, type ItemKind } from '../engine/items';
import type { Sim, SimEvent } from '../engine/sim';
import type { CameraRig } from '../render/cameraRig';
import type { WorldView } from '../render/worldView';
import type { Hud } from './hud/hud';
import type { Sound } from './sound/sound';

type EventOf<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;
type Reactions = { [T in SimEvent['type']]?: (event: EventOf<T>) => void };

interface Senses {
  sim: Sim;
  world: WorldView;
  rig: CameraRig;
  hud: Hud;
  sound: Sound;
  endRun(how: 'caught' | 'reached'): void;
}

const HEARD_ACROSS = 45;
const DIVE_CHEST = 0.45;
const CHIPS_ABOVE = 5;
const SHARDS = 22;
const DEBRIS: Readonly<Record<ItemKind, { colour: string; chips: number }>> = {
  rock: { colour: '#8f8b80', chips: 0 },
  brick: { colour: '#a4553a', chips: 7 },
  bottle: { colour: '#9cc7a2', chips: 0 },
  tin: { colour: '#c3c0b4', chips: 0 },
};

export function createReactions({ sim, world, rig, hud, sound, endRun }: Senses) {
  const { player } = sim;
  const reactions: Reactions = {
    step: ({ surface, loudness }) => sound.step(surface, loudness),
    land: ({ speed }) => {
      const ahead = player.dive ? DIVE_CHEST : 0;
      const { x, y, z } = player.pos;
      sound.thud(speed * 0.06);
      world.puffs.dust({ x: x + Math.sin(player.facing) * ahead, y: y + 0.1, z: z + Math.cos(player.facing) * ahead }, Math.min(16, 3 + speed * 2));
      rig.bump(Math.min(1, speed * 0.09));
    },
    dive: () => sound.cloth(),
    roll: () => sound.cloth(),
    traverse: () => sound.cloth(),
    blocked: ({ reason }) => hud.say(reason === 'no-headroom' ? 'No room to get up' : 'No room to lie down', 1.1),
    aim: () => sound.tick(),
    throw: () => sound.whoosh(),
    pickup: () => sound.tick(),
    full: ({ kind }) => hud.say(`You can't carry more ${ITEMS[kind].plural}`),
    empty: ({ kind }) => hud.say(`No ${ITEMS[kind].plural}. Look for a glint on the ground.`, 2.4),
    impact: ({ kind, pos, speed, broke }) => {
      sound.impact(kind, Math.max(0.12, 1 - player.distanceTo(pos) / HEARD_ACROSS), Math.min(1, speed / 9));
      const { colour, chips } = DEBRIS[kind];
      if (!broke) world.puffs.dust(pos, Math.min(9, 2 + speed));
      const flying = broke ? SHARDS : speed > CHIPS_ABOVE ? chips : 0;
      if (flying) world.puffs.chips(pos, flying, colour);
    },
    disguise: () => {
      sound.cloth();
      world.puffs.wool({ x: player.pos.x, y: player.pos.y + 0.8, z: player.pos.z }, 14);
    },
    bleat: () => sound.bleat(),
    uniform: ({ uniform }) => {
      world.wear(uniform);
      sound.cloth();
    },
    curious: () => sound.curious(),
    doubletake: () => {
      sound.closeCall();
      rig.bump(0.35);
      hud.say('Nearly caught. Dive or hide!', 1.6);
    },
    slipped: () => {
      sound.slipped();
      hud.say('Must have been nothing');
    },
    alert: () => {
      sound.alert();
      hud.say('Spotted');
    },
    lost: () => hud.say('They have lost you'),
    calm: () => sound.calm(),
    caught: () => endRun('caught'),
    reached: () => {
      sound.reached();
      endRun('reached');
    },
  };
  return <T extends SimEvent['type']>(event: EventOf<T>) => (reactions[event.type as T] as Reactions[T])?.(event);
}
