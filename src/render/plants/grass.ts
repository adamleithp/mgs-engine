import * as THREE from 'three';
import { createRng } from '../../engine/math';
import type { Level } from '../../engine/world/level';
import { Field } from './field';
import { swayingMaterial, type Wind } from './wind';

interface ClumpShape {
  blades: number;
  segments: number;
  height: number;
  width: number;
  spread: number;
  seed: number;
  base: string;
  tip: string;
  plume: string | null;
}

const TALL: ClumpShape = { blades: 9, segments: 3, height: 0.98, width: 0.026, spread: 0.26, seed: 5, base: '#6e6032', tip: '#c0a662', plume: '#d8c48c' };
const REEDS: ClumpShape = { blades: 8, segments: 3, height: 1.35, width: 0.03, spread: 0.22, seed: 9, base: '#4b5128', tip: '#8f9450', plume: '#6b4527' };
const TURF: ClumpShape = { blades: 15, segments: 2, height: 0.17, width: 0.011, spread: 0.26, seed: 6, base: '#7d7038', tip: '#a8995a', plume: null };

const fromAfar = (c: ClumpShape, blades: number): ClumpShape => ({ ...c, blades, segments: 2, width: c.width * Math.sqrt(c.blades / blades) * 1.15 });

function clump({ blades, segments, height, width, spread, seed, base, tip, plume }: ClumpShape) {
  const r = createRng(seed);
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const from = new THREE.Color(base);
  const to = new THREE.Color(tip);
  const head = plume === null ? null : new THREE.Color(plume);
  const tint = new THREE.Color();
  for (let b = 0; b < blades; b++) {
    const around = r() * 6.28;
    const out = Math.sqrt(r()) * spread;
    const x = Math.cos(around) * out;
    const z = Math.sin(around) * out;
    const face = r() * 6.28;
    const lean = (0.12 + r() * 0.4) * height;
    const leaning = r() * 6.28;
    const h = height * (0.65 + r() * 0.45);
    const w = width * (0.7 + r() * 0.6);
    const shade = 0.75 + r() * 0.4;
    const first = position.length / 3;
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const seeded = head !== null && b % 3 === 0 && t > 0.6;
      const half = w * (1 - t * 0.75) * 0.5 * (seeded ? 1.7 : 1);
      tint.copy(from).lerp(seeded ? head : to, t).multiplyScalar(shade);
      for (const side of s === segments ? [0] : [-1, 1]) {
        position.push(
          x + Math.cos(leaning) * lean * t * t + Math.cos(face) * half * side,
          h * t * (1 - 0.1 * t),
          z + Math.sin(leaning) * lean * t * t + Math.sin(face) * half * side,
        );
        color.push(tint.r, tint.g, tint.b);
      }
    }
    for (let s = 0; s < segments; s++) {
      const i = first + s * 2;
      index.push(i, i + 1, i + 2);
      if (s < segments - 1) index.push(i + 1, i + 3, i + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

type Occupied = (x: number, z: number) => boolean;

export function growGrass(level: Level, wind: Wind, occupied: Occupied): Field[] {
  const open = (density: (x: number, z: number) => number) => (x: number, z: number) => {
    const d = density(x, z);
    return d > 0 && !occupied(x, z) ? d : 0;
  };
  return [
    new Field(level, {
      near: clump(TALL),
      far: clump(fromAfar(TALL, 4)),
      farFrom: 9,
      material: swayingMaterial({ wind, stiffness: 0.07, reach: 62, thinned: true }),
      spacing: 0.36,
      seed: 21,
      reach: 62,
      sunk: 0.03,
      thinned: true,
      density: open(level.tallGrass),
    }),
    new Field(level, {
      near: clump(REEDS),
      far: clump(fromAfar(REEDS, 4)),
      farFrom: 9,
      material: swayingMaterial({ wind, stiffness: 0.05, reach: 60, thinned: true }),
      spacing: 0.42,
      seed: 23,
      reach: 60,
      sunk: 0.03,
      thinned: true,
      density: open(level.reeds),
    }),
    new Field(level, {
      near: clump(TURF),
      far: clump(fromAfar(TURF, 5)),
      farFrom: 5,
      material: swayingMaterial({ wind, stiffness: 0.12, reach: 30, thinned: true }),
      spacing: 0.44,
      seed: 22,
      reach: 30,
      sunk: 0.03,
      thinned: true,
      density: open((x, z) => {
        const w = level.ground(x, z);
        return w.grass * 0.85 + w.leaves * 0.13 + w.gravel * 0.07 + w.rock * 0.14;
      }),
    }),
  ];
}
