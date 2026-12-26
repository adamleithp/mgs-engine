import { dist2d, yawOf } from '../../engine/math';
import type { Sim } from '../../engine/sim';
import { Live, liveClass, liveText, make, one } from '../dom';
import { HINTS } from '../keys';
import { Meter } from './meter';
import { NoticeArcs } from './noticeArcs';
import { Switcher, type SwitcherChoices } from './switcher';

type Prompt = readonly (readonly [key: string, what: string])[];

const NO_PROMPT: Prompt = [];
const THROWING: Prompt = [['Let go', 'Throw'], ['Esc', 'Cancel']];
const WOOLLY: Prompt = [['Click', 'Bleat'], ['B', 'Take it off']];
const HINTS_SHOWN_FOR = 60;

export interface HudChoices extends SwitcherChoices {
  toggleSwitcher(): void;
}

export class Hud {
  private readonly root = one('#hud');
  private readonly message = one('#message');
  private readonly prompt = one('#prompt');
  private readonly goalArrow = one('#goal-arrow');
  private readonly goalText = liveText(one('#goal-text'));
  private readonly closeCall = liveClass(this.root, 'close-call');
  private readonly hintsGone = liveClass(one('#hints'), 'gone');
  private readonly prompted = new Live<string>(() => this.showPrompt());
  private readonly pickupPrompts = new Map<string, Prompt>();
  private readonly meter: Meter;
  private readonly switcher: Switcher;
  private readonly arcs: NoticeArcs;
  private prompting: Prompt = NO_PROMPT;
  private messageLeft = 0;

  constructor(sim: Sim, choices: HudChoices) {
    this.meter = new Meter(() => choices.toggleSwitcher());
    this.switcher = new Switcher(choices);
    this.arcs = new NoticeArcs(sim.guards.length);
    for (const [key, what] of HINTS) one('#hints').append(make('li', what, make('kbd', key)));
  }

  set visible(on: boolean) {
    this.root.hidden = !on;
  }

  say(text: string, seconds = 1.8) {
    this.message.textContent = text;
    this.message.classList.add('on');
    this.messageLeft = seconds;
  }

  update(sim: Sim, cameraYaw: number, dressing: boolean, dt: number) {
    if (this.messageLeft > 0) {
      this.messageLeft -= dt;
      if (this.messageLeft <= 0) this.message.classList.remove('on');
    }
    this.hintsGone.set(sim.time > HINTS_SHOWN_FOR);
    this.closeCall.set(sim.closeCall !== null);
    this.meter.update(sim);
    this.switcher.update(sim, dressing);
    this.arcs.update(sim, cameraYaw);
    this.prompting = this.promptFor(sim);
    this.prompted.set(this.prompting.join());
    this.pointToGoal(sim, cameraYaw);
  }

  private promptFor({ throwing, disguise }: Sim): Prompt {
    if (throwing.aiming) return THROWING;
    if (disguise.worn) return WOOLLY;
    const near = throwing.nearest();
    if (!near) return NO_PROMPT;
    let prompt = this.pickupPrompts.get(near.kind);
    if (!prompt) this.pickupPrompts.set(near.kind, (prompt = [['E', `Pick up ${near.kind}`]]));
    return prompt;
  }

  private showPrompt() {
    this.prompt.replaceChildren(...this.prompting.map(([key, what]) => make('span', make('kbd', key), what)));
  }

  private pointToGoal({ player, level: { goal } }: Sim, cameraYaw: number) {
    this.goalText.set(`Relay mast, ${Math.round(dist2d(player.pos, goal))} m`);
    this.goalArrow.style.rotate = `${cameraYaw - yawOf(goal.x - player.pos.x, goal.z - player.pos.z)}rad`;
  }
}
