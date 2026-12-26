import * as THREE from 'three';

export type Draw = (g: CanvasRenderingContext2D) => void;

export function drawn(size: number, draw: Draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot draw on a canvas');
  draw(g);
  return canvas;
}

export function drawnTexture(size: number, draw: Draw) {
  const t = new THREE.CanvasTexture(drawn(size, draw));
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
