import type { Control, Controls, Shortcut, Stick } from './controls';

interface Direction extends Readonly<Stick> {
  readonly steers: Shortcut;
}

const FORWARD: Direction = { x: 0, y: 1, steers: 'previousUniform' };
const BACK: Direction = { x: 0, y: -1, steers: 'nextUniform' };
const LEFT: Direction = { x: -1, y: 0, steers: 'previousItem' };
const RIGHT: Direction = { x: 1, y: 0, steers: 'nextItem' };

const DIRECTIONS: ReadonlyMap<string, Direction> = new Map([
  ['KeyW', FORWARD],
  ['ArrowUp', FORWARD],
  ['KeyS', BACK],
  ['ArrowDown', BACK],
  ['KeyA', LEFT],
  ['ArrowLeft', LEFT],
  ['KeyD', RIGHT],
  ['ArrowRight', RIGHT],
]);

const KEYS: ReadonlyMap<string, Control> = new Map<string, Control>([
  ['ShiftLeft', 'sprint'],
  ['ShiftRight', 'sprint'],
  ['KeyX', 'slow'],
  ['KeyC', 'stance'],
  ['KeyZ', 'prone'],
  ['Space', 'action'],
  ['Tab', 'switcher'],
  ['KeyE', 'interact'],
  ['KeyB', 'disguise'],
  ['KeyQ', 'sense'],
  ['KeyV', 'shoulder'],
  ['KeyP', 'pause'],
  ['Backquote', 'debug'],
  ['F3', 'debug'],
]);

const DIGIT = /^Digit([1-9])$/;

export class Keyboard {
  private readonly controls: Controls;
  private readonly stick: Stick;
  private readonly held = new Set<string>();

  constructor(controls: Controls) {
    this.controls = controls;
    this.stick = controls.addStick();
    addEventListener('keydown', (e) => this.down(e));
    addEventListener('keyup', (e) => this.up(e.code));
  }

  release() {
    this.held.clear();
  }

  private down(e: KeyboardEvent) {
    const { controls } = this;
    if (!controls.enabled) return;
    const { code } = e;
    const direction = DIRECTIONS.get(code);
    const control = KEYS.get(code);
    if (direction || control) e.preventDefault();
    if (e.repeat) return;
    if (direction) {
      if (controls.player.dressing) controls.down(direction.steers);
      else this.steer(code, true);
    } else if (control) {
      this.held.add(code);
      controls.down(control);
    } else if (code === 'Escape') controls.escape();
    else if (controls.player.aiming) controls.cancelThrow();
    else {
      const digit = DIGIT.exec(code);
      if (digit) controls.player.wear(Number(digit[1]) - 1);
    }
  }

  private up(code: string) {
    if (DIRECTIONS.has(code)) return this.steer(code, false);
    const control = KEYS.get(code);
    if (control && this.held.delete(code)) this.controls.up(control);
  }

  private steer(code: string, on: boolean) {
    if (on) this.held.add(code);
    else this.held.delete(code);
    this.stick.x = this.stick.y = 0;
    for (const direction of new Set([...this.held].map((c) => DIRECTIONS.get(c)))) {
      if (!direction) continue;
      this.stick.x += direction.x;
      this.stick.y += direction.y;
    }
  }
}
