import assert from 'node:assert/strict';
import { openGame } from '../browser.mjs';

const { browser, page, errors } = await openGame({ width: 480, height: 300 });
await page.evaluate(() => (window.understory.renderer.render = () => {}));

let done = 0;

export { page };

export const get = (f) => page.evaluate(f);

export const until = (f, what) => page.waitForFunction(f, null, { timeout: 15000 }).catch(() => assert.fail(`timed out: ${what}`));

export const player = () =>
  get(() => {
    const { player: p, camouflage, phase } = window.understory.sim;
    const { uniform, hidden } = camouflage;
    return { ...p.pos, stance: p.stance, mode: p.mode, speed: p.speed, uniform, hidden, phase };
  });

export async function step(name, check) {
  await check();
  done++;
  console.log('ok', name);
}

export async function finish() {
  assert.deepEqual(errors, []);
  console.log(`${done} browser checks passed, no page errors`);
  await browser.close();
}
