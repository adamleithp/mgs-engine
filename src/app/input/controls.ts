import type { Command } from '../../engine/player/command';

const PRESSES = ['crouch', 'prone', 'action', 'interact', 'disguise', 'cancel'] as const;
export type Press = (typeof PRESSES)[number];
export type Hold = 'aim' | 'zoom' | 'sprint';
export type Shortcut = 'sense' | 'shoulder' | 'pause' | 'debug' | 'nextUniform' | 'previousUniform' | 'nextItem' | 'previousItem';
export type Control = Press | Hold | Shortcut | 'stance' | 'slow' | 'switcher';

export interface Player {
  readonly aiming: boolean;
  readonly dressing: boolean;
  look(dx: number, dy: number): void;
  shortcut(which: Shortcut): void;
  showSwitcher(on: boolean): void;
  wear(index: number): void;
  lostMouse(): void;
}

export interface Stick {
  x: number;
  y: number;
}

const HOLD_TO_LIE_DOWN = 0.28;
const ESCAPE_ECHO = 400;
const KEEPS_AIM: ReadonlySet<Control> = new Set(['aim', 'sprint', 'slow', 'cancel', 'zoom']);

const isPress = (c: Control): c is Press => (PRESSES as readonly string[]).includes(c);

export class Controls {
  enabled = false;
  readonly player: Player;
  private readonly sticks: Stick[] = [];
  private readonly pressed = new Set<Press>();
  private readonly holds = new Map<Hold, number>();
  private stanceHeld: number | null = null;
  private slow = false;
  private cancelledAt = -Infinity;

  constructor(player: Player) {
    this.player = player;
  }

  addStick(): Stick {
    const stick = { x: 0, y: 0 };
    this.sticks.push(stick);
    return stick;
  }

  down(control: Control) {
    if (!this.enabled) return;
    if (this.player.aiming && !KEEPS_AIM.has(control)) return this.cancelThrow();
    if (isPress(control)) this.pressed.add(control);
    else if (control === 'stance') this.stanceHeld = 0;
    else if (control === 'slow') this.slow = !this.slow;
    else if (control === 'switcher') this.player.showSwitcher(true);
    else if (control === 'aim' || control === 'zoom' || control === 'sprint') this.holds.set(control, (this.holds.get(control) ?? 0) + 1);
    else this.player.shortcut(control);
  }

  up(control: Control) {
    if (control === 'switcher') this.player.showSwitcher(false);
    else if (control === 'stance') this.releaseStance();
    else if (control === 'aim' || control === 'zoom' || control === 'sprint') this.holds.set(control, Math.max(0, (this.holds.get(control) ?? 0) - 1));
  }

  private releaseStance() {
    if (this.stanceHeld !== null) this.pressed.add('crouch');
    this.stanceHeld = null;
  }

  holding(hold: Hold) {
    return this.enabled && (this.holds.get(hold) ?? 0) > 0;
  }

  get justCancelled() {
    return performance.now() - this.cancelledAt < ESCAPE_ECHO;
  }

  cancelThrow() {
    this.cancelledAt = performance.now();
    this.holds.delete('aim');
    this.pressed.add('cancel');
  }

  escape() {
    if (this.player.aiming) this.cancelThrow();
    else if (!this.justCancelled) this.player.shortcut('pause');
  }

  releaseAll() {
    this.holds.clear();
    this.pressed.clear();
    this.stanceHeld = null;
    for (const s of this.sticks) s.x = s.y = 0;
    this.pressed.add('cancel');
  }

  update(dt: number) {
    if (this.stanceHeld === null) return;
    this.stanceHeld += dt;
    if (this.stanceHeld <= HOLD_TO_LIE_DOWN) return;
    this.stanceHeld = null;
    this.pressed.add('prone');
  }

  command(yaw: number, pitch: number): Command {
    let x = 0;
    let y = 0;
    for (const s of this.sticks) {
      x += s.x;
      y += s.y;
    }
    const tooFar = Math.max(1, Math.hypot(x, y));
    const command = {
      moveX: x / tooFar,
      moveY: y / tooFar,
      yaw,
      pitch,
      aim: this.holding('aim'),
      sprint: this.holding('sprint'),
      slow: this.slow,
      crouch: this.pressed.has('crouch'),
      prone: this.pressed.has('prone'),
      action: this.pressed.has('action'),
      interact: this.pressed.has('interact'),
      disguise: this.pressed.has('disguise'),
      cancel: this.pressed.has('cancel'),
    };
    this.pressed.clear();
    return command;
  }
}
