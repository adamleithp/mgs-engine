export class MinHeap {
  private readonly costs: Float64Array;
  private readonly values: Int32Array;
  private size = 0;

  constructor(capacity: number) {
    this.costs = new Float64Array(capacity);
    this.values = new Int32Array(capacity);
  }

  get empty() {
    return this.size === 0;
  }

  clear() {
    this.size = 0;
  }

  private swap(a: number, b: number) {
    const { costs, values } = this;
    [costs[a], costs[b]] = [costs[b], costs[a]];
    [values[a], values[b]] = [values[b], values[a]];
  }

  push(cost: number, value: number) {
    let i = this.size++;
    this.costs[i] = cost;
    this.values[i] = value;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.costs[parent] <= this.costs[i]) return;
      this.swap(parent, i);
      i = parent;
    }
  }

  pop(): number {
    const top = this.values[0];
    const last = --this.size;
    this.costs[0] = this.costs[last];
    this.values[0] = this.values[last];
    let i = 0;
    for (;;) {
      const left = i * 2 + 1;
      let least = i;
      if (left < last && this.costs[left] < this.costs[least]) least = left;
      if (left + 1 < last && this.costs[left + 1] < this.costs[least]) least = left + 1;
      if (least === i) return top;
      this.swap(least, i);
      i = least;
    }
  }
}
