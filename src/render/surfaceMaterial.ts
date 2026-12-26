import * as THREE from 'three';
import { LAYERS, surfaceArrays, type Layer } from './patterns';

let shared: ReturnType<typeof surfaceArrays> | null = null;
export const surfaces = () => (shared ??= surfaceArrays());

interface Options {
  /** Metres per texture repeat. */
  size?: number;
  tint?: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  bump?: number;
  /** Fade out right in front of the lens. For thin upright things the camera is allowed to pass. */
  dissolve?: boolean;
}

/** A lit material wrapped around any shape in world space, so props need no UVs. */
export function surfaceMaterial(layer: Layer, o: Options = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: o.tint ?? '#ffffff',
    roughness: o.roughness ?? 0.92,
    metalness: o.metalness ?? 0,
    vertexColors: false,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.layers = { value: surfaces().color };
    s.uniforms.slopes = { value: surfaces().slope };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nvarying vec3 vWorldN;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
mat4 toWorld = modelMatrix;
#ifdef USE_INSTANCING
  toWorld = modelMatrix * instanceMatrix;
#endif
vWorld = (toWorld * vec4(transformed, 1.0)).xyz;
vWorldN = mat3(toWorld) * objectNormal;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray layers;
uniform sampler2DArray slopes;
varying vec3 vWorld;
varying vec3 vWorldN;
vec4 wrap(float scale) {
  vec3 w = pow(abs(normalize(vWorldN)), vec3(5.0));
  w /= w.x + w.y + w.z;
  vec3 p = vWorld * scale;
  float l = ${LAYERS.indexOf(layer).toFixed(1)};
  return texture(layers, vec3(p.zy, l)) * w.x + texture(layers, vec3(p.xz, l)) * w.y + texture(layers, vec3(p.xy, l)) * w.z;
}
vec3 wrapSlope(float scale) {
  vec3 w = pow(abs(normalize(vWorldN)), vec3(5.0));
  w /= w.x + w.y + w.z;
  vec3 p = vWorld * scale;
  float l = ${LAYERS.indexOf(layer).toFixed(1)};
  vec2 a = texture(slopes, vec3(p.zy, l)).rg - 0.5;
  vec2 b = texture(slopes, vec3(p.xz, l)).rg - 0.5;
  vec2 c = texture(slopes, vec3(p.xy, l)).rg - 0.5;
  return vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
${o.dissolve ? 'if (smoothstep(1.6, 2.7, length(vViewPosition)) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;' : ''}
vec4 skin = wrap(${(1 / (o.size ?? 2.4)).toFixed(4)});
float broad = wrap(${(0.23 / (o.size ?? 2.4)).toFixed(4)}).a;
diffuseColor.rgb *= skin.rgb * mix(0.72, 1.28, broad);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = normalize(normal - mat3(viewMatrix) * wrapSlope(${(1 / (o.size ?? 2.4)).toFixed(4)}) * ${(o.bump ?? 1.2).toFixed(2)});`,
      );
  };
  m.customProgramCacheKey = () => `surface-${layer}-${o.size}-${o.bump}-${o.dissolve}`;
  return m;
}
