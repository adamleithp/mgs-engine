import { LONG_AGO } from './math';
import { withoutPresses, type Command, type Hands } from './player/command';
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
  time = LONG_AGO;
  sinceBleat = LONG_AGO;
  private readonly player: Player;
  private readonly announce: (event: DisguiseEvent) => void;
  private bleatHeld = false;

  constructor(player: Player, announce: (event: DisguiseEvent) => void) {
    this.player = player;
    this.announce = announce;
  }

  get convincing() {
    return this.worn && this.time >= DISGUISE_TUNING.settle;
  }

  reset() {
    this.worn = this.bleatHeld = false;
    this.time = this.sinceBleat = LONG_AGO;
  }

  handle(cmd: Command, hands: Hands, dt: number): Command {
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
    this.announce({ type: 'disguise', on });
  }

  private graze(cmd: Command): Command {
    if (cmd.aim && !this.bleatHeld && this.sinceBleat >= DISGUISE_TUNING.bleatEvery) {
      this.sinceBleat = 0;
      this.announce({ type: 'bleat' });
    }
    this.bleatHeld = cmd.aim;
    const pace = cmd.sprint ? 1 : DISGUISE_TUNING.amble;
    return {
      ...withoutPresses(cmd),
      moveX: cmd.moveX * pace,
      moveY: cmd.moveY * pace,
      sprint: false,
      slow: false,
      aim: false,
    };
  }
}
