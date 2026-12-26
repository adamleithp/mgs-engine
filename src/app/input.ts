import type { Command } from '../engine/player';
import { clamp } from '../engine/math';

type Press = 'crouch' | 'prone' | 'action';
const HOLD_FOR_PRONE = 0.28;

export interface InputHandlers {
  look(dx: number, dy: number): void;
  toggleWardrobe(): void;
  cycleUniform(step: number): void;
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
  private padBefore: boolean[] = [];
  private pad = { x: 0, y: 0, sprint: false, zoom: false };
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
      if (e.button === 2) this.zoom = true;
      this.dragging = true;
      if (!document.pointerLockElement) this.capture();
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 2) this.zoom = false;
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
          on.cycleUniform(Math.sign(this.wheel));
          this.wheel = 0;
        }
      },
      { passive: true },
    );
    document.addEventListener('pointerlockchange', () => {
      const had = this.locked;
      this.locked = !!document.pointerLockElement;
      // Only losing a lock from this stretch of play pauses; a late event from the last pause must not.
      if (had && !this.locked && this.enabled) on.pause();
    });
  }

  /** Must be called from a click. Falls back to drag-to-look when refused. */
  capture() {
    if (this.touch) return;
    try {
      const r = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.(() => {});
    } catch {
      // Drag-to-look still works.
    }
  }

  release() {
    this.keys.clear();
    this.pressed.clear();
    this.crouchHeld = -1;
    this.locked = false;
    this.zoom = this.dragging = this.touchSprint = false;
    this.stick = { x: 0, y: 0 };
  }

  private key(e: KeyboardEvent, down: boolean) {
    if (!this.enabled) return;
    const c = e.code;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c)) e.preventDefault();
    if (!down) {
      this.keys.delete(c);
      if (c === 'KeyC' && this.crouchHeld >= 0) {
        this.crouchHeld = -1;
        this.pressed.add('crouch');
      }
      return;
    }
    if (e.repeat) return;
    this.keys.add(c);
    if (c === 'KeyC') this.crouchHeld = 0;
    else if (c === 'KeyZ') this.pressed.add('prone');
    else if (c === 'Space') this.pressed.add('action');
    else if (c === 'KeyX') this.slow = !this.slow;
    else if (c === 'Tab' || c === 'KeyE') this.on.toggleWardrobe();
    else if (c === 'KeyV') this.on.swapShoulder();
    else if (c === 'Backquote' || c === 'F3') this.on.toggleDebug();
    else if (c === 'Escape' || c === 'KeyP') this.on.pause();
    else if (/^Digit[1-7]$/.test(c)) this.on.pickUniform(Number(c[5]) - 1);
    else if (this.on.dressing() && c === 'ArrowLeft') this.on.cycleUniform(-1);
    else if (this.on.dressing() && c === 'ArrowRight') this.on.cycleUniform(1);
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
      this.pad = { x: 0, y: 0, sprint: false, zoom: false };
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
      if (hit(12)) this.on.toggleWardrobe();
      if (hit(14)) this.on.cycleUniform(-1);
      if (hit(15)) this.on.cycleUniform(1);
      if (hit(11)) this.on.swapShoulder();
      if (hit(9)) this.on.pause();
      if (hit(10)) this.pad.sprint = !this.pad.sprint;
    }
    this.pad.x = dead(g.axes[0]);
    this.pad.y = -dead(g.axes[1]);
    this.pad.zoom = now[6];
    if (Math.hypot(this.pad.x, this.pad.y) < 0.5) this.pad.sprint = false;
    this.padBefore = now;
  }

  get zooming() {
    return this.zoom || this.pad.zoom;
  }

  /** The intent for the next tick. One-shot presses are handed over exactly once. */
  command(yaw: number): Command {
    const k = (...codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const arrows = !this.on.dressing();
    let x = k('KeyD') - k('KeyA') + (arrows ? k('ArrowRight') - k('ArrowLeft') : 0) + this.stick.x + this.pad.x;
    let y = k('KeyW') - k('KeyS') + (arrows ? k('ArrowUp') - k('ArrowDown') : 0) + this.stick.y + this.pad.y;
    const l = Math.hypot(x, y);
    if (l > 1) [x, y] = [x / l, y / l];
    const take = (p: Press) => this.pressed.delete(p);
    return {
      moveX: x,
      moveY: y,
      yaw,
      sprint: k('ShiftLeft', 'ShiftRight') === 1 || this.touchSprint || this.pad.sprint,
      slow: this.slow,
      crouch: take('crouch'),
      prone: take('prone'),
      action: take('action'),
    };
  }
}
