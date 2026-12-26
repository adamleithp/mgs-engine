import type { Command, Hands } from './command';

export type Mode = 'ground' | 'air' | 'cover' | 'vault' | 'dive' | 'roll';

export interface Activity {
  readonly mode: Mode;
  readonly takesPresses: boolean;
  step(cmd: Command, hands: Hands, dt: number): Activity | null;
}
