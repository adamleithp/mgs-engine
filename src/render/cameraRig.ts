import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../engine/math';
import type { Player } from '../engine/player/player';
import { byLowness, type ByStance } from '../engine/stance';
import type { Physics, SweepHit } from '../engine/world/physics';

type Flat = Readonly<{ x: number; z: number }>;

export interface CameraSubject {
  readonly pos: Readonly<{ x: number; y: number; z: number }>;
  readonly lowness: number;
  readonly speed: number;
  readonly cover: { readonly normal: Flat; readonly top: number | null; readonly edge: Flat | null } | null;
}

export function subjectOf(player: Player, pos: CameraSubject['pos'] = player.pos): CameraSubject {
  const { cover, lowness, speed } = player;
  return { pos, lowness, speed, cover: cover && { normal: cover.normal, top: cover.low ? cover.top : null, edge: cover.edgeDirection } };
}

export const CAMERA = {
  radius: 0.17,
  gap: 0.02,
  fov: 58,
  zoomFov: 34,
  sprintFov: 6,
  startledFov: -7,
  eye: [1.5, 1.02, 0.52] as ByStance,
  boom: [2.9, 2.65, 2.75] as ByStance,
  aimBoom: 2.1,
  zoomBoom: 1.35,
  shoulder: 0.46,
  aimShoulder: 0.62,
  zoomShoulder: 0.5,
  pitch: { up: -0.75, down: 1.15 },
  edgeOut: 1.15,
  widestGlide: 0.6,
};

const toward = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.08, 900);
  yaw = Math.PI;
  pitch = 0.12;
  shoulder = 1;
  zoom = false;
  aiming = false;
  startled = false;

  private side = 1;
  private wallSide = 0;
  private zoomed = 0;
  private aimed = 0;
  private startle = 0;
  private shake = 0;
  private lift = 0;
  private settled = false;

  private readonly offset = new THREE.Vector3(CAMERA.shoulder, 0, -CAMERA.boom[0]);
  private readonly nudge = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();
  private readonly centre = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly seat = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly move = new THREE.Vector3();
  private readonly want = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly gaze = new THREE.Vector3();

  look(dx: number, dy: number) {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch + dy, CAMERA.pitch.up, CAMERA.pitch.down);
  }

  bump(strength: number) {
    this.shake = Math.max(this.shake, strength);
  }

  snap() {
    this.settled = false;
  }

  resize(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  update(s: CameraSubject, physics: Physics, dt: number) {
    this.follow(s, dt);
    this.orient();
    this.clearOfWall(s, physics, dt);
    this.chooseShoulder(s, dt);
    const back = this.boomLength(s);
    this.placeBehind(back, physics);
    const pinned = this.swing(physics, dt) < back * (this.lift > 0.5 ? 0.98 : 0.6);
    this.lookOverLowThings(s, pinned, back, physics, dt);
    this.aimLens(s);
    this.settled = true;
  }

  private follow(s: CameraSubject, dt: number) {
    const { seat, pivot } = this;
    seat.set(s.pos.x, s.pos.y + byLowness(s.lowness, CAMERA.eye), s.pos.z);
    if (!this.settled) pivot.copy(seat);
    pivot.x = damp(pivot.x, seat.x, 22, dt);
    pivot.z = damp(pivot.z, seat.z, 22, dt);
    pivot.y = damp(pivot.y, seat.y, 11, dt);
    this.zoomed = damp(this.zoomed, this.zoom ? 1 : 0, 10, dt);
    this.aimed = damp(this.aimed, this.aiming ? 1 : 0, 9, dt);
    this.startle = damp(this.startle, this.startled ? 1 : 0, 10, dt);
    this.shake = damp(this.shake, 0, 9, dt);
  }

  private orient() {
    const level = Math.cos(this.pitch);
    this.forward.set(Math.sin(this.yaw) * level, -Math.sin(this.pitch), Math.cos(this.yaw) * level);
    this.right.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    this.up.crossVectors(this.right, this.forward);
  }

  private reach(physics: Physics, from: THREE.Vector3, move: THREE.Vector3): { t: number; hit: SweepHit | null } {
    if (move.lengthSq() < 1e-8) return { t: 1, hit: null };
    const hit = physics.sweepSphere(from, CAMERA.radius, move, 'bulky');
    return { t: hit ? Math.max(0, hit.t - CAMERA.gap / move.length()) : 1, hit };
  }

  private clearOfWall({ cover }: CameraSubject, physics: Physics, dt: number) {
    const target = this.move.set(0, this.lift * 0.5, 0);
    if (cover) {
      const { normal, top, edge } = cover;
      const off = (top === null ? 0.32 : 0.08) * (edge ? 0.5 : 1);
      const rise = top === null ? 0 : Math.max(0.3, top + 0.42 - this.seat.y);
      const out = edge ? CAMERA.edgeOut * (this.aiming ? 0.55 : 1) : 0;
      target.set(normal.x * off + (edge?.x ?? 0) * out, rise, normal.z * off + (edge?.z ?? 0) * out);
    }
    target.multiplyScalar(this.reach(physics, this.seat, target).t);
    this.nudge.lerp(target, this.settled ? toward(cover?.edge ? 7 : 9, dt) : 1);
    this.centre.copy(this.pivot).add(this.nudge);
  }

  private chooseShoulder({ cover }: CameraSubject, dt: number) {
    const across = (v: Flat) => v.x * this.right.x + v.z * this.right.z;
    if (cover?.top === null) {
      const open = across(cover.normal);
      if (Math.abs(open) > 0.25) this.wallSide = Math.sign(open);
    } else this.wallSide = 0;
    const lean = (cover?.edge ? Math.sign(across(cover.edge)) : this.wallSide) || this.shoulder;
    this.side = this.settled ? damp(this.side, lean, 7, dt) : lean;
  }

  private boomLength({ lowness, speed, cover }: CameraSubject) {
    const rest = lerp(byLowness(lowness, CAMERA.boom) + this.sprinting(speed) * 0.55, CAMERA.aimBoom, this.aimed);
    const facingOut = cover?.top === null ? smoothstep(-0.35, 0.3, this.forward.x * cover.normal.x + this.forward.z * cover.normal.z) : 0;
    return lerp(rest, CAMERA.zoomBoom, this.zoomed) * (1 - 0.5 * facingOut);
  }

  private sprinting(speed: number) {
    return clamp((speed - 3) / 3.5, 0, 1);
  }

  private advance(physics: Physics) {
    const { t, hit } = this.reach(physics, this.at, this.move);
    this.at.addScaledVector(this.move, t);
    return { t, hit };
  }

  private placeBehind(back: number, physics: Physics) {
    const { at, move, right, forward } = this;
    const out = lerp(lerp(CAMERA.shoulder, CAMERA.aimShoulder, this.aimed), CAMERA.zoomShoulder, this.zoomed) * this.side;
    at.copy(this.centre);
    move.copy(right).multiplyScalar(out);
    this.advance(physics);
    move.copy(forward).multiplyScalar(-back);
    const { t, hit } = this.advance(physics);
    if (hit) this.glideAlong(hit, 1 - t, physics);
  }

  private glideAlong(wall: SweepHit, blocked: number, physics: Physics) {
    const { at, move, right, forward, normal } = this;
    normal.set(wall.normal.x, wall.normal.y, wall.normal.z);
    move.multiplyScalar(blocked);
    move.addScaledVector(normal, -move.dot(normal));
    const sideways = Math.hypot(move.dot(right), move.y);
    if (sideways > CAMERA.widestGlide) move.multiplyScalar(CAMERA.widestGlide / sideways);
    this.advance(physics);
    const depth = this.want.copy(this.centre).sub(at).dot(forward);
    const tight = clamp(1 - depth, 0, 1);
    move.copy(right).multiplyScalar(0.4 * tight * Math.sign(this.side || 1));
    this.advance(physics);
  }

  private swing(physics: Physics, dt: number): number {
    const { want, right, up, forward, offset, move } = this;
    want.copy(this.at).sub(this.centre);
    const reach = want.length();
    want.set(want.dot(right), want.dot(up), want.dot(forward));
    const pullingIn = want.z > offset.z;
    offset.lerp(want, this.settled ? toward(pullingIn ? 20 : 7, dt) : 1);
    move.copy(right).multiplyScalar(offset.x).addScaledVector(up, offset.y).addScaledVector(forward, offset.z);
    this.camera.position.copy(this.centre).addScaledVector(move, this.reach(physics, this.centre, move).t);
    return reach;
  }

  private lookOverLowThings(s: CameraSubject, pinned: boolean, back: number, physics: Physics, dt: number) {
    if (s.cover) {
      this.lift = 0;
      return;
    }
    this.at.copy(this.seat).y += 0.5;
    this.move.copy(this.forward).multiplyScalar(-back);
    const over = pinned && this.reach(physics, this.at, this.move).t > 0.8;
    this.lift = damp(this.lift, over ? 1 : 0, over ? 8 : 2.5, dt);
  }

  private aimLens({ speed }: CameraSubject) {
    const { camera } = this;
    camera.position.y += Math.sin(this.shake * 40) * this.shake * 0.05;
    camera.lookAt(this.gaze.copy(camera.position).add(this.forward));
    const open = CAMERA.fov + this.sprinting(speed) * CAMERA.sprintFov + this.startle * CAMERA.startledFov;
    const fov = lerp(open, CAMERA.zoomFov, this.zoomed);
    if (Math.abs(fov - camera.fov) <= 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}
