export const ITEM_KINDS = ['rock', 'brick', 'bottle', 'tin'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export interface ItemSpec {
  name: string;
  plural: string;
  note: string;
  speed: number;
  noise: number;
  bounce: number;
  breaks: boolean;
}

export const ITEMS: Record<ItemKind, ItemSpec> = {
  rock: { name: 'Rock', plural: 'rocks', note: 'Flies furthest', speed: 17, noise: 11, bounce: 0.38, breaks: false },
  brick: { name: 'Brick', plural: 'bricks', note: 'Heavy and loud', speed: 13, noise: 17, bounce: 0.2, breaks: false },
  bottle: { name: 'Bottle', plural: 'bottles', note: 'Loudest, but shatters', speed: 15, noise: 22, bounce: 0.1, breaks: true },
  tin: { name: 'Tin', plural: 'tins', note: 'Bounces and rattles on', speed: 14.5, noise: 13, bounce: 0.55, breaks: false },
};

export const CARRY_LIMIT = 5;
