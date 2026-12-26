import * as THREE from 'three';
import type { UniformId } from '../../engine/concealment';
import { angleDelta, clamp, clamp01, damp, smoothstep, type Vec3 } from '../../engine/math';
import { Clothing } from './clothing';
import { CharacterModel, type CharacterKind } from './model';
import { PoseSolver } from './poseSolver';
import type { DivePhase, PoseInput } from './poseInput';
import { BIND, BONES } from './skeleton';

export type Floor = (x: number, fromY: number, z: number, body: Vec3) => number | null;

export interface CharacterView {
  pos: Vec3;
  facing: number;
  vel: Readonly<{ x: number; z: number }>;
  lowness: number;
  gait: number;
  reversing: boolean;
  lookYaw: number;
  lookPitch: number;
  landing: number;
  airborne: boolean;
  pressed: boolean;
  dive: DivePhase | null;
  aiming: boolean;
  peering: boolean;
  sinceThrow: number;
  sincePickup: number;
  roll: { progress: number; side: number } | null;
  vault: { progress: number; lip: Vec3; climbing: boolean } | null;
}

const ROLL_RADIUS = 0.2;
const SUDDEN_DROP = 0.8;
const SETTLES_IN = 0.36;
const FORWARD = { x: 0, z: 1 };

export class Character {
  readonly root = new THREE.Group();
  readonly pose = new PoseSolver();
  private readonly model: CharacterModel;
  private readonly input: PoseInput;
  private readonly lip = new THREE.Vector3();
  private view: CharacterView | null = null;
  private groundY = 0;
  private sin = 0;
  private cos = 1;
  private tilt = 0;
  private bank = 0;
  private facingBefore = 0;
  private held: THREE.Object3D | null = null;
  private layered = false;

  constructor(kind: CharacterKind, material: THREE.Material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })) {
    this.model = new CharacterModel(kind, material);
    this.root.add(this.model.mesh);
    this.root.rotation.order = 'YXZ';
    this.input = {
      lowness: 0,
      speed: 0,
      travel: { x: 0, z: 1 },
      gait: 0,
      time: Math.random() * 10,
      lookYaw: 0,
      lookPitch: 0,
      lean: 0,
      landing: 0,
      air: 0,
      cover: 0,
      dive: null,
      aim: 0,
      peer: 0,
      sinceThrow: 0,
      sincePickup: 0,
      vault: null,
      floor: () => 0,
    };
  }

  update(view: CharacterView, floor: Floor, dt: number) {
    const waking = this.view === null;
    this.view = view;
    this.sin = Math.sin(view.facing);
    this.cos = Math.cos(view.facing);
    this.followGround(view, waking, dt);
    this.input.floor = (x, z) => {
      const h = floor(view.pos.x + x * this.cos + z * this.sin, this.groundY + 0.55, view.pos.z - x * this.sin + z * this.cos, view.pos);
      return h === null ? 0 : h - this.groundY;
    };
    this.ease(view, waking, dt);
    this.lieAlongSlope(view, dt);
    this.pose.solve(this.input, dt);
    this.applyPose();
    this.placeRoot(view);
  }

  rest() {
    this.view = null;
  }

  private followGround({ pos, vault, airborne, dive }: CharacterView, waking: boolean, dt: number) {
    const exact = waking || vault !== null || airborne || dive !== null || Math.abs(this.groundY - pos.y) > SUDDEN_DROP;
    this.groundY = exact ? pos.y : damp(this.groundY, pos.y, 16, dt);
  }

  private ease(view: CharacterView, waking: boolean, dt: number) {
    const { input, sin, cos } = this;
    const x = view.vel.x * cos - view.vel.z * sin;
    const z = view.vel.x * sin + view.vel.z * cos;
    const speed = Math.hypot(x, z);
    const steering = speed > 0.05 && !view.reversing;
    Object.assign(input.travel, steering ? { x: x / speed, z: z / speed } : FORWARD);
    const turnRate = waking || dt === 0 ? 0 : angleDelta(this.facingBefore, view.facing) / dt;
    this.facingBefore = view.facing;

    input.time += dt;
    input.lowness = view.lowness;
    input.gait = view.gait;
    input.landing = view.landing;
    input.dive = view.dive;
    input.sinceThrow = view.sinceThrow;
    input.sincePickup = view.sincePickup;
    input.speed = damp(input.speed, view.vault ? 0 : speed, 14, dt);
    input.lean = damp(input.lean, clamp(-turnRate * speed * 0.012, -0.24, 0.24), 8, dt);
    input.air = damp(input.air, view.airborne ? 1 : 0, 10, dt);
    input.cover = damp(input.cover, view.pressed ? 1 : 0, 9, dt);
    input.lookYaw = damp(input.lookYaw, view.lookYaw, 8, dt);
    input.lookPitch = damp(input.lookPitch, view.lookPitch, 8, dt);
    input.aim = damp(input.aim, view.aiming ? 1 : 0, 13, dt);
    input.peer = damp(input.peer, view.peering ? 1 : 0, 9, dt);
    input.vault = view.vault && {
      t: view.vault.progress,
      climbing: view.vault.climbing,
      lip: this.toBody(view.vault.lip, view.pos),
    };
  }

  private toBody(p: Vec3, origin: Vec3) {
    const x = p.x - origin.x;
    const z = p.z - origin.z;
    return this.lip.set(x * this.cos - z * this.sin, p.y - this.groundY, x * this.sin + z * this.cos);
  }

  private lieAlongSlope(view: CharacterView, dt: number) {
    const lying = view.vault ? 0 : smoothstep(1.2, 2, view.lowness) * (view.dive === null ? 1 : smoothstep(0, SETTLES_IN, view.dive.sinceLanding ?? 0));
    const { floor } = this.input;
    const slope = lying > 0 ? Math.atan2(floor(0, -0.65) - floor(0, 0.65), 1.3) * lying : 0;
    const bank = lying > 0 ? Math.atan2(floor(0.3, 0) - floor(-0.3, 0), 0.6) * lying : 0;
    this.tilt = damp(this.tilt, clamp(slope, -0.7, 0.7), 10, dt);
    this.bank = damp(this.bank, clamp(bank, -0.5, 0.5), 10, dt);
  }

  private applyPose() {
    for (const name of BONES) {
      const bone = this.model.bones[name];
      bone.position.copy(this.pose.pos[name]);
      bone.quaternion.copy(this.pose.rot[name]);
    }
  }

  private placeRoot({ pos, facing, roll }: CharacterView) {
    const turned = roll ? smoothstep(0, 1, clamp01(roll.progress)) * Math.PI * -2 * roll.side : 0;
    const aside = Math.sin(turned) * ROLL_RADIUS;
    this.root.rotation.set(this.tilt, facing, this.bank + turned);
    this.root.position.set(pos.x + aside * this.cos, this.groundY + (1 - Math.cos(turned)) * ROLL_RADIUS, pos.z - aside * this.sin);
  }

  hold(o: THREE.Object3D | null) {
    if (this.held === o) return;
    this.held?.removeFromParent();
    this.held = o;
    if (!o) return;
    const [wrist, tip] = BIND.handR;
    o.position.set((tip[0] - wrist[0]) * 1.05, (tip[1] - wrist[1]) * 1.05, 0.045);
    this.model.bones.handR.add(o);
  }

  setLayer(layer: number, on: boolean) {
    if (on === this.layered) return;
    this.layered = on;
    this.root.traverse((o) => (on ? o.layers.enable(layer) : o.layers.disable(layer)));
  }

  setDistance(distance: number) {
    this.model.setDistance(distance);
  }
}

export class Scout extends Character {
  private readonly clothing: Clothing;

  constructor(worn: UniformId) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
    const clothing = new Clothing(material, worn);
    super('scout', material);
    this.clothing = clothing;
  }

  wear(uniform: UniformId) {
    this.clothing.change(uniform);
  }

  updateClothing(dt: number) {
    this.clothing.update(dt);
  }
}
