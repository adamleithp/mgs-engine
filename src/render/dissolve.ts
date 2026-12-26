const DITHER = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';

export const dissolveNear = (gone: number, whole: number) =>
  `if (smoothstep(${gone.toFixed(1)}, ${whole.toFixed(1)}, length(vViewPosition)) < ${DITHER}) discard;`;
