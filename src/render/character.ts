import * as THREE from 'three';
import { UNIFORM_IDS, type UniformId } from '../engine/concealment';
import { angleDelta, approach, clamp, clamp01, damp, smoothstep, type Vec3 } from '../engine/math';
import { BIND, BONES, buildBody, GUARD, SCOUT } from './bodyMesh';
import { fabricTexture } from './patterns';
import { PoseSolver, type PoseInput } from './pose';

type Floor = (x: number, fromY: number, z: number, body: Vec3) => number | null;

/** What a character looks like it is doing, in world terms. */
export interface CharacterView {
  pos: Vec3;
  facing: number;
  vel: { x: number; z: number };
  lowness: number;
  gait: number;
  reversing?: boolean;
  lookYaw: number;
  lookPitch: number;
  landing?: number;
  air?: boolean;
  cover?: boolean;
  /** Seconds into a dive. */
  dive?: number;
  aiming?: boolean;
  sinceThrow?: number;
  sincePickup?: number;
  /** 0..1 progress and direction of a sideways roll. */
  roll?: { t: number; side: number };
  vault?: { t: number; lip: Vec3; climbing: boolean } | null;
}

const bodies = new Map<string, THREE.BufferGeometry>();
const bodyFor = (kind: 'scout' | 'guard') => {
  let g = bodies.get(kind);
  if (!g) bodies.set(kind, (g = buildBody(kind === 'scout' ? SCOUT : GUARD)));
  return g;
};

export class Character {
  readonly root = new THREE.Group();
  private readonly solver = new PoseSolver();
  private readonly bones: THREE.Bone[];
  private readonly lipLocal = new THREE.Vector3();
  private time = Math.random() * 10;
  private tilt = 0;
  private bank = 0;
  private smoothY: number | null = null;
  private lastFacing = 0;
  private lean = 0;
  private air = 0;
  private cover = 0;
  private aim = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private speed = 0;
  private held: THREE.Object3D | null = null;
  private layered = false;
  private wear: { fabrics: Record<UniformId, THREE.Texture>; uniforms: Record<string, THREE.IUniform>; now: UniformId } | null = null;

  constructor(kind: 'scout' | 'guard') {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
    if (kind === 'scout') this.addWardrobe(material);
    const mesh = new THREE.SkinnedMesh(bodyFor(kind), material);
    // Bones are placed directly in body space each frame, so the skeleton is flat.
    this.bones = BONES.map((name) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(...BIND[name][0]);
      return b;
    });
    for (const b of this.bones) mesh.add(b);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    this.addFace(kind);
    this.root.rotation.order = 'YXZ';
  }

  private addFace(kind: 'scout' | 'guard') {
    const head = this.bones[BONES.indexOf('head')];
    const at = (o: THREE.Object3D, x: number, y: number, z: number) => {
      o.position.set(x, y - BIND.head[0][1], z);
      head.add(o);
    };
    const dark = new THREE.MeshStandardMaterial({ color: '#17130f', roughness: 0.35 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), dark);
      eye.scale.set(1.35, 0.8, 0.7);
      at(eye, s * 0.031, 1.669, 0.105);
    }
    if (kind === 'guard') return;
    // Round survey goggles pushed up on the hood.
    const rim = new THREE.MeshStandardMaterial({ color: '#4a3b28', roughness: 0.5, metalness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: '#0e1a1c', roughness: 0.08, metalness: 0.4 });
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.007, 8, 20), rim);
      ring.rotation.x = -0.62;
      at(ring, s * 0.035, 1.753, 0.08);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.026, 20), glass);
      lens.rotation.x = -0.62;
      at(lens, s * 0.035, 1.754, 0.082);
    }
  }

  /** Uniform cloth is projected in bind space, so it never swims; changing it sweeps up the body. */
  private addWardrobe(material: THREE.MeshStandardMaterial) {
    const fabrics = Object.fromEntries(UNIFORM_IDS.map((id) => [id, fabricTexture(id)] as const)) as unknown as Record<UniformId, THREE.Texture>;
    const uniforms = { clothA: { value: fabrics.fieldcoat }, clothB: { value: fabrics.fieldcoat }, sweep: { value: 1 } };
    this.wear = { fabrics, uniforms, now: 'fieldcoat' };
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float camo;\nvarying float vCamo;\nvarying vec3 vBind;\nvarying vec3 vBindN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCamo = camo;\nvBind = position;\nvBindN = normal;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D clothA;
uniform sampler2D clothB;
uniform float sweep;
varying float vCamo;
varying vec3 vBind;
varying vec3 vBindN;
vec3 cloth(sampler2D t) {
  vec3 w = pow(abs(normalize(vBindN)), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 p = vBind * 1.75;
  return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z;
}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  float edge = vBind.y / 1.85 + 0.05 * sin(vBind.x * 40.0 + vBind.z * 31.0) * sin(vBind.y * 47.0);
  float front = sweep * 1.3 - 0.12;
  vec3 worn = mix(cloth(clothA), cloth(clothB), smoothstep(edge - 0.03, edge + 0.03, front));
  float weave = 0.94 + 0.06 * sin(vBind.y * 900.0) * sin((vBind.x + vBind.z) * 900.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, worn * weave, smoothstep(0.35, 0.65, vCamo));
}`,
        );
    };
  }

  setUniform(id: UniformId) {
    const w = this.wear;
    if (!w || w.now === id) return;
    w.uniforms.clothA.value = w.uniforms.sweep.value > 0.5 ? w.fabrics[w.now] : w.uniforms.clothA.value;
    w.uniforms.clothB.value = w.fabrics[id];
    w.uniforms.sweep.value = 0;
    w.now = id;
  }

  /** `dt` is world time and drives motion; `realDt` keeps clothing changes quick while time is slowed. */
  update(c: CharacterView, floor: Floor, dt: number, realDt = dt) {
    this.time += dt;
    if (this.wear) this.wear.uniforms.sweep.value = approach(this.wear.uniforms.sweep.value, 1, realDt / 0.45);

    const s = Math.sin(c.facing);
    const k = Math.cos(c.facing);
    // Body space: x is the body's left, z is forward.
    const local = (x: number, z: number) => ({ x: x * k - z * s, z: x * s + z * k });
    const world = (x: number, z: number) => ({ x: c.pos.x + x * k + z * s, z: c.pos.z - x * s + z * k });

    const direct = !!(c.vault || c.air || c.dive !== undefined);
    if (this.smoothY === null || Math.abs(this.smoothY - c.pos.y) > 0.8 || direct) this.smoothY = c.pos.y;
    this.smoothY = damp(this.smoothY, c.pos.y, 16, dt);
    const y = this.smoothY;
    const height = (x: number, z: number) => {
      const w = world(x, z);
      const h = floor(w.x, y + 0.55, w.z, c.pos);
      return h === null ? 0 : h - y;
    };

    const v = local(c.vel.x, c.vel.z);
    const speed = Math.hypot(v.x, v.z);
    this.speed = damp(this.speed, c.vault ? 0 : speed, 14, dt);
    const travel = speed > 0.05 ? { x: v.x / speed, z: v.z / speed } : { x: 0, z: 1 };
    if (c.reversing) Object.assign(travel, { x: 0, z: 1 });

    const turn = dt > 0 ? angleDelta(this.lastFacing, c.facing) / dt : 0;
    this.lastFacing = c.facing;
    this.lean = damp(this.lean, clamp(-turn * speed * 0.012, -0.24, 0.24), 8, dt);
    this.air = damp(this.air, c.air ? 1 : 0, 10, dt);
    this.cover = damp(this.cover, c.cover ? 1 : 0, 9, dt);
    this.lookYaw = damp(this.lookYaw, c.lookYaw, 8, dt);
    this.lookPitch = damp(this.lookPitch, c.lookPitch, 8, dt);
    this.aim = damp(this.aim, c.aiming ? 1 : 0, 13, dt);

    // Lying down, lay the whole body along the slope.
    const flat = c.vault ? 0 : smoothstep(1.2, 2, c.lowness) * (c.dive === undefined ? 1 : smoothstep(0.45, 0.8, c.dive));
    const slope = flat > 0 ? Math.atan2(height(0, -0.65) - height(0, 0.65), 1.3) * flat : 0;
    const bank = flat > 0 ? Math.atan2(height(0.3, 0) - height(-0.3, 0), 0.6) * flat : 0;
    this.tilt = damp(this.tilt, clamp(slope, -0.7, 0.7), 10, dt);
    this.bank = damp(this.bank, clamp(bank, -0.5, 0.5), 10, dt);

    let vault: PoseInput['vault'] = null;
    if (c.vault) {
      const l = local(c.vault.lip.x - c.pos.x, c.vault.lip.z - c.pos.z);
      vault = { t: c.vault.t, climbing: c.vault.climbing, lip: this.lipLocal.set(l.x, c.vault.lip.y - y, l.z) };
    }
    this.solver.solve(
      {
        lowness: c.lowness,
        speed: this.speed,
        travel,
        gait: c.gait,
        time: this.time,
        lookYaw: this.lookYaw,
        lookPitch: this.lookPitch,
        lean: this.lean,
        landing: c.landing ?? 0,
        air: this.air,
        cover: this.cover,
        dive: c.dive ?? null,
        aim: this.aim,
        sinceThrow: c.sinceThrow ?? 99,
        sincePickup: c.sincePickup ?? 99,
        vault,
        floor: height,
      },
      dt,
    );
    this.bones.forEach((b, i) => {
      b.position.copy(this.solver.pos[BONES[i]]);
      b.quaternion.copy(this.solver.rot[BONES[i]]);
    });

    const roll = c.roll ? smoothstep(0, 1, clamp01(c.roll.t)) * Math.PI * -2 * c.roll.side : 0;
    const R = 0.2; // roll about the body's long axis, not the ground
    this.root.rotation.set(this.tilt, c.facing, this.bank + roll);
    const side = Math.sin(roll) * R;
    this.root.position.set(c.pos.x + side * k, y + (1 - Math.cos(roll)) * R, c.pos.z - side * s);
  }

  /** Put something in the right hand, or empty it. */
  hold(o: THREE.Object3D | null) {
    if (this.held === o) return;
    this.held?.removeFromParent();
    this.held = o;
    if (!o) return;
    const [wrist, tip] = BIND.handR;
    o.position.set((tip[0] - wrist[0]) * 1.05, (tip[1] - wrist[1]) * 1.05, 0.045);
    this.bones[BONES.indexOf('handR')].add(o);
  }

  /** Show or hide this body on an extra render layer. */
  setLayer(layer: number, on: boolean) {
    if (on === this.layered) return;
    this.layered = on;
    this.root.traverse((o) => (on ? o.layers.enable(layer) : o.layers.disable(layer)));
  }

  /** Hide the body when the camera is pushed right up against it. */
  setNear(distance: number) {
    this.root.visible = distance > 0.5;
  }
}
