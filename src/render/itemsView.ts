import * as THREE from 'three';
import type { Flying, Pickup, Throwing } from '../engine/throwing';
import { itemMesh, restingTilt } from './itemModels';

const GLINT = { reach: 18, fade: 5, near: 0.62, far: 0.34 };

function glintTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,246,220,1)');
  glow.addColorStop(0.25, 'rgba(255,232,180,0.45)');
  glow.addColorStop(1, 'rgba(255,226,160,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

class Tracked<K, V extends THREE.Object3D> {
  private readonly shown = new Map<K, V>();
  private readonly parent: THREE.Object3D;
  private readonly make: (item: K) => V;

  constructor(parent: THREE.Object3D, make: (item: K) => V) {
    this.parent = parent;
    this.make = make;
  }

  sync(items: readonly K[], update: (item: K, object: V) => void) {
    for (const [item, object] of this.shown) {
      if (items.includes(item)) continue;
      object.removeFromParent();
      this.shown.delete(item);
    }
    for (const item of items) {
      let object = this.shown.get(item);
      if (!object) {
        object = this.make(item);
        this.shown.set(item, object);
        this.parent.add(object);
      }
      update(item, object);
    }
  }
}

class LyingItem extends THREE.Group {
  readonly glint: THREE.Sprite;

  constructor(p: Pickup, material: THREE.SpriteMaterial) {
    super();
    const mesh = itemMesh(p.kind);
    mesh.rotation.set(0, p.pos.x * 7 + p.pos.z * 3, restingTilt(p.kind));
    this.glint = new THREE.Sprite(material);
    this.glint.position.y = 0.06;
    this.add(mesh, this.glint);
    this.position.set(p.pos.x, p.pos.y - 0.02, p.pos.z);
  }
}

export class ItemsView {
  readonly group = new THREE.Group();
  private readonly lying: Tracked<Pickup, LyingItem>;
  private readonly flying: Tracked<Flying, THREE.Mesh>;

  constructor() {
    const glint = new THREE.SpriteMaterial({ map: glintTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.lying = new Tracked(this.group, (p) => new LyingItem(p, glint));
    this.flying = new Tracked(this.group, (f) => itemMesh(f.kind));
  }

  update(throwing: Throwing, eye: THREE.Vector3, time: number, dt: number) {
    const inReach = throwing.nearest();
    this.lying.sync(throwing.pickups, (p, item) => {
      const distance = Math.hypot(p.pos.x - eye.x, p.pos.z - eye.z);
      item.visible = distance < GLINT.reach * 2;
      item.glint.visible = distance < GLINT.reach;
      const pulse = 0.75 + 0.25 * Math.sin(time * 3 + p.pos.x);
      const fade = Math.min(1, (GLINT.reach - distance) / GLINT.fade);
      item.glint.scale.setScalar((p === inReach ? GLINT.near : GLINT.far) * pulse * fade);
    });
    this.flying.sync(throwing.flying, (f, mesh) => {
      mesh.position.set(f.pos.x, f.pos.y, f.pos.z);
      const spin = Math.hypot(f.vel.x, f.vel.z) * dt;
      mesh.rotation.x += spin * 0.9;
      mesh.rotation.z += spin * 0.5;
    });
  }
}
