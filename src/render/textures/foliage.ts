import * as THREE from 'three';
import { createRng, lerp } from '../../engine/math';

const SIZE = 256;

function sprite(draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function line(g: CanvasRenderingContext2D, style: string, width: number, x0: number, y0: number, x1: number, y1: number) {
  g.strokeStyle = style;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
}

function leaf(g: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, width: number, light: number) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = `rgb(${150 * light},${156 * light},${96 * light})`;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(length * 0.45, -width, length, 0);
  g.quadraticCurveTo(length * 0.45, width, 0, 0);
  g.fill();
  line(g, 'rgba(40,36,20,0.45)', 1.2, 0, 0, length, 0);
  g.restore();
}

export const frondTexture = () =>
  sprite((g) => {
    const r = createRng(62);
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const length = 118 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) + 5;
      for (const s of [-1, 1]) leaf(g, 128, 250 - t * 240, s < 0 ? Math.PI + 0.42 : -0.42, length * (0.92 + r() * 0.1), 5.2, 0.7 + r() * 0.4);
    }
    line(g, 'rgb(96,84,46)', 4, 128, 256, 128, 10);
  });

export const sprayTexture = () =>
  sprite((g) => {
    const r = createRng(61);
    for (let twig = 0; twig < 9; twig++) {
      const angle = -Math.PI / 2 + (twig - 4) * 0.33 + (r() - 0.5) * 0.2;
      const reach = 150 + r() * 80;
      const x = (t: number) => 128 + Math.cos(angle) * reach * t;
      const y = (t: number) => 252 + Math.sin(angle) * reach * t;
      line(g, 'rgb(84,66,42)', 3, 128, 254, x(1), y(1));
      for (let i = 0; i < 24; i++) {
        const t = 0.16 + (i / 24) * 0.86;
        leaf(g, x(t), y(t), angle + (i % 2 ? 1 : -1) * (0.5 + r() * 0.7), 19 + r() * 13, 8.5, 0.55 + r() * 0.65);
      }
    }
  });

export const needleTexture = () =>
  sprite((g) => {
    const r = createRng(33);
    const twig = (x0: number, y0: number, x1: number, y1: number, length: number) => {
      const angle = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < 70; i++) {
        const t = i / 70;
        const x = lerp(x0, x1, t);
        const y = lerp(y0, y1, t);
        for (const s of [-1, 1]) {
          const a = angle + s * (0.45 + r() * 0.75);
          const l = length * (1 - t * 0.6) * (0.45 + r() * 0.75);
          const k = 0.55 + r() * 0.7;
          line(g, `rgb(${84 * k},${94 * k},${66 * k})`, 1.7, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l);
        }
      }
    };
    twig(128, 6, 128, 250, 24);
    for (let i = 0; i < 9; i++) {
      const y = 14 + i * 24 + r() * 8;
      const l = 112 - i * 9 - r() * 14;
      twig(128, y, 128 - l, y + 46, 20);
      twig(128, y + 12, 128 + l, y + 58, 20);
    }
  });
