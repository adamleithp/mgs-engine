import * as THREE from 'three';
import { byLowness } from '../engine/concealment';
import { clamp, damp, lerp, smoothstep, type Vec3 } from '../engine/math';
import type { Physics } from '../engine/physics';

export interface CameraSubject {
  pos: Vec3;
  lowness: number;
  speed: number;
  /** The wall the body is pressed to: the way it faces, and the height of its top if you can see over it. */
  cover: { normal: { x: number; z: number }; top: number | null } | null;
  /** Along the wall toward the open edge the body has reached, in world space. */
  edge: { x: number; z: number } | null;
}

const RADIUS = 0.17;
/** How far the view slides out past the end of a wall. */
const EDGE_OUT = 1.15;

/** Over-the-shoulder orbit camera that never passes through the world. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.08, 900);
  yaw = Math.PI;
  pitch = 0.12;
  /** 1 looks over the right shoulder, -1 the left. */
  shoulder = 1;
  zoom = false;
  /** Lining up a throw: closer, with the arc in clear view. */
  aiming = false;
  private side = 1;
  private zoomed = 0;
  private aimed = 0;
  private shake = 0;
  /** Where the camera sits from its centre: right, up, forward. */
  private readonly offset = new THREE.Vector3(0.46, 0, -2.9);
  private readonly nudge = new THREE.Vector3();
  private lift = 0;
  /** Beside a tall wall, the shoulder on the open side: 1, -1, or 0 when there is no such wall. */
  private wallSide = 0;
  private readonly pivot = new THREE.Vector3();
  private started = false;

  look(dx: number, dy: number) {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch + dy, -0.75, 1.15);
  }

  bump(strength: number) {
    this.shake = Math.max(this.shake, strength);
  }

  /** Jump straight to the subject, for restarts. */
  snap() {
    this.started = false;
  }

  update(s: CameraSubject, physics: Physics, dt: number) {
    const eye = byLowness(s.lowness, [1.5, 1.02, 0.52]);
    const goal = { x: s.pos.x, y: s.pos.y + eye, z: s.pos.z };
    const first = !this.started;
    if (first) this.pivot.set(goal.x, goal.y, goal.z);
    this.started = true;
    this.pivot.x = damp(this.pivot.x, goal.x, 22, dt);
    this.pivot.z = damp(this.pivot.z, goal.z, 22, dt);
    this.pivot.y = damp(this.pivot.y, goal.y, 11, dt);
    this.zoomed = damp(this.zoomed, this.zoom ? 1 : 0, 10, dt);
    this.aimed = damp(this.aimed, this.aiming ? 1 : 0, 9, dt);
    this.shake = damp(this.shake, 0, 9, dt);

    const f = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const sweep = (from: THREE.Vector3, move: THREE.Vector3) => {
      if (move.lengthSq() < 1e-8) return { t: 1, normal: null };
      const hit = physics.sweepSphere(from, RADIUS, move, true);
      return hit ? { t: Math.max(0, hit.t - 0.02 / move.length()), normal: hit.normal } : { t: 1, normal: null };
    };

    // Beside a wall the point the camera circles moves clear of it: up over a low one, away from a tall one.
    const nudge = new THREE.Vector3();
    if (s.cover) {
      const { normal, top } = s.cover;
      const off = top === null ? 0.32 : 0.08;
      nudge.set(normal.x * off, top === null ? 0 : Math.max(0.3, top + 0.42 - goal.y), normal.z * off);
      if (s.edge) {
        // Slide out past the end of the wall and stay there, whichever way the camera looks.
        const out = EDGE_OUT * (this.aiming ? 0.55 : 1);
        nudge.x += s.edge.x * out - normal.x * off * 0.5;
        nudge.z += s.edge.z * out - normal.z * off * 0.5;
      }
    } else nudge.y = this.lift * 0.5;
    const seat = new THREE.Vector3(goal.x, goal.y, goal.z);
    nudge.multiplyScalar(sweep(seat, nudge).t);
    const ease = first ? 1 : 1 - Math.exp(-(s.edge ? 7 : 9) * dt);
    this.nudge.lerp(nudge, ease);
    const centre = this.pivot.clone().add(this.nudge);

    if (s.cover && s.cover.top === null) {
      const open = s.cover.normal.x * right.x + s.cover.normal.z * right.z;
      // Some slack, so hovering around straight ahead does not swap back and forth.
      if (Math.abs(open) > 0.25) this.wallSide = Math.sign(open);
    } else this.wallSide = 0;
    const lean = s.edge ? Math.sign(s.edge.x * right.x + s.edge.z * right.z) || this.shoulder : this.wallSide || this.shoulder;
    this.side = first ? lean : damp(this.side, lean, 7, dt);
    const fast = clamp((s.speed - 3) / 3.5, 0, 1);
    const rest = lerp(byLowness(s.lowness, [2.9, 2.65, 2.75]) + fast * 0.55, 2.1, this.aimed);
    // Turning to look out from a tall wall, start drawing in before the wall forces it.
    const outward = s.cover && s.cover.top === null ? smoothstep(-0.35, 0.3, f.x * s.cover.normal.x + f.z * s.cover.normal.z) : 0;
    const back = lerp(rest, 1.35, this.zoomed) * (1 - 0.5 * outward);
    const out = lerp(lerp(0.46, 0.62, this.aimed), 0.5, this.zoomed) * this.side;

    // Step to the shoulder, then back. What the wall stops is spent gliding along it, not thrown away.
    const at = centre.clone();
    const go = (move: THREE.Vector3) => {
      const hit = sweep(at, move);
      at.addScaledVector(move, hit.t);
      return hit;
    };
    go(right.clone().multiplyScalar(out));
    const boom = f.clone().multiplyScalar(-back);
    const wall = go(boom);
    if (wall.normal) {
      const n = new THREE.Vector3(wall.normal.x, wall.normal.y, wall.normal.z);
      const glide = boom.multiplyScalar(1 - wall.t);
      glide.addScaledVector(n, -glide.dot(n));
      // Only so far sideways, or the body would leave the picture.
      const sideways = Math.hypot(glide.dot(right), glide.y);
      if (sideways > 0.6) glide.multiplyScalar(0.6 / sideways);
      go(glide);
      const depth = centre.clone().sub(at).dot(f);
      const tight = clamp(1 - depth / 1, 0, 1);
      go(right.clone().multiplyScalar(0.4 * tight * Math.sign(this.side || 1)));
    }

    // Held relative to the view, so turning is never laggy while distance changes stay soft.
    const up = new THREE.Vector3().crossVectors(right, f);
    const want = at.sub(centre);
    const local = new THREE.Vector3(want.dot(right), want.dot(up), want.dot(f));
    this.offset.lerp(local, first ? 1 : 1 - Math.exp(-(local.z > this.offset.z ? 20 : 7) * dt));
    const reach = right.clone().multiplyScalar(this.offset.x).addScaledVector(up, this.offset.y).addScaledVector(f, this.offset.z);
    const clear = sweep(centre, reach).t;
    this.camera.position.copy(centre).addScaledVector(reach, clear);

    // Crouched next to something low in the open: rise to look over it instead of being pinned behind it.
    if (!s.cover) {
      const wants = want.length() < back * (this.lift > 0.5 ? 0.98 : 0.6);
      const raised = goal.y + 0.5;
      const over = wants && sweep(new THREE.Vector3(goal.x, raised, goal.z), f.clone().multiplyScalar(-back)).t > 0.8;
      this.lift = damp(this.lift, over ? 1 : 0, over ? 8 : 2.5, dt);
    } else this.lift = 0;

    this.camera.position.y += Math.sin(this.shake * 40) * this.shake * 0.05;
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
