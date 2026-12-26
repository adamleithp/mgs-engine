import { make, one } from './dom';
import { KEYS } from './keys';

export interface Screen {
  title: string;
  text: string;
  button: string;
  lessons?: readonly string[];
  onStart?: () => void;
}

export class Menu {
  private readonly root = one('#menu');
  private readonly title = one('#menu-title');
  private readonly text = one('#menu-text');
  private readonly start = one<HTMLButtonElement>('#start');
  private readonly learned = one('#learned');
  private readonly lessons = one('#lessons');
  private readonly keys = one('#keys');
  private onStart: (() => void) | undefined;

  constructor(play: () => void, forget: () => void, showKeys: boolean) {
    for (const [keys, what] of KEYS) this.keys.append(make('dt', ...keys.map((k) => make('kbd', k))), make('dd', what));
    this.keys.hidden = !showKeys;
    this.start.addEventListener('click', () => {
      const prepare = this.onStart;
      this.onStart = undefined;
      this.root.hidden = true;
      prepare?.();
      play();
    });
    one('#forget').addEventListener('click', () => {
      this.learned.hidden = true;
      forget();
    });
  }

  ready(lessons: readonly string[]) {
    this.start.disabled = false;
    this.start.textContent = 'Play';
    this.showLessons(lessons);
  }

  show({ title, text, button, lessons = [], onStart }: Screen) {
    this.title.textContent = title;
    this.text.textContent = text;
    this.start.textContent = button;
    this.onStart = onStart;
    this.showLessons(lessons);
    this.root.hidden = false;
    this.start.focus({ preventScroll: true });
  }

  private showLessons(lessons: readonly string[]) {
    this.learned.hidden = lessons.length === 0;
    this.keys.classList.toggle('brief', lessons.length > 0);
    this.lessons.replaceChildren(...lessons.map((l) => make('li', l)));
  }
}
