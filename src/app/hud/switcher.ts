import { CONCEALMENT_PARTS, UNIFORM_IDS, UNIFORMS, type ConcealmentPart, type UniformId } from '../../engine/concealment';
import { ITEM_KINDS, ITEMS, type ItemKind } from '../../engine/items';
import type { Sim } from '../../engine/sim';
import { tabulate } from '../../engine/tabulate';
import { fabricSwatch } from '../../render/textures/fabrics';
import { Live, liveClass, liveText, make, one, quietButton } from '../dom';
import { itemIcon } from './icons';

const PART_NAMES: Record<ConcealmentPart, string> = {
  base: 'Base',
  camo: 'Camouflage',
  stance: 'Stance',
  motion: 'Movement',
  foliage: 'Tall grass',
  shade: 'Shade',
  wall: 'Against wall',
  sheep: 'Looks like a sheep',
  alarm: 'They are on edge',
  doubt: 'They know about the sheep',
};

const pressed = (b: Element) => new Live<boolean>((on) => b.setAttribute('aria-pressed', String(on)));
const signed = (v: number) => (v > 0 ? `+${v}` : String(v).replace('-', '−'));

export interface SwitcherChoices {
  wear(id: UniformId): void;
  hold(kind: ItemKind): void;
}

export class Switcher {
  private readonly open = liveClass(one('#hud'), 'dressing');
  private readonly uniforms: ReturnType<Switcher['uniformCard']>[];
  private readonly items: ReturnType<Switcher['itemCard']>[];
  private readonly parts = tabulate(CONCEALMENT_PARTS, (part) => this.partRow(part));
  private readonly choose: SwitcherChoices;

  constructor(choose: SwitcherChoices) {
    this.choose = choose;
    this.uniforms = UNIFORM_IDS.map((id, i) => this.uniformCard(id, i + 1));
    this.items = ITEM_KINDS.map((kind) => this.itemCard(kind));
  }

  private uniformCard(id: UniformId, digit: number) {
    const value = make('span');
    const card = quietButton(fabricSwatch(id), make('kbd', String(digit)), make('div', make('b', UNIFORMS[id].name), value));
    card.title = UNIFORMS[id].note;
    card.addEventListener('click', () => this.choose.wear(id));
    one('#cards').append(card);
    return { id, value: liveText(value), worn: pressed(card), best: liveClass(card, 'best') };
  }

  private itemCard(kind: ItemKind) {
    const { name, note, noise } = ITEMS[kind];
    const count = make('span');
    const card = quietButton(itemIcon(kind), count, make('div', make('b', name), make('small', `${note}. Heard ${noise} m away.`)));
    card.addEventListener('click', () => this.choose.hold(kind));
    one('#items').append(card);
    return { kind, count: liveText(count), held: pressed(card), none: liveClass(card, 'none') };
  }

  private partRow(part: ConcealmentPart) {
    const value = make('dd');
    const row = make('div', make('dt', PART_NAMES[part]), value);
    one('#parts').append(row);
    return { value: liveText(value), hidden: new Live<boolean>((hidden) => (row.hidden = hidden)) };
  }

  update(sim: Sim, dressing: boolean) {
    this.open.set(dressing);
    if (!dressing) return;
    const previews = sim.camouflage.previews();
    const best = Math.max(...Object.values(previews));
    for (const { id, value, worn, best: isBest } of this.uniforms) {
      value.set(`${Math.round(previews[id])}%`);
      worn.set(id === sim.camouflage.uniform);
      isBest.set(previews[id] === best);
    }
    for (const { kind, count, held, none } of this.items) {
      const carried = sim.throwing.carried[kind];
      count.set(String(carried));
      held.set(kind === sim.throwing.selected);
      none.set(carried === 0);
    }
    for (const part of CONCEALMENT_PARTS) {
      const v = Math.round(sim.camouflage.parts[part] ?? 0);
      this.parts[part].value.set(signed(v));
      this.parts[part].hidden.set(v === 0);
    }
  }
}
