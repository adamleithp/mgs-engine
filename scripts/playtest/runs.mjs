import assert from 'node:assert/strict';
import { finish, get, page, step, until } from './session.mjs';

await page.click('#start');
await step('B is a sheep, click bleats, Space sheds it in a dive', async () => {
  await page.keyboard.press('b');
  await until(() => window.understory.sim.disguise.convincing, 'sheep');
  assert.match(await get(() => document.querySelector('#worn').textContent), /Probably a sheep/);
  await page.mouse.down();
  await page.waitForTimeout(250);
  await page.mouse.up();
  await page.mouse.down();
  await until(() => window.understory.sim.disguise.sinceBleat < 1, 'bleat');
  await page.mouse.up();
  await page.keyboard.down('w');
  await page.keyboard.press('Space');
  await until(() => window.understory.sim.player.mode === 'dive', 'dive');
  assert.equal(await get(() => window.understory.sim.disguise.worn), false);
  await page.keyboard.up('w');
  await until(() => window.understory.sim.player.mode === 'ground', 'landed');
});
const guardFacingYou = (away) =>
  page.evaluate((d) => {
    const { sim } = window.understory;
    const g = sim.guards[0];
    Object.assign(g.pos, { ...sim.player.pos, z: sim.player.pos.z - d });
    g.facing = 0;
  }, away);
await step('time slows when nearly caught, then runs on', async () => {
  await get(() => {
    const { sim } = window.understory;
    sim.reset();
    sim.player.place(1, -24, Math.PI);
  });
  await guardFacingYou(9);
  await until(() => window.understory.sim.closeCall, 'close call');
  assert.equal(await get(() => document.querySelector('#hud').classList.contains('close-call')), true);
  const [world, real] = await page.evaluate(async () => {
    const { sim } = window.understory;
    await new Promise((r) => setTimeout(r, 250));
    const [t, w] = [sim.time, performance.now()];
    await new Promise((r) => setTimeout(r, 900));
    return [sim.time - t, (performance.now() - w) / 1000];
  });
  assert.ok(world / real > 0.2 && world / real < 0.5, `time ran at ${world / real}`);
  await until(() => window.understory.sim.closeCall === null, 'over');
});
await step('being caught ends the run, says what they learned, and offers another try', async () => {
  await guardFacingYou(1);
  await until(() => document.querySelector('#menu-title').textContent === 'Caught', 'caught');
  await page.waitForTimeout(1300);
  await page.click('#start');
  await until(() => window.understory.sim.phase === 'playing' && window.understory.sim.time < 2, 'restart');
});
await step('reaching the mast ends the run', async () => {
  await get(() => {
    const { sim } = window.understory;
    for (let i = 0; i < 12 * 60; i++) sim.log.observe({ x: -14, z: 10 }, true, false, 1 / 60);
    sim.log.spotted({ x: -14, z: 10 });
    sim.player.place(-1.5, -48.6, 0);
  });
  await until(() => document.querySelector('#menu-title').textContent === 'Mast reached', 'menu');
  assert.match(await get(() => document.querySelector('#menu-text').textContent), /Across the valley in/);
});
await step('what guards learn is shown, sets the next run, survives a reload, and can be wiped', async () => {
  const lessons = () => get(() => document.querySelectorAll('#learned:not([hidden]) li').length);
  assert.ok((await lessons()) > 0);
  await page.waitForTimeout(1300);
  await page.click('#start');
  const stops = () => get(() => window.understory.sim.orders.guards.reduce((n, g) => n + g.route.length, 0));
  const taught = await stops();
  await page.reload();
  await page.waitForFunction(() => window.understory, null, { timeout: 90000 });
  assert.ok((await lessons()) > 0);
  assert.equal(await stops(), taught);
  await page.click('#forget');
  assert.equal(await lessons(), 0);
  assert.ok((await stops()) < taught);
});
await finish();
