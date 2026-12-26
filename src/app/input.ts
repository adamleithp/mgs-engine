import type { Command } from '../engine/player';
import { clamp } from '../engine/math';

type Press = 'crouch' | 'prone' | 'action' | 'interact' | 'cancel';
const HOLD_FOR_PRONE = 0.28;

export interface InputHandlers {
  look(dx: number, dy: number): void;
  /** The camouflage and item switcher. */
  showSwitcher(on: boolean): void;
  cycleUniform(step: number): void;
  cycleItem(step: number): void;
  toggleSense(): void;
  aiming(): boolean;
  /** The mouse was let go of mid-throw, so the next click takes it back. */
  lostMouse(): void;
  pickUniform(index: number): void;
  swapShoulder(): void;
  toggleDebug(): void;
  pause(): void;
  dressing(): boolean;
}

/** Keyboard, mouse, gamepad and touch, all turned into the same Command the simulation reads. */
export class Input {
  zoom = false;
  slow = false;
  touch = false;
  private readonly keys = new Set<string>();
  private readonly pressed = new Set<Press>();
  private crouchHeld = -1;
  private stick = { x: 0, y: 0 };
  private touchSprint = false;
  private aim = false;
  /** This frame refuses to hand over the mouse, so dragging looks around instead. */
  private noLock = false;
  private cancelledAt = -Infinity;
  private padBefore: boolean[] = [];
  private pad = { x: 0, y: 0, sprint: false, zoom: false, aim: false };
  private wheel = 0;
  private dragging = false;
  private locked = false;
  private readonly canvas: HTMLElement;
  private readonly on: InputHandlers;
  enabled = false;

  constructor(canvas: HTMLElement, on: InputHandlers) {
    this.canvas = canvas;
    this.on = on;
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => {
      const { locked } = this;
      this.release();
      this.locked = locked;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      this.dragging = true;
      if (!document.pointerLockElement && !this.noLock && !this.touch) return this.capture();
      if (e.button === 0) this.aim = true;
      if (e.button === 2) {
        if (on.aiming()) this.cancelThrow();
        else this.zoom = true;
      }
    });
    document.addEventListener('pointerlockerror', () => (this.noLock = true));
    addEventListener('mouseup', (e) => {
      if (e.button === 2) this.zoom = false;
      if (e.button === 0) this.aim = false;
      this.dragging = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      // Without pointer lock (some embedded frames refuse it), dragging still looks around.
      if (!this.enabled || this.touch || !(document.pointerLockElement || this.dragging)) return;
      const k = this.zoom ? 0.0011 : 0.0022;
      on.look(clamp(e.movementX, -200, 200) * k, clamp(e.movementY, -200, 200) * k);
    });
    addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled || !on.dressing()) return;
        this.wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(this.wheel) > 40) {
          (e.shiftKey ? on.cycleItem : on.cycleUniform)(Math.sign(this.wheel));
          this.wheel = 0;
        }
      },
      { passive: true },
    );
    document.addEventListener('pointerlockchange', () => {
      const had = this.locked;
      this.locked = !!document.pointerLockElement;
      // Only losing a lock from this stretch of play pauses; a late event from the last pause must not.
      if (!had || this.locked || !this.enabled) return;
      // Browsers give the mouse back on Esc. During a throw that means "never mind", not "pause".
      // Some also send the key itself, before or after, so either order counts as one press.
      if (on.aiming() || this.justCancelled) {
        this.cancelThrow();
        on.lostMouse();
      } else on.pause();
    });
  }

  /** Must be called from a click. Falls back to drag-to-look when refused. */
  capture() {
    if (this.touch) return;
    try {
      const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.((e: Error) => {
        // Chrome also refuses for a second after Esc; only a security refusal is permanent.
        if (e.name === 'SecurityError' || e.name === 'NotSupportedError') this.noLock = true;
      });
    } catch {
      this.noLock = true;
    }
  }

  private get justCancelled() {
    return performance.now() - this.cancelledAt < 400;
  }

  private cancelThrow() {
    this.cancelledAt = performance.now();
    this.aim = false;
    this.pressed.add('cancel');
  }

  release() {
    this.keys.clear();
    this.pressed.clear();
    this.crouchHeld = -1;
    this.locked = false;
    this.zoom = this.dragging = this.touchSprint = this.aim = false;
    this.stick = { x: 0, y: 0 };
    // Letting go because the game lost focus must not count as letting go of a throw.
    this.pressed.add('cancel');
  }

  private key(e: KeyboardEvent, down: boolean) {
    if (!this.enabled) return;
    const c = e.code;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault();
    if (!down) {
      this.keys.delete(c);
      if (c === 'Tab') this.on.showSwitcher(false);
      if (c === 'KeyC' && this.crouchHeld >= 0) {
        this.crouchHeld = -1;
        this.pressed.add('crouch');
      }
      return;
    }
    if (e.repeat) return;
    const move = { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[c];
    if (move && this.on.dressing()) {
      // New presses steer the switcher. Keys already held keep walking.
      if (move[0]) this.on.cycleItem(move[0]);
      else this.on.cycleUniform(move[1]);
      return;
    }
    if (this.on.aiming() && !move && !['ShiftLeft', 'ShiftRight', 'KeyX'].includes(c)) return this.cancelThrow();
    this.keys.add(c);
    if (c === 'KeyC') this.crouchHeld = 0;
    else if (c === 'KeyZ') this.pressed.add('prone');
    else if (c === 'Space') this.pressed.add('action');
    else if (c === 'KeyX') this.slow = !this.slow;
    else if (c === 'Tab') this.on.showSwitcher(true);
    else if (c === 'KeyE') this.pressed.add('interact');
    else if (c === 'KeyQ') this.on.toggleSense();
    else if (c === 'KeyV') this.on.swapShoulder();
    else if (c === 'Backquote' || c === 'F3') this.on.toggleDebug();
    else if (c === 'KeyP' || (c === 'Escape' && !this.justCancelled)) this.on.pause();
    else if (/^Digit[1-7]$/.test(c)) this.on.pickUniform(Number(c[5]) - 1);
  }

  bindTouch(root: HTMLElement) {
    const stick = root.querySelector<HTMLElement>('#stick')!;
    const knob = stick.querySelector('i')!;
    const move = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
      const y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
      const l = Math.max(1, Math.hypot(x, y));
      this.stick = { x: x / l, y: -y / l };
      knob.style.transform = `translate(${(x / l) * 34}px, ${(y / l) * 34}px)`;
    };
    stick.addEventListener('pointerdown', (e) => {
      stick.setPointerCapture(e.pointerId);
      move(e);
    });
    stick.addEventListener('pointermove', (e) => stick.hasPointerCapture(e.pointerId) && move(e));
    const drop = () => {
      this.stick = { x: 0, y: 0 };
      knob.style.transform = '';
    };
    stick.addEventListener('pointerup', drop);
    stick.addEventListener('pointercancel', drop);
    for (const b of root.querySelectorAll<HTMLElement>('[data-press]'))
      b.addEventListener('pointerdown', () => this.pressed.add(b.dataset.press as Press));
    root.querySelector('[data-sense]')!.addEventListener('pointerdown', () => this.on.toggleSense());
    const throwPad = root.querySelector<HTMLElement>('[data-aim]')!;
    throwPad.addEventListener('pointerdown', () => (this.aim = true));
    throwPad.addEventListener('pointerup', () => (this.aim = false));
    throwPad.addEventListener('pointercancel', () => this.aim && this.cancelThrow());
    const run = root.querySelector<HTMLElement>('[data-hold]')!;
    run.addEventListener('pointerdown', () => run.classList.toggle('down', (this.touchSprint = !this.touchSprint)));

    let last: { id: number; x: number; y: number } | null = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.touch && e.pointerType !== 'mouse') last = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    addEventListener('pointermove', (e) => {
      if (!last || last.id !== e.pointerId || !this.enabled) return;
      this.on.look((e.clientX - last.x) * 0.006, (e.clientY - last.y) * 0.005);
      last = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    for (const n of ['pointerup', 'pointercancel'] as const)
      addEventListener(n, (e) => last?.id === e.pointerId && (last = null));
  }

  /** Read devices once per frame. */
  poll(dt: number) {
    if (this.crouchHeld >= 0) {
      this.crouchHeld += dt;
      if (this.crouchHeld > HOLD_FOR_PRONE) {
        this.crouchHeld = -1;
        this.pressed.add('prone');
      }
    }
    this.pollGamepad(dt);
  }

  private pollGamepad(dt: number) {
    let g: Gamepad | null = null;
    try {
      g = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? null;
    } catch {
      // Not allowed in this frame.
    }
    if (!g) {
      this.pad = { x: 0, y: 0, sprint: false, zoom: false, aim: false };
      return;
    }
    const dead = (v: number) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
    const now = g.buttons.map((b) => b.pressed);
    const hit = (i: number) => now[i] && !this.padBefore[i];
    if (this.enabled) {
      const rx = dead(g.axes[2]);
      const ry = dead(g.axes[3]);
      const k = (now[6] ? 1.3 : 3) * dt;
      if (rx || ry) this.on.look(rx * Math.abs(rx) * k, ry * Math.abs(ry) * k * 0.7);
      if (hit(0)) this.pressed.add('action');
      if (hit(1)) this.crouchHeld = 0;
      if (!now[1] && this.padBefore[1] && this.crouchHeld >= 0) {
        this.crouchHeld = -1;
        this.pressed.add('crouch');
      }
      if (hit(2)) this.pressed.add('interact');
      if (hit(4)) this.on.showSwitcher(true);
      if (!now[4] && this.padBefore[4]) this.on.showSwitcher(false);
      if (hit(5)) this.on.toggleSense();
      if (hit(12)) this.on.cycleUniform(-1);
      if (hit(13)) this.on.cycleUniform(1);
      if (hit(14)) this.on.cycleItem(-1);
      if (hit(15)) this.on.cycleItem(1);
      if (hit(11)) this.on.swapShoulder();
      if (hit(9)) this.on.pause();
      if (hit(10)) this.pad.sprint = !this.pad.sprint;
    }
    this.pad.x = dead(g.axes[0]);
    this.pad.y = -dead(g.axes[1]);
    this.pad.zoom = now[6];
    this.pad.aim = now[7] && this.enabled;
    if (Math.hypot(this.pad.x, this.pad.y) < 0.5) this.pad.sprint = false;
    this.padBefore = now;
  }

  get zooming() {
    return this.zoom || this.pad.zoom;
  }

  /** Whether looking around has to be done by dragging. */
  get dragsToLook() {
    return this.noLock && !this.touch;
  }

  /** The intent for the next tick. One-shot presses are handed over exactly once. */
  command(yaw: number, pitch: number): Command {
    const k = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.x + this.pad.x;
    let y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stick.y + this.pad.y;
    const l = Math.hypot(x, y);
    if (l > 1) [x, y] = [x / l, y / l];
    const take = (p: Press) => this.pressed.delete(p);
    return {
      moveX: x,
      moveY: y,
      yaw,
      pitch,
      aim: this.aim || this.pad.aim,
      sprint: k('ShiftLeft', 'ShiftRight') === 1 || this.touchSprint || this.pad.sprint,
      slow: this.slow,
      crouch: take('crouch'),
      prone: take('prone'),
      action: take('action'),
      interact: take('interact'),
      cancel: take('cancel'),
    };
  }
}
