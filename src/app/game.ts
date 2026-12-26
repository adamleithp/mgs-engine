import * as THREE from 'three';
import { UNIFORM_IDS } from '../engine/concealment';
import { ITEM_KINDS } from '../engine/items';
import { approach, damp } from '../engine/math';
import { TICK, type Sim } from '../engine/sim';
import { CameraRig } from '../render/cameraRig';
import { SenseView } from '../render/senseView';
import { Stage } from '../render/stage';
import { WorldView } from '../render/worldView';
import { Campaign } from './campaign';
import { DebugView } from './debug';
import { one } from './dom';
import { Hud } from './hud/hud';
import type { Shortcut } from './input/controls';
import { Input } from './input/input';
import { Menu } from './menu';
import { Pace } from './pace';
import { createReactions } from './reactions';
import { Resolution } from './resolution';
import { Sound } from './sound/sound';

const EXPOSURE = 1.05;
const DARKENED = 0.1;
const MOST_TICKS = 5;
const LONGEST_FRAME = 0.1;
const START_PITCH = 0.12;
const CAMERA_HINT_AFTER = 900;
const DISPLAY_LOST = 'Your graphics card dropped the picture. It should be back in a moment, and nothing is lost.';

const beside = <T>(list: readonly T[], now: T, step: number) => list[(list.indexOf(now) + step + list.length) % list.length];

export class Game {
  readonly sim: Sim;
  readonly renderer: THREE.WebGLRenderer;
  readonly rig = new CameraRig();
  readonly stage: Stage;
  readonly input: Input;
  running = false;
  dressing = false;
  sensed = 0;

  private readonly world: WorldView;
  private readonly hud: Hud;
  private readonly menu: Menu;
  private readonly campaign: Campaign;
  private readonly sound = new Sound();
  private readonly pace = new Pace();
  private readonly senseView = new SenseView();
  private readonly resolution: Resolution;
  private readonly debug: DebugView;
  private readonly react: ReturnType<typeof createReactions>;
  private sensing = false;
  private peril = 0;
  private bank = 0;
  private lastFrame = 0;

  constructor(sim: Sim, canvas: HTMLCanvasElement) {
    this.sim = sim;
    this.renderer = createRenderer(canvas);
    this.stage = new Stage(sim.level);
    this.world = new WorldView(sim, this.stage, this.rig);
    this.debug = new DebugView(this.stage.scene, one('#debug'), sim.guards.length);
    this.campaign = new Campaign(sim);
    this.hud = new Hud(sim, {
      wear: (id) => sim.camouflage.wear(id),
      hold: (kind) => sim.hold(kind),
      toggleSwitcher: () => this.showSwitcher(!this.dressing),
    });
    this.input = new Input(canvas, this);
    one('#touch').hidden = !this.input.byTouch;
    this.menu = new Menu(
      () => this.resume(),
      () => {
        this.campaign.forget();
        this.campaign.startRun();
      },
      !this.input.byTouch,
    );
    this.resolution = new Resolution(this.renderer, (aspect) => this.rig.resize(aspect));
    this.react = createReactions({ sim, world: this.world, rig: this.rig, hud: this.hud, sound: this.sound, endRun: (how) => this.endRun(how) });
    this.faceForward();
  }

  async open() {
    const { renderer, stage, rig, world } = this;
    await renderer.compileAsync(stage.scene, rig.camera);
    this.frame(0);
    this.senseView.rehearse(renderer, stage.scene, rig.camera, world.scout);
    renderer.domElement.addEventListener('webglcontextlost', () => this.pause(DISPLAY_LOST));
    this.menu.ready(this.campaign.lessons);
    this.play();
  }

  get aiming() {
    return this.sim.throwing.aiming;
  }

  look(dx: number, dy: number) {
    this.rig.look(dx, dy);
  }

  showSwitcher(on: boolean) {
    this.dressing = on && this.running;
  }

  wear(index: number) {
    const id = UNIFORM_IDS[index];
    if (id) this.sim.camouflage.wear(id);
  }

  lostMouse() {
    this.hud.say('Throw cancelled. Click to carry on.', 2.5);
  }

  shortcut(which: Shortcut) {
    this.shortcuts[which]();
  }

  private readonly shortcuts: Record<Shortcut, () => void> = {
    sense: () => {
      this.sensing = !this.sensing;
      this.sound.sense(this.sensing);
    },
    shoulder: () => (this.rig.shoulder *= -1),
    pause: () => this.pause(),
    debug: () => this.debug.toggle(),
    nextUniform: () => this.nextUniform(1),
    previousUniform: () => this.nextUniform(-1),
    nextItem: () => this.nextItem(1),
    previousItem: () => this.nextItem(-1),
  };

  private nextUniform(step: number) {
    const { camouflage } = this.sim;
    camouflage.wear(beside(UNIFORM_IDS, camouflage.uniform, step));
  }

  private nextItem(step: number) {
    this.sim.hold(beside(ITEM_KINDS, this.sim.throwing.selected, step));
    this.sound.tick();
  }

  private resume() {
    this.running = true;
    this.hud.visible = true;
    this.input.start();
    this.sound.start();
    this.renderer.domElement.focus();
    setTimeout(() => {
      if (this.running && this.input.dragsToLook) this.hud.say('Hold the right mouse button and drag to look around', 4);
    }, CAMERA_HINT_AFTER);
  }

  private stop() {
    this.running = false;
    this.dressing = false;
    this.hud.visible = false;
    this.input.stop();
    this.sound.pause();
  }

  private pause(text = 'Everything holds still until you come back.') {
    if (!this.running) return;
    this.stop();
    this.menu.show({ title: 'Paused', text, button: 'Continue' });
  }

  private endRun(how: 'caught' | 'reached') {
    this.campaign.finishRun();
    const { lessons } = this.campaign;
    this.stop();
    const onStart = () => this.restart();
    if (how === 'caught') {
      const text = 'A guard got hold of you. Slower, lower, and dressed for the ground usually does it.';
      this.menu.show({ title: 'Caught', text, button: 'Try again', lessons, onStart });
    } else this.menu.show({ title: 'Mast reached', text: this.summary(), button: 'Cross again', lessons, onStart });
  }

  private summary() {
    const { time, timesSpotted } = this.sim;
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    const clock = minutes ? `${minutes} min ${seconds} s` : `${seconds} s`;
    const seen = timesSpotted === 0 ? 'never spotted' : timesSpotted === 1 ? 'spotted once' : `spotted ${timesSpotted} times`;
    return `Across the valley in ${clock}, ${seen}.`;
  }

  private restart() {
    this.campaign.startRun();
    this.sensing = false;
    this.bank = 0;
    this.pace.reset();
    this.world.beforeTick();
    this.faceForward();
  }

  private faceForward() {
    this.rig.yaw = this.sim.level.spawn.yaw;
    this.rig.pitch = START_PITCH;
    this.rig.snap();
  }

  play() {
    this.lastFrame = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const dt = Math.min(LONGEST_FRAME, Math.max(0, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      if (this.running) this.resolution.measure(dt);
      this.frame(dt);
    });
  }

  hold() {
    this.renderer.setAnimationLoop(null);
  }

  frame(dt: number) {
    this.input.poll(dt);
    const speed = this.running ? this.pace.update(this.dressing, this.sim.closeCall !== null, dt) : 1;
    if (this.running) this.advance(dt * speed);
    this.draw(dt, speed);
  }

  private advance(dt: number) {
    this.bank = Math.min(this.bank + dt, TICK * MOST_TICKS);
    while (this.bank >= TICK && this.running) {
      this.bank -= TICK;
      this.world.beforeTick();
      this.sim.step(this.input.command(this.rig.yaw, this.rig.pitch));
      for (const e of this.sim.events) this.react(e);
    }
  }

  private draw(dt: number, speed: number) {
    const { sim, rig, running } = this;
    rig.zoom = running && this.input.zooming;
    rig.startled = running && sim.closeCall !== null;
    this.world.update({ world: running ? dt * speed : 0, real: dt, ofTick: running ? this.bank / TICK : 1 });
    if (running) this.hud.update(sim, rig.yaw, this.dressing, dt);
    this.debug.update(sim, this.resolution.frameMs);
    this.sensed = damp(this.sensed, this.sensing && running ? 1 : 0, 12, dt);
    this.peril = approach(this.peril, sim.hunted ? 1 : 0, dt * (sim.hunted ? 2 : 1));
    this.renderer.toneMappingExposure = EXPOSURE - this.peril * DARKENED;
    this.senseView.render(this.renderer, this.stage.scene, rig.camera, this.sensed);
  }
}

function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  return renderer;
}
