import { one } from '../dom';
import type { Control, Controls, Stick } from './controls';

const KNOB_TRAVEL = 34;
const TURN = { x: 0.006, y: 0.005 };

export class Touch {
  private readonly controls: Controls;
  private readonly stick: Stick;
  private readonly pad = one('#stick');
  private readonly knob = one('#stick i');
  private finger: { id: number; x: number; y: number } | null = null;

  constructor(canvas: HTMLElement, controls: Controls) {
    this.controls = controls;
    this.stick = controls.addStick();
    this.bindStick();
    this.bindButtons();
    this.bindLooking(canvas);
  }

  release() {
    this.push(0, 0);
    this.finger = null;
    one('[data-toggle]').classList.remove('down');
  }

  private push(x: number, y: number) {
    this.stick.x = x;
    this.stick.y = -y;
    this.knob.style.transform = `translate(${x * KNOB_TRAVEL}px, ${y * KNOB_TRAVEL}px)`;
  }

  private bindStick() {
    const { pad } = this;
    const move = (e: PointerEvent) => {
      const r = pad.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = ((e.clientY - r.top) / r.height) * 2 - 1;
      const tooFar = Math.max(1, Math.hypot(x, y));
      this.push(x / tooFar, y / tooFar);
    };
    pad.addEventListener('pointerdown', (e) => {
      pad.setPointerCapture(e.pointerId);
      move(e);
    });
    pad.addEventListener('pointermove', (e) => pad.hasPointerCapture(e.pointerId) && move(e));
    for (const end of ['pointerup', 'pointercancel'] as const) pad.addEventListener(end, () => this.push(0, 0));
  }

  private bindButtons() {
    const { controls } = this;
    for (const b of document.querySelectorAll<HTMLElement>('#touch [data-control]')) {
      const control = b.dataset.control as Control;
      b.addEventListener('pointerdown', () => controls.down(control));
      b.addEventListener('pointerup', () => controls.up(control));
      b.addEventListener('pointercancel', () => {
        if (controls.player.aiming) controls.cancelThrow();
        else controls.up(control);
      });
    }
    for (const b of document.querySelectorAll<HTMLElement>('#touch [data-toggle]')) {
      const control = b.dataset.toggle as Control;
      b.addEventListener('pointerdown', () => controls[b.classList.toggle('down') ? 'down' : 'up'](control));
    }
  }

  private bindLooking(canvas: HTMLElement) {
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    addEventListener('pointermove', (e) => {
      const { finger, controls } = this;
      if (finger?.id !== e.pointerId || !controls.enabled) return;
      controls.player.look((e.clientX - finger.x) * TURN.x, (e.clientY - finger.y) * TURN.y);
      finger.x = e.clientX;
      finger.y = e.clientY;
    });
    for (const end of ['pointerup', 'pointercancel'] as const) {
      addEventListener(end, (e) => {
        if (this.finger?.id === e.pointerId) this.finger = null;
      });
    }
  }
}
