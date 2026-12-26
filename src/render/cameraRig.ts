import * as THREE from 'three';
import { byLowness } from '../engine/concealment';
import { clamp, damp, lerp, type Vec3 } from '../engine/math';
import type { Physics } from '../engine/physics';

export interface CameraSubject {
  pos: Vec3;
  lowness: number;
  speed: number;
  /** -1, 0, 1: leaning out past the edge of cover, on that side of the screen. */
  peek: number;
}

/** Over-the-shoulder orbit camera that never passes through the world. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.08, 900);
  yaw = Math.PI;
  pitch = 0.12;
  /** 1 looks over the right shoulder, -1 the left. */
  shoulder = 1;
  zoom = false;
  private side = 1;
  private zoomed = 0;
  private distance = 3;
  private readonly pivot = new THREE.Vector3();
  private started = false;

  look(dx: number, dy: number) {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch + dy, -0.75, 1.15);
  }

  /** Jump straight to the subject, for restarts. */
  snap() {
    this.started = false;
  }

  update(s: CameraSubject, physics: Physics, dt: number) {
    const goal = { x: s.pos.x, y: s.pos.y + byLowness(s.lowness, [1.5, 1.02, 0.52]), z: s.pos.z };
    if (!this.started) {
      this.pivot.set(goal.x, goal.y, goal.z);
      this.started = true;
    }
    this.pivot.x = damp(this.pivot.x, goal.x, 22, dt);
    this.pivot.z = damp(this.pivot.z, goal.z, 22, dt);
    this.pivot.y = damp(this.pivot.y, goal.y, 11, dt);
    this.zoomed = damp(this.zoomed, this.zoom ? 1 : 0, 10, dt);
    this.side = damp(this.side, s.peek !== 0 ? s.peek * 1.6 : this.shoulder, 7, dt);

    const f = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const fast = clamp((s.speed - 3) / 3.5, 0, 1);
    const back = lerp(byLowness(s.lowness, [2.9, 2.65, 2.75]) + fast * 0.55, 1.35, this.zoomed);
    const out = lerp(0.46, 0.5, this.zoomed) * this.side;

    // Step sideways to the shoulder first, then back, and stop at whatever is in the way.
    const sweep = (from: THREE.Vector3, move: THREE.Vector3) => {
      const hit = physics.sweepSphere(from, 0.17, move);
      return hit ? Math.max(0, hit.t - 0.02) : 1;
    };
    const across = right.multiplyScalar(out);
    const shoulder = this.pivot.clone().addScaledVector(across, sweep(this.pivot, across));
    const away = f.clone().multiplyScalar(-back);
    const free = sweep(shoulder, away) * back;
    // Pull in at once, ease back out.
    this.distance = free < this.distance ? free : damp(this.distance, free, 6, dt);
    this.camera.position.copy(shoulder).addScaledVector(f, -this.distance);
    this.camera.lookAt(this.camera.position.clone().add(f));
    const fov = lerp(58 + fast * 6, 34, this.zoomed);
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
