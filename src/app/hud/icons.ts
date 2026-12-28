import type { ItemKind } from '../../engine/items';

const SVG = 'http://www.w3.org/2000/svg';

const ITEM_PATHS: Record<ItemKind, string> = {
  rock: '<path d="M9 33 6 23l8-11 13-3 12 8 3 11-7 8-15 3z"/><path class="cut" d="m14 12 7 9 18-4M21 21l-3 18"/>',
  brick: '<path d="m5 20 27-8 11 7v11l-27 9-11-8z"/><path class="cut" d="m5 20 11 7 27-8M16 27v12"/>',
  bottle: '<path d="M20 5h8v11c0 4 6 5 6 12v12c0 2-1 3-3 3H17c-2 0-3-1-3-3V28c0-7 6-8 6-12z"/><path class="cut" d="M20 10h8M14 31h20"/>',
  tin: '<path d="M11 11c0-6 26-6 26 0v26c0 6-26 6-26 0z"/><path class="cut" d="M11 11c0 6 26 6 26 0M11 19c0 5 26 5 26 0M11 31c0 5 26 5 26 0"/>',
};

export function itemIcon(kind: ItemKind) {
  const icon = document.createElementNS(SVG, 'svg');
  icon.setAttribute('viewBox', '0 0 48 48');
  icon.innerHTML = ITEM_PATHS[kind];
  return icon;
}

export function svgPath(width: number, stroke: string) {
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('stroke-width', String(width));
  path.setAttribute('stroke', stroke);
  return path;
}
