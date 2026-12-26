import * as THREE from 'three';
import { byLowness } from '../engine/concealment';
import { clamp, clamp01, damp, lerp, smoothstep, TAU } from '../engine/math';
import { BIND, BONES, type Bone } from './bodyMesh';

/** What the body is doing. Filled in from the simulation each frame. */
export interface PoseInput {
  lowness: number;
  /** m/s, horizontal. */
  speed: number;
  /** Unit direction of travel in body space (x = body left, z = forward). */
  travel: { x: number; z: number };
  gait: number;
  /** Seconds, for breathing and idle sway. */
  time: number;
  /** Head turn, radians, positive to the body's left. */
  lookYaw: number;
  lookPitch: number;
  /** Sideways lean into turns. */
  lean: number;
  landing: number;
  air: number;
  cover: number;
  /** Seconds into a dive, or null. */
  dive: number | null;
  /** 0..1: arm drawn back to throw. */
  aim: number;
  /** Seconds since the last throw and the last pick-up. */
  sinceThrow: number;
  sincePickup: number;
  vault: { t: number; lip: THREE.Vector3; climbing: boolean } | null;
  /** Ground height relative to the feet at a point in body space. */
  floor(x: number, z: number): number;
}

type V = THREE.Vector3;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const bindV = (b: Bone, e: 0 | 1 = 0) => v(...BIND[b][e]);
const length = (b: Bone) => bindV(b).distanceTo(bindV(b, 1));

interface Limb {
  target: V;
  pole: V;
  /** Foot pitch, toes down positive. */
  pitch: number;
}
interface Keys {
  pelvis: V;
  hips: number;
  chest: number;
  head: number;
  sway: number;
  feet: [Limb, Limb];
  hands: [Limb, Limb];
}
const SIDES = ['L', 'R'] as const;

const limb = (): Limb => ({ target: v(), pole: v(), pitch: 0 });
const keys = (): Keys => ({ pelvis: v(), hips: 0, chest: 0, head: 0, sway: 0, feet: [limb(), limb()], hands: [limb(), limb()] });

function basis(dir: V, hinge: V, out: THREE.Matrix4) {
  return out.makeBasis(dir, hinge, v().crossVectors(dir, hinge));
}

/** Turns body state into bone transforms with two-bone IK. Stances are blended as targets, so any mix is valid. */
export class PoseSolver {
  readonly pos = Object.fromEntries(BONES.map((b) => [b, v()])) as Record<Bone, V>;
  readonly rot = Object.fromEntries(BONES.map((b) => [b, new THREE.Quaternion()])) as Record<Bone, THREE.Quaternion>;
  private readonly bindBasis = new Map<Bone, THREE.Matrix4>();
  private readonly stand = keys();
  private readonly crouch = keys();
  private readonly prone = keys();
  private readonly wallStand = keys();
  private readonly wallCrouch = keys();
  private readonly mix = keys();
  private readonly footLift = [0, 0];
  private pelvisDrop = 0;

  constructor() {
    for (const s of SIDES) {
      for (const [a, b, pole] of [[`thigh${s}`, `shin${s}`, v(0, 0, 1)], [`upperArm${s}`, `foreArm${s}`, v(0, 0, -1)]] as [Bone, Bone, V][]) {
        const whole = bindV(b, 1).sub(bindV(a)).normalize();
        const hinge = v().crossVectors(whole, pole).normalize();
        for (const bone of [a, b]) {
          const dir = bindV(bone, 1).sub(bindV(bone)).normalize();
          const h = hinge.clone().addScaledVector(dir, -hinge.dot(dir)).normalize();
          this.bindBasis.set(bone, basis(dir, h, new THREE.Matrix4()).transpose());
        }
      }
    }
  }

  solve(i: PoseInput, dt: number) {
    const wProne = smoothstep(1, 2, i.lowness);
    const wCrouch = smoothstep(0, 1, i.lowness) * (1 - wProne);
    const wStand = 1 - wCrouch - wProne;
    this.standKeys(i);
    this.crouchKeys(i);
    this.proneKeys(i);
    if (i.cover > 0) this.coverKeys(i);
    const open = 1 - i.cover;
    this.blend([
      [this.stand, wStand * open], [this.crouch, wCrouch * open], [this.prone, wProne],
      [this.wallStand, wStand * i.cover], [this.wallCrouch, wCrouch * i.cover],
    ]);
    const m = this.mix;

    // Getting down or up passes through a low, hands-first shape instead of a straight slide.
    const between = Math.sin(Math.PI * clamp01(i.lowness - 1)) * (i.lowness > 1 ? 1 : 0);
    m.pelvis.y += between * 0.07;
    m.pelvis.y -= i.landing * 0.26;
    m.chest += i.landing * 0.35;

    this.groundFeet(i, 1 - wProne, dt);
    if (i.air > 0) this.airborne(i);
    this.pickingUp(i);
    if (i.dive !== null) this.diving(i.dive);
    if (i.vault) this.vaulting(i.vault);
    // Lying down, prop up on the chest to get the arm free.
    const armed = Math.max(i.aim, this.followThrough(i));
    m.chest = lerp(m.chest, m.chest * 0.55, armed);
    m.head = lerp(m.head, 0.05, armed * wProne);
    this.assemble(i, wProne);
  }

  // ------------------------------------------------------------ stances

  /** One leg's cycle: `s` runs front to back while planted, then swings through. */
  private stride(phase: number, duty: number, reach: number, lift: number) {
    const p = ((phase % 1) + 1) % 1;
    if (p < duty) {
      const t = p / duty;
      return { along: lerp(reach, -reach, t), up: 0, toe: smoothstep(0.65, 1, t) * 0.75 - (1 - smoothstep(0, 0.18, t)) * 0.28, planted: 1 };
    }
    const t = (p - duty) / (1 - duty);
    const s = t * t * (3 - 2 * t);
    return {
      along: lerp(-reach, reach, s),
      up: Math.sin(Math.PI * Math.pow(t, 0.75)) * lift,
      toe: lerp(0.75, -0.28, smoothstep(0.1, 0.8, t)),
      planted: 0,
    };
  }

  private standKeys(i: PoseInput) {
    const k = this.stand;
    const run = smoothstep(2, 5.6, i.speed);
    const go = smoothstep(0.05, 0.7, i.speed);
    const cycle = 0.75 + 0.475 * i.speed;
    // Time on the ground shrinks as strides outgrow the legs. That is what keeps feet from skating.
    const duty = Math.min(lerp(0.6, 0.4, run), 1 / cycle);
    const reach = ((cycle * duty) / 2) * go;
    const wave = i.gait * TAU;
    const breath = Math.sin(i.time * 1.7) * 0.004;
    k.pelvis.set(0, 0.925 - 0.035 * go + breath + Math.cos(wave * 2 + 0.5) * lerp(0.014, 0.036, run) * go, -0.01);
    k.hips = lerp(0.03, 0.06, go) + run * 0.2;
    k.chest = lerp(0.04, 0.1, go) + run * 0.3;
    k.head = lerp(0.02, 0.05, go);
    k.sway = Math.sin(wave) * lerp(0.1, 0.24, run) * go;
    SIDES.forEach((_, n) => {
      const side = n === 0 ? 1 : -1;
      const s = this.stride(i.gait + (n === 0 ? 0 : 0.5), duty, reach, lerp(0.09, 0.3, run) * go);
      const idleZ = n === 0 ? 0.07 : -0.08;
      const f = k.feet[n];
      f.target.set(side * lerp(0.13, 0.085, go) + i.travel.x * s.along, 0.09 + s.up + Math.max(0, s.toe) * 0.1 * go, i.travel.z * s.along + idleZ * (1 - go));
      f.pitch = s.toe * go * Math.max(0, i.travel.z);
      f.pole.set(side * 0.12, 0.1, 1);
      const swing = -Math.cos((i.gait + (n === 0 ? 0 : 0.5)) * TAU) * go;
      const h = k.hands[n];
      const hang = v(side * 0.265, 0.84 + breath, 0.05 + swing * 0.2);
      const pump = v(side * lerp(0.27, 0.2, clamp01(swing)), 1.1 + swing * 0.13, 0.17 + swing * 0.29);
      h.target.copy(hang).lerp(pump, run);
      h.pole.set(side * 0.35, -0.2, -1);
    });
  }

  private crouchKeys(i: PoseInput) {
    const k = this.crouch;
    const fast = smoothstep(1.9, 3.3, i.speed);
    const go = smoothstep(0.05, 0.6, i.speed);
    const cycle = 0.6 + 0.45 * i.speed;
    const duty = lerp(0.64, 0.46, fast);
    const reach = Math.min(0.46, (cycle * duty) / 2) * go;
    const wave = i.gait * TAU;
    const breath = Math.sin(i.time * 1.5) * 0.005;
    k.pelvis.set(0, lerp(0.44, 0.585, go) + breath + Math.cos(wave * 2 + 0.6) * 0.014 * go, lerp(-0.1, -0.13, go));
    k.hips = lerp(0.32, 0.52, go);
    k.chest = lerp(0.42, 0.78, go);
    k.head = lerp(0.06, 0.02, go);
    k.sway = Math.sin(wave) * 0.12 * go;
    SIDES.forEach((_, n) => {
      const side = n === 0 ? 1 : -1;
      const s = this.stride(i.gait + (n === 0 ? 0 : 0.5), duty, reach, 0.12 * go);
      const f = k.feet[n];
      // At rest: left foot forward, right knee down.
      const rest = n === 0 ? v(0.15, 0.09, 0.2) : v(-0.12, 0.17, -0.42);
      const step = v(side * 0.13 + i.travel.x * s.along, 0.09 + s.up + Math.max(0, s.toe) * 0.08, i.travel.z * s.along);
      f.target.copy(rest).lerp(step, go);
      f.pitch = lerp(n === 0 ? 0 : 1.05, s.toe * Math.max(0, i.travel.z), go);
      f.pole.set(side * 0.3, 0.1, 1);
      const swing = -Math.cos((i.gait + (n === 0 ? 0 : 0.5)) * TAU) * go;
      const h = k.hands[n];
      const idle = n === 0 ? v(0.17, 0.56, 0.24) : v(-0.17, 0.42, 0.2);
      h.target.copy(idle).lerp(v(side * 0.21, 0.62 + swing * 0.05, 0.36 + swing * 0.14), go);
      h.pole.set(side * 0.8, -0.35, -0.7);
    });
  }

  /**
   * Back pressed to a wall. Everything stays in front of the shoulders: feet flat and a little forward,
   * knees bent, palms feeling the wall. Moving is a side-step that closes and opens, never crossing.
   */
  private coverKeys(i: PoseInput) {
    const go = smoothstep(0.05, 0.5, i.speed);
    const way = Math.sign(i.travel.x) || 1;
    const breath = Math.sin(i.time * 1.5) * 0.005;
    const set = (k: Keys, low: boolean) => {
      const bob = Math.sin(i.gait * TAU * 2) * 0.012 * go;
      k.pelvis.set(way * 0.02 * go, (low ? 0.4 : 0.87) + breath + bob, low ? -0.07 : -0.1);
      k.hips = low ? 0.02 : -0.03;
      k.chest = low ? 0.12 : -0.02;
      k.head = low ? 0.06 : 0.03;
      k.sway = 0;
      SIDES.forEach((_, n) => {
        const side = n === 0 ? 1 : -1;
        const s = this.stride(i.gait + (n === 0 ? 0 : 0.5), 0.6, 1, low ? 0.07 : 0.09);
        const spread = low ? 0.2 : 0.17;
        const f = k.feet[n];
        f.target.set(side * spread + way * s.along * 0.13 * go, 0.09 + s.up * go, low ? (n === 0 ? 0.3 : 0.2) : n === 0 ? 0.13 : 0.06);
        f.pitch = 0;
        f.pole.set(side * (low ? 0.5 : 0.25), low ? 0.7 : 0.1, 1);
        const h = k.hands[n];
        if (low) {
          // One hand on the wall beside the hip, the other resting on the knee.
          h.target.set(side * (n === 0 ? 0.24 : 0.36), n === 0 ? 0.6 : 0.42, n === 0 ? 0.3 : -0.12 + 0.03 * go);
          h.pole.set(side, -0.4, n === 0 ? -0.4 : 0.3);
        } else {
          h.target.set(side * 0.34, 0.88 + side * 0.02, -0.12);
          h.pole.set(side * 0.8, -0.2, -0.5);
        }
      });
    };
    set(this.wallStand, false);
    set(this.wallCrouch, true);
  }

  private proneKeys(i: PoseInput) {
    const k = this.prone;
    const go = smoothstep(0.03, 0.3, i.speed);
    const wave = i.gait * TAU;
    const breath = Math.sin(i.time * 1.4) * 0.004;
    k.pelvis.set(Math.sin(wave) * 0.025 * go, 0.155 + breath, -0.06);
    k.hips = 1.54;
    k.chest = 1.3;
    k.head = 0.42;
    k.sway = Math.sin(wave) * 0.2 * go;
    SIDES.forEach((_, n) => {
      const side = n === 0 ? 1 : -1;
      const c = Math.cos((i.gait + (n === 0 ? 0 : 0.5)) * TAU); // 1 = knee drawn up
      const f = k.feet[n];
      const draw = (0.5 + 0.5 * c) * go;
      f.target.set(side * (0.15 + 0.12 * draw), 0.075, -0.88 + 0.36 * draw);
      f.pitch = 1.35 - 0.3 * draw;
      f.pole.set(side, 0.12, 0.25);
      const h = k.hands[n];
      const pull = -c * go; // opposite hand reaches as the knee comes up
      h.target.set(side * (0.17 + 0.03 * pull), 0.045 + Math.max(0, Math.sin((i.gait + (n === 0 ? 0.5 : 0)) * TAU)) * 0.05 * go, 0.66 + 0.16 * pull);
      h.pole.set(side * 1, -0.15, -0.5);
    });
  }

  private blend(list: [Keys, number][]) {
    const m = this.mix;
    m.pelvis.set(0, 0, 0);
    m.hips = m.chest = m.head = m.sway = 0;
    for (const l of [...m.feet, ...m.hands]) {
      l.target.set(0, 0, 0);
      l.pole.set(0, 0, 0);
      l.pitch = 0;
    }
    for (const [k, w] of list) {
      if (w === 0) continue;
      m.pelvis.addScaledVector(k.pelvis, w);
      m.hips += k.hips * w;
      m.chest += k.chest * w;
      m.head += k.head * w;
      m.sway += k.sway * w;
      for (const part of ['feet', 'hands'] as const) {
        for (const n of [0, 1]) {
          const to = m[part][n];
          to.target.addScaledVector(k[part][n].target, w);
          to.pole.addScaledVector(k[part][n].pole, w);
          to.pitch += k[part][n].pitch * w;
        }
      }
    }
  }

  // ------------------------------------------------------------ adjustments

  /** Rest each foot on the actual ground, and lower the hips so the lower leg can reach. */
  private groundFeet(i: PoseInput, weight: number, dt: number) {
    let lowest = 0;
    const active = weight * (1 - i.air) * (i.vault ? 0 : 1);
    this.mix.feet.forEach((f, n) => {
      const h = active > 0.01 ? clamp(i.floor(f.target.x, f.target.z), -0.4, 0.4) * active : 0;
      this.footLift[n] = damp(this.footLift[n], h, 18, dt);
      f.target.y += this.footLift[n];
      lowest = Math.min(lowest, this.footLift[n]);
    });
    this.pelvisDrop = damp(this.pelvisDrop, lowest * 0.85, 12, dt);
    this.mix.pelvis.y += this.pelvisDrop;
  }

  private airborne(i: PoseInput) {
    const m = this.mix;
    const w = i.air;
    m.feet.forEach((f, n) => {
      f.target.lerp(v(n ? -0.13 : 0.13, n ? 0.34 : 0.2, n ? -0.2 : 0.16), w);
      f.pitch = lerp(f.pitch, 0.4, w);
    });
    m.hands.forEach((h, n) => h.target.lerp(v(n ? -0.45 : 0.45, 1.2, 0.12), w));
  }

  /**
   * A leap in four beats: drive off the back leg, stretch out flat, tip head-down, then hit chest first
   * with the legs flopping after. `t` is seconds since take-off.
   */
  private diving(t: number) {
    const m = this.mix;
    const w = smoothstep(0, 0.08, t) * (1 - smoothstep(0.72, 0.95, t));
    const stretch = smoothstep(0.02, 0.22, t);
    const tip = smoothstep(0.2, 0.44, t);
    const land = smoothstep(0.42, 0.54, t);
    const flop = Math.sin(Math.PI * clamp01((t - 0.44) / 0.3));
    m.pelvis.lerp(v(0, lerp(lerp(lerp(0.82, 0.56, stretch), 0.44, tip), 0.16, land) + flop * 0.05, lerp(0, -0.06, land)), w);
    m.hips = lerp(m.hips, lerp(lerp(0.75, 1.32, stretch), 1.72, tip) - land * 0.2, w);
    m.chest = lerp(m.chest, lerp(lerp(0.85, 1.12, stretch), 1.62, tip) - land * 0.36, w);
    m.head = lerp(m.head, lerp(lerp(0.4, 0.35, stretch), 0.8, tip) - land * 0.45, w);
    const pelvis = m.pelvis;
    m.feet.forEach((f, n) => {
      const side = n === 0 ? 1 : -1;
      // The right leg pushes off last and trails lower.
      const push = n === 0 ? v(0.12, pelvis.y - 0.45, 0.1) : v(-0.1, 0.12, -0.42);
      const trail = v(side * 0.15, pelvis.y + (n === 0 ? 0.2 : 0.02) + tip * 0.14, n === 0 ? -0.66 : -0.8);
      const down = v(side * 0.19, 0.08 + flop * (n === 0 ? 0.34 : 0.22), -0.84 + flop * 0.14);
      f.target.lerp(push.lerp(trail, stretch).lerp(down, land), w);
      f.pitch = lerp(f.pitch, 1.3, w * stretch);
      f.pole.lerp(v(side * 0.35, -1, 0.3), w * (1 - land));
    });
    m.hands.forEach((h, n) => {
      const side = n === 0 ? 1 : -1;
      const swing = v(side * 0.28, pelvis.y + 0.5, 0.35);
      const reach = v(side * 0.16, pelvis.y + lerp(0.34, -0.1, tip), 1.08);
      const brace = v(side * 0.27, 0.05, 0.62);
      h.target.lerp(swing.lerp(reach, stretch).lerp(brace, land), w);
      h.pole.lerp(v(side, -0.4, -0.3), w);
    });
  }

  private vaulting(a: NonNullable<PoseInput['vault']>) {
    const m = this.mix;
    const { t, lip } = a;
    const grab = smoothstep(0, 0.14, t) * (1 - smoothstep(a.climbing ? 0.72 : 0.6, a.climbing ? 0.92 : 0.82, t));
    const tuck = Math.sin(Math.PI * smoothstep(0.1, 0.95, t));
    if (a.climbing) {
      const hang = grab * (1 - smoothstep(0.35, 0.65, t));
      m.pelvis.lerp(v(0, 0.86, -0.16), hang);
      m.chest = lerp(m.chest, 0.2, hang);
      const over = Math.sin(Math.PI * smoothstep(0.4, 1, t));
      m.pelvis.lerp(v(0, 0.6, -0.12), over);
      m.hips = lerp(m.hips, 0.7, over);
      m.chest = lerp(m.chest, 1, over);
      m.feet[0].target.lerp(v(0.14, 0.28, 0.12), over);
      m.feet[1].target.lerp(v(-0.12, 0.1, -0.3), over);
    } else {
      m.pelvis.lerp(v(0, 0.66, -0.02), tuck);
      m.hips = lerp(m.hips, 0.62, tuck);
      m.chest = lerp(m.chest, 0.8, tuck);
      m.feet[0].target.lerp(v(0.2, 0.3, 0.38), tuck);
      m.feet[1].target.lerp(v(-0.02, 0.24, -0.24), tuck);
      m.feet[1].pitch = lerp(m.feet[1].pitch, 0.8, tuck);
    }
    m.hands.forEach((h, n) => {
      const side = n ? -1 : 1;
      h.target.lerp(v(lip.x + side * 0.2, lip.y + 0.05, lip.z), grab);
      if (a.climbing) h.pole.lerp(v(side * 0.7, -0.6, -0.4), grab);
    });
  }

  /** How much the arm still belongs to the throw after letting go. */
  private followThrough(i: PoseInput) {
    return 1 - smoothstep(0.3, 0.6, i.sinceThrow);
  }

  private pickingUp(i: PoseInput) {
    const w = i.sincePickup < 0.5 ? Math.sin(Math.PI * clamp01(i.sincePickup / 0.5)) : 0;
    if (w === 0) return;
    const m = this.mix;
    const upright = 1 - smoothstep(1, 2, i.lowness);
    m.pelvis.y = lerp(m.pelvis.y, Math.min(m.pelvis.y, 0.55), w * upright);
    m.chest += w * 0.55 * upright;
    m.hands[1].target.lerp(v(-0.12, 0.08, lerp(0.7, 0.46, upright)), w);
  }

  // ------------------------------------------------------------ bones

  private assemble(i: PoseInput, wProne: number) {
    const m = this.mix;
    const { pos, rot } = this;
    const q = (pitch: number, yaw: number, roll: number, out: THREE.Quaternion) =>
      out.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
    // Lying down, the body's long axis is horizontal, so sway becomes a roll around it.
    const upright = 1 - wProne;
    q(m.hips, m.sway * 0.55 * upright, i.lean * 0.5 * upright + m.sway * 0.5 * wProne, rot.hips);
    q(lerp(m.hips, m.chest, 0.5), 0, i.lean * upright, rot.spine);
    // Winding up turns the throwing shoulder back; letting go whips it through.
    const thrown = this.followThrough(i);
    const twist = -0.6 * i.aim * (1 - thrown) + lerp(-0.6, 0.5, smoothstep(0, 0.16, i.sinceThrow)) * thrown;
    q(m.chest, -m.sway * upright + twist * lerp(1, 0.45, wProne), i.lean * upright - m.sway * 0.35 * wProne, rot.chest);
    const lookYaw = clamp(i.lookYaw, -1.25, 1.25);
    const headPitch = m.head + clamp(i.lookPitch, -0.6, 0.5);
    q(lerp(m.chest, headPitch, 0.55), lookYaw * 0.45, 0, rot.neck);
    q(headPitch, lookYaw, i.lean * 0.3, rot.head);

    pos.hips.copy(m.pelvis);
    this.chain('spine', 'hips');
    this.chain('chest', 'spine');
    this.chain('neck', 'chest');
    this.chain('head', 'neck');

    SIDES.forEach((s, n) => {
      const f = m.feet[n];
      this.leg(`thigh${s}`, `shin${s}`, `foot${s}`, f, n === 0 ? 0.12 : -0.12);
      const h = m.hands[n];
      this.throwingArm(i, n, h);
      this.arm(`upperArm${s}`, `foreArm${s}`, `hand${s}`, h);
    });
  }

  /** Place a bone where its parent carries it. */
  private chain(b: Bone, parent: Bone) {
    this.pos[b].copy(bindV(b)).sub(bindV(parent)).applyQuaternion(this.rot[parent]).add(this.pos[parent]);
  }

  /** Hands of a throw, placed from the shoulders so it works standing, crouched or lying down. */
  private throwingArm(i: PoseInput, n: number, h: Limb) {
    const thrown = this.followThrough(i);
    const w = Math.max(i.aim, thrown);
    if (w < 0.01) return;
    const side = n === 0 ? 1 : -1;
    this.chain(`upperArm${SIDES[n]}`, 'chest');
    const shoulder = this.pos[`upperArm${SIDES[n]}`];
    const back = n === 0 ? v(-0.02, 0.0, 0.46) : v(-0.17, 0.2, -0.2);
    if (thrown > 0) {
      const t = i.sinceThrow;
      const through = n === 0 ? v(0.12, -0.32, 0.12) : v(0.02, 0.2, 0.5).lerp(v(0.24, -0.34, 0.34), smoothstep(0.14, 0.34, t));
      back.lerp(through, smoothstep(0.02, n === 0 ? 0.3 : 0.13, t));
    }
    const target = back.add(shoulder);
    target.y = Math.max(target.y, 0.06);
    h.target.lerp(target, w);
    h.pole.lerp(v(side * 0.8, n === 0 ? -0.6 : -0.15, n === 0 ? -0.2 : -0.6), w);
  }

  private leg(a: Bone, b: Bone, end: Bone, l: Limb, turnout: number) {
    this.chain(a, 'hips');
    this.twoBone(a, b, l);
    this.pos[end].copy(this.endPoint);
    this.rot[end].setFromEuler(new THREE.Euler(l.pitch, turnout, 0, 'YXZ'));
  }

  private arm(a: Bone, b: Bone, end: Bone, l: Limb) {
    this.chain(a, 'chest');
    this.twoBone(a, b, l);
    this.pos[end].copy(this.endPoint);
    this.rot[end].copy(this.rot[b]);
  }

  private readonly endPoint = v();

  private twoBone(a: Bone, b: Bone, l: Limb) {
    const l1 = length(a);
    const l2 = length(b);
    const start = this.pos[a];
    const reach = v().subVectors(l.target, start);
    const d = clamp(reach.length(), Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.9985);
    const dir = reach.normalize();
    const hinge = v().crossVectors(dir, l.pole);
    if (hinge.lengthSq() < 1e-6) hinge.set(-1, 0, 0);
    hinge.normalize();
    const bendDir = v().crossVectors(hinge, dir).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const sin = Math.sqrt(1 - cos * cos);
    const upper = dir.clone().multiplyScalar(cos).addScaledVector(bendDir, sin);
    this.pos[b].copy(start).addScaledVector(upper, l1);
    this.endPoint.copy(start).addScaledVector(dir, d);
    const lower = v().subVectors(this.endPoint, this.pos[b]).normalize();
    this.aim(a, upper, hinge);
    this.aim(b, lower, hinge);
  }

  private aim(b: Bone, dir: V, hinge: V) {
    const m = basis(dir, hinge, new THREE.Matrix4()).multiply(this.bindBasis.get(b)!);
    this.rot[b].setFromRotationMatrix(m);
  }
}

/** Camera height above the feet for a stance. */
export const eyeLine = (lowness: number) => byLowness(lowness, [1.5, 1.0, 0.5]);
