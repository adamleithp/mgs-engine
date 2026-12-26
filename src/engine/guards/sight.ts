import { sightDistance } from '../concealment';
import { angleDelta, clamp01, dist2d, lerp, yawOf, type Vec3 } from '../math';
import type { Physics } from '../world/physics';
import { GUARD_TUNING } from './tuning';

export interface Target {
  readonly pos: Vec3;
  readonly hidden: number;
  readonly lowness: number;
  readonly outline: readonly Vec3[];
}

export interface Watcher {
  readonly pos: Vec3;
  readonly heading: number;
  readonly keen: boolean;
  readonly combing: number;
}

export function sightRange(w: Watcher, t: Pick<Target, 'hidden' | 'lowness'>): number {
  const combed = t.lowness > GUARD_TUNING.lowBelow ? w.combing : 0;
  return sightDistance(t.hidden - combed) * (w.keen ? GUARD_TUNING.alertSight : 1);
}

export function perceive(w: Watcher, t: Target, physics: Physics): number {
  const d = dist2d(w.pos, t.pos);
  if (d > GUARD_TUNING.furthestSight) return 0;
  const off = Math.abs(angleDelta(w.heading, yawOf(t.pos.x - w.pos.x, t.pos.z - w.pos.z)));
  const attention = off > GUARD_TUNING.periphery ? 0 : off > GUARD_TUNING.focus ? GUARD_TUNING.peripheralSight : 1;
  const range = Math.max(sightRange(w, t) * attention, GUARD_TUNING.touchSight);
  if (d > range) return 0;
  const eye = { x: w.pos.x, y: w.pos.y + GUARD_TUNING.eye, z: w.pos.z };
  let visible = 0;
  for (const p of t.outline) if (!physics.blocked(eye, p)) visible++;
  if (!visible) return 0;
  return lerp(0.3, 1, clamp01(1 - d / range)) * lerp(0.45, 1, (visible - 1) / Math.max(1, t.outline.length - 1));
}
