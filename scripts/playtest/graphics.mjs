import assert from 'node:assert/strict';
import { openGame } from '../browser.mjs';

const { browser, page, errors } = await openGame({ width: 320, height: 200 });

const report = await page.evaluate(async () => {
  const game = window.understory;
  const { sim, renderer } = game;
  const gl = renderer.getContext();
  const built = [];
  const happened = new Set();
  let doing = 'play';
  const { compileShader } = gl;
  const drawing = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'];
  gl.compileShader = (shader) => {
    built.push(doing);
    compileShader.call(gl, shader);
  };
  for (const name of drawing) gl[name] = () => {};
  document.querySelector('#start').click();
  game.hold();
  const during = (what, act, frames = 12) => {
    doing = what;
    act();
    for (let i = 0; i < frames; i++) {
      game.frame(1 / 60);
      for (const e of sim.events) happened.add(e.type);
    }
  };
  const press = (type, code) => dispatchEvent(new KeyboardEvent(type, { code }));
  during('play', () => {});
  during('sense', () => game.shortcut('sense'));
  during('sense with every guard known', () => {
    sim.guards.forEach((g, i) => {
      Object.assign(g.pos, { ...sim.player.pos, x: sim.player.pos.x + i * 2 - 3, z: sim.player.pos.z - 9 - i * 6 });
      g.known = true;
    });
  });
  during('sense off', () => game.shortcut('sense'), 40);
  sim.reset();
  for (let i = 0; i < 7; i++) during(`camouflage ${i}`, () => game.wear(i), 3);
  for (const kind of ['rock', 'brick', 'bottle', 'tin']) {
    sim.throwing.carried[kind] = 2;
    sim.hold(kind);
    during(`aiming a ${kind}`, () => game.input.controls.down('aim'), 30);
    during(`throwing a ${kind}`, () => game.input.controls.up('aim'), 60);
  }
  during('threat ring', () => press('keydown', 'KeyC'), 30);
  press('keyup', 'KeyC');
  const ringed = sim.player.sneaking;
  during('sheep', () => press('keydown', 'KeyB'), 60);
  during('dive', () => {
    press('keydown', 'KeyW');
    press('keydown', 'Space');
  }, 60);
  press('keyup', 'KeyW');
  for (const name of drawing) delete gl[name];

  const lose = gl.getExtension('WEBGL_lose_context');
  const next = (event) => new Promise((done) => renderer.domElement.addEventListener(event, () => setTimeout(done), { once: true }));
  const lost = next('webglcontextlost');
  lose.loseContext();
  await lost;
  const paused = !game.running && document.querySelector('#menu-title').textContent;
  const back = next('webglcontextrestored');
  lose.restoreContext();
  await back;
  delete gl.compileShader;
  document.querySelector('#start').click();
  game.frame(1 / 60);
  const pixel = new Uint8Array(4);
  gl.readPixels(160, 150, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  return { ringed, built, happened: [...happened], paused, running: game.running, pixel: [...pixel] };
});

for (const what of ['uniform', 'aim', 'throw', 'impact', 'disguise', 'dive']) assert.ok(report.happened.includes(what), `never saw ${what}`);
assert.ok(report.ringed, 'never sneaked');
assert.deepEqual(report.built, [], 'shaders were built during play');
console.log('ok nothing in the game makes the browser build shaders mid-play');
assert.equal(report.paused, 'Paused');
assert.ok(report.running && report.pixel.some((v, i) => i < 3 && v > 20), `picture after recovery: ${report.pixel}`);
console.log('ok losing the graphics card pauses the game, and it carries on afterwards');
assert.deepEqual(errors, []);
await browser.close();
