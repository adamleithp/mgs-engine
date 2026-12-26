// Plays the built page with a real keyboard and mouse, and checks what happens. Run `npm run build` first.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 480, height: 300 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/ERR_|fonts/.test(m.text()) && errors.push(m.text()));
await page.goto(new URL('../dist/index.html', import.meta.url).href);
await page.waitForSelector('#start:enabled', { timeout: 60000 });

// This checks input and game flow. Without a graphics card one drawn frame takes about a second, which
// starves both, so stop drawing here; shots.mjs covers what is on screen.
await page.evaluate(() => (window.understory.renderer.render = () => {}));

const get = (f) => page.evaluate(f);
const player = () => get(() => { const { player: p, uniform, hidden, phase } = window.understory.sim; return { ...p.pos, stance: p.stance, mode: p.mode, speed: p.speed, uniform, hidden, phase }; });
const until = (f, what) => page.waitForFunction(f, null, { timeout: 15000 }).catch(() => assert.fail(`timed out: ${what}`));
const done = [];
const step = async (name, f) => { await f(); done.push(name); console.log('ok', name); };

await step('Play starts the game', async () => {
  await page.click('#start');
  assert.equal(await get(() => document.querySelector('#menu').hidden), true);
});
await step('W walks forward and release stops', async () => {
  const a = await player();
  await page.keyboard.down('w');
  await until(() => window.understory.sim.player.speed > 3, 'speed');
  await page.keyboard.up('w');
  await until(() => window.understory.sim.player.speed === 0, 'stop');
  const b = await player();
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5);
});
await step('mouse turns the camera', async () => {
  const a = await get(() => window.understory.rig.yaw);
  await page.mouse.move(200, 150);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(300, 150, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  assert.notEqual(await get(() => window.understory.rig.yaw), a);
});
await step('tap C crouches, hold C lies down, Z gets up to a crouch', async () => {
  await page.keyboard.press('c', { delay: 40 });
  await until(() => window.understory.sim.player.stance === 'crouch', 'crouch');
  await page.keyboard.down('c');
  await until(() => window.understory.sim.player.stance === 'prone', 'prone');
  await page.keyboard.up('c');
  await page.waitForTimeout(300);
  assert.equal((await player()).stance, 'prone');
  await page.keyboard.press('z');
  await until(() => window.understory.sim.player.stance === 'crouch', 'crouch again');
});
await step('number keys change camouflage at once', async () => {
  await page.keyboard.press('3');
  assert.equal((await player()).uniform, 'dapplewood');
});
await step('hold Tab for the switcher: up/down camouflage, left/right item, time slows, let go closes', async () => {
  const open = () => document.querySelector('#hud').classList.contains('dressing');
  await page.keyboard.down('Tab');
  await until(open, 'open');
  await page.keyboard.press('ArrowDown');
  assert.equal((await player()).uniform, 'siltwash');
  await page.keyboard.press('w');
  assert.equal((await player()).uniform, 'dapplewood');
  await page.mouse.wheel(0, 100);
  await until(() => window.understory.sim.uniform === 'siltwash', 'wheel');
  await page.keyboard.press('ArrowRight');
  assert.equal(await get(() => window.understory.sim.throwing.selected), 'brick');
  await page.keyboard.press('a');
  assert.equal(await get(() => window.understory.sim.throwing.selected), 'rock');
  assert.equal((await player()).speed, 0);
  const ratio = await page.evaluate(async () => {
    const { sim } = window.understory;
    const [t, w] = [sim.time, performance.now()];
    await new Promise((r) => setTimeout(r, 1500));
    return (sim.time - t) / ((performance.now() - w) / 1000);
  });
  assert.ok(ratio < 0.3, `time ran at ${ratio}`);
  await page.keyboard.up('Tab');
  await until(() => !document.querySelector('#hud').classList.contains('dressing'), 'close');
});
const rocks = () => get(() => window.understory.sim.throwing.carried.rock);
const aim = async () => {
  await page.mouse.down();
  // The first click after losing the mouse only takes it back.
  await page.waitForTimeout(250);
  if (!(await get(() => window.understory.sim.throwing.aiming))) {
    await page.mouse.up();
    await page.mouse.down();
  }
  await until(() => window.understory.sim.throwing.aiming, 'aim');
};
const idle = () => until(() => !window.understory.sim.throwing.busy, 'cancel');
await step('Esc, another key and the right button each cancel a throw without using anything up', async () => {
  const before = await player();
  for (const cancel of [() => page.keyboard.press('Escape'), () => page.keyboard.press('c'), () => page.mouse.click(200, 150, { button: 'right' })]) {
    await aim();
    await cancel();
    await idle();
    await page.mouse.up();
    await page.waitForTimeout(400);
    assert.equal(await rocks(), 2);
    assert.equal(await get(() => document.querySelector('#menu').hidden), true, 'still playing');
  }
  assert.equal((await player()).stance, before.stance);
});
await step('losing the mouse mid-throw cancels it instead of pausing', async () => {
  await aim();
  const locked = await get(() => { const on = !!document.pointerLockElement; document.exitPointerLock(); return on; });
  if (locked) await idle();
  else console.log('   (no pointer lock here, not exercised)');
  if (!locked) await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.waitForTimeout(1300);
  assert.equal(await rocks(), 2);
  assert.equal(await get(() => document.querySelector('#menu').hidden), true);
});
await step('pausing mid-throw does not throw on return', async () => {
  await aim();
  await get(() => window.dispatchEvent(new Event('blur')));
  await idle();
  await page.mouse.up();
  await page.waitForTimeout(300);
  assert.equal(await rocks(), 2);
  if (await get(() => !document.querySelector('#menu').hidden)) {
    await page.waitForTimeout(1300);
    await page.click('#start');
  }
});
await step('hold, let go: the rock lands where the arc said', async () => {
  await aim();
  await page.waitForTimeout(400);
  const aimed = await get(() => { const { sim, rig } = window.understory; return sim.throwing.predict(rig.yaw, rig.pitch, 1 / 60).impact.pos; });
  await get(() => {
    const { sim } = window.understory;
    const step = sim.step.bind(sim);
    sim.step = (c) => {
      step(c);
      const hit = sim.throwing.events.find((e) => e.type === 'impact');
      if (hit) window.landed ??= hit.pos;
    };
  });
  await page.mouse.up();
  await until(() => window.landed, 'landing');
  const landed = await get(() => window.landed);
  const off = Math.hypot(landed.x - aimed.x, landed.z - aimed.z);
  assert.ok(off < 0.15, `landed ${off} m from the mark`);
  assert.equal(await rocks(), 1);
});
await step('E picks up what is in reach', async () => {
  await get(() => {
    const { sim } = window.understory;
    Object.assign(sim.throwing.pickups.find((p) => p.kind === 'brick').pos, { x: sim.player.pos.x + 0.5, y: sim.player.pos.y + 0.06, z: sim.player.pos.z });
  });
  await until(() => /Pick up brick/.test(document.querySelector('#prompt').textContent), 'prompt');
  await page.keyboard.press('e');
  await until(() => window.understory.sim.throwing.carried.brick === 1, 'pickup');
});
await step('Q turns the sense view on and off', async () => {
  await page.keyboard.press('q');
  await until(() => window.understory.sensed() > 0.95, 'on');
  await page.keyboard.press('q');
  await until(() => window.understory.sensed() < 0.05, 'off');
});
await step('P pauses and Continue resumes in place', async () => {
  await page.keyboard.press('p');
  await until(() => !document.querySelector('#menu').hidden, 'menu');
  const t = await get(() => window.understory.sim.time);
  await page.waitForTimeout(300);
  assert.equal(await get(() => window.understory.sim.time), t);
  await page.waitForTimeout(1300); // Chrome refuses pointer lock for a moment after leaving it
  await page.click('#start');
  await until(() => document.querySelector('#menu').hidden, 'resume');
});
await step('being caught offers another try, from the start', async () => {
  await get(() => {
    const { sim } = window.understory;
    const g = sim.guards[0];
    Object.assign(g.pos, { ...sim.player.pos, z: sim.player.pos.z - 2.5 });
    g.facing = 0;
  });
  await until(() => document.querySelector('#menu-title').textContent === 'Caught', 'caught');
  await page.waitForTimeout(1300);
  await page.click('#start');
  await until(() => window.understory.sim.phase === 'playing' && window.understory.sim.time < 2, 'restart');
});
await step('reaching the mast is announced', async () => {
  await get(() => window.understory.sim.player.place(-1.5, -48.6, 0));
  await until(() => /Mast reached in/.test(document.querySelector('#message').textContent), 'message');
});
assert.deepEqual(errors, []);
console.log(`${done.length} browser checks passed, no page errors`);
await browser.close();
