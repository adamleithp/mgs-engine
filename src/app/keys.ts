export const KEYS: readonly (readonly [keys: readonly string[], what: string])[] = [
  [['W', 'A', 'S', 'D'], 'Move'],
  [['Shift'], 'Sprint'],
  [['X'], 'Walk slowly, on or off'],
  [['C'], 'Crouch, or hold to lie down'],
  [['Z'], 'Lie down and crawl'],
  [['Space'], 'Vault, climb, roll, or dive the way you push'],
  [['B'], 'Be a sheep, on or off'],
  [['Tab'], 'Hold for the switcher: up and down for camouflage, left and right for items'],
  [['1–7'], 'Change camouflage at once'],
  [['E'], 'Pick up'],
  [['Left mouse'], 'Hold to aim a throw, let go to throw, Esc to cancel'],
  [['Q'], 'Sense, on or off'],
  [['Right mouse'], 'Look closer'],
  [['V'], 'Swap shoulder'],
];

export const HINTS: readonly (readonly [key: string, what: string])[] = [
  ['C', 'Crouch, hold to lie down'],
  ['Space', 'Vault, dive, roll'],
  ['Tab', 'Camouflage and items'],
  ['Click', 'Hold to throw'],
  ['Q', 'Sense'],
  ['B', 'Sheep'],
];
