export function one<T extends Element = HTMLElement>(selector: string, within: ParentNode = document): T {
  const found = within.querySelector<T>(selector);
  if (!found) throw new Error(`The page has no ${selector}`);
  return found;
}

type Child = Node | string;

export function make<K extends keyof HTMLElementTagNameMap>(tag: K, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.append(...children);
  return e;
}

export function quietButton(...children: Child[]) {
  const b = make('button', ...children);
  b.type = 'button';
  b.tabIndex = -1;
  return b;
}

export class Live<T extends string | number | boolean> {
  private shown: T | undefined;
  private readonly show: (value: T) => void;

  constructor(show: (value: T) => void) {
    this.show = show;
  }

  set(value: T) {
    if (value === this.shown) return;
    this.shown = value;
    this.show(value);
  }
}

export const liveText = (e: Element) => new Live<string>((text) => (e.textContent = text));
export const liveClass = (e: Element, name: string) => new Live<boolean>((on) => e.classList.toggle(name, on));
