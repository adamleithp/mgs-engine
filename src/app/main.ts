import './style.css';
import { Sim } from '../engine/sim';
import { valley } from '../game/valley/valley';
import { one } from './dom';
import { Game } from './game';

declare global {
  interface Window {
    understory?: Game;
  }
}

const painted = () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)));

async function boot() {
  const status = one('#start');
  await painted();
  const sim = await Sim.create(valley);
  status.textContent = 'Growing grass';
  await painted();
  const game = new Game(sim, one<HTMLCanvasElement>('#view'));
  status.textContent = 'Waking the guards';
  await painted();
  await game.open();
  window.understory = game;
}

boot().catch((e: unknown) => {
  console.error(e);
  one('#menu-text').textContent = `The game could not start on this device. ${e instanceof Error ? e.message : ''}`;
  one('#start').hidden = true;
});
