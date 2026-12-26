import * as THREE from 'three';
import { ITEMS } from '../engine/items';
import { TICK, type Sim } from '../engine/sim';
import type { Flying, Pickup } from '../engine/throwing';
import { itemMesh, restingTilt } from './itemModels';

const DOTS = 44;
const RING = 72;
const LINE = '#fff3d0';

function glintTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, 'rgba(255,246,220,1)');
  f.addColorStop(0.25, 'rgba(255,232,180,0.45)');
  f.addColorStop(1, 'rgba(255,226,160,0)');
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Things lying around, things in the air, and the arc that shows where the next one will go. */
export class ThrowView {
  private readonly group = new THREE.Group();
  private readonly lying = new Map<Pickup, THREE.Group>();
  private readonly air = new Map<Flying, THREE.Mesh>();
  private readonly glint = new THREE.SpriteMaterial({ map: glintTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  private readonly arc = new THREE.Group();
  private readonly dots: THREE.InstancedMesh;
  private readonly mark: THREE.Mesh;
  private readonly heard: THREE.Mesh;
  private march = 0;

  constructor(scene: THREE.Scene) {
    const ink = (opacity: number) => ({ color: LINE, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial(ink(0.95)), DOTS);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.27, 40), new THREE.MeshBasicMaterial({ ...ink(0.95), side: THREE.DoubleSide }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(RING * 6), 3));
    const faces: number[] = [];
    for (let i = 0; i < RING * 2; i += 2) faces.push(i, i + 1, (i + 2) % (RING * 2), i + 1, (i + 3) % (RING * 2), (i + 2) % (RING * 2));
    g.setIndex(faces);
    this.heard = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...ink(0.5), side: THREE.DoubleSide }));
    for (const o of [this.dots, this.mark, this.heard]) {
      o.frustumCulled = false;
      o.renderOrder = 10;
    }
    this.arc.add(this.dots, this.mark, this.heard);
    this.group.add(this.arc);
    scene.add(this.group);
  }

  update(sim: Sim, yaw: number, pitch: number, eye: THREE.Vector3, time: number, dt: number) {
    this.syncLying(sim, eye, time);
    this.syncAir(sim, dt);
    this.arc.visible = sim.throwing.aiming;
    if (this.arc.visible) this.drawArc(sim, yaw, pitch, eye, dt);
  }

  private syncLying(sim: Sim, eye: THREE.Vector3, time: number) {
    const now = new Set(sim.throwing.pickups);
    for (const [p, o] of this.lying) {
      if (now.has(p)) continue;
      this.group.remove(o);
      this.lying.delete(p);
    }
    const within = sim.throwing.nearest();
    for (const p of now) {
      let o = this.lying.get(p);
      if (!o) {
        o = new THREE.Group();
        const m = itemMesh(p.kind);
        m.rotation.set(0, p.pos.x * 7 + p.pos.z * 3, restingTilt(p.kind));
        const s = new THREE.Sprite(this.glint);
        s.position.y = 0.06;
        o.add(m, s);
        o.position.set(p.pos.x, p.pos.y - 0.02, p.pos.z);
        this.group.add(o);
        this.lying.set(p, o);
      }
      const d = Math.hypot(p.pos.x - eye.x, p.pos.z - eye.z);
      const s = o.children[1];
      s.visible = d < 18;
      const pulse = 0.75 + 0.25 * Math.sin(time * 3 + p.pos.x);
      s.scale.setScalar((p === within ? 0.62 : 0.34) * pulse * Math.min(1, (18 - d) / 5));
    }
  }

  private syncAir(sim: Sim, dt: number) {
    const now = new Set(sim.throwing.flying);
    for (const [f, o] of this.air) {
      if (now.has(f)) continue;
      this.group.remove(o);
      this.air.delete(f);
    }
    for (const f of now) {
      let o = this.air.get(f);
      if (!o) {
        this.air.set(f, (o = itemMesh(f.kind)));
        this.group.add(o);
      }
      o.position.set(f.pos.x, f.pos.y, f.pos.z);
      const spin = Math.hypot(f.vel.x, f.vel.z) * dt;
      o.rotation.x += spin * 0.9;
      o.rotation.z += spin * 0.5;
    }
  }

  private drawArc(sim: Sim, yaw: number, pitch: number, eye: THREE.Vector3, dt: number) {
    const path = sim.throwing.predict(yaw, pitch, TICK);
    const pts = path.points;
    const at: number[] = [0];
    for (let i = 1; i < pts.length; i++)
      at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z));
    const total = at[at.length - 1];
    this.march = (this.march + dt * 1.1) % 1;
    const ready = Math.min(1, sim.throwing.aimTime / 0.22);
    const m = new THREE.Matrix4();
    let k = 1;
    for (let i = 0; i < DOTS; i++) {
      const s = Math.min(total, ((i + this.march) / DOTS) * total);
      while (k < pts.length - 1 && at[k] < s) k++;
      const a = pts[Math.max(0, k - 1)];
      const b = pts[k] ?? a;
      const t = at[k] > at[k - 1] ? (s - at[k - 1]) / (at[k] - at[k - 1]) : 0;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      // Grow with distance so the far end of the arc still reads.
      const size = (0.008 + Math.hypot(x - eye.x, y - eye.y, z - eye.z) * 0.0026) * Math.min(1, s / 0.8) * ready;
      this.dots.setMatrixAt(i, m.makeScale(size, size, size).setPosition(x, y, z));
    }
    this.dots.instanceMatrix.needsUpdate = true;

    this.mark.visible = this.heard.visible = path.impact !== null;
    if (!path.impact) return;
    const { pos, normal } = path.impact;
    const n = new THREE.Vector3(normal.x, normal.y, normal.z);
    this.mark.position.set(pos.x, pos.y, pos.z).addScaledVector(n, -0.03);
    this.mark.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    this.mark.scale.setScalar(Math.max(1, this.mark.position.distanceTo(eye) * 0.08) * ready);
    // Everyone inside this line will hear it.
    const r = ITEMS[sim.throwing.selected].noise;
    const ring = this.heard.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < RING; i++) {
      const a = (i / RING) * Math.PI * 2;
      const x = pos.x + Math.cos(a) * r;
      const z = pos.z + Math.sin(a) * r;
      const y = sim.level.height(x, z) + 0.12;
      // Even weight on screen, near or far.
      const half = 0.03 + Math.hypot(x - eye.x, z - eye.z) * 0.0025;
      ring.setXYZ(i * 2, x - Math.cos(a) * half, y, z - Math.sin(a) * half);
      ring.setXYZ(i * 2 + 1, x + Math.cos(a) * half, y + half, z + Math.sin(a) * half);
    }
    ring.needsUpdate = true;
  }
}
