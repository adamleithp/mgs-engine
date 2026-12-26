import { clamp } from '../../engine/math';
import type { Control, Controls } from './controls';

const BUTTONS: Readonly<Record<number, Control>> = { 0: 'aim', 2: 'zoom' };
const TURN = 0.0022;
const ZOOMED_TURN = 0.0011;
const BIGGEST_JUMP = 200;
const WHEEL_NOTCH = 40;
const REFUSED_FOR_GOOD = new Set(['SecurityError', 'NotSupportedError']);

export class Mouse {
  private readonly controls: Controls;
  private readonly canvas: HTMLElement;
  private readonly down = new Set<number>();
  private cannotLock = false;
  private locked = false;
  private wheel = 0;

  constructor(canvas: HTMLElement, controls: Controls) {
    this.canvas = canvas;
    this.controls = controls;
    canvas.addEventListener('mousedown', (e) => this.press(e.button));
    addEventListener('mouseup', (e) => this.lift(e.button));
    addEventListener('mousemove', (e) => this.move(e));
    addEventListener('wheel', (e) => this.scroll(e), { passive: true });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockerror', () => (this.cannotLock = true));
    document.addEventListener('pointerlockchange', () => this.lockChanged());
  }

  get dragsToLook() {
    return this.cannotLock;
  }

  async capture() {
    try {
      await this.canvas.requestPointerLock();
    } catch (e) {
      if (e instanceof DOMException && REFUSED_FOR_GOOD.has(e.name)) this.cannotLock = true;
    }
  }

  release() {
    this.down.clear();
    this.locked = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private press(button: number) {
    const { controls } = this;
    if (!controls.enabled) return;
    this.down.add(button);
    if (!document.pointerLockElement && !this.cannotLock) return void this.capture();
    if (button === 2 && controls.player.aiming) return controls.cancelThrow();
    const control = BUTTONS[button];
    if (control) controls.down(control);
  }

  private lift(button: number) {
    const control = BUTTONS[button];
    if (this.down.delete(button) && control) this.controls.up(control);
  }

  private move(e: MouseEvent) {
    const { controls } = this;
    if (!controls.enabled || !(document.pointerLockElement || this.down.size)) return;
    const turn = controls.holding('zoom') ? ZOOMED_TURN : TURN;
    controls.player.look(clamp(e.movementX, -BIGGEST_JUMP, BIGGEST_JUMP) * turn, clamp(e.movementY, -BIGGEST_JUMP, BIGGEST_JUMP) * turn);
  }

  private scroll(e: WheelEvent) {
    const { player, enabled } = this.controls;
    if (!enabled || !player.dressing) return;
    this.wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(this.wheel) <= WHEEL_NOTCH) return;
    const forward = this.wheel > 0;
    if (e.shiftKey) player.shortcut(forward ? 'nextItem' : 'previousItem');
    else player.shortcut(forward ? 'nextUniform' : 'previousUniform');
    this.wheel = 0;
  }

  private lockChanged() {
    const had = this.locked;
    this.locked = document.pointerLockElement !== null;
    const { controls } = this;
    if (!had || this.locked || !controls.enabled) return;
    if (!controls.player.aiming && !controls.justCancelled) return controls.player.shortcut('pause');
    controls.cancelThrow();
    controls.player.lostMouse();
  }
}
