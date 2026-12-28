import type { Guard } from '../../engine/guards/guard';
import { GUARD_TUNING } from '../../engine/guards/tuning';
import { yawOf } from '../../engine/math';
import type { Sim } from '../../engine/sim';
import { Live, one } from '../dom';
import { svgPath } from './icons';

const RADIUS = 150;
const HALF_WIDTH = 0.3;
const THINNEST = 0.02;
const COLOURS = { unsure: '#f3ead6', curious: '#f0a03c', closing: '#fff7e4', alert: '#ef5b3a' };

const point = (angle: number) => `${(Math.sin(angle) * RADIUS).toFixed(1)} ${(-Math.cos(angle) * RADIUS).toFixed(1)}`;
const arc = (at: number, half: number) => `M${point(at - half)}A${RADIUS} ${RADIUS} 0 0 1 ${point(at + half)}`;

class NoticeArc {
  private readonly back = svgPath(9, 'rgb(24 18 9 / 0.5)');
  private readonly front = svgPath(5, COLOURS.unsure);
  private readonly colour = new Live<string>((c) => this.front.setAttribute('stroke', c));
  private readonly visible = new Live<boolean>((on) => {
    this.back.style.display = this.front.style.display = on ? '' : 'none';
  });
  private readonly closing = new Live<boolean>((on) => {
    this.back.setAttribute('stroke-width', on ? '17' : '9');
    this.front.setAttribute('stroke-width', on ? '12' : '5');
  });

  constructor(parent: Element) {
    parent.append(this.back, this.front);
  }

  update(g: Guard, at: number, playing: boolean) {
    const visible = playing && g.notice > 0.02;
    this.visible.set(visible);
    if (!visible) return;
    const closing = g.state === 'doubletake';
    const filled = closing ? g.doubleTakeLeft : Math.min(1, g.notice);
    this.closing.set(closing);
    this.colour.set(closing ? COLOURS.closing : g.state === 'alert' ? COLOURS.alert : g.notice >= GUARD_TUNING.curiousAt ? COLOURS.curious : COLOURS.unsure);
    this.back.setAttribute('d', arc(at, HALF_WIDTH));
    this.front.setAttribute('d', arc(at, THINNEST + (HALF_WIDTH - THINNEST) * filled));
  }
}

export class NoticeArcs {
  private readonly arcs: readonly NoticeArc[];

  constructor(guards: number) {
    const parent = one<SVGSVGElement>('#notice');
    this.arcs = Array.from({ length: guards }, () => new NoticeArc(parent));
  }

  update({ guards, player, phase }: Sim, cameraYaw: number) {
    guards.forEach((g, i) => {
      const at = cameraYaw - yawOf(g.pos.x - player.pos.x, g.pos.z - player.pos.z);
      this.arcs[i].update(g, at, phase === 'playing');
    });
  }
}
