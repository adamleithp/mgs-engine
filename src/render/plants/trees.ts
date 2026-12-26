import * as THREE from 'three';
import type { Level } from '../../engine/world/level';
import { dissolveNear } from '../dissolve';
import { surfaceMaterial } from '../surfaceMaterial';
import { needleTexture } from '../textures/foliage';
import { crownGeometry, trunkGeometry } from './geometry';
import type { Patches, Placement } from './patches';
import { ROUND_NORMALS, type Wind } from './wind';

const PATCH = 30;
const CROWN_SEEDS = [3, 8];
const TRUNK_RADIUS = 0.24;

function needleMaterial(wind: Wind) {
  const m = new THREE.MeshLambertMaterial({ map: needleTexture(), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = wind.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vec3 at = instanceMatrix[3].xyz;
transformed.y += sin(uTime * 1.6 + at.x + position.x * 1.3 + position.y) * 0.035 * length(position.xz);
transformed.x += sin(uTime * 0.8 + at.z) * 0.012 * position.y;`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${dissolveNear(2.2, 3.8)}`)
      .replace('#include <normal_fragment_begin>', ROUND_NORMALS);
  };
  return m;
}

export function plantTrees(level: Level, wind: Wind, patches: Patches) {
  const needles = needleMaterial(wind);
  const bark = surfaceMaterial('bark', { size: 1.1, bump: 2, dissolve: true });
  const trunk = trunkGeometry();
  const all = [...grownTrees(level), ...seedlings(level)];
  CROWN_SEEDS.forEach((seed, variant) => {
    patches.plant(
      all.filter((_, i) => i % CROWN_SEEDS.length === variant),
      { layers: [[crownGeometry(seed), needles], [trunk, bark]], patch: PATCH, reach: Infinity, castShadow: true, sway: 0.5 },
    );
  });
}

const shadeOf = (i: number): Placement['tint'] => {
  const k = 0.82 + ((i * 37) % 10) / 28;
  return [k * 1.05, k, k * 0.85];
};

function grownTrees(level: Level): Placement[] {
  return level.solids.flatMap((s, i) => {
    if (s.look !== 'tree' || s.shape.type !== 'cylinder') return [];
    return [{ x: s.pos.x, y: s.pos.y - s.shape.halfHeight + 0.4, z: s.pos.z, yaw: s.yaw, size: s.shape.radius / TRUNK_RADIUS, tint: shadeOf(i) }];
  });
}

function seedlings(level: Level): Placement[] {
  return level.plants
    .filter((p) => p.kind === 'pine')
    .map((p, i) => ({ x: p.x, y: level.height(p.x, p.z) - 0.75 * p.size, z: p.z, yaw: p.x * 3, size: p.size * 0.36, tint: shadeOf(i) }));
}
