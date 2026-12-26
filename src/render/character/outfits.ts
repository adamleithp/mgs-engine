import { mirrored, type Part } from './shapes';
import { LANDMARKS } from './skeleton';

const CLOTH = { color: '#6a6a50', camo: 1, k: 0.035 };

const tailoredBody = (o: typeof CLOTH): Part[] => [
  { ball: [0, 0.96, -0.012], r: [0.158, 0.12, 0.122], ...o },
  { ball: [0, 1.11, 0], r: [0.142, 0.17, 0.106], ...o },
  { ball: [0, 1.31, -0.008], r: [0.172, 0.17, 0.118], ...o },
  ...mirrored({ cone: [[0.08, 1.43, -0.012], [0.178, 1.425, -0.012]], r: [0.066, 0.066], ...o }),
  ...mirrored({ cone: [LANDMARKS.shoulder, LANDMARKS.elbow], r: [0.064, 0.05], ...o }),
  ...mirrored({ cone: [LANDMARKS.elbow, LANDMARKS.wrist], r: [0.052, 0.036], ...o }),
  ...mirrored({ cone: [LANDMARKS.hip, LANDMARKS.knee], r: [0.092, 0.066], ...o }),
  ...mirrored({ cone: [LANDMARKS.knee, [0.109, 0.2, -0.01]], r: [0.066, 0.058], ...o }),
];

const limbsGear = (glove: string, boot: string): Part[] => [
  ...mirrored({ cone: [[0.51, 1.037, 0], [0.548, 0.99, 0.002]], r: [0.041, 0.04], color: glove, k: 0.008, bone: 'handL' }),
  ...mirrored({ cone: [[0.55, 0.989, 0.002], [0.596, 0.932, 0.006]], r: [0.04, 0.027], color: glove, k: 0.02, bone: 'handL' }),
  ...mirrored({ cone: [[0.548, 0.985, 0.025], [0.556, 0.948, 0.05]], r: [0.02, 0.014], color: glove, k: 0.015, bone: 'handL' }),
  ...mirrored({ cone: [[0.109, 0.25, -0.012], [0.11, 0.1, -0.015]], r: [0.061, 0.053], color: boot, k: 0.006 }),
  ...mirrored({ cone: [[0.11, 0.052, -0.04], [0.12, 0.044, 0.125]], r: [0.052, 0.046], color: boot, k: 0.03, bone: 'footL' }),
];

const face = (skin: string): Part => ({ ball: [0, 1.652, 0.022], r: [0.08, 0.112, 0.088], color: skin, k: 0.004, bone: 'head' });

export const SCOUT: Part[] = [
  ...tailoredBody(CLOTH),
  { ball: [0, 1.66, -0.012], r: [0.108, 0.126, 0.122], ...CLOTH, k: 0.02, bone: 'head' },
  { ball: [0, 1.62, -0.075], r: [0.085, 0.1, 0.085], ...CLOTH, k: 0.03, bone: 'head' },
  { cone: [[0, 1.54, -0.03], [0, 1.45, -0.03]], r: [0.082, 0.122], ...CLOTH, k: 0.03 },
  { ball: [0, 1.662, 0.115], r: [0.074, 0.094, 0.1], color: '#000000', cut: true },
  face('#8a5f45'),
  { ball: [0, 1.598, 0.042], r: [0.078, 0.052, 0.074], color: '#5f3b2b', k: 0.006, bone: 'head' },
  { ball: [0, 1.492, 0.012], r: [0.122, 0.048, 0.112], color: '#5f3b2b', k: 0.012 },
  { cone: [[0.05, 1.47, -0.1], [0.075, 1.3, -0.25]], r: [0.03, 0.022], color: '#5f3b2b', k: 0.01, bone: 'chest' },
  { box: [0, 1.27, -0.172], r: [0.125, 0.155, 0.062], round: 0.035, color: '#3d3a2c', k: 0.006, bone: 'chest' },
  { box: [0, 1.2, -0.235], r: [0.085, 0.07, 0.025], round: 0.018, color: '#4b4735', k: 0.004, bone: 'chest' },
  { cone: [[-0.135, 1.452, -0.165], [0.135, 1.452, -0.165]], r: [0.048, 0.048], color: '#6b6247', k: 0.004, bone: 'chest' },
  ...mirrored({ cone: [[0.095, 1.475, 0.045], [0.112, 1.2, 0.1]], r: [0.017, 0.015], color: '#2f2c22', k: 0.004 }),
  { cone: [[-0.095, 1.31, 0.112], [0.095, 1.31, 0.112]], r: [0.012, 0.012], color: '#2f2c22', k: 0.004 },
  { ball: [0, 1.03, -0.004], r: [0.156, 0.027, 0.121], color: '#2f2c22', k: 0.004 },
  ...mirrored({ box: [0.152, 0.985, 0.03], r: [0.027, 0.05, 0.045], round: 0.015, color: '#46412f', k: 0.004, bone: 'hips' }),
  { box: [0.06, 1.005, 0.118], r: [0.036, 0.036, 0.02], round: 0.012, color: '#46412f', k: 0.004, bone: 'hips' },
  ...mirrored({ ball: [0.106, 0.5, 0.062], r: [0.05, 0.066, 0.03], color: '#35322a', k: 0.006 }),
  ...limbsGear('#35302a', '#2b261f'),
];

export const GUARD: Part[] = [
  ...tailoredBody({ color: '#3f4a52', camo: 0, k: 0.035 }),
  { cone: [[0, 1.55, -0.012], [0, 1.46, -0.015]], r: [0.056, 0.07], color: '#262b30', k: 0.02 },
  { ball: [0, 1.655, -0.006], r: [0.088, 0.115, 0.1], color: '#262b30', k: 0.006, bone: 'head' },
  face('#a47a5e'),
  { ball: [0, 1.6, 0.045], r: [0.074, 0.05, 0.07], color: '#262b30', k: 0.006, bone: 'head' },
  { ball: [0, 1.715, -0.008], r: [0.123, 0.098, 0.135], color: '#59646b', k: 0.003, bone: 'head' },
  { cone: [[-0.06, 1.71, 0.112], [0.06, 1.71, 0.112]], r: [0.018, 0.018], color: '#23282c', k: 0.003, bone: 'head' },
  { box: [0, 1.27, -0.004], r: [0.162, 0.165, 0.138], round: 0.06, color: '#2e353a', k: 0.004, bone: 'chest' },
  ...mirrored({ box: [0.062, 1.17, 0.14], r: [0.045, 0.05, 0.024], round: 0.012, color: '#394147', k: 0.004, bone: 'chest' }),
  ...mirrored({ cone: [[0.235, 1.365, -0.01], [0.262, 1.332, -0.011]], r: [0.066, 0.064], color: '#d9b26a', k: 0.002, bone: 'upperArmL' }),
  { ball: [0, 1.02, -0.004], r: [0.16, 0.028, 0.125], color: '#1d2023', k: 0.004 },
  { box: [0.16, 0.95, 0.0], r: [0.03, 0.08, 0.035], round: 0.014, color: '#1d2023', k: 0.004, bone: 'hips' },
  { cone: [[-0.165, 1.0, -0.03], [-0.18, 0.76, -0.05]], r: [0.017, 0.017], color: '#15181a', k: 0.003, bone: 'hips' },
  ...mirrored({ ball: [0.106, 0.5, 0.062], r: [0.05, 0.066, 0.03], color: '#23282c', k: 0.006 }),
  ...limbsGear('#1f2326', '#1b1d1f'),
];
