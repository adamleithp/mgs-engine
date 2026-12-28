import * as THREE from 'three';
import { dissolveNear } from './dissolve';
import { LAYERS, surfaces, type Layer } from './textures/surfaces';

interface Finish {
  size?: number;
  tint?: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  bump?: number;
  side?: THREE.Side;
  dissolve?: boolean;
}

const BROAD = 0.23;

const VERTEX_HEAD = `#include <common>
varying vec3 vWorld;
varying vec3 vWorldN;`;

const VERTEX_BODY = `#include <project_vertex>
mat4 toWorld = modelMatrix;
#ifdef USE_INSTANCING
  toWorld = modelMatrix * instanceMatrix;
#endif
vWorld = (toWorld * vec4(transformed, 1.0)).xyz;
vWorldN = mat3(toWorld) * objectNormal;`;

const fragmentHead = (layer: string) => `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray layers;
uniform sampler2DArray slopes;
varying vec3 vWorld;
varying vec3 vWorldN;
vec3 facing() {
  vec3 w = pow(abs(normalize(vWorldN)), vec3(5.0));
  return w / (w.x + w.y + w.z);
}
vec4 wrap(vec3 w, vec3 p) {
  return texture(layers, vec3(p.zy, ${layer})) * w.x + texture(layers, vec3(p.xz, ${layer})) * w.y + texture(layers, vec3(p.xy, ${layer})) * w.z;
}
vec3 wrapSlope(vec3 w, vec3 p) {
  vec2 a = texture(slopes, vec3(p.zy, ${layer})).rg - 0.5;
  vec2 b = texture(slopes, vec3(p.xz, ${layer})).rg - 0.5;
  vec2 c = texture(slopes, vec3(p.xy, ${layer})).rg - 0.5;
  return vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z;
}`;

export function surfaceMaterial(layer: Layer, finish: Finish = {}) {
  const { size = 2.4, tint = '#ffffff', roughness = 0.92, metalness = 0, bump = 1.2, side = THREE.FrontSide, dissolve = false } = finish;
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness, metalness, side });
  m.onBeforeCompile = (s) => {
    s.uniforms.layers = { value: surfaces().color };
    s.uniforms.slopes = { value: surfaces().slope };
    s.vertexShader = s.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <project_vertex>', VERTEX_BODY);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', fragmentHead(LAYERS.indexOf(layer).toFixed(1)))
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
${dissolve ? dissolveNear(1.6, 2.7) : ''}
vec3 sides = facing();
vec3 spot = vWorld * ${(1 / size).toFixed(4)};
diffuseColor.rgb *= wrap(sides, spot).rgb * mix(0.72, 1.28, wrap(sides, spot * ${BROAD}).a);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = normalize(normal - mat3(viewMatrix) * wrapSlope(sides, spot) * ${bump.toFixed(2)});`,
      );
  };
  m.customProgramCacheKey = () => `surface-${layer}-${size}-${bump}-${dissolve}`;
  return m;
}
