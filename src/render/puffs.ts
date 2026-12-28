import * as THREE from 'three';
import type { Vec3 } from '../engine/math';

const LIMIT = 160;

interface Stuff {
  spread: number;
  rise: number;
  opacity: number;
  size: number;
  growth: number;
  lasts: number;
  gravity: number;
  drag: number;
  fade: number;
}

const DUST: Stuff = { spread: 1.5, rise: 0.35, opacity: 0.32, size: 0.22, growth: 0.7, lasts: 0.8, gravity: 0.3, drag: 3, fade: 1 };
const CHIPS: Stuff = { spread: 2.4, rise: 2.2, opacity: 1, size: 0.045, growth: 0, lasts: 0.7, gravity: 9.8, drag: 0, fade: 3 };
const WOOL: Stuff = { spread: 1.9, rise: 1.4, opacity: 0.85, size: 0.1, growth: 0.05, lasts: 1.3, gravity: 1.6, drag: 1.6, fade: 2 };

interface Speck {
  stuff: Stuff;
  color: THREE.Color;
  life: number;
  span: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

const VERTEX = `attribute vec4 look;
attribute float size;
uniform float tall;
varying vec4 vLook;
void main() {
  vLook = look;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_PointSize = size * tall / max(0.2, -p.z);
}`;

const FRAGMENT = `varying vec4 vLook;
void main() {
  float a = vLook.a * smoothstep(1.0, 0.2, length(gl_PointCoord - 0.5) * 2.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vLook.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Puffs {
  readonly points: THREE.Points;
  private readonly specks: Speck[] = [];
  private readonly position = new THREE.BufferAttribute(new Float32Array(LIMIT * 3), 3);
  private readonly look = new THREE.BufferAttribute(new Float32Array(LIMIT * 4), 4);
  private readonly size = new THREE.BufferAttribute(new Float32Array(LIMIT), 1);

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('look', this.look);
    geometry.setAttribute('size', this.size);
    geometry.setDrawRange(0, 0);
    const tall = { value: 1 };
    const drawn = new THREE.Vector2();
    const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tall }, vertexShader: VERTEX, fragmentShader: FRAGMENT });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.onBeforeRender = (renderer) => (tall.value = renderer.getDrawingBufferSize(drawn).y);
  }

  dust(at: Vec3, amount: number) {
    this.throwUp(DUST, at, amount, '#a08a64');
  }

  chips(at: Vec3, amount: number, tint: string) {
    this.throwUp(CHIPS, at, amount, tint);
  }

  wool(at: Vec3, amount: number) {
    this.throwUp(WOOL, at, amount, '#e6dcc4');
  }

  private throwUp(stuff: Stuff, at: Vec3, amount: number, tint: string) {
    const color = new THREE.Color(tint);
    for (let i = 0; i < amount && this.specks.length < LIMIT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * stuff.spread;
      const span = stuff.lasts * (0.7 + Math.random() * 0.6);
      const [vx, vy, vz] = [Math.cos(angle) * speed, stuff.rise * (0.4 + Math.random()), Math.sin(angle) * speed];
      this.specks.push({ stuff, color, life: span, span, x: at.x, y: at.y, z: at.z, vx, vy, vz });
    }
  }

  update(dt: number) {
    const { specks } = this;
    if (!specks.length) return;
    for (let i = specks.length - 1; i >= 0; i--) {
      const s = specks[i];
      s.life -= dt;
      if (s.life > 0) drift(s, dt);
      else {
        specks[i] = specks[specks.length - 1];
        specks.pop();
      }
    }
    specks.forEach((s, i) => this.write(s, i));
    this.points.geometry.setDrawRange(0, specks.length);
    this.position.needsUpdate = this.look.needsUpdate = this.size.needsUpdate = true;
  }

  private write({ stuff, color, life, span, x, y, z }: Speck, i: number) {
    const left = life / span;
    this.position.setXYZ(i, x, y, z);
    this.look.setXYZW(i, color.r, color.g, color.b, stuff.opacity * Math.min(1, left * stuff.fade));
    this.size.setX(i, stuff.size + stuff.growth * (1 - left));
  }
}

function drift(s: Speck, dt: number) {
  const slowing = Math.exp(-s.stuff.drag * dt);
  s.vx *= slowing;
  s.vz *= slowing;
  s.vy -= s.stuff.gravity * dt;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
}
