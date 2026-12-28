import {
  computeConcealment,
  computeSheep,
  sightDistance,
  UNIFORM_IDS,
  type Concealment,
  type ConcealmentInput,
  type UniformId,
} from './concealment';
import type { Disguise } from './disguise';
import { damp } from './math';
import type { Player } from './player/player';
import { tabulate } from './tabulate';
import type { Level } from './world/level';
import type { Physics } from './world/physics';

export type CamouflageEvent = { type: 'uniform'; uniform: UniformId };

export interface Suspicion {
  readonly onEdge: boolean;
  readonly sheepDoubt: number;
}

const DIAL_RATE = 7;
const UNSUSPECTING: Suspicion = { onEdge: false, sheepDoubt: 0 };

export class Camouflage {
  hidden = 0;
  private worn: UniformId = 'fieldcoat';
  private reading: Concealment;
  private readonly level: Level;
  private readonly physics: Physics;
  private readonly player: Player;
  private readonly disguise: Disguise;
  private readonly announce: (event: CamouflageEvent) => void;

  constructor(level: Level, physics: Physics, player: Player, disguise: Disguise, announce: (event: CamouflageEvent) => void) {
    this.level = level;
    this.physics = physics;
    this.player = player;
    this.disguise = disguise;
    this.announce = announce;
    this.reading = this.read(UNSUSPECTING);
  }

  get uniform() {
    return this.worn;
  }

  get parts() {
    return this.reading.parts;
  }

  get seenFrom() {
    return sightDistance(this.hidden);
  }

  reset() {
    this.reading = this.read(UNSUSPECTING);
    this.hidden = this.reading.hidden;
  }

  step(suspicion: Suspicion, dt: number) {
    this.reading = this.read(suspicion);
    this.hidden = damp(this.hidden, this.reading.hidden, DIAL_RATE, dt);
  }

  wear(uniform: UniformId) {
    if (uniform === this.worn) return;
    this.worn = uniform;
    this.announce({ type: 'uniform', uniform });
  }

  previews(): Record<UniformId, number> {
    const here = this.surroundings();
    return tabulate(UNIFORM_IDS, (uniform) => computeConcealment({ ...here, uniform }).hidden);
  }

  private read({ onEdge, sheepDoubt }: Suspicion): Concealment {
    if (!this.disguise.convincing) return computeConcealment(this.surroundings());
    const { surface, speed } = this.player;
    return computeSheep({ surface, speed, alarmed: onEdge, doubt: sheepDoubt });
  }

  private surroundings(): ConcealmentInput {
    const p = this.player;
    return {
      uniform: this.worn,
      surface: p.backdrop,
      lowness: p.lowness,
      speed: p.speed,
      stillFor: p.stillFor,
      foliage: this.level.foliage(p.pos.x, p.pos.z),
      inShade: this.inShade(),
      againstWall: p.cover?.pressed ?? false,
    };
  }

  private inShade() {
    const { pos, height } = this.player;
    const { sun, canopies } = this.level;
    const chest = { x: pos.x, y: pos.y + Math.max(0.3, height * 0.6), z: pos.z };
    for (const c of canopies) {
      const dx = c.pos.x - chest.x;
      const dy = c.pos.y - chest.y;
      const dz = c.pos.z - chest.z;
      const along = dx * sun.x + dy * sun.y + dz * sun.z;
      if (along > 0 && dx * dx + dy * dy + dz * dz - along * along < c.radius * c.radius) return true;
    }
    return this.physics.shaded(chest, sun);
  }
}
