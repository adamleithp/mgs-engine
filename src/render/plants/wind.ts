import * as THREE from 'three';

export const PARTING_BODIES = 6;

export interface Wind {
  time: THREE.IUniform<number>;
  bodies: THREE.IUniform<THREE.Vector4[]>;
  eye: THREE.IUniform<THREE.Vector3>;
}

export const createWind = (): Wind => ({
  time: { value: 0 },
  bodies: { value: Array.from({ length: PARTING_BODIES }, () => new THREE.Vector4(0, -99, 0, 0)) },
  eye: { value: new THREE.Vector3() },
});

export const ROUND_NORMALS = 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;';

interface Swaying {
  wind: Wind;
  stiffness: number;
  reach: number;
  thinned?: boolean;
  leaves?: THREE.Texture;
}

const float = (n: number) => n.toFixed(4);

const head = (thinned: boolean) => `#include <common>
uniform float uTime;
uniform vec4 uBodies[${PARTING_BODIES}];
uniform vec3 uEye;
${thinned ? 'attribute float rank;' : ''}`;

const shape = (reach: number, thinned: boolean, leafy: boolean) => `vec3 transformed = position;
vec4 root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
float up = position.y;
float far = distance(root.xz, uEye.xz) / ${float(reach)};
transformed *= 1.0 - smoothstep(0.75, 1.0, far);
${thinned ? `transformed *= smoothstep(0.0, ${float(THINNING.fade)}, mix(${float(THINNING.full)}, ${float(THINNING.sparse)}, smoothstep(${float(THINNING.from)}, 1.0, far)) - rank);` : ''}
vec3 aim = uBodies[0].xyz + vec3(0.0, 0.35, 0.0) - uEye;
float along = clamp(dot(root.xyz + vec3(0.0, 0.4, 0.0) - uEye, aim) / dot(aim, aim), 0.0, 0.86);
float clear = distance(root.xz, (uEye + aim * along).xz);
${leafy ? 'transformed *= mix(0.4, 1.0, smoothstep(0.4, 1.5, clear));' : 'transformed.y *= mix(0.22, 1.0, smoothstep(0.3, 1.0, clear));'}`;

const bend = (stiffness: number) => `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
float gust = sin(uTime * 0.9 + root.x * 0.16 + root.z * 0.11) * 0.5 + 0.5;
float sway = (0.25 + gust) * sin(uTime * 2.3 + root.x * 0.9 + root.z * 0.7) * ${float(stiffness)};
float bend = up * up;
mvPosition.x += (sway + gust * ${float(stiffness * 1.6)}) * bend;
mvPosition.z += sway * 0.6 * bend;
for (int i = 0; i < ${PARTING_BODIES}; i++) {
  vec2 away = root.xz - uBodies[i].xz;
  float d = length(away);
  float push = (1.0 - smoothstep(uBodies[i].w * 0.35, uBodies[i].w, d)) * step(abs(root.y - uBodies[i].y), 1.6);
  mvPosition.xz += away / max(d, 0.05) * push * up * 0.75;
  mvPosition.y -= push * up * 0.62;
}
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;

export const THINNING = { from: 0.18, full: 1.12, sparse: 0.34, fade: 0.12 };

export function thinnedTo(distance: number, reach: number) {
  const t = Math.min(1, Math.max(0, (distance / reach - THINNING.from) / (1 - THINNING.from)));
  return THINNING.full + (THINNING.sparse - THINNING.full) * t * t * (3 - 2 * t);
}

export function swayingMaterial({ wind, stiffness, reach, thinned = false, leaves }: Swaying) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: leaves ?? null, alphaTest: leaves ? 0.4 : 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: wind.time, uBodies: wind.bodies, uEye: wind.eye });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', head(thinned))
      .replace('#include <begin_vertex>', shape(reach, thinned, leaves !== undefined))
      .replace('#include <project_vertex>', bend(stiffness));
    if (leaves) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', ROUND_NORMALS);
  };
  m.customProgramCacheKey = () => `plant-${stiffness}-${reach}-${thinned}`;
  return m;
}
