import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EACH_WAY, lathe, merge, type PropKit } from './kit';

export function rock(kit: PropKit) {
  const { points } = kit.shape('hull');
  const corners: THREE.Vector3[] = [];
  for (let i = 0; i < points.length; i += 3) corners.push(new THREE.Vector3().fromArray(points, i));
  kit.add('rock', new ConvexGeometry(corners));
}

export function log(kit: PropKit) {
  const { radius, halfHeight } = kit.shape('cylinder');
  const r = kit.random;
  kit.add('bark', lathe(radius * 0.88, radius, halfHeight * 2, 14, 5).rotateZ(Math.PI / 2));
  for (let i = 0; i < 3; i++) {
    const along = (r() - 0.5) * halfHeight * 1.5;
    kit.add('bark', lathe(0.03, 0.05, 0.35, 6).rotateZ((r() - 0.5) * 1.2).rotateX((r() - 0.5) * 1.6), along, radius * 0.9);
  }
}

export function stump(kit: PropKit) {
  const { radius, halfHeight } = kit.shape('cylinder');
  kit.add('bark', lathe(radius, radius * 1.35, halfHeight * 2, 13));
  kit.add('cutWood', lathe(radius * 0.93, radius * 0.93, 0.02, 13), 0, halfHeight + 0.005);
}

export function snag(kit: PropKit) {
  const { radius, halfHeight } = kit.shape('cylinder');
  const r = kit.random;
  kit.add('deadwood', lathe(0.06, radius * 1.25, halfHeight * 2, 9));
  for (let i = 0; i < 9; i++) {
    const yaw = r() * 6.28;
    const length = 0.5 + r() * 1.1;
    const y = halfHeight * (r() - 0.1);
    kit.add('deadwood', lathe(0.012, 0.045, length, 6).translate(0, length / 2, 0).rotateZ(0.7 + r() * 0.6).rotateY(yaw), 0, y);
  }
}

export function well(kit: PropKit) {
  const { radius, halfHeight } = kit.shape('cylinder');
  const r = kit.random;
  const stones: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 6; row++) {
    for (let i = 0; i < 12; i++) {
      stones.push(
        new RoundedBoxGeometry(0.42, 0.23, 0.26, 1, 0.04)
          .translate(0, 0, radius - 0.1)
          .rotateY(((i + (row % 2) / 2) / 12) * 6.283 + (r() - 0.5) * 0.05)
          .translate(0, halfHeight - 0.1 - row * 0.23, 0),
      );
    }
  }
  kit.add('stones', merge(stones));
  kit.add('black', lathe(radius - 0.2, radius - 0.2, 0.02, 18), 0, halfHeight - 0.35);
  kit.add('timber', lathe(radius - 0.02, radius - 0.02, 0.05, 7).scale(0.6, 1, 1.02), 0, halfHeight - 0.02);
}

const PIPE_SIDES = 28;

interface PipeLook {
  outer: 'bark' | 'concrete';
  inner: 'hollow' | 'darkConcrete';
  rim: 'cutWood' | 'concrete';
  ragged(angle: number): number;
  wobble(x: number, angle: number): number;
}

function pipe(kit: PropKit, look: PipeLook) {
  const { halfLength, radius, thickness } = kit.shape('pipe');
  const tube = (r: number, roughness: number) => {
    const g = lathe(r, r, halfLength * 2, PIPE_SIDES, 8, true).rotateZ(Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const angle = Math.atan2(p.getY(i), p.getZ(i));
      const x = p.getX(i);
      const end = Math.abs(x) > halfLength * 0.99 ? look.ragged(angle) : 1;
      const k = 1 + look.wobble(x, angle) * roughness;
      p.setXYZ(i, x * end, p.getY(i) * k, p.getZ(i) * k);
    }
    return g;
  };
  const outer = tube(radius, 1);
  outer.computeVertexNormals();
  kit.add(look.outer, outer);
  kit.add(look.inner, insideOut(tube(radius - thickness, 0.6)));
  for (const end of EACH_WAY) {
    const rim = new THREE.RingGeometry(radius - thickness, radius, PIPE_SIDES).rotateY((end * Math.PI) / 2);
    const p = rim.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, end * halfLength * look.ragged(Math.atan2(p.getY(i), p.getZ(i))));
    kit.add(look.rim, rim);
  }
}

function insideOut(g: THREE.BufferGeometry) {
  const index = g.index!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  g.computeVertexNormals();
  return g;
}

export function hollowLog(kit: PropKit) {
  const { yaw } = kit.solid;
  const { halfLength, radius } = kit.shape('pipe');
  const r = kit.random;
  pipe(kit, {
    outer: 'bark',
    inner: 'hollow',
    rim: 'cutWood',
    ragged: (a) => 1 + Math.sin(a * 5 + yaw) * 0.045 + Math.sin(a * 11) * 0.02,
    wobble: (x, a) => Math.sin(a * 3 + x * 0.9) * 0.03 + Math.sin(a * 7 + x * 2.1) * 0.015,
  });
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + r() * 2.1;
    const along = (r() - 0.5) * halfLength * 1.5;
    const out = radius + 0.18;
    kit.add('bark', lathe(0.05, 0.11, 0.6, 7).rotateZ((r() - 0.5) * 0.7).rotateX(Math.PI / 2 - a), along, Math.sin(a) * out, Math.cos(a) * out);
  }
}

export function drain(kit: PropKit) {
  const { halfLength, radius } = kit.shape('pipe');
  pipe(kit, { outer: 'concrete', inner: 'darkConcrete', rim: 'concrete', ragged: () => 1, wobble: () => 0 });
  for (const end of EACH_WAY) {
    kit.add('concrete', new THREE.TorusGeometry(radius, 0.045, 8, PIPE_SIDES).rotateY(Math.PI / 2), end * (halfLength - 0.12));
  }
}
