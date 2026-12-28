const STRIDE = 4096;
const OFFSET = STRIDE / 2;

export class SpatialHash<T> {
  private readonly cell: number;
  private readonly cells = new Map<number, T[]>();

  constructor(cell: number) {
    this.cell = cell;
  }

  private key(i: number, j: number) {
    return (i + OFFSET) * STRIDE + j + OFFSET;
  }

  add(item: T, x: number, z: number, reach = 0) {
    const { cell } = this;
    for (let i = Math.floor((x - reach) / cell); i <= Math.floor((x + reach) / cell); i++) {
      for (let j = Math.floor((z - reach) / cell); j <= Math.floor((z + reach) / cell); j++) {
        const key = this.key(i, j);
        const list = this.cells.get(key);
        if (list) list.push(item);
        else this.cells.set(key, [item]);
      }
    }
  }

  at(x: number, z: number): readonly T[] {
    return this.cells.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))) ?? [];
  }
}
