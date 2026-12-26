import { UNIFORMS, type UniformId } from '../../engine/concealment';
import { CARRY_LIMIT, ITEMS } from '../../engine/items';
import type { Sim } from '../../engine/sim';
import type { Surface } from '../../engine/surface';
import { drawn } from '../../render/textures/canvas';
import { fabricSwatch } from '../../render/textures/fabrics';
import { Live, liveClass, liveText, one } from '../dom';
import { itemIcon } from './icons';

const SWATCH = 44;
const SURFACE_NAMES: Record<Surface, string> = {
  grass: 'dry grass',
  leaves: 'leaf litter',
  mud: 'mud',
  gravel: 'gravel',
  rock: 'rock',
  concrete: 'concrete',
  metal: 'metal',
};

export class Meter {
  private readonly worn = one('#worn');
  private readonly held = one('#held');
  private readonly percent = liveText(one('#percent'));
  private readonly what = liveText(one('#what'));
  private readonly seen = liveText(one('#seen'));
  private readonly wornName = liveText(one('b', this.worn));
  private readonly wornOn = liveText(one('small', this.worn));
  private readonly heldName = liveText(one('b', this.held));
  private readonly heldCount = liveText(one('small', this.held));
  private readonly heldNone = liveClass(this.held, 'none');
  private readonly fill = new Live<number>((h) => (one('#fill').style.transform = `scaleX(${h / 100})`));
  private readonly swatch = new Live<UniformId>((id) =>
    one('canvas', this.worn).replaceWith(drawn(SWATCH, (g) => g.drawImage(fabricSwatch(id), 0, 0, 120, 120, 0, 0, SWATCH, SWATCH))),
  );
  private readonly icon = new Live<Sim['throwing']['selected']>((kind) => {
    this.held.querySelector('svg')?.remove();
    this.held.prepend(itemIcon(kind));
  });

  constructor(onClick: () => void) {
    for (const b of [this.worn, this.held]) b.addEventListener('click', onClick);
  }

  update({ camouflage, player, throwing, disguise }: Sim) {
    const { hidden, seenFrom, uniform } = camouflage;
    const { selected } = throwing;
    const carried = throwing.carried[selected];
    const shown = Math.round(hidden);
    this.percent.set(String(shown));
    this.fill.set(shown);
    this.what.set(disguise.worn ? 'sheep' : 'hidden');
    this.seen.set(`Can be seen from ${Math.round(seenFrom)} m`);
    this.wornName.set(disguise.worn ? 'Probably a sheep' : UNIFORMS[uniform].name);
    this.wornOn.set(`on ${SURFACE_NAMES[player.backdrop]}`);
    this.swatch.set(uniform);
    this.icon.set(selected);
    this.heldName.set(ITEMS[selected].name);
    this.heldCount.set(carried ? `${carried} of ${CARRY_LIMIT}` : 'none left');
    this.heldNone.set(carried === 0);
  }
}
