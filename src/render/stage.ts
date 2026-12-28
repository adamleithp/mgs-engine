import * as THREE from 'three';
import type { Vec3 } from '../engine/math';
import type { Level } from '../engine/world/level';
import { Flora } from './plants/flora';
import { createWind, type Wind } from './plants/wind';
import { createProps } from './props/props';
import { SENSED } from './senseView';
import { createSky } from './sky';
import { Sunlight } from './sunlight';
import { createTerrain } from './terrain';

const HAZE = new THREE.Color('#c9b99a');
const HAZE_DENSITY = 0.0085;

export class Stage {
  readonly scene = new THREE.Scene();
  readonly wind: Wind = createWind();
  private readonly sunlight: Sunlight;
  private readonly flora: Flora;

  constructor(level: Level) {
    const toSun = new THREE.Vector3(level.sun.x, level.sun.y, level.sun.z);
    this.sunlight = new Sunlight(toSun);
    this.flora = new Flora(level, this.wind);
    this.scene.fog = new THREE.FogExp2(HAZE, HAZE_DENSITY);
    const skylight = new THREE.HemisphereLight('#c9d6dc', '#8a7350', 2.5);
    for (const light of [skylight, this.sunlight.light]) light.layers.enable(SENSED);
    this.scene.add(
      createSky(toSun, HAZE),
      skylight,
      this.sunlight.light,
      this.sunlight.light.target,
      createTerrain(level),
      createProps(level.solids),
      this.flora.group,
    );
  }

  part(body: number, { x, y, z }: Vec3, radius: number) {
    this.wind.bodies.value[body]?.set(x, y, z, radius);
  }

  update(focus: Vec3, eye: THREE.Vector3, time: number) {
    this.sunlight.follow(focus);
    this.wind.time.value = time;
    this.wind.eye.value.copy(eye);
    this.flora.update(eye);
  }
}
