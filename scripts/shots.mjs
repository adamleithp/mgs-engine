import { mkdirSync } from 'node:fs';
import { openGame } from './browser.mjs';
import { SCENES } from './scenes.mjs';

const names = process.argv.slice(2);
const [width, height] = (process.env.SIZE ?? '1100x650').split('x').map(Number);
mkdirSync('artifacts', { recursive: true });
const { browser, page, errors } = await openGame({ width, height, touch: Boolean(process.env.TOUCH) });
await page.evaluate(() => window.understory.hold());

for (const name of names.length ? names : ['menu', ...Object.keys(SCENES)]) {
  if (name === 'menu') await page.evaluate(() => window.understory.frame(0.016));
  else await page.evaluate(stage, { ...SCENES[name], name });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `artifacts/${name}.jpg`, quality: 82, type: 'jpeg' });
  console.log(name);
}
await browser.close();
if (errors.length) throw new Error(errors.join('\n'));

function stage(s) {
  const game = window.understory;
  const { sim, rig, input, renderer } = game;
  if (!document.querySelector('#menu').hidden) document.querySelector('#start').click();
  game.showSwitcher(false);
  sim.reset();
  sim.player.place(s.x, s.z, s.yaw);
  const crowded = /cover|edge|throw|sheep|bleat/.test(s.name);
  for (const g of sim.guards) if (crowded && Math.hypot(g.pos.x - s.x, g.pos.z - s.z) < 30) g.pos.z = -48;
  if (s.guardAhead) {
    const g = sim.guards[0];
    g.pos.x = s.x + Math.sin(s.yaw) * s.guardAhead - 0.8;
    g.pos.z = s.z + Math.cos(s.yaw) * s.guardAhead;
    g.facing = s.yaw + (s.facingYou ? Math.PI : 2.6);
  }
  if (s.wear) sim.camouflage.wear(s.wear);
  Object.assign(sim.throwing.carried, s.give);
  if (s.item) sim.hold(s.item);
  if (s.beside) {
    const item = sim.throwing.pickups.find((p) => p.kind === s.beside);
    const x = s.x + Math.sin(s.yaw) * 0.6;
    const z = s.z + Math.cos(s.yaw) * 0.6;
    Object.assign(item.pos, { x, y: sim.physics.ground(x, 50, z).y + 0.06, z });
  }
  const sensing = game.sensed > 0.5;
  if (sensing !== Boolean(s.sense)) game.shortcut('sense');

  const { render } = renderer;
  renderer.render = () => {};
  rig.yaw = s.yaw + (s.cam ?? 0);
  rig.pitch = 0.14;
  rig.snap();
  const { command } = input;
  const act = (over, seconds, done = () => false) => {
    let fresh = true;
    input.command = () => {
      const c = { ...command.call(input, s.yaw, rig.pitch), ...over };
      if (!fresh) Object.assign(c, { crouch: false, prone: false, action: false, interact: false, disguise: false, cancel: false });
      fresh = false;
      return c;
    };
    for (let i = 0; i < Math.round(seconds * 60) && !done(); i++) game.frame(1 / 60);
  };
  for (const [seconds, over] of s.run) act(over, seconds);
  if (s.others) {
    sim.guards.forEach((g, i) => {
      const [bearing, distance, state] = s.others[i] ?? [Math.PI, 70, 'patrol'];
      g.pos.x = sim.player.pos.x + Math.sin(s.yaw + bearing) * distance;
      g.pos.z = sim.player.pos.z + Math.cos(s.yaw + bearing) * distance;
      if (state === 'curious') g.hear({ pos: g.pos, radius: 1, source: 'object' });
      if (state === 'search') g.call(sim.player.pos);
      if (state === 'alert') g.become({ state, unseen: 0 });
    });
    act({}, 0.6);
  }
  if (s.untilCloseCall) {
    act({}, 20, () => sim.closeCall !== null);
    act({}, 0.5);
  }
  input.command = command;
  if (s.dress) {
    game.showSwitcher(true);
    game.frame(1 / 60);
  }
  renderer.render = render;
  game.frame(1 / 600);
}
