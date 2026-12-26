import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import type { Level, PlantKind } from '../../engine/world/level';
import { surfaceMaterial } from '../surfaceMaterial';
import { frondTexture, sprayTexture } from '../textures/foliage';
import { Field } from './field';
import { bushGeometry, fernGeometry } from './geometry';
import type { Patches, Placement, Planting } from './patches';
import { swayingMaterial, type Wind } from './wind';

const PATCH = 32;

export function plantBushes(level: Level, wind: Wind, patches: Patches) {
  const leaves = sprayTexture();
  const bush = (geometry: THREE.BufferGeometry, stiffness: number, reach: number, map: THREE.Texture, castShadow: boolean): Planting => ({
    layers: [[geometry, swayingMaterial({ wind, stiffness, reach, leaves: map })]],
    patch: PATCH,
    reach,
    castShadow,
    sway: 0.3,
  });
  const kinds: Record<Exclude<PlantKind, 'pine'>, Planting> = {
    bramble: bush(bushGeometry(71, 1.25, 1.15, 22, '#e6e6a0'), 0.028, 95, leaves, true),
    gorse: bush(bushGeometry(72, 0.95, 1, 19, '#ffe79a'), 0.022, 96, leaves, true),
    fern: bush(fernGeometry(73), 0.05, 55, frondTexture(), false),
  };
  for (const kind of ['bramble', 'gorse', 'fern'] as const) {
    const plants = level.plants.filter((p) => p.kind === kind).map((p): Placement => {
      const light = 0.8 + Math.abs(Math.sin(p.x * 5 + p.z * 3)) * 0.35;
      return { x: p.x, y: level.height(p.x, p.z) - 0.05, z: p.z, yaw: p.x * 12.9 + p.z * 7.3, size: p.size, tint: [light, light, light * 0.95] };
    });
    patches.plant(plants, kinds[kind]);
  }
}

export function scatterLitter(level: Level, occupied: (x: number, z: number) => boolean): Field[] {
  const twig = BufferGeometryUtils.mergeGeometries([
    new THREE.CylinderGeometry(0.008, 0.018, 0.9, 4, 1, true).rotateZ(1.5),
    new THREE.CylinderGeometry(0.005, 0.01, 0.4, 3, 1, true).rotateZ(1.2).rotateY(0.7).translate(0.2, 0.02, 0.12),
  ]);
  return [
    new Field(level, {
      near: new THREE.IcosahedronGeometry(0.09, 0).scale(1.3, 0.7, 1),
      material: surfaceMaterial('rock', { size: 0.7, bump: 1 }),
      spacing: 0.9,
      seed: 25,
      reach: 45,
      sunk: -0.01,
      density: (x, z) => {
        const w = level.ground(x, z);
        return occupied(x, z) ? 0 : w.rock * 0.55 + w.mud * 0.28 + w.gravel * 0.2 + w.grass * 0.02 + w.concrete * 0.02;
      },
    }),
    new Field(level, {
      near: twig,
      material: surfaceMaterial('bark', { size: 0.8 }),
      spacing: 1.3,
      seed: 26,
      reach: 34,
      sunk: -0.015,
      density: (x, z) => (occupied(x, z) ? 0 : level.ground(x, z).leaves * 0.5),
    }),
  ];
}
