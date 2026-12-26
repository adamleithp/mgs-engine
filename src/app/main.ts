import * as THREE from 'three';
import './style.css';
import { UNIFORM_IDS, type UniformId } from '../engine/concealment';
import { angleDelta, clamp, damp, lerp, yawOf, type Vec3 } from '../engine/math';
import { ITEM_KINDS, ITEMS, type ItemKind } from '../engine/items';
import { Sim, TICK } from '../engine/sim';
import { valley } from '../game/valley/valley';
import { CameraRig } from '../render/cameraRig';
import { Character } from '../render/character';
import { itemMesh } from '../render/itemModels';
import { Puffs } from '../render/puffs';
import { SENSED, SenseView } from '../render/senseView';
import { Stage } from '../render/stage';
import { ThrowView } from '../render/throwView';
import { Sound } from './audio';
import { DebugView } from './debug';
import { Hud } from './hud';
import { Input } from './input';

/** World speed while choosing clothes: slow enough to think, never fully safe. */
const DRESSING_SPEED = 0.15;
const EXPOSURE = 1.05;
const MAX_TICKS_PER_FRAME = 5;

const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const nextFrame = () => new Promise((r) => setTimeout(r, 16));

async function boot() {
  const canvas = $<HTMLCanvasElement>('#view');
  const start = $<HTMLButtonElement>('#start');
  await nextFrame();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = EXPOSURE;
  let quality = Math.min(devicePixelRatio, 2);

  const sim = await Sim.create(valley);
  start.textContent = 'Growing grass';
  await nextFrame();
  const stage = new Stage(valley);
  start.textContent = 'Sewing uniforms';
  await nextFrame();
  const scout = new Character('scout');
  const guards = sim.guards.map(() => new Character('guard'));
  stage.scene.add(scout.root, ...guards.map((g) => g.root));
  const rig = new CameraRig();
  const debug = new DebugView(stage.scene, $('#debug'));
  const throwView = new ThrowView(stage.scene);
  const puffs = new Puffs(stage.scene);
  const senseView = new SenseView();
  const inHand = Object.fromEntries(ITEM_KINDS.map((k) => [k, itemMesh(k)])) as Record<ItemKind, THREE.Mesh>;
  const sound = new Sound();

  let running = false;
  let dressing = false;
  let sensing = false;
  let sensed = 0;
  let peril = 0;

  const wear = (id: UniformId) => {
    if (id === sim.uniform) return;
    sim.wear(id);
    scout.setUniform(id);
    sound.cloth();
  };
  const cycle = (d: number) => wear(UNIFORM_IDS[(UNIFORM_IDS.indexOf(sim.uniform) + d + UNIFORM_IDS.length) % UNIFORM_IDS.length]);
  const setDressing = (on: boolean) => (dressing = on && running);

  const cycleItem = (d: number) => {
    sim.hold(ITEM_KINDS[(ITEM_KINDS.indexOf(sim.throwing.selected) + d + ITEM_KINDS.length) % ITEM_KINDS.length]);
    sound.tick();
  };
  const setSensing = (on: boolean) => {
    if (on !== sensing) sound.sense(on);
    sensing = on;
  };

  const hud = new Hud(wear, (kind) => sim.hold(kind), () => setDressing(!dressing));
  const input = new Input(canvas, {
    look: (x, y) => rig.look(x, y),
    showSwitcher: setDressing,
    cycleItem,
    toggleSense: () => setSensing(!sensing),
    aiming: () => sim.throwing.aiming,
    lostMouse: () => hud.say('Throw cancelled. Click to carry on.', 2.5),
    cycleUniform: cycle,
    pickUniform: (i) => wear(UNIFORM_IDS[i]),
    swapShoulder: () => (rig.shoulder *= -1),
    toggleDebug: () => debug.toggle(),
    pause: () => pause('Paused', 'Everything holds still until you come back.', 'Continue'),
    dressing: () => dressing,
  });
  input.touch = matchMedia('(pointer: coarse)').matches;
  $('#touch').hidden = !input.touch;
  if (input.touch) $('#keys').hidden = true;
  input.bindTouch($('#touch'));

  let onStart = () => {};
  function pause(title: string, text: string, button: string, then = () => {}) {
    if (!running) return;
    running = false;
    input.enabled = false;
    input.release();
    setDressing(false);
    sound.pause();
    if (document.pointerLockElement) document.exitPointerLock();
    $('#menu-title').textContent = title;
    $('#menu-text').textContent = text;
    start.textContent = button;
    onStart = then;
    $('#menu').hidden = false;
    hud.root.hidden = true;
  }
  const restart = () => {
    sim.reset();
    sensing = false;
    rig.yaw = valley.spawn.yaw;
    rig.pitch = 0.12;
    rig.snap();
  };
  start.addEventListener('click', () => {
    onStart();
    onStart = () => {};
    $('#menu').hidden = true;
    hud.root.hidden = false;
    running = input.enabled = true;
    input.capture();
    setTimeout(() => {
      if (running && input.dragsToLook) hud.say('Hold the right mouse button and drag to look around', 4);
    }, 900);
    sound.start();
    canvas.focus();
  });

  // ------------------------------------------------------------ frame

  /** Floor under a foot. Nothing if a wall stands between the body and there: its top is no foothold. */
  const floor = (x: number, y: number, z: number, from: Vec3) =>
    sim.physics.blocked({ x: from.x, y, z: from.z }, { x, y, z }) ? null : (sim.physics.ground(x, y, z, 1.4)?.y ?? null);
  const previous = { player: { ...sim.player.pos }, guards: sim.guards.map((g) => ({ ...g.pos })) };
  const blend = (a: Vec3, b: Vec3, t: number): Vec3 =>
    Math.hypot(a.x - b.x, a.z - b.z) > 1 ? b : { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
  let bank = 0;
  let worldTime = 0;

  function react() {
    for (const e of sim.events) {
      if (e.type === 'step') sound.step(e.surface, e.loudness);
      else if (e.type === 'land') {
        sound.thud(e.speed * 0.06);
        const p = sim.player;
        const ahead = p.mode === 'dive' ? 0.45 : 0;
        puffs.dust({ x: p.pos.x + Math.sin(p.facing) * ahead, y: p.pos.y + 0.1, z: p.pos.z + Math.cos(p.facing) * ahead }, Math.min(16, 3 + e.speed * 2));
        rig.bump(Math.min(1, e.speed * 0.09));
      } else if (e.type === 'impact') {
        const near = Math.max(0.12, 1 - sim.player.distanceTo(e.pos) / 45);
        sound.impact(e.kind, near, Math.min(1, e.speed / 9));
        if (e.broke) puffs.chips(e.pos, 22, '#9cc7a2');
        else puffs.dust(e.pos, Math.min(9, 2 + e.speed));
        if (e.kind === 'brick' && e.speed > 5) puffs.chips(e.pos, 7, '#a4553a');
      } else if (e.type === 'throw') sound.whoosh();
      else if (e.type === 'pickup' || e.type === 'aim') sound.tick();
      else if (e.type === 'full') hud.say(`You can't carry more ${ITEMS[e.kind].plural}`);
      else if (e.type === 'empty') hud.say(`No ${ITEMS[e.kind].plural}. Look for a glint on the ground.`, 2.4);
      else if (e.type === 'dive') sound.cloth();
      else if (e.type === 'roll' || e.type === 'traverse') sound.cloth();
      else if (e.type === 'blocked') hud.say(e.reason === 'no-headroom' ? 'No room to get up' : 'No room to lie down', 1.1);
      else if (e.type === 'curious') sound.curious();
      else if (e.type === 'alert') {
        sound.alert();
        hud.say('Spotted');
      } else if (e.type === 'lost') hud.say('They have lost you');
      else if (e.type === 'calm') sound.calm();
      else if (e.type === 'reached') {
        sound.reached();
        const m = Math.floor(sim.time / 60);
        const s = Math.floor(sim.time % 60);
        const clock = m ? `${m} min ${s} s` : `${s} s`;
        const seen = sim.timesSpotted ? `spotted ${sim.timesSpotted} ${sim.timesSpotted === 1 ? 'time' : 'times'}` : 'never spotted';
        hud.say(`Mast reached in ${clock}, ${seen}`, 7);
      } else if (e.type === 'catch') {
        pause('Caught', 'A guard got hold of you. Slower, lower, and dressed for the ground usually does it.', 'Try again', restart);
      }
    }
  }

  function advance(dt: number) {
    bank = Math.min(bank + dt * (dressing ? DRESSING_SPEED : 1), TICK * MAX_TICKS_PER_FRAME);
    while (bank >= TICK) {
      bank -= TICK;
      Object.assign(previous.player, sim.player.pos);
      sim.guards.forEach((g, i) => Object.assign(previous.guards[i], g.pos));
      sim.step(input.command(rig.yaw, rig.pitch));
      react();
      if (!running) break;
    }
  }

  function draw(dt: number) {
    const moving = running ? dt * (dressing ? DRESSING_SPEED : 1) : 0;
    const drift = running ? moving : dt;
    worldTime += drift;
    const t = running ? bank / TICK : 1;
    const p = sim.player;
    const at = blend(previous.player, p.pos, t);

    // Look where the camera looks when it is natural, or at the nearest guard who is onto you.
    let look = angleDelta(p.facing, rig.yaw);
    if (Math.abs(look) > 1.7) look = 0;
    scout.update(
      {
        pos: at,
        facing: p.facing,
        vel: p.vel,
        lowness: p.lowness,
        gait: p.gait,
        reversing: p.reversing,
        lookYaw: p.mode === 'roll' ? 0 : clamp(look, -1.2, 1.2),
        lookPitch: clamp(rig.pitch * 0.7 - 0.05, -0.5, 0.45),
        landing: p.landing,
        air: p.mode === 'air',
        cover: p.pressed,
        dive: p.mode === 'dive' ? p.modeTime : undefined,
        aiming: sim.throwing.busy,
        sinceThrow: sim.throwing.sinceThrow,
        sincePickup: sim.throwing.sincePickup,
        roll: p.mode === 'roll' ? { t: p.modeTime / 0.62, side: p.rollSide } : undefined,
        vault: p.traverse && { t: p.modeTime / p.traverse.duration, lip: p.traverse.lip, climbing: p.traverse.kind === 'climb' },
      },
      floor,
      moving,
      dt,
    );
    scout.hold(sim.throwing.busy ? inHand[sim.throwing.inHand] : null);
    sim.guards.forEach((g, i) => {
      guards[i].setLayer(SENSED, g.known);
      const toward = angleDelta(g.facing, yawOf(p.pos.x - g.pos.x, p.pos.z - g.pos.z));
      guards[i].update(
        {
          pos: blend(previous.guards[i], g.pos, t),
          facing: g.facing,
          vel: g.vel,
          lowness: 0,
          gait: g.gait,
          lookYaw: g.seeing && g.notice > 0.2 ? clamp(toward, -1.2, 1.2) : g.look,
          lookPitch: 0,
        },
        floor,
        moving,
      );
      stage.plants.bodies.value[i + 1]?.set(g.pos.x, g.pos.y, g.pos.z, 0.55);
    });
    stage.plants.bodies.value[0].set(at.x, at.y, at.z, lerp(0.5, 0.85, p.lowness / 2));

    rig.zoom = input.zooming && running;
    rig.aiming = sim.throwing.busy;
    const covered = p.mode === 'cover';
    rig.update(
      { pos: at, lowness: p.lowness, speed: p.speed, cover: covered ? { normal: p.coverNormal, top: p.coverLow ? p.coverTop : null } : null, edge: p.edgeDirection },
      sim.physics,
      dt,
    );
    scout.setNear(rig.camera.position.distanceTo(new THREE.Vector3(at.x, at.y + p.height * 0.75, at.z)));
    stage.update(new THREE.Vector3(at.x, at.y, at.z), rig.camera.position, worldTime);
    throwView.update(sim, rig.yaw, rig.pitch, rig.camera.position, worldTime, dt);
    puffs.update(moving);
    sensed = damp(sensed, sensing && running ? 1 : 0, 12, dt);
    if (sim.time > 60) hud.fadeHints();
    if (running) hud.update(sim, rig.yaw, dressing, dt);
    debug.update(sim, frameMs);
    peril = sim.guards.some((g) => g.state === 'alert') ? Math.min(1, peril + dt * 2) : Math.max(0, peril - dt);
    renderer.toneMappingExposure = EXPOSURE - peril * 0.1;
    senseView.render(renderer, stage.scene, rig.camera, sensed);
  }

  const resize = () => {
    renderer.setPixelRatio(quality);
    renderer.setSize(innerWidth, innerHeight, false);
    rig.resize(innerWidth / innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  // Trade resolution for smoothness on slower machines.
  let frameMs = 16;
  let slowFor = 0;
  function tune(dt: number) {
    frameMs = lerp(frameMs, dt * 1000, 0.05);
    slowFor = frameMs > 24 ? slowFor + dt : 0;
    if (slowFor > 1.5 && quality > 0.6) {
      quality = Math.max(0.6, quality * 0.8);
      slowFor = 0;
      resize();
    }
  }

  rig.yaw = valley.spawn.yaw;
  let last = performance.now();
  let manual = false;
  function frame(dt: number) {
    input.poll(dt);
    if (running) advance(dt);
    draw(dt);
  }
  const loop = (now: number) => {
    if (manual) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (running) tune(dt);
    frame(dt);
    requestAnimationFrame(loop);
  };

  // The automated playtest drives the real page through this.
  Object.assign(window, {
    understory: { sim, rig, input, wear, setDressing, setSensing, sensed: () => sensed, renderer, stage, hold: () => (manual = true), frame },
  });
  start.disabled = false;
  start.textContent = 'Play';
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  console.error(e);
  $('#menu-text').textContent = `The game could not start on this device. ${e instanceof Error ? e.message : ''}`;
  $('#start').hidden = true;
});
