import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import type { Level, PlantKind } from '../engine/level';
import { createRng, lerp } from '../engine/math';
import { groundWeights, reeds, tallGrass } from '../game/valley';
import { leafTexture, needleTexture } from './patterns';
import { surfaceMaterial } from './surfaceMaterial';

/** Shared by everything that moves in the wind or parts around bodies. */
export interface PlantUniforms {
  time: THREE.IUniform<number>;
  /** xyz = position, w = radius of flattened grass. First entry is the player. */
  bodies: THREE.IUniform<THREE.Vector4[]>;
  eye: THREE.IUniform<THREE.Vector3>;
}
export const plantUniforms = (): PlantUniforms => ({
  time: { value: 0 },
  bodies: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 0)) },
  eye: { value: new THREE.Vector3() },
});

function clump(blades: number, segments: number, height: number, width: number, spread: number, seed: number, tall: boolean, green = false) {
  const r = createRng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const base = new THREE.Color(green ? '#4b5128' : tall ? '#6e6032' : '#7d7038');
  const tip = new THREE.Color(green ? '#8f9450' : tall ? '#c0a662' : '#a8995a');
  const head = new THREE.Color(green ? '#6b4527' : '#d8c48c');
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.28;
    const d = Math.sqrt(r()) * spread;
    const ox = Math.cos(a) * d;
    const oz = Math.sin(a) * d;
    const face = r() * 6.28;
    const lean = (0.12 + r() * 0.4) * height;
    const la = r() * 6.28;
    const h = height * (0.65 + r() * 0.45);
    const w = width * (0.7 + r() * 0.6);
    const first = pos.length / 3;
    const shade = 0.75 + r() * 0.4;
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const cx = ox + Math.cos(la) * lean * t * t;
      const cz = oz + Math.sin(la) * lean * t * t;
      const plume = tall && b % 3 === 0 && t > 0.7 ? 1.7 : 1;
      const hw = w * (1 - t * 0.75) * 0.5 * plume;
      const c = base.clone().lerp(plume > 1 ? head : tip, t).multiplyScalar(shade);
      for (const sgn of s === segments ? [0] : [-1, 1]) {
        pos.push(cx + Math.cos(face) * hw * sgn, h * t * (1 - 0.1 * t), cz + Math.sin(face) * hw * sgn);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let s = 0; s < segments; s++) {
      const i = first + s * 2;
      if (s === segments - 1) idx.push(i, i + 1, i + 2);
      else idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // Light grass like the ground it grows from; per-blade normals sparkle.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

function grassMaterial(u: PlantUniforms, stiffness: number, reach: number, map: THREE.Texture | null = null) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map, alphaTest: map ? 0.4 : 0 });
  m.onBeforeCompile = (s) => {
    // Leaf cards take light from the shape of the whole plant, whichever side you see.
    if (map) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    Object.assign(s.uniforms, { uTime: u.time, uBodies: u.bodies, uEye: u.eye });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec4 uBodies[6];\nuniform vec3 uEye;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
vec4 root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
float up = position.y;
// Thin out with distance instead of popping.
transformed *= 1.0 - smoothstep(${(reach * 0.75).toFixed(1)}, ${reach.toFixed(1)}, distance(root.xz, uEye.xz));
// Never let grass fill the lens, or stand between the lens and the player.
vec3 aim = uBodies[0].xyz + vec3(0.0, 0.35, 0.0) - uEye;
float along = clamp(dot(root.xyz + vec3(0.0, 0.4, 0.0) - uEye, aim) / dot(aim, aim), 0.0, 0.86);
float clear = distance(root.xz, (uEye + aim * along).xz);
${map ? 'transformed *= mix(0.4, 1.0, smoothstep(0.4, 1.5, clear));' : 'transformed.y *= mix(0.22, 1.0, smoothstep(0.3, 1.0, clear));'}`,
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
float gust = sin(uTime * 0.9 + root.x * 0.16 + root.z * 0.11) * 0.5 + 0.5;
float sway = (0.25 + gust) * sin(uTime * 2.3 + root.x * 0.9 + root.z * 0.7) * ${stiffness.toFixed(3)};
float bend = up * up;
mvPosition.x += (sway + gust * ${(stiffness * 1.6).toFixed(3)}) * bend;
mvPosition.z += sway * 0.6 * bend;
for (int i = 0; i < 6; i++) {
  vec2 away = root.xz - uBodies[i].xz;
  float d = length(away);
  float push = (1.0 - smoothstep(uBodies[i].w * 0.35, uBodies[i].w, d)) * step(abs(root.y - uBodies[i].y), 1.6);
  mvPosition.xz += away / max(d, 0.05) * push * up * 0.75;
  mvPosition.y -= push * up * 0.62;
}
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,
      );
  };
  // Each stiffness and reach is written into its own shader.
  m.customProgramCacheKey = () => `plant-${stiffness}-${reach}`;
  return m;
}

/** Scatter clumps over the map in square chunks so off-screen ones are never drawn. */
function scatter(
  level: Level,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  spacing: number,
  seed: number,
  reach: number,
  density: (x: number, z: number) => number,
  sunk = 0.03,
) {
  const group = new THREE.Group();
  const CHUNK = 14;
  const r = createRng(seed);
  const mat = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const h = level.halfSize - 3;
  for (let cx = -h; cx < h; cx += CHUNK) {
    for (let cz = -h; cz < h; cz += CHUNK) {
      const list: THREE.Matrix4[] = [];
      for (let x = cx; x < Math.min(h, cx + CHUNK); x += spacing) {
        for (let z = cz; z < Math.min(h, cz + CHUNK); z += spacing) {
          const px = x + r() * spacing;
          const pz = z + r() * spacing;
          const pick = r();
          const turn = r() * 6.28;
          const size = 0.8 + r() * 0.45;
          const d = density(px, pz);
          if (pick > d) continue;
          const k = size * lerp(0.6, 1, d);
          list.push(
            mat.compose(new THREE.Vector3(px, level.height(px, pz) - sunk, pz), q.setFromAxisAngle(up, turn), new THREE.Vector3(size, k, size)).clone(),
          );
        }
      }
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.userData.reach = reach;
      group.add(mesh);
    }
  }
  return group;
}

/** Skip whole chunks that the shader would shrink to nothing anyway. */
export function cullGrass(group: THREE.Group, eye: THREE.Vector3) {
  group.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || !o.boundingSphere) return;
    const { center, radius } = o.boundingSphere;
    o.visible = o.userData.reach === undefined || Math.hypot(center.x - eye.x, center.z - eye.z) - radius < o.userData.reach;
  });
}

const insideSolid = (level: Level) => {
  const big = level.solids.filter((s) => s.shape.type !== 'cylinder');
  return (x: number, z: number) =>
    big.some((s) => {
      const c = Math.cos(s.yaw);
      const n = Math.sin(s.yaw);
      const dx = x - s.pos.x;
      const dz = z - s.pos.z;
      if (s.shape.type === 'pipe') return Math.abs(dx * c - dz * n) < s.shape.halfLength + 0.4 && Math.abs(dx * n + dz * c) < s.shape.radius;
      if (s.shape.type === 'box') return Math.abs(dx * c - dz * n) < s.shape.hx + 0.1 && Math.abs(dx * n + dz * c) < s.shape.hz + 0.1;
      return s.shape.type === 'hull' && Math.hypot(dx, dz) < Math.abs(s.shape.points[1]) * 1.05;
    });
};

export function createGrass(level: Level, u: PlantUniforms) {
  const group = new THREE.Group();
  const solid = insideSolid(level);
  group.add(
    scatter(level, clump(9, 4, 0.98, 0.026, 0.26, 5, true), grassMaterial(u, 0.07, 62), 0.36, 21, 62, (x, z) => (solid(x, z) ? 0 : tallGrass(x, z))),
    scatter(level, clump(8, 4, 1.35, 0.03, 0.22, 9, true, true), grassMaterial(u, 0.05, 60), 0.42, 23, 60, (x, z) => (solid(x, z) ? 0 : reeds(x, z))),
    scatter(level, clump(15, 2, 0.17, 0.011, 0.26, 6, false), grassMaterial(u, 0.12, 30), 0.44, 22, 30, (x, z) => {
      const w = groundWeights(x, z);
      return solid(x, z) ? 0 : (w.grass ?? 0) * 0.85 + (w.leaves ?? 0) * 0.13 + (w.gravel ?? 0) * 0.07 + (w.rock ?? 0) * 0.14;
    }),
  );
  return group;
}

/** Leaf cards set around a mound, lit as one soft shape. */
function bushGeometry(seed: number, height: number, width: number, cards: number, tint: string) {
  const r = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const low = new THREE.Color(tint).multiplyScalar(0.5);
  const high = new THREE.Color(tint);
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * Math.PI * 2 * 3 + r();
    const out = Math.sqrt(r()) * width * 0.62;
    const w = width * (0.75 + r() * 0.4);
    const h = height * (0.6 + r() * 0.42) * (1 - (out / width) * 0.4);
    const g = new THREE.PlaneGeometry(w, h, 1, 2);
    g.translate(0, h * 0.48, 0);
    g.rotateX((out / width) * 0.75);
    g.rotateY(a + (r() - 0.5));
    g.translate(Math.sin(a) * out, 0, Math.cos(a) * out);
    parts.push(g);
  }
  const g = BufferGeometryUtils.mergeGeometries(parts);
  const p = g.attributes.position as THREE.BufferAttribute;
  const col: number[] = [];
  const nor: number[] = [];
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, p.getY(i) / height));
    const c = low.clone().lerp(high, t);
    col.push(c.r, c.g, c.b);
    n.set(p.getX(i) / width, 0.5 + t * 0.8, p.getZ(i) / width).normalize();
    nor.push(n.x, n.y, n.z);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** A shuttlecock of arching fronds. */
function fernGeometry(seed: number) {
  const r = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const len = 0.75 + r() * 0.3;
    const g = new THREE.PlaneGeometry(0.42, len, 1, 5);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) / len + 0.5;
      // Up, over and down again.
      p.setXYZ(k, p.getX(k), Math.sin(t * 2.1) * 0.5 * len, t * len * 0.85);
    }
    g.rotateY((i / 9) * Math.PI * 2 + r() * 0.4);
    parts.push(g);
  }
  const g = BufferGeometryUtils.mergeGeometries(parts);
  const p = g.attributes.position as THREE.BufferAttribute;
  const col: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.hypot(p.getX(i), p.getZ(i)));
    col.push(0.75 + t * 0.6, 0.78 + t * 0.5, 0.6 + t * 0.2);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: p.count * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

/** Bushes, ferns and seedlings from the level, plus loose stones and fallen sticks that nothing collides with. */
export function createUndergrowth(level: Level, u: PlantUniforms) {
  const group = new THREE.Group();
  const spray = leafTexture('spray');
  const PATCH = 28;
  const make: Record<Exclude<PlantKind, 'pine'>, [THREE.BufferGeometry, THREE.Material]> = {
    bramble: [bushGeometry(71, 1.25, 1.15, 26, '#e6e6a0'), grassMaterial(u, 0.028, 95, spray)],
    gorse: [bushGeometry(72, 0.95, 1, 22, '#ffe79a'), grassMaterial(u, 0.022, 96, spray)],
    fern: [fernGeometry(73), grassMaterial(u, 0.05, 55, leafTexture('frond'))],
  };
  const reach = { bramble: 95, gorse: 96, fern: 55 };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const kind of ['bramble', 'gorse', 'fern'] as const) {
    const lots = new Map<string, Level['plants']>();
    for (const p of level.plants) {
      if (p.kind !== kind) continue;
      const key = `${Math.floor(p.x / PATCH)},${Math.floor(p.z / PATCH)}`;
      lots.set(key, [...(lots.get(key) ?? []), p]);
    }
    for (const lot of lots.values()) {
      const mesh = new THREE.InstancedMesh(...make[kind], lot.length);
      lot.forEach((p, i) => {
        const turn = (p.x * 12.9 + p.z * 7.3) % 6.28;
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, level.height(p.x, p.z) - 0.05, p.z), q.setFromAxisAngle(up, turn), new THREE.Vector3(p.size, p.size, p.size)));
        const k = 0.8 + Math.abs(Math.sin(p.x * 5 + p.z * 3)) * 0.35;
        mesh.setColorAt(i, new THREE.Color(k, k, k * 0.95));
      });
      mesh.castShadow = kind !== 'fern';
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.userData.reach = reach[kind];
      group.add(mesh);
    }
  }

  const solid = insideSolid(level);
  const pebble = new THREE.IcosahedronGeometry(0.09, 0);
  pebble.scale(1.3, 0.7, 1);
  const stones = scatter(level, pebble, surfaceMaterial('rock', { size: 0.7, bump: 1 }), 0.9, 25, 45, (x, z) => {
    if (solid(x, z)) return 0;
    const w = groundWeights(x, z);
    return (w.rock ?? 0) * 0.55 + (w.mud ?? 0) * 0.28 + (w.gravel ?? 0) * 0.2 + (w.grass ?? 0) * 0.02 + (w.concrete ?? 0) * 0.02;
  }, -0.01);
  const twig = BufferGeometryUtils.mergeGeometries([
    new THREE.CylinderGeometry(0.008, 0.018, 0.9, 5).rotateZ(1.5),
    new THREE.CylinderGeometry(0.005, 0.01, 0.4, 4).rotateZ(1.2).rotateY(0.7).translate(0.2, 0.02, 0.12),
  ]);
  const sticks = scatter(level, twig, surfaceMaterial('bark', { size: 0.8 }), 1.3, 26, 34, (x, z) => (solid(x, z) ? 0 : (groundWeights(x, z).leaves ?? 0) * 0.5), -0.015);
  group.add(stones, sticks);
  return group;
}

function branchCards(seed: number) {
  const r = createRng(seed);
  const cards: THREE.BufferGeometry[] = [];
  const RINGS = 13;
  for (let ring = 0; ring < RINGS; ring++) {
    const t = ring / (RINGS - 1);
    const y = lerp(3.1, 9.2, t);
    const reach = lerp(2.45, 0.5, Math.pow(t, 0.85)) * (0.9 + r() * 0.2);
    const n = Math.round(lerp(9, 4, t));
    for (let i = 0; i < n; i++) {
      const g = new THREE.PlaneGeometry(reach * 0.95, reach, 1, 3);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const along = 0.5 - p.getY(k) / reach; // 0 at the trunk
        p.setXYZ(k, p.getX(k), -along * along * reach * 0.42 - Math.abs(p.getX(k)) * 0.22, along * reach + 0.05);
      }
      g.rotateX(0.12 - t * 0.35 + (r() - 0.5) * 0.3);
      g.rotateZ((r() - 0.5) * 0.5);
      g.rotateY(((i + r() * 0.7) / n) * 6.28 + ring * 1.9);
      g.translate(0, y + (r() - 0.5) * 0.25, 0);
      const normal = g.attributes.normal as THREE.BufferAttribute;
      const c: number[] = [];
      for (let k = 0; k < p.count; k++) {
        // Normals point away from the crown so it shades as one round mass.
        const v = new THREE.Vector3(p.getX(k), (p.getY(k) - 5) * 0.35 + 1.1, p.getZ(k)).normalize();
        normal.setXYZ(k, v.x, v.y, v.z);
        const depth = Math.min(1, Math.hypot(p.getX(k), p.getZ(k)) / 2);
        const b = lerp(0.42, 1.15, depth) * (0.85 + r() * 0.3);
        c.push(b, b, b * 0.92);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      cards.push(g);
    }
  }
  return BufferGeometryUtils.mergeGeometries(cards);
}

export function createTrees(level: Level, u: PlantUniforms) {
  const group = new THREE.Group();
  const trees = level.solids.filter((s) => s.look === 'tree');
  const trunk = new THREE.CylinderGeometry(0.05, 0.27, 9.6, 9, 6);
  trunk.translate(0, 4.4, 0);
  const tp = trunk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    const flare = Math.max(0, 0.7 - tp.getY(i)) * 0.35;
    tp.setX(i, tp.getX(i) * (1 + flare));
    tp.setZ(i, tp.getZ(i) * (1 + flare));
  }
  const needles = new THREE.MeshLambertMaterial({ map: needleTexture(), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true });
  needles.onBeforeCompile = (s) => {
    s.uniforms.uTime = u.time;
    s.fragmentShader = s.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `#include <alphatest_fragment>
// Dissolve branches that would cover the lens.
float near = smoothstep(2.2, 3.8, length(vViewPosition));
if (near < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`,
    );
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vec3 at = instanceMatrix[3].xyz;
float reach = length(position.xz);
transformed.y += sin(uTime * 1.6 + at.x + position.x * 1.3 + position.y) * 0.035 * reach;
transformed.x += sin(uTime * 0.8 + at.z) * 0.012 * position.y;`,
    );
    // Both sides of a card take light from the crown normal, not the card's own.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  const bark = surfaceMaterial('bark', { size: 1.1, bump: 2, dissolve: true });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  [3, 8].forEach((seed, variant) => {
    // Seedlings are the same tree, small and without a trunk to bump into.
    const saplings = level.plants.filter((_, i) => level.plants[i].kind === 'pine' && i % 2 === variant);
    const mine = [
      ...trees.filter((_, i) => i % 2 === variant).map((t) => {
        const c = t.shape as Extract<typeof t.shape, { type: 'cylinder' }>;
        return { x: t.pos.x, y: t.pos.y - c.halfHeight + 0.4, z: t.pos.z, scale: c.radius / 0.24, yaw: t.yaw };
      }),
      ...saplings.map((p) => ({ x: p.x, y: level.height(p.x, p.z) - 0.75 * p.size, z: p.z, scale: p.size * 0.36, yaw: p.x * 3 })),
    ];
    const crown = new THREE.InstancedMesh(branchCards(seed), needles, mine.length);
    const stems = new THREE.InstancedMesh(trunk, bark, mine.length);
    mine.forEach((t, i) => {
      const { scale } = t;
      m.compose(new THREE.Vector3(t.x, t.y, t.z), q.setFromAxisAngle(up, t.yaw), new THREE.Vector3(scale, scale, scale));
      crown.setMatrixAt(i, m);
      stems.setMatrixAt(i, m);
      const k = 0.82 + ((i * 37) % 10) / 28;
      crown.setColorAt(i, new THREE.Color(k * 1.05, k, k * 0.85));
    });
    for (const o of [crown, stems]) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      group.add(o);
    }
  });
  return group;
}
