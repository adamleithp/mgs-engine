import { describe, expect, it, vi } from 'vitest';
import { Controls, type Player } from '../src/app/input/controls';
import { Pace } from '../src/app/pace';

function setup(state: { aiming?: boolean; dressing?: boolean } = {}) {
  const player = {
    aiming: state.aiming ?? false,
    dressing: state.dressing ?? false,
    look: vi.fn(),
    shortcut: vi.fn(),
    showSwitcher: vi.fn(),
    wear: vi.fn(),
    lostMouse: vi.fn(),
  } satisfies Player;
  const controls = new Controls(player);
  controls.enabled = true;
  return { player, controls };
}

describe('controls', () => {
  it('a press reaches the game exactly once', () => {
    const { controls } = setup();
    controls.down('action');
    expect(controls.command(0, 0).action).toBe(true);
    expect(controls.command(0, 0).action).toBe(false);
  });

  it('tapping the stance button crouches and holding it lies down, never both', () => {
    const { controls } = setup();
    controls.down('stance');
    controls.update(0.1);
    controls.up('stance');
    expect(controls.command(0, 0)).toMatchObject({ crouch: true, prone: false });
    controls.down('stance');
    controls.update(0.3);
    expect(controls.command(0, 0)).toMatchObject({ crouch: false, prone: true });
    controls.up('stance');
    expect(controls.command(0, 0)).toMatchObject({ crouch: false, prone: false });
  });

  it('two devices holding the same thing need two releases', () => {
    const { controls } = setup();
    controls.down('sprint');
    controls.down('sprint');
    controls.up('sprint');
    expect(controls.command(0, 0).sprint).toBe(true);
    controls.up('sprint');
    expect(controls.command(0, 0).sprint).toBe(false);
  });

  it('sticks add up to no more than full tilt', () => {
    const { controls } = setup();
    Object.assign(controls.addStick(), { x: 1, y: 1 });
    Object.assign(controls.addStick(), { x: 0, y: 1 });
    const { moveX, moveY } = controls.command(0, 0);
    expect(Math.hypot(moveX, moveY)).toBeCloseTo(1);
  });

  it.each(['stance', 'prone', 'action', 'interact', 'disguise', 'sense', 'switcher'] as const)('%s during a throw only cancels it', (control) => {
    const { controls, player } = setup({ aiming: true });
    controls.down('aim');
    controls.down(control);
    expect(controls.command(0, 0)).toMatchObject({ aim: false, cancel: true, crouch: false, prone: false, action: false, interact: false, disguise: false });
    expect(player.shortcut).not.toHaveBeenCalled();
    expect(player.showSwitcher).not.toHaveBeenCalled();
  });

  it('Esc cancels a throw, and one more press pauses', () => {
    const { controls, player } = setup({ aiming: true });
    controls.escape();
    expect(player.shortcut).not.toHaveBeenCalled();
    player.aiming = false;
    controls.escape();
    expect(player.shortcut).not.toHaveBeenCalled();
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
    controls.escape();
    expect(player.shortcut).toHaveBeenCalledWith('pause');
    vi.restoreAllMocks();
  });

  it('ignores everything while a menu is open, and letting go cancels a throw', () => {
    const { controls } = setup();
    controls.down('aim');
    controls.releaseAll();
    expect(controls.command(0, 0)).toMatchObject({ aim: false, cancel: true });
    controls.enabled = false;
    controls.down('action');
    expect(controls.command(0, 0).action).toBe(false);
  });
});

describe('pace', () => {
  it('drops quickly for a close call, recovers more gently, and dressing is slower still', () => {
    const pace = new Pace();
    const run = (dressing: boolean, close: boolean, seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) pace.update(dressing, close, 1 / 60);
      return pace.speed;
    };
    expect(run(false, true, 0.15)).toBeLessThan(0.45);
    expect(run(false, false, 0.15)).toBeLessThan(0.85);
    expect(run(false, false, 1)).toBeCloseTo(1, 2);
    expect(run(true, true, 1)).toBeCloseTo(0.15, 2);
  });
});
