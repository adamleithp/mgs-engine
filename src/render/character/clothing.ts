import type * as THREE from 'three';
import { UNIFORM_IDS, type UniformId } from '../../engine/concealment';
import { approach } from '../../engine/math';
import { tabulate } from '../../engine/tabulate';
import { fabricTexture } from '../textures/fabrics';

const CHANGE_TIME = 0.45;

const VERTEX_HEAD = `#include <common>
attribute float camo;
varying float vCamo;
varying vec3 vBind;
varying vec3 vBindN;`;

const VERTEX_BODY = `#include <begin_vertex>
vCamo = camo;
vBind = position;
vBindN = normal;`;

const FRAGMENT_HEAD = `#include <common>
uniform sampler2D clothA;
uniform sampler2D clothB;
uniform float sweep;
varying float vCamo;
varying vec3 vBind;
varying vec3 vBindN;
vec3 cloth(sampler2D t) {
  vec3 w = pow(abs(normalize(vBindN)), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 p = vBind * 1.75;
  return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z;
}`;

const FRAGMENT_BODY = `#include <color_fragment>
{
  float edge = vBind.y / 1.85 + 0.05 * sin(vBind.x * 40.0 + vBind.z * 31.0) * sin(vBind.y * 47.0);
  float front = sweep * 1.3 - 0.12;
  vec3 worn = mix(cloth(clothA), cloth(clothB), smoothstep(edge - 0.03, edge + 0.03, front));
  float weave = 0.94 + 0.06 * sin(vBind.y * 900.0) * sin((vBind.x + vBind.z) * 900.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, worn * weave, smoothstep(0.35, 0.65, vCamo));
}`;

export class Clothing {
  private readonly fabrics = tabulate<UniformId, THREE.Texture>(UNIFORM_IDS, fabricTexture);
  private readonly clothA: THREE.IUniform<THREE.Texture>;
  private readonly clothB: THREE.IUniform<THREE.Texture>;
  private readonly sweep: THREE.IUniform<number> = { value: 1 };

  constructor(material: THREE.Material, worn: UniformId) {
    this.clothA = { value: this.fabrics[worn] };
    this.clothB = { value: this.fabrics[worn] };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { clothA: this.clothA, clothB: this.clothB, sweep: this.sweep });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX_BODY);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', FRAGMENT_HEAD)
        .replace('#include <color_fragment>', FRAGMENT_BODY);
    };
  }

  change(to: UniformId) {
    if (this.sweep.value > 0.5) this.clothA.value = this.clothB.value;
    this.clothB.value = this.fabrics[to];
    this.sweep.value = 0;
  }

  update(dt: number) {
    this.sweep.value = approach(this.sweep.value, 1, dt / CHANGE_TIME);
  }
}
