import * as THREE from 'three';
import type { Guard, GuardState } from '../engine/guards/guard';
import { GUARD_TUNING } from '../engine/guards/tuning';
import { clamp01, damp, dist2d, lerp, smoothstep, TAU, type Vec3 } from '../engine/math';
import type { Interpolated } from './interpolated';
import { SENSED } from './senseView';

const SEGMENTS = 144;
const WAVES = 3;
const CLOCK_LASTS = 6;
const CLOSE = 3;
const STANDING_STILL = 0.55;
const FOOTFALL = 0.25;
const EASING = 7;
const FADING = 9;
const UNSEEN = 0.01;

interface Mood {
  readonly tone: THREE.Color;
  readonly reach: number;
  readonly swell: number;
  readonly urgency: number;
}

const CALM: Mood = { tone: new THREE.Color('#f3ead6'), reach: 24, swell: 0.32, urgency: 0 };
const WARY: Mood = { tone: new THREE.Color('#ffd000'), reach: 36, swell: 0.42, urgency: 0.7 };
const HUNTING: Mood = { tone: new THREE.Color('#f03a1c'), reach: 62, swell: 0.55, urgency: 1 };
const MOODS: Record<GuardState, Mood> = { patrol: CALM, curious: WARY, doubletake: WARY, search: WARY, alert: HUNTING };

const VERTEX = `attribute vec2 strand;
uniform float clock;
uniform vec3 calm;
uniform vec4 stirs[GUARDS];
uniform vec3 tones[GUARDS];
varying float vAcross;
varying vec4 vInk;
const float TURN = 6.28318531;
void main() {
  float wave = strand.x;
  float swell = 0.0;
  float urgency = 0.0;
  float weight = 0.03;
  vec3 tone = calm * weight;
  for (int i = 0; i < GUARDS; i++) {
    float lobe = exp(7.0 * (dot(position.xz, stirs[i].xy) - 1.0));
    float felt = lobe * stirs[i].z;
    swell += felt * felt;
    urgency = max(urgency, lobe * stirs[i].w);
    float say = felt * (1.0 + 6.0 * stirs[i].w);
    tone += tones[i] * say;
    weight += say;
  }
  swell = sqrt(swell);
  float angle = atan(position.x, position.z);
  float travel = fract(clock * 6.0 + wave / WAVES);
  float isWave = step(0.5, wave);
  float uneven = 0.02 * sin(angle * 3.0 + clock * TURN) + 0.015 * sin(angle * 5.0 - clock * TURN * 2.0);
  float ripple = 0.05 * urgency * sin(angle * 14.0 - clock * TURN * 9.0);
  float rise = swell + ripple + isWave * travel * urgency * 0.75;
  float strength = mix(0.34 + 0.6 * smoothstep(0.0, 0.3, swell), urgency * sin(travel * TURN * 0.5), isWave);

  vec4 at = modelViewMatrix * vec4(position * (1.1 + uneven + rise) + vec3(0.0, rise * 0.45, 0.0), 1.0);
  vec3 along = normalMatrix * vec3(position.z, 0.0, -position.x);
  vec3 across = normalize(cross(along, at.xyz));
  at.xyz -= across * strand.y * at.z * mix(0.005, 0.011, smoothstep(0.0, 0.4, swell)) * step(0.01, strength);
  gl_Position = projectionMatrix * at;
  vAcross = strand.y;
  vInk = vec4(tone / weight, strength);
}`;

const FRAGMENT = `uniform float shown;
varying float vAcross;
varying vec4 vInk;
void main() {
  float edge = abs(vAcross);
  float core = smoothstep(0.75, 0.3, edge);
  gl_FragColor = vec4(vInk.rgb * core, vInk.a * shown * mix(0.45 * (1.0 - edge), 1.0, core));
  #include <colorspace_fragment>
}`;

function strandsGeometry() {
  const around: number[] = [];
  const strand: number[] = [];
  const index: number[] = [];
  for (let wave = 0; wave <= WAVES; wave++) {
    const first = strand.length / 2;
    for (let i = 0; i < SEGMENTS; i++) {
      const angle = (i / SEGMENTS) * TAU;
      const a = first + i * 2;
      const b = first + ((i + 1) % SEGMENTS) * 2;
      for (const side of [-1, 1]) {
        around.push(Math.sin(angle), 0, Math.cos(angle));
        strand.push(wave, side);
      }
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(around, 3));
  geometry.setAttribute('strand', new THREE.Float32BufferAttribute(strand, 2));
  return geometry.setIndex(index);
}

export class ThreatRing {
  readonly mesh: THREE.Mesh;
  readonly stirs: readonly THREE.Vector4[];
  readonly tones: readonly THREE.Color[];
  private readonly clock = { value: 0 };
  private readonly shown = { value: 0 };

  constructor(guards: number) {
    this.stirs = Array.from({ length: guards }, () => new THREE.Vector4(0, 0, 0, 0));
    this.tones = Array.from({ length: guards }, () => CALM.tone.clone());
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      defines: { GUARDS: guards, WAVES: WAVES.toFixed(1) },
      uniforms: { clock: this.clock, shown: this.shown, calm: { value: CALM.tone }, stirs: { value: this.stirs }, tones: { value: this.tones } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    material.allowOverride = false;
    this.mesh = new THREE.Mesh(strandsGeometry(), material);
    this.mesh.layers.enable(SENSED);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
  }

  update(sneaking: boolean, at: Vec3, guards: readonly Guard[], guardsAt: readonly Interpolated[], dt: number) {
    this.clock.value = (this.clock.value + dt / CLOCK_LASTS) % 1;
    this.shown.value = damp(this.shown.value, sneaking ? 1 : 0, FADING, dt);
    this.mesh.visible = this.shown.value > UNSEEN;
    this.mesh.position.set(at.x, at.y + 0.3, at.z);
    guards.forEach((g, i) => this.feel(i, g, guardsAt[i].shown, at, dt));
  }

  private feel(i: number, { state, vel, gait }: Guard, from: Vec3, at: Vec3, dt: number) {
    const stir = this.stirs[i];
    const distance = dist2d(from, at);
    const { tone, reach, swell, urgency } = MOODS[state];
    const nearness = 1 - smoothstep(CLOSE, reach, distance);
    const moving = clamp01(Math.hypot(vel.x, vel.z) / GUARD_TUNING.speed.patrol);
    const footfall = 1 + FOOTFALL * Math.sin(gait * 2 * TAU);
    const activity = lerp(STANDING_STILL, footfall, moving);
    if (distance > 0) {
      stir.x = (from.x - at.x) / distance;
      stir.y = (from.z - at.z) / distance;
    }
    stir.z = damp(stir.z, swell * nearness * activity, EASING, dt);
    stir.w = damp(stir.w, urgency * nearness, EASING, dt);
    this.tones[i].lerp(tone, 1 - Math.exp(-EASING * dt));
  }
}
