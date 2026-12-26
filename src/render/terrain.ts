import * as THREE from 'three';
import type { Level } from '../engine/level';
import { clamp01, fbm2 } from '../engine/math';
import { groundWeights } from '../game/valley';
import { surfaces } from './surfaceMaterial';

/** Ground weights baked to two textures, so the shader and the simulation agree on what is where. */
function weightTextures(level: Level, size: number) {
  const a = new Uint8Array(size * size * 4);
  const b = new Uint8Array(size * size * 4);
  const h = level.halfSize;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size) * 2 * h - h;
      const z = ((j + 0.5) / size) * 2 * h - h;
      const w = groundWeights(x, z);
      const k = (j * size + i) * 4;
      a[k] = (w.grass ?? 0) * 255;
      a[k + 1] = (w.leaves ?? 0) * 255;
      a[k + 2] = (w.mud ?? 0) * 255;
      a[k + 3] = (w.gravel ?? 0) * 255;
      b[k] = (w.rock ?? 0) * 255;
      b[k + 1] = (w.concrete ?? 0) * 255;
      b[k + 2] = clamp01(level.foliage(x, z)) * 255;
      b[k + 3] = 255;
    }
  }
  return [a, b].map((d) => {
    const t = new THREE.DataTexture(d, size, size);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  });
}

function sheet(half: number, cells: number, y: (x: number, z: number) => number) {
  const g = new THREE.PlaneGeometry(half * 2, half * 2, cells, cells);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, y(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}

export function createTerrain(level: Level) {
  const group = new THREE.Group();
  const [wa, wb] = weightTextures(level, 560);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { layers: { value: surfaces().color }, slopes: { value: surfaces().slope }, wa: { value: wa }, wb: { value: wb }, half0: { value: level.halfSize } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying float vUp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvUp = normal.y;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray layers;
uniform sampler2DArray slopes;
uniform sampler2D wa;
uniform sampler2D wb;
uniform float half0;
varying vec3 vWorld;
varying float vUp;
// Two scales, one turned, so the tile never shows.
vec4 ground(float layer, float scale) {
  vec2 p = vWorld.xz * scale;
  vec4 a = texture(layers, vec3(p, layer));
  vec4 b = texture(layers, vec3(mat2(0.80, -0.60, 0.60, 0.80) * p * 0.27 + 0.37, layer));
  return vec4(a.rgb * (0.62 + 0.86 * b.a), a.a * 0.7 + b.a * 0.3);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 uvw = clamp((vWorld.xz + half0) / (2.0 * half0), 0.001, 0.999);
vec4 A = texture2D(wa, uvw);
vec4 B = texture2D(wb, uvw);
float outside = smoothstep(half0 - 11.0, half0, max(abs(vWorld.x), abs(vWorld.z)));
A = mix(A, vec4(0.35, 0.65, 0.0, 0.0), outside);
B = mix(B, vec4(0.0), outside);
// Bare rock wherever it is too steep to stand.
float cliff = smoothstep(0.84, 0.66, vUp);
A *= 1.0 - cliff;
B.x = max(B.x, cliff);
float w[6] = float[6](A.x, A.y, A.z, A.w, B.x, B.y);
float size[6] = float[6](0.36, 0.42, 0.3, 0.85, 0.22, 0.3);
vec2 tilt = vec2(0.0);
vec4 sum = vec4(0.0);
float total = 0.0;
for (int i = 0; i < 6; i++) {
  if (w[i] < 0.01) continue;
  vec4 t = ground(float(i), size[i]);
  float k = w[i] * (0.15 + t.a) * w[i];
  sum += t * k;
  tilt += (texture(slopes, vec3(vWorld.xz * size[i], float(i))).rg - 0.5) * k;
  total += k;
}
sum /= max(total, 1e-4);
tilt /= max(total, 1e-4);
float broad = texture(layers, vec3(vWorld.xz * 0.021, 2.0)).a;
float slab = 0.0;
if (B.y > 0.5) {
  vec2 j = abs(fract(vWorld.xz / 3.6) - 0.5);
  slab = smoothstep(0.492, 0.497, max(j.x, j.y));
}
diffuseColor.rgb = sum.rgb * mix(0.72, 1.3, broad) * (1.0 - 0.45 * slab) * (1.0 - 0.3 * B.z);
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.78, 0.76), A.z);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.5, A.z * smoothstep(0.55, 0.3, sum.a));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - mat3(viewMatrix) * vec3(tilt.x, 0.0, tilt.y) * 1.6);');
  };
  const near = new THREE.Mesh(sheet(level.halfSize, level.halfSize * 2, level.height), m);
  near.receiveShadow = true;
  group.add(near);

  // Hills beyond the playable square. Coarse, and tucked under the real ground where they overlap.
  const far = sheet(420, 90, (x, z) => {
    const d = Math.max(Math.abs(x), Math.abs(z));
    if (d < level.halfSize - 1) return -14;
    const rise = clamp01((d - 70) / 260);
    return level.height(x, z) - 1.2 + rise * 34 * (0.35 + fbm2(x * 0.011 + 5, z * 0.011 + 2, 4) * 1.3);
  });
  group.add(new THREE.Mesh(far, m));
  return group;
}
