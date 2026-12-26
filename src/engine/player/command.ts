import type { Vec3 } from '../math';

export interface Command {
  moveX: number;
  moveY: number;
  yaw: number;
  pitch: number;
  aim: boolean;
  sprint: boolean;
  slow: boolean;
  crouch: boolean;
  prone: boolean;
  action: boolean;
  interact: boolean;
  disguise: boolean;
  cancel: boolean;
}

export const idleCommand = (yaw = 0): Command => ({
  moveX: 0,
  moveY: 0,
  yaw,
  pitch: 0,
  aim: false,
  sprint: false,
  slow: false,
  crouch: false,
  prone: false,
  action: false,
  interact: false,
  disguise: false,
  cancel: false,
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
