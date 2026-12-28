import type * as THREE from 'three';
import { lerp } from '../engine/math';

const SHARPEST = 2;
const SOFTEST = 0.6;
const STEP = 0.8;
const TOO_SLOW = 24;
const PATIENCE = 1.5;

export class Resolution {
  frameMs = 16;
  private ratio = Math.min(devicePixelRatio, SHARPEST);
  private slowFor = 0;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly onResize: (aspect: number) => void;

  constructor(renderer: THREE.WebGLRenderer, onResize: (aspect: number) => void) {
    this.renderer = renderer;
    this.onResize = onResize;
    addEventListener('resize', () => this.apply());
    this.apply();
  }

  private apply() {
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.onResize(innerWidth / innerHeight);
  }

  measure(dt: number) {
    this.frameMs = lerp(this.frameMs, dt * 1000, 0.05);
    this.slowFor = this.frameMs > TOO_SLOW ? this.slowFor + dt : 0;
    if (this.slowFor < PATIENCE || this.ratio <= SOFTEST) return;
    this.slowFor = 0;
    this.ratio = Math.max(SOFTEST, this.ratio * STEP);
    this.apply();
  }
}
