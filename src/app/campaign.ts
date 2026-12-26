import type { Lesson, Orders } from '../engine/guards/orders';
import { brief, learn, NO_EXPERIENCE, type Experience } from '../engine/learning';
import type { Sim } from '../engine/sim';

const VERSION = 1;

function describe(lesson: Lesson): string {
  switch (lesson.kind) {
    case 'watch':
      return `Someone now stops to look around ${lesson.place}.`;
    case 'noise':
      return 'They come less readily to things that go clunk.';
    case 'low':
      return 'Two of them have started checking the long grass.';
    case 'sheep':
      return 'It has been pointed out that nobody keeps sheep here.';
  }
}

type Fields<T> = { readonly [K in keyof T]?: unknown };

const isObject = (v: unknown): v is object => typeof v === 'object' && v !== null;
const areNumbers = (...values: unknown[]) => values.every((v) => Number.isFinite(v));

function isHotSpot(v: unknown): v is Experience['hotSpots'][number] {
  if (!isObject(v)) return false;
  const { x, z, heat }: Fields<Experience['hotSpots'][number]> = v;
  return areNumbers(x, z, heat);
}

function isExperience(v: unknown): v is Experience {
  if (!isObject(v)) return false;
  const { runs, hotSpots, lures, crawling, sheep }: Fields<Experience> = v;
  return areNumbers(runs, lures, crawling, sheep) && Array.isArray(hotSpots) && hotSpots.every(isHotSpot);
}

export class Campaign {
  private readonly sim: Sim;
  private readonly key: string;
  private experience: Experience;
  private orders: Orders;

  constructor(sim: Sim) {
    this.sim = sim;
    this.key = `understory/${VERSION}/${sim.level.name}`;
    this.experience = this.recall();
    this.orders = this.plan();
    this.startRun();
  }

  get lessons() {
    return this.orders.lessons.map(describe);
  }

  startRun() {
    this.sim.reset(this.orders);
  }

  finishRun() {
    this.know(learn(this.experience, this.sim.log.report()));
  }

  forget() {
    this.know(NO_EXPERIENCE);
  }

  private plan() {
    return brief(this.sim.level, this.sim.nav, this.experience);
  }

  private know(experience: Experience) {
    this.experience = experience;
    this.orders = this.plan();
    try {
      localStorage.setItem(this.key, JSON.stringify(experience));
    } catch (e) {
      console.info('What the guards learn will last until this page closes.', e);
    }
  }

  private recall(): Experience {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.key) ?? 'null');
      return isExperience(saved) ? saved : NO_EXPERIENCE;
    } catch {
      return NO_EXPERIENCE;
    }
  }
}
