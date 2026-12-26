import type { Command } from '../../engine/player/command';
import { Controls, type Player } from './controls';
import { GamepadInput } from './gamepad';
import { Keyboard } from './keyboard';
import { Mouse } from './mouse';
import { Touch } from './touch';

export class Input {
  readonly byTouch = matchMedia('(pointer: coarse)').matches;
  private readonly controls: Controls;
  private readonly keyboard: Keyboard;
  private readonly gamepad: GamepadInput;
  private readonly pointer: Mouse | Touch;

  constructor(canvas: HTMLElement, player: Player) {
    this.controls = new Controls(player);
    this.keyboard = new Keyboard(this.controls);
    this.gamepad = new GamepadInput(this.controls);
    this.pointer = this.byTouch ? new Touch(canvas, this.controls) : new Mouse(canvas, this.controls);
    addEventListener('blur', () => this.letGo());
  }

  get zooming() {
    return this.controls.holding('zoom');
  }

  get dragsToLook() {
    return this.pointer instanceof Mouse && this.pointer.dragsToLook;
  }

  start() {
    this.controls.enabled = true;
    if (this.pointer instanceof Mouse) void this.pointer.capture();
  }

  stop() {
    this.controls.enabled = false;
    this.letGo();
    this.pointer.release();
  }

  private letGo() {
    this.controls.releaseAll();
    this.keyboard.release();
    this.gamepad.release();
  }

  poll(dt: number) {
    this.gamepad.poll(dt);
    this.controls.update(dt);
  }

  command(yaw: number, pitch: number): Command {
    return this.controls.command(yaw, pitch);
  }
}
