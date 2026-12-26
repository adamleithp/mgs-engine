import type { Command, Hands } from './player/command';
import type { Player } from './player/player';

export type DisguiseEvent = { type: 'disguise'; on: boolean } | { type: 'bleat' };

export const DISGUISE_TUNING = {
  settle: 0.6,
  amble: 0.65,
  bleatHeard: 15,
  bleatEvery: 1.4,
};

export class Disguise {
  worn = false;
  time = 0;
  sinceBleat = DISGUISE_TUNING.bleatEvery;
  readonly events: DisguiseEvent[] = [];
  private readonly player: Player;
  private bleatHeld = false;

  constructor(player: Player) {
    this.player = player;
  }

  get convincing() {
    return this.worn && this.time >= DISGUISE_TUNING.settle;
  }

  reset() {
    this.worn = this.bleatHeld = false;
    this.time = 0;
    this.sinceBleat = DISGUISE_TUNING.bleatEvery;
    this.events.length = 0;
  }

  handle(cmd: Command, hands: Hands, dt: number): Command {
    this.events.length = 0;
    this.time += dt;
    this.sinceBleat += dt;
    if (!this.worn) {
      if (cmd.disguise && hands === 'free') this.putOn();
      return this.worn ? this.graze(cmd) : cmd;
    }
    const shedding = cmd.disguise || cmd.crouch || cmd.prone || cmd.action || this.player.mode !== 'ground';
    if (!shedding) return this.graze(cmd);
    this.change(false);
    return { ...cmd, aim: false, interact: false };
  }

  private putOn() {
    if (this.player.mode === 'ground' && this.player.setStance('crouch')) this.change(true);
  }

  private change(on: boolean) {
    this.worn = on;
    this.time = 0;
    this.bleatHeld = true;
    this.events.push({ type: 'disguise', on });
  }

  private graze(cmd: Command): Command {
    if (cmd.aim && !this.bleatHeld && this.sinceBleat >= DISGUISE_TUNING.bleatEvery) {
      this.sinceBleat = 0;
      this.events.push({ type: 'bleat' });
    }
    this.bleatHeld = cmd.aim;
    const pace = cmd.sprint ? 1 : DISGUISE_TUNING.amble;
    return {
      ...cmd,
      moveX: cmd.moveX * pace,
      moveY: cmd.moveY * pace,
      sprint: false,
      slow: false,
      aim: false,
      crouch: false,
      prone: false,
      action: false,
      interact: false,
    };
  }
}
