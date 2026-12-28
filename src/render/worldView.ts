import * as THREE from 'three';
import type { UniformId } from '../engine/concealment';
import { ITEM_KINDS } from '../engine/items';
import { lerp, type Vec3 } from '../engine/math';
import { TICK, type Sim } from '../engine/sim';
import { tabulate } from '../engine/tabulate';
import { ArcView } from './arcView';
import { subjectOf, type CameraRig } from './cameraRig';
import { Character, Scout, type Floor } from './character/character';
import { SheepSuit } from './character/sheepSuit';
import { guardView, scoutView } from './characterViews';
import { Interpolated } from './interpolated';
import { itemMesh } from './itemModels';
import { ItemsView } from './itemsView';
import { Puffs } from './puffs';
import { SENSED } from './senseView';
import type { Stage } from './stage';
import { ThreatRing } from './threatRing';

const FOOT_REACH = 1.4;
const INSIDE_BODY = 0.5;
const CASTS_INTO_VIEW = 14;
const FEET_MATTER = 24;
const SHEEP_GIRTH = 1.1;
const ANIMATED_REACH = 1.7;

interface FrameTimes {
  world: number;
  real: number;
  ofTick: number;
}

export class WorldView {
  readonly scout: Scout;
  readonly puffs = new Puffs();
  private readonly sim: Sim;
  private readonly stage: Stage;
  private readonly rig: CameraRig;
  private readonly guards: readonly Character[];
  private readonly sheep = new SheepSuit();
  private readonly items = new ItemsView();
  private readonly arc = new ArcView();
  private readonly ring: ThreatRing;
  private readonly inHand = tabulate(ITEM_KINDS, itemMesh);
  private readonly playerAt: Interpolated;
  private readonly guardsAt: readonly Interpolated[];
  private readonly frustum = new THREE.Frustum();
  private readonly viewProjection = new THREE.Matrix4();
  private readonly bounds = new THREE.Sphere(new THREE.Vector3(), ANIMATED_REACH);
  private time = 0;

  constructor(sim: Sim, stage: Stage, rig: CameraRig) {
    this.sim = sim;
    this.stage = stage;
    this.rig = rig;
    this.scout = new Scout(sim.camouflage.uniform);
    this.scout.root.add(this.sheep.root);
    this.guards = sim.guards.map(() => new Character('guard'));
    this.playerAt = new Interpolated(sim.player.pos);
    this.guardsAt = sim.guards.map((g) => new Interpolated(g.pos));
    this.ring = new ThreatRing(sim.guards.length);
    stage.scene.add(this.scout.root, ...this.guards.map((g) => g.root), this.items.group, this.arc.group, this.ring.mesh, this.puffs.points);
  }

  wear(uniform: UniformId) {
    this.scout.wear(uniform);
  }

  beforeTick() {
    this.playerAt.remember();
    for (const g of this.guardsAt) g.remember();
  }

  update(times: FrameTimes) {
    const { sim, rig, stage } = this;
    const at = this.playerAt.at(times.ofTick);
    this.time += times.world;
    this.updateScout(at, times);
    rig.aiming = sim.throwing.busy;
    rig.update(subjectOf(sim.player, at), sim.physics, times.real);
    this.updateGuards(times);
    this.ring.update(sim.player.sneaking, at, sim.guards, this.guardsAt, times.world);
    const eye = rig.camera.position;
    this.scout.root.visible = Math.hypot(eye.x - at.x, eye.y - at.y - sim.player.height * 0.75, eye.z - at.z) > INSIDE_BODY;
    stage.update(at, eye, this.time);
    this.items.update(sim.throwing, eye, this.time, times.world);
    this.arc.update(sim.throwing, sim.level.height, rig.yaw, rig.pitch, eye, TICK, times.real);
    this.puffs.update(times.world);
  }

  private readonly floor: Floor = (x, y, z, from) => {
    const { physics } = this.sim;
    if (physics.blocked({ x: from.x, y, z: from.z }, { x, y, z })) return null;
    return physics.ground(x, y, z, FOOT_REACH)?.y ?? null;
  };

  private readonly openGround: Floor = () => null;

  private updateScout(at: Vec3, times: FrameTimes) {
    const { sim, scout, rig } = this;
    const { player, throwing, disguise } = sim;
    scout.update(scoutView(sim, at, rig.yaw, rig.pitch), this.floor, times.world);
    scout.updateClothing(times.real);
    scout.hold(throwing.inHand && this.inHand[throwing.inHand]);
    this.sheep.update(disguise, scout.pose, player.gait, player.speed, times.world);
    this.stage.part(0, at, disguise.worn ? SHEEP_GIRTH : lerp(0.5, 0.85, player.lowness / 2));
  }

  private updateGuards({ ofTick, world }: FrameTimes) {
    const { camera } = this.rig;
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.sim.guards.forEach((g, i) => {
      const body = this.guards[i];
      const at = this.guardsAt[i].at(ofTick);
      const distance = Math.hypot(at.x - camera.position.x, at.z - camera.position.z);
      this.bounds.center.set(at.x, at.y + 0.9, at.z);
      const shown = distance < CASTS_INTO_VIEW || this.frustum.intersectsSphere(this.bounds);
      this.stage.part(i + 1, at, 0.55);
      body.root.visible = shown;
      if (!shown) return body.rest();
      body.setLayer(SENSED, g.known);
      body.setDistance(distance);
      body.update(guardView(g, at, this.sim.player.pos), distance < FEET_MATTER ? this.floor : this.openGround, world);
    });
  }
}
