import * as THREE from 'three';
import { ITEMS } from '../engine/items';
import type { Vec3 } from '../engine/math';
import type { Arc, Throwing } from '../engine/throwing';

const DOTS = 44;
const RING_STEPS = 72;
const LINE = '#fff3d0';
const FORWARD = new THREE.Vector3(0, 0, 1);

const ink = (opacity: number) =>
  new THREE.MeshBasicMaterial({
    color: LINE,
    transparent: true,
    opacity,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });

function ringGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RING_STEPS * 6), 3));
  const index: number[] = [];
  for (let i = 0; i < RING_STEPS; i++) {
    const a = i * 2;
    const b = ((i + 1) % RING_STEPS) * 2;
    index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  g.setIndex(index);
  return g;
}

export class ArcView {
  readonly group = new THREE.Group();
  private readonly dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), ink(0.95), DOTS);
  private readonly mark = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 40), ink(0.95));
  private readonly heard = new THREE.Mesh(ringGeometry(), ink(0.5));
  private readonly matrix = new THREE.Matrix4();
  private readonly normal = new THREE.Vector3();
  private march = 0;

  constructor() {
    for (const o of [this.dots, this.mark, this.heard]) {
      o.frustumCulled = false;
      o.renderOrder = 10;
      this.group.add(o);
    }
    this.group.visible = false;
  }

  update(throwing: Throwing, height: (x: number, z: number) => number, yaw: number, pitch: number, eye: THREE.Vector3, tick: number, dt: number) {
    this.group.visible = throwing.aiming;
    if (!throwing.aiming) return;
    this.march = (this.march + dt * 1.1) % 1;
    const arc = throwing.predict(yaw, pitch, tick);
    this.drawPath(arc.points, eye, throwing.drawn);
    this.mark.visible = this.heard.visible = arc.impact !== null;
    if (!arc.impact) return;
    this.drawMark(arc.impact, eye, throwing.drawn);
    this.drawEarshot(arc.impact.pos, ITEMS[throwing.selected].noise, height, eye);
  }

  private drawPath(points: Arc['points'], eye: THREE.Vector3, ready: number) {
    const reached = [0];
    for (let i = 1; i < points.length; i++) reached.push(reached[i - 1] + distance(points[i], points[i - 1]));
    const total = reached[reached.length - 1];
    let k = 1;
    for (let i = 0; i < DOTS; i++) {
      const s = ((i + this.march) / DOTS) * total;
      while (k < points.length - 1 && reached[k] < s) k++;
      const from = points[k - 1];
      const to = points[k] ?? from;
      const t = (s - reached[k - 1]) / Math.max(1e-6, reached[k] - reached[k - 1]);
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const z = from.z + (to.z - from.z) * t;
      const size = (0.008 + Math.hypot(x - eye.x, y - eye.y, z - eye.z) * 0.0026) * Math.min(1, s / 0.8) * ready;
      this.dots.setMatrixAt(i, this.matrix.makeScale(size, size, size).setPosition(x, y, z));
    }
    this.dots.instanceMatrix.needsUpdate = true;
  }

  private drawMark({ pos, normal }: NonNullable<Arc['impact']>, eye: THREE.Vector3, ready: number) {
    this.normal.set(normal.x, normal.y, normal.z);
    this.mark.position.set(pos.x, pos.y, pos.z).addScaledVector(this.normal, -0.03);
    this.mark.quaternion.setFromUnitVectors(FORWARD, this.normal);
    this.mark.scale.setScalar(Math.max(1, this.mark.position.distanceTo(eye) * 0.08) * ready);
  }

  private drawEarshot(at: Vec3, radius: number, height: (x: number, z: number) => number, eye: THREE.Vector3) {
    const ring = this.heard.geometry.attributes.position;
    for (let i = 0; i < RING_STEPS; i++) {
      const a = (i / RING_STEPS) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = at.x + c * radius;
      const z = at.z + s * radius;
      const y = height(x, z) + 0.12;
      const half = 0.03 + Math.hypot(x - eye.x, z - eye.z) * 0.0025;
      ring.setXYZ(i * 2, x - c * half, y, z - s * half);
      ring.setXYZ(i * 2 + 1, x + c * half, y + half, z + s * half);
    }
    ring.needsUpdate = true;
  }
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
