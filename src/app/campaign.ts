import type { Lesson, Orders } from '../engine/guards/orders';
import { brief, learn, NO_EXPERIENCE, type Experience } from '../engine/learning';
import type { Sim } from '../engine/sim';

const VERSION = 1;

const DESCRIBE: { [K in Lesson['kind']]: (lesson: Extract<Lesson, { kind: K }>) => string } = {
  watch: ({ place }) => `Someone now stops to look around ${place}.`,
  noise: () => 'They come less readily to things that go clunk.',
  low: () => 'Two of them have started checking the long grass.',
  sheep: () => 'It has been pointed out that nobody keeps sheep here.',
};

const describe = <K extends Lesson['kind']>(lesson: Extract<Lesson, { kind: K }>) => DESCRIBE[lesson.kind as K](lesson);

export class Campaign {
  private readonly sim: Sim;
  private readonly key: string;
  private experience: Experience;

  constructor(sim: Sim) {
    this.sim = sim;
    this.key = `understory/${VERSION}/${sim.level.name}`;
    this.experience = this.recall();
    this.startRun();
  }

  get orders(): Orders {
    return brief(this.sim.level, this.sim.nav, this.experience);
  }

  get lessons() {
    return this.orders.lessons.map(describe);
  }

  finishRun() {
    this.experience = learn(this.experience, this.sim.log.report());
    this.remember();
  }

  startRun() {
    this.sim.reset(this.orders);
  }

  forget() {
    this.experience = NO_EXPERIENCE;
    this.remember();
  }

  private recall(): Experience {
    try {
      const saved = localStorage.getItem(this.key);
      return saved ? { ...NO_EXPERIENCE, ...(JSON.parse(saved) as Experience) } : NO_EXPERIENCE;
    } catch {
      return NO_EXPERIENCE;
    }
  }

  private remember() {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.experience));
    } catch (e) {
      console.info('What the guards learn will last until this page closes.', e);
    }
  }
}
