import { createRng, lerp, smoothstep } from '../../engine/math';

export function tileNoise(seed: number) {
  const r = createRng(seed);
  const table = Float32Array.from({ length: 4096 }, r);
  const at = (x: number, y: number, p: number) => table[((((y % p) + p) % p) * 67 + (((x % p) + p) % p) * 131 + p * 7) & 4095];
  const one = (u: number, v: number, p: number) => {
    const x = u * p;
    const y = v * p;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smoothstep(0, 1, x - ix);
    const fy = smoothstep(0, 1, y - iy);
    return lerp(lerp(at(ix, iy, p), at(ix + 1, iy, p), fx), lerp(at(ix, iy + 1, p), at(ix + 1, iy + 1, p), fx), fy);
  };
  return (u: number, v: number, p: number, octaves = 1) => {
    let s = 0;
    let a = 1;
    let n = 0;
    for (let i = 0; i < octaves; i++) {
      s += one(u + i * 0.137, v + i * 0.291, p) * a;
      n += a;
      a *= 0.5;
      p *= 2;
    }
    return s / n;
  };
}

export function tileCells(seed: number, count: number, stretchY = 1) {
  const r = createRng(seed);
  const grid = Math.max(3, Math.floor(Math.sqrt(count / 2)));
  const buckets: { x: number; y: number; id: number }[][] = Array.from({ length: grid * grid }, () => []);
  for (let id = 0; id < count; id++) {
    const x = r();
    const y = r();
    buckets[Math.floor(y * grid) * grid + Math.floor(x * grid)].push({ x, y, id });
  }
  return (u: number, v: number) => {
    let d1 = 9;
    let d2 = 9;
    let id = 0;
    const gx = Math.floor(u * grid);
    const gy = Math.floor(v * grid);
    for (let j = gy - 1; j <= gy + 1; j++) {
      for (let i = gx - 1; i <= gx + 1; i++) {
        for (const p of buckets[((j + grid) % grid) * grid + ((i + grid) % grid)]) {
          let dx = Math.abs(u - p.x);
          let dy = Math.abs(v - p.y);
          if (dx > 0.5) dx = 1 - dx;
          if (dy > 0.5) dy = 1 - dy;
          const d = Math.hypot(dx, dy * stretchY);
          if (d < d1) [d2, d1, id] = [d1, d, p.id];
          else if (d < d2) d2 = d;
        }
      }
    }
    return { d1, d2, id };
  };
}
