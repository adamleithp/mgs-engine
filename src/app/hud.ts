import { UNIFORM_IDS, UNIFORMS, type ConcealmentPart, type UniformId } from '../engine/concealment';
import type { Sim } from '../engine/sim';
import { fabricSwatch } from '../render/patterns';

const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const SVG = 'http://www.w3.org/2000/svg';

const SURFACE_NAMES = { grass: 'dry grass', leaves: 'leaf litter', mud: 'mud', gravel: 'gravel', rock: 'rock', concrete: 'concrete', metal: 'metal' };
const PART_NAMES: Record<ConcealmentPart, string> = {
  base: 'Base', camo: 'Camouflage', stance: 'Stance', motion: 'Movement', foliage: 'Tall grass', shade: 'Shade', wall: 'Against wall',
};

export const KEYS: [string[], string][] = [
  [['W', 'A', 'S', 'D'], 'Move'],
  [['Shift'], 'Sprint'],
  [['X'], 'Walk slowly, on or off'],
  [['C'], 'Crouch, or hold to lie down'],
  [['Z'], 'Lie down and crawl'],
  [['Space'], 'Vault, climb, dive, or roll'],
  [['Tab'], 'Change camouflage'],
  [['1–7'], 'Change at once'],
  [['Right mouse'], 'Look closer'],
  [['V'], 'Swap shoulder'],
];

export class Hud {
  readonly root = $('#hud');
  private readonly percent = $('#percent');
  private readonly fill = $('#fill');
  private readonly seen = $('#seen');
  private readonly message = $('#message');
  private readonly parts = $('#parts');
  private readonly notice = $<SVGSVGElement>('#notice');
  private readonly cards: Record<UniformId, HTMLButtonElement>;
  private readonly worn = $('#worn');
  private readonly arcs: { back: SVGPathElement; front: SVGPathElement }[] = [];
  private readonly partValues = {} as Record<ConcealmentPart, HTMLElement>;
  private messageTimer = 0;
  private shown = '';

  constructor(onPick: (id: UniformId) => void, onToggle: () => void) {
    this.cards = {} as Record<UniformId, HTMLButtonElement>;
    UNIFORM_IDS.forEach((id, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = UNIFORMS[id].note;
      const key = document.createElement('kbd');
      key.textContent = String(i + 1);
      const text = document.createElement('div');
      const name = document.createElement('b');
      name.textContent = UNIFORMS[id].name;
      text.append(name, document.createElement('span'));
      b.append(fabricSwatch(id), key, text);
      b.addEventListener('click', () => onPick(id));
      b.tabIndex = -1;
      this.cards[id] = b;
      $('#cards').append(b);
    });
    this.worn.addEventListener('click', onToggle);
    this.worn.tabIndex = -1;
    for (const p of Object.keys(PART_NAMES) as ConcealmentPart[]) {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = PART_NAMES[p];
      row.append(dt, dd);
      this.parts.append(row);
      this.partValues[p] = dd;
    }
    const cap = (k: string) => {
      const e = document.createElement('kbd');
      e.textContent = k;
      return e;
    };
    for (const [keys, what] of KEYS) {
      const dt = document.createElement('dt');
      dt.append(...keys.map(cap));
      const dd = document.createElement('dd');
      dd.textContent = what;
      $('#keys').append(dt, dd);
    }
    for (const [key, what] of [['C', 'Crouch, hold to lie down'], ['Space', 'Vault, dive, roll'], ['Tab', 'Camouflage'], ['Shift', 'Sprint'], ['X', 'Walk']]) {
      const li = document.createElement('li');
      li.append(what, cap(key));
      $('#hints').append(li);
    }
  }

  say(text: string, seconds = 1.8) {
    this.message.textContent = text;
    this.message.classList.add('on');
    this.messageTimer = seconds;
  }

  fadeHints() {
    $('#hints').style.opacity = '0';
  }

  /** `yaw` is the camera heading, so arcs point at the guard as seen on screen. */
  update(sim: Sim, yaw: number, dressing: boolean, dt: number) {
    this.messageTimer -= dt;
    if (this.messageTimer <= 0) this.message.classList.remove('on');

    const h = Math.round(sim.hidden);
    const from = Math.round(sim.spottedFrom);
    const p = sim.player;
    const surface = p.mode === 'cover' ? p.coverSurface : p.surface;
    const text = `${h}|${from}|${surface}|${sim.uniform}`;
    if (text !== this.shown) {
      this.shown = text;
      this.percent.textContent = String(h);
      this.fill.style.transform = `scaleX(${h / 100})`;
      this.seen.textContent = `Can be seen from ${from} m`;
      this.worn.querySelector('b')!.textContent = UNIFORMS[sim.uniform].name;
      this.worn.querySelector('small')!.textContent = `on ${SURFACE_NAMES[surface]}`;
      const c = this.worn.querySelector('canvas')!;
      if (c.dataset.id !== sim.uniform) {
        c.dataset.id = sim.uniform;
        c.getContext('2d')!.drawImage(fabricSwatch(sim.uniform), 0, 0, 120, 120, 0, 0, 44, 44);
      }
    }
    this.root.classList.toggle('dressing', dressing);
    if (dressing) this.updateWardrobe(sim);
    this.updateNotice(sim, yaw);

    const g = sim.level.goal;
    const dx = g.x - p.pos.x;
    const dz = g.z - p.pos.z;
    $('#goal-text').textContent = sim.phase === 'reached' ? 'Mast reached' : `Relay mast, ${Math.round(Math.hypot(dx, dz))} m`;
    $('#goal-arrow').style.rotate = `${yaw - Math.atan2(dx, dz)}rad`;
  }

  private updateWardrobe(sim: Sim) {
    const values = UNIFORM_IDS.map((id) => sim.preview(id));
    const best = Math.max(...values);
    UNIFORM_IDS.forEach((id, i) => {
      const c = this.cards[id];
      c.querySelector('span')!.textContent = `${Math.round(values[i])}%`;
      c.setAttribute('aria-pressed', String(id === sim.uniform));
      c.classList.toggle('best', values[i] === best);
    });
    for (const [k, el] of Object.entries(this.partValues) as [ConcealmentPart, HTMLElement][]) {
      const v = Math.round(sim.concealment.parts[k]);
      el.textContent = v > 0 ? `+${v}` : String(v).replace('-', '−');
      el.parentElement!.hidden = v === 0;
    }
  }

  private updateNotice(sim: Sim, yaw: number) {
    sim.guards.forEach((g, i) => {
      let a = this.arcs[i];
      if (!a) {
        const make = (w: number) => {
          const e = document.createElementNS(SVG, 'path');
          e.setAttribute('stroke-width', String(w));
          this.notice.append(e);
          return e;
        };
        a = this.arcs[i] = { back: make(9), front: make(5) };
        a.back.setAttribute('stroke', 'rgb(24 18 9 / 0.5)');
      }
      const on = g.notice > 0.02 && sim.phase === 'playing';
      a.back.style.opacity = a.front.style.opacity = on ? '1' : '0';
      if (!on) return;
      const at = yaw - Math.atan2(g.pos.x - sim.player.pos.x, g.pos.z - sim.player.pos.z);
      const arc = (half: number) => {
        const R = 150;
        const pt = (t: number) => `${(Math.sin(t) * R).toFixed(1)} ${(-Math.cos(t) * R).toFixed(1)}`;
        return `M${pt(at - half)}A${R} ${R} 0 0 1 ${pt(at + half)}`;
      };
      a.back.setAttribute('d', arc(0.3));
      a.front.setAttribute('d', arc(0.02 + 0.28 * Math.min(1, g.notice)));
      a.front.setAttribute('stroke', g.state === 'alert' ? '#ef5b3a' : g.notice >= 0.35 ? '#f0a03c' : '#f3ead6');
    });
  }
}
