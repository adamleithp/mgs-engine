import * as THREE from 'three';
import type { Vec3 } from '../engine/math';

const MAX = 160;

/** Short-lived specks: dust from a landing, chips from a brick, glass from a bottle. */
export class Puffs {
  private readonly pos = new Float32Array(MAX * 3).fill(-999);
  private readonly vel = new Float32Array(MAX * 3);
  private readonly look = new Float32Array(MAX * 4);
  private readonly life = new Float32Array(MAX);
  private readonly span = new Float32Array(MAX).fill(1);
  private readonly grow = new Float32Array(MAX);
  private readonly size = new Float32Array(MAX);
  private readonly drawn = new Float32Array(MAX);
  private readonly geometry = new THREE.BufferGeometry();
  private next = 0;

  constructor(scene: THREE.Scene) {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('look', new THREE.BufferAttribute(this.look, 4));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(this.drawn, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { tall: { value: 1 } },
      vertexShader: `attribute vec4 look; attribute float size; uniform float tall; varying vec4 vLook;
void main() { vLook = look; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = size * tall / max(0.2, -p.z); }`,
      fragmentShader: `varying vec4 vLook;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = vLook.a * smoothstep(1.0, 0.2, d); if (a < 0.01) discard; gl_FragColor = vec4(vLook.rgb, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
    const points = new THREE.Points(this.geometry, m);
    points.frustumCulled = false;
    points.onBeforeRender = (r) => (m.uniforms.tall.value = r.getDrawingBufferSize(new THREE.Vector2()).y);
    scene.add(points);
  }

  private spawn(at: Vec3, spread: number, up: number, color: THREE.Color, alpha: number, size: number, grow: number, span: number) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    const a = Math.random() * Math.PI * 2;
    const s = Math.random() * spread;
    this.pos.set([at.x, at.y, at.z], i * 3);
    this.vel.set([Math.cos(a) * s, up * (0.4 + Math.random()), Math.sin(a) * s], i * 3);
    this.look.set([color.r, color.g, color.b, alpha], i * 4);
    this.size[i] = size;
    this.grow[i] = grow;
    this.span[i] = this.life[i] = span * (0.7 + Math.random() * 0.6);
  }

  dust(at: Vec3, amount: number, tint = '#a08a64') {
    const c = new THREE.Color(tint);
    for (let i = 0; i < amount; i++) this.spawn(at, 1.5, 0.35, c, 0.32, 0.22, 0.7, 0.8);
  }

  chips(at: Vec3, amount: number, tint: string) {
    const c = new THREE.Color(tint);
    for (let i = 0; i < amount; i++) this.spawn(at, 2.4, 2.2, c, 1, 0.045, 0, 0.7);
  }

  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const chip = this.grow[i] === 0;
      const j = i * 3;
      this.vel[j + 1] -= (chip ? 9.8 : 0.3) * dt;
      if (!chip) for (const k of [j, j + 2]) this.vel[k] *= Math.exp(-3 * dt);
      for (let k = 0; k < 3; k++) this.pos[j + k] += this.vel[j + k] * dt;
      const t = Math.max(0, this.life[i] / this.span[i]);
      this.drawn[i] = this.life[i] > 0 ? this.size[i] + this.grow[i] * (1 - t) : 0;
      this.look[i * 4 + 3] = chip ? Math.min(1, t * 3) : 0.32 * t;
    }
    for (const n of ['position', 'look', 'size']) this.geometry.attributes[n].needsUpdate = true;
  }
}
