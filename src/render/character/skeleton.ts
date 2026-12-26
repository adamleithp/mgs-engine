export const BONES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
] as const;
export type Bone = (typeof BONES)[number];
export type P3 = [number, number, number];

export const LANDMARKS = {
  shoulder: [0.18, 1.43, -0.01], elbow: [0.363, 1.212, -0.012], wrist: [0.53, 1.013, 0], fingers: [0.592, 0.938, 0.004],
  hip: [0.095, 0.93, 0], knee: [0.105, 0.5, 0.012], ankle: [0.11, 0.09, -0.015], toe: [0.12, 0.035, 0.15],
} satisfies Record<string, P3>;
export const flip = (p: P3): P3 => [-p[0], p[1], p[2]];

export const BIND: Record<Bone, [P3, P3]> = {
  hips: [[0, 0.95, 0], [0, 1.08, 0]],
  spine: [[0, 1.08, 0], [0, 1.25, -0.01]],
  chest: [[0, 1.25, -0.01], [0, 1.45, -0.015]],
  neck: [[0, 1.47, -0.015], [0, 1.56, 0]],
  head: [[0, 1.56, 0], [0, 1.78, 0]],
  upperArmL: [LANDMARKS.shoulder, LANDMARKS.elbow], foreArmL: [LANDMARKS.elbow, LANDMARKS.wrist], handL: [LANDMARKS.wrist, LANDMARKS.fingers],
  upperArmR: [flip(LANDMARKS.shoulder), flip(LANDMARKS.elbow)], foreArmR: [flip(LANDMARKS.elbow), flip(LANDMARKS.wrist)], handR: [flip(LANDMARKS.wrist), flip(LANDMARKS.fingers)],
  thighL: [LANDMARKS.hip, LANDMARKS.knee], shinL: [LANDMARKS.knee, LANDMARKS.ankle], footL: [LANDMARKS.ankle, LANDMARKS.toe],
  thighR: [flip(LANDMARKS.hip), flip(LANDMARKS.knee)], shinR: [flip(LANDMARKS.knee), flip(LANDMARKS.ankle)], footR: [flip(LANDMARKS.ankle), flip(LANDMARKS.toe)],
};

export const SIDES = ['L', 'R'] as const;
