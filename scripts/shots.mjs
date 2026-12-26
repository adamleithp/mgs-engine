// Renders chosen moments of the built game to artifacts/*.jpg. Usage: node scripts/shots.mjs [name...]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const SCENES = {
  menu: null,
  stand: { x: 2, z: 44, yaw: 2.6, run: [[0.6, {}]] },
  walk: { x: 0, z: 30, yaw: 1.9, cam: 0.5, run: [[1.27, { moveY: 1, slow: true }]] },
  jog: { x: 0, z: 26, yaw: 1.9, cam: 0.5, run: [[1.27, { moveY: 1 }]] },
  sprint: { x: 0, z: 26, yaw: 1.9, cam: 0.5, run: [[1.1, { moveY: 1, sprint: true }]] },
  crouch: { x: -2, z: -12, yaw: 2.4, cam: 0.8, run: [[0.8, { crouch: true }]] },
  crouchwalk: { x: 2, z: 24, yaw: 1.9, cam: 0.5, run: [[0.6, { crouch: true }], [1.2, { moveY: 1 }]] },
  crawl: { x: -2, z: 25, yaw: 1.9, cam: 0.6, run: [[1.2, { prone: true }], [1.2, { moveY: 1 }]], wear: 'strawgrass' },
  grass: { x: 6, z: 21, yaw: 3.1, run: [[1.4, { prone: true }]], wear: 'strawgrass' },
  cover: { x: -8, z: -18.4, yaw: 3.14, run: [[1.2, { moveY: 1 }], [0.5, { moveX: 1 }]], wear: 'slab' },
  vault: { x: 12.2, z: -16.6, yaw: 3.14, cam: 1.2, run: [[0.7, { moveY: 1 }], [0.4, { moveY: 1, action: true }]] },
  climb: { x: -11, z: -40.4, yaw: 0, cam: 1.3, run: [[0.1, {}]] },
  low: { x: 0, z: 27, yaw: 1.9, cam: 0.9, run: [[0.6, { crouch: true }], [0.27, { prone: true }]] },
  roll: { x: 1, z: -24, yaw: 1.9, cam: 0.5, run: [[1.2, { prone: true }], [0.28, { moveX: 1, action: true }]] },
  front: { x: 1, z: -24, yaw: 0.6, cam: 2.7, run: [[0.6, {}]], wear: 'dapplewood' },
  guardclose: { x: 1, z: -24, yaw: 1.2, run: [[0.05, {}]], guardAhead: 2.2, wear: 'slab' },
  uphill: { x: 6.5, z: 6, yaw: 0, cam: 1.0, run: [[1.2, { prone: true }], [2.2, { moveY: 1 }]], wear: 'strawgrass' },
  dive: { x: 0, z: 30, yaw: 1.9, cam: 0.3, run: [[0.8, { moveY: 1, sprint: true }], [0.25, { action: true }]] },
  dive1: { x: 0, z: 30, yaw: 1.9, cam: 1.5, run: [[0.8, { moveY: 1, sprint: true }], [0.1, { action: true }]] },
  dive2: { x: 0, z: 30, yaw: 1.9, cam: 1.5, run: [[0.8, { moveY: 1, sprint: true }], [0.28, { action: true }]] },
  dive3: { x: 0, z: 30, yaw: 1.9, cam: 1.5, run: [[0.8, { moveY: 1, sprint: true }], [0.44, { action: true }]] },
  dive4: { x: 0, z: 30, yaw: 1.9, cam: 1.5, run: [[0.8, { moveY: 1, sprint: true }], [0.62, { action: true }]] },
  aim: { x: 6, z: 12, yaw: 2.6, run: [[0.8, { aim: true }]], give: { bottle: 3 }, item: 'bottle' },
  aimcrouch: { x: 6, z: 12, yaw: 2.6, run: [[0.5, { crouch: true }], [0.8, { aim: true }]], give: { brick: 2 }, item: 'brick' },
  aimprone: { x: 6, z: 12, yaw: 2.6, run: [[1.2, { prone: true }], [0.8, { aim: true }]] },
  throw: { x: 6, z: 12, yaw: 2.6, cam: 1.2, run: [[0.8, { aim: true }], [0.14, {}]], give: { brick: 2 }, item: 'brick' },
  pickup: { x: 0, z: 0, yaw: 3.0, cam: 1.2, run: [[0.5, {}]], beside: 'brick' },
  picking: { x: 0, z: 0, yaw: 3.0, cam: 1.2, run: [[0.3, {}], [0.25, { interact: true }]], beside: 'brick' },
  sense: { x: 1, z: -20, yaw: 3.0, run: [[1.5, {}]], sense: true },
  throw2: { x: 6, z: 12, yaw: 2.6, cam: 1.2, run: [[0.8, { aim: true }], [0.34, {}]], give: { brick: 2 }, item: 'brick' },
  coverlow: { x: 3, z: 17, yaw: 3.14, cam: 2.4, run: [[1.2, { moveY: 1 }], [0.8, {}]] },
  coverlow2: { x: 3, z: 17, yaw: 3.14, cam: 0, run: [[1.2, { moveY: 1 }], [0.8, {}]] },
  covercrawl: { x: 3, z: 17, yaw: 3.14, cam: 1.2, run: [[1.2, { moveY: 1 }], [0.7, { moveX: 1 }]] },
  coverhigh: { x: -8, z: -18.4, yaw: 3.14, cam: 2.2, run: [[1.2, { moveY: 1 }], [0.8, {}]] },
  coverhigh2: { x: -8, z: -18.4, yaw: 3.14, cam: 3.1, run: [[1.2, { moveY: 1 }], [0.8, {}]] },
  covercrouch: { x: -8, z: -18.4, yaw: 3.14, cam: 2.2, run: [[1.2, { moveY: 1 }], [0.8, { crouch: true }]] },
  edgelow: { x: 3, z: 17, yaw: 3.14, cam: 0.2, run: [[1.2, { moveY: 1 }], [3.5, { moveX: 1 }], [0.6, {}]] },
  edgehigh: { x: -7, z: -18.4, yaw: 3.14, cam: 0.2, run: [[1.2, { moveY: 1 }], [5, { moveX: 1 }], [0.6, {}]] },
  throwover: { x: 3, z: 17, yaw: 3.14, cam: 0, run: [[1.2, { moveY: 1 }], [0.8, { aim: true }]] },
  throwover2: { x: 3, z: 17, yaw: 3.14, cam: 1.2, run: [[1.2, { moveY: 1 }], [0.8, { aim: true, turn: 0 }]] },
  throwround: { x: -7, z: -18.4, yaw: 3.14, cam: 0, run: [[1.2, { moveY: 1 }], [5, { moveX: 1 }], [0.8, { aim: true }]] },
  throwwall: { x: -8, z: -18.4, yaw: 3.14, cam: 1.0, run: [[1.2, { moveY: 1 }], [0.8, { aim: true }]] },
  coverfront: { x: -8, z: -18.4, yaw: 3.14, cam: 0.5, run: [[1.2, { moveY: 1 }], [0.8, {}]] },
  coverfrontlow: { x: -8, z: -18.4, yaw: 3.14, cam: -0.7, run: [[1.2, { moveY: 1 }], [0.8, { crouch: true }]] },
  logend: { x: 11.6, z: 37.8, yaw: -1.07, cam: 0.1, run: [[1.4, { prone: true }]] },
  loginside: { x: 11.6, z: 37.8, yaw: -1.07, cam: 0, run: [[1.2, { prone: true }], [5.5, { moveY: 1 }]] },
  wood: { x: -2, z: 44, yaw: 2.9, run: [[0.5, {}]] },
  woodhut: { x: -19, z: 37, yaw: -2.4, run: [[0.5, {}]] },
  meadow: { x: 13, z: 25, yaw: 3.3, run: [[0.5, {}]] },
  croft: { x: -15.5, z: 19, yaw: -1.9, run: [[0.5, {}]] },
  bridge: { x: 2.5, z: 8.5, yaw: -2.6, run: [[0.5, {}]] },
  drain: { x: 24.5, z: 5, yaw: -2.4, run: [[0.5, {}]] },
  rocks: { x: -26, z: -18, yaw: -1.5, run: [[0.5, {}]] },
  station: { x: -1, z: -19, yaw: 3.4, run: [[0.5, {}]] },
  station2: { x: -10, z: -26.5, yaw: -1.2, run: [[0.5, {}]] },
  station3: { x: 2, z: -46, yaw: 1.9, run: [[0.5, {}]] },
  east: { x: 27, z: -33, yaw: 2.2, run: [[0.5, {}]] },
  east2: { x: 28, z: -4, yaw: 2.4, run: [[0.5, {}]] },
  yard: { x: 1, z: -24, yaw: 3.0, run: [[0.4, { crouch: true }]], wear: 'slab' },
  wardrobe: { x: -30, z: -14, yaw: 2.4, run: [[0.6, { crouch: true }]], wear: 'scree', dress: true },
  guard: { x: 0, z: -1, yaw: 3.0, run: [[0.6, { crouch: true }]], guardAhead: 3 },
  stream: { x: 14, z: 3, yaw: -1.6, run: [[1.2, { prone: true }]], wear: 'siltwash' },
};

const names = process.argv.slice(2);
mkdirSync('artifacts', { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const [w, h] = (process.env.SIZE ?? '1100x650').split('x').map(Number);
const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|fonts\.g|ERR_/.test(m.text()) && console.log(m.type(), m.text().slice(0, 900)));
page.on('pageerror', (e) => console.log('page error', e.message));
const t0 = Date.now();
await page.goto(new URL('../dist/index.html', import.meta.url).href);
await page.waitForFunction(() => window.understory, null, { timeout: 90000 });
await page.evaluate(() => window.understory.hold());
console.log('loaded in', Date.now() - t0, 'ms');
for (const name of names.length ? names : Object.keys(SCENES)) {
  const s = SCENES[name] && { ...SCENES[name], name };
  if (s) {
    if (await page.evaluate(() => !document.querySelector('#menu').hidden)) await page.evaluate(() => document.querySelector('#start').click());
    await page.evaluate((s) => {
      const g = window.understory;
      const { sim, rig } = g;
      g.setDressing(false);
      sim.reset();
      sim.player.place(s.x, s.z, s.yaw);
      if (s.quiet !== false) for (const a of sim.guards) if (Math.hypot(a.pos.x - s.x, a.pos.z - s.z) < 30 && /cover|edge|throw/.test(s.name)) a.pos.z = -48;
      if (s.guardAhead) {
        const a = sim.guards[0];
        a.pos.x = s.x + Math.sin(s.yaw) * s.guardAhead - 0.8;
        a.pos.z = s.z + Math.cos(s.yaw) * s.guardAhead;
        a.facing = s.yaw + 2.6;
      }
      if (s.wear) g.wear(s.wear);
      Object.assign(sim.throwing.carried, s.give);
      if (s.item) sim.hold(s.item);
      if (s.beside) {
        const it = sim.throwing.pickups.find((p) => p.kind === s.beside);
        const [x, z] = [s.x + Math.sin(s.yaw) * 0.6, s.z + Math.cos(s.yaw) * 0.6];
        Object.assign(it.pos, { x, y: sim.physics.ground(x, 50, z).y + 0.06, z });
      }
      g.setSensing(!!s.sense);
      const render = g.renderer.render;
      g.renderer.render = () => {};
      rig.yaw = s.yaw + (s.cam ?? 0);
      rig.pitch = 0.14;
      rig.snap();
      const cmd = g.input.command;
      for (const [seconds, over] of s.run) {
        let first = true;
        g.input.command = () => {
          const c = { moveX: 0, moveY: 0, sprint: false, slow: false, crouch: false, prone: false, action: false, interact: false, cancel: false, aim: false, pitch: rig.pitch, ...over, yaw: s.yaw };
          if (!first) c.crouch = c.prone = c.action = c.interact = false;
          first = false;
          return c;
        };
        for (let i = 0; i < Math.round(seconds * 60); i++) g.frame(1 / 60);
      }
      g.input.command = cmd;
      g.setDressing(!!s.dress);
      if (s.dress) g.frame(1 / 60);
      g.renderer.render = render;
      g.frame(1 / 600);
    }, s);
  } else await page.evaluate(() => window.understory.frame(0.016));
  await page.waitForTimeout(s?.dress ? 1500 : 150);
  await page.screenshot({ path: `artifacts/${name}.jpg`, quality: 82, type: 'jpeg' });
  console.log(name);
}
await browser.close();
