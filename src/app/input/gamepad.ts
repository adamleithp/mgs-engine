import type { Control, Controls, Stick } from './controls';

const BUTTONS: Readonly<Record<number, Control>> = {
  0: 'action',
  1: 'stance',
  2: 'interact',
  3: 'disguise',
  4: 'switcher',
  5: 'sense',
  6: 'zoom',
  7: 'aim',
  9: 'pause',
  11: 'shoulder',
  12: 'previousUniform',
  13: 'nextUniform',
  14: 'previousItem',
  15: 'nextItem',
};
const SPRINT_BUTTON = 10;
const KEEPS_SPRINTING = 0.5;
const DEAD_ZONE = 0.14;
const TURN = 3;
const ZOOMED_TURN = 1.3;

const live = (v: number) => (Math.abs(v) < DEAD_ZONE ? 0 : (v - Math.sign(v) * DEAD_ZONE) / (1 - DEAD_ZONE));
const eased = (v: number) => v * Math.abs(v);

function gamepadsAllowed() {
  try {
    navigator.getGamepads();
    return true;
  } catch {
    return false;
  }
}

export class GamepadInput {
  private readonly controls: Controls;
  private readonly stick: Stick;
  private readonly held = new Set<number>();
  private readonly allowed = gamepadsAllowed();
  private sprinting = false;

  constructor(controls: Controls) {
    this.controls = controls;
    this.stick = controls.addStick();
  }

  poll(dt: number) {
    if (!this.allowed) return;
    const pad = navigator.getGamepads().find((p) => p?.connected && p.mapping === 'standard');
    if (!pad || !this.controls.enabled) return this.release();
    this.stick.x = live(pad.axes[0]);
    this.stick.y = -live(pad.axes[1]);
    this.look(live(pad.axes[2]), live(pad.axes[3]), dt);
    pad.buttons.forEach((b, i) => {
      if (b.pressed !== this.held.has(i)) this.change(i, b.pressed);
    });
    if (this.sprinting && Math.hypot(this.stick.x, this.stick.y) < KEEPS_SPRINTING) this.sprint(false);
  }

  private look(x: number, y: number, dt: number) {
    if (!x && !y) return;
    const turn = (this.controls.holding('zoom') ? ZOOMED_TURN : TURN) * dt;
    this.controls.player.look(eased(x) * turn, eased(y) * turn * 0.7);
  }

  private change(button: number, pressed: boolean) {
    if (pressed) this.held.add(button);
    else this.held.delete(button);
    if (button === SPRINT_BUTTON && pressed) return this.sprint(!this.sprinting);
    const control = BUTTONS[button];
    if (control) this.controls[pressed ? 'down' : 'up'](control);
  }

  private sprint(on: boolean) {
    this.sprinting = on;
    this.controls[on ? 'down' : 'up']('sprint');
  }

  release() {
    if (!this.held.size && !this.stick.x && !this.stick.y) return;
    this.held.clear();
    this.sprinting = false;
    this.stick.x = this.stick.y = 0;
  }
}
