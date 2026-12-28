import type { Vec3 } from '../math';
import { tabulate } from '../tabulate';

export const PRESSES = ['crouch', 'prone', 'action', 'interact', 'disguise', 'cancel'] as const;
export type Press = (typeof PRESSES)[number];

export interface Command extends Record<Press, boolean> {
  moveX: number;
  moveY: number;
  yaw: number;
  pitch: number;
  aim: boolean;
  sprint: boolean;
  slow: boolean;
}

const UNPRESSED = tabulate(PRESSES, () => false);

export const anyPress = (cmd: Command) => PRESSES.some((press) => cmd[press]);
export const withoutPresses = (cmd: Command): Command => ({ ...cmd, ...UNPRESSED });

export const idleCommand = (yaw = 0): Command => ({
  moveX: 0,
  moveY: 0,
  yaw,
  pitch: 0,
  aim: false,
  sprint: false,
  slow: false,
  ...UNPRESSED,
});

export type Hands = 'free' | 'aiming' | 'full';

export interface Wish extends Pick<Vec3, 'x' | 'z'> {
  mag: number;
}

const NOWHERE: Readonly<Wish> = { x: 0, z: 0, mag: 0 };
const DEAD_ZONE = 0.08;

export function wishOf(cmd: Command): Readonly<Wish> {
  const mag = Math.min(1, Math.hypot(cmd.moveX, cmd.moveY));
  if (mag < DEAD_ZONE) return NOWHERE;
  const s = Math.sin(cmd.yaw);
  const c = Math.cos(cmd.yaw);
  const x = s * cmd.moveY - c * cmd.moveX;
  const z = c * cmd.moveY + s * cmd.moveX;
  const l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l, mag };
}
