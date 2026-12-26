import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp01, createRng, damp, smoothstep } from '../../engine/math';
import type { SkeletonPose } from './skeletonIk';

const TUFTS = 88;
const GOLDEN_ANGLE = 2.39996;
const PUT_ON = 0.45;
const TAKE_OFF = 0.22;
const NOD = 0.55;
const WOOL = '#e6dcc4';
const MASK_AT = new THREE.Vector3(0, 0.02, 0.17);
const FELT = '#2b2622';

export interface SheepView {
  worn: boolean;
  time: number;
  sinceBleat: number;
}

function tinted(g: THREE.BufferGeometry, color: THREE.Color) {
  const count = g.attributes.position.count;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(data, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}

const ball = (color: string, rx: number, ry: number, rz: number, detail = 2) =>
  tinted(new THREE.IcosahedronGeometry(1, detail).scale(rx, ry, rz), new THREE.Color(color));

function fleece() {
  const r = createRng(404);
  const parts = [ball(WOOL, 0.38, 0.33, 0.58)];
  for (let i = 0; i < TUFTS; i++) {
    const y = 1 - (2 * (i + 0.5)) / TUFTS;
    if (y < -0.72) continue;
    const a = i * GOLDEN_ANGLE;
    const ring = Math.sqrt(1 - y * y);
    const size = 0.12 + r() * 0.06;
    const shade = new THREE.Color(WOOL).multiplyScalar(0.72 + 0.22 * (y * 0.5 + 0.5) + r() * 0.12);
    parts.push(
      tinted(new THREE.IcosahedronGeometry(size, 1), shade)
        .rotateY(r() * 6)
        .translate(Math.cos(a) * ring * 0.4, y * 0.33, Math.sin(a) * ring * 0.6),
    );
  }
  parts.push(ball(WOOL, 0.09, 0.13, 0.09, 1).translate(0, 0.08, -0.72));
  return BufferGeometryUtils.mergeGeometries(parts);
}

function mask() {
  const ear = (side: number) => ball(FELT, 0.15, 0.035, 0.065, 1).rotateZ(side * -0.45).translate(side * 0.24, 0.12, 0);
  const button = (side: number, size: number, color: string) => [
    ball(color, size, size, size * 0.45, 1).rotateY(side * 0.35).translate(side * 0.092, 0.155, 0.225),
    ball('#15120f', size * 0.3, size * 0.3, size * 0.5, 0).translate(side * 0.1, 0.155, 0.245),
  ];
  const curls = [-0.11, -0.04, 0.04, 0.11].map((x, i) => ball(WOOL, 0.075, 0.07, 0.08, 1).translate(x, 0.27 + (i % 2) * 0.02, 0.03));
  return BufferGeometryUtils.mergeGeometries([
    ball(FELT, 0.165, 0.2, 0.2),
    ball(FELT, 0.105, 0.1, 0.17).translate(0, 0.02, 0.2),
    ball('#c98d7c', 0.045, 0.022, 0.02, 1).translate(0, 0.055, 0.365),
    ear(1),
    ear(-1),
    ...button(1, 0.05, '#efe6cf'),
    ...button(-1, 0.034, '#b5482f'),
    ...curls,
  ]);
}

export class SheepSuit {
  readonly root = new THREE.Group();
  private readonly fleece: THREE.Mesh;
  private readonly mask: THREE.Mesh;
  private wobble = 0;

  constructor() {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    this.fleece = new THREE.Mesh(fleece(), material);
    this.mask = new THREE.Mesh(mask(), material);
    for (const m of [this.fleece, this.mask]) m.castShadow = m.receiveShadow = true;
    this.root.add(this.fleece, this.mask);
    this.root.visible = false;
  }

  update(sheep: SheepView, pose: SkeletonPose, gait: number, speed: number, dt: number) {
    const on = sheep.worn ? clamp01(sheep.time / PUT_ON) : 1 - clamp01(sheep.time / TAKE_OFF);
    this.root.visible = on > 0;
    if (!this.root.visible) return;
    const size = smoothstep(0, 0.7, on) * (1 + Math.sin(Math.PI * on) * 0.16);
    const above = (1 - smoothstep(0, 0.8, on)) * 0.55;
    this.wobble = damp(this.wobble, Math.min(1, speed) * Math.sin(gait * Math.PI * 4), 18, dt);

    const { hips, chest, head } = pose.pos;
    this.fleece.position.lerpVectors(hips, chest, 0.5);
    this.fleece.position.y += 0.07 + above + this.wobble * 0.012;
    this.fleece.rotation.set(0.1, 0, this.wobble * 0.05);
    this.fleece.scale.setScalar(size);

    const nod = sheep.sinceBleat < NOD ? Math.sin((Math.PI * sheep.sinceBleat) / NOD) : 0;
    this.mask.position.copy(head).add(MASK_AT);
    this.mask.position.y += above;
    this.mask.quaternion.copy(pose.rot.head);
    this.mask.rotateX(-0.45 * nod);
    this.mask.scale.setScalar(size);
  }
}
