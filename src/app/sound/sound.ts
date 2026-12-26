import type { Surface } from '../../engine/surface';
import type { ItemKind } from '../../engine/items';

type Tone = readonly [type: BiquadFilterType, frequency: number, q: number, length: number];
type Note = readonly [frequency: number, at: number];

interface Impact {
  readonly thumps: readonly (readonly [tone: Tone, volume: number])[];
  readonly ring?: { readonly notes: readonly Note[]; readonly volume: number; readonly length: number };
}

const FOOTSTEPS: Readonly<Record<Surface, Tone>> = {
  grass: ['bandpass', 1500, 0.6, 0.13],
  leaves: ['highpass', 2300, 0.5, 0.17],
  mud: ['lowpass', 480, 1.4, 0.16],
  gravel: ['bandpass', 2800, 0.9, 0.12],
  rock: ['bandpass', 900, 0.9, 0.08],
  concrete: ['bandpass', 700, 1, 0.07],
  metal: ['bandpass', 1200, 6, 0.2],
};
const IMPACTS: Readonly<Record<ItemKind, Impact>> = {
  rock: { thumps: [[['bandpass', 1300, 3, 0.07], 0.7], [['lowpass', 320, 1, 0.1], 0.6]] },
  brick: { thumps: [[['lowpass', 260, 1.2, 0.17], 0.95], [['bandpass', 950, 1.6, 0.1], 0.6]] },
  bottle: {
    thumps: [[['highpass', 4200, 1, 0.28], 0.6]],
    ring: { notes: [[2637, 0], [3520, 0.02], [4186, 0.05], [3136, 0.09]], volume: 0.09, length: 0.22 },
  },
  tin: { thumps: [], ring: { notes: [[830, 0], [1245, 0], [2090, 0.008]], volume: 0.13, length: 0.2 } },
};
const NOISE_SECONDS = 2;
const SILENCE = 0.0001;
const TAIL = 0.05;

interface Desk {
  readonly context: AudioContext;
  readonly out: GainNode;
  readonly noise: AudioBuffer;
}

function whiteNoise(context: AudioContext) {
  const noise = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return noise;
}

function blowWind({ context, out, noise }: Desk) {
  const air = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
  const low = new BiquadFilterNode(context, { type: 'lowpass', frequency: 420, Q: 0.4 });
  const wind = new GainNode(context, { gain: 0.05 });
  const gusts = new OscillatorNode(context, { frequency: 0.11 });
  const depth = new GainNode(context, { gain: 0.03 });
  air.connect(low).connect(wind).connect(out);
  gusts.connect(depth).connect(wind.gain);
  air.start();
  gusts.start();
}

function openDesk(): Desk | null {
  try {
    const context = new AudioContext();
    const out = new GainNode(context, { gain: 0.7 });
    out.connect(context.destination);
    const desk = { context, out, noise: whiteNoise(context) };
    blowWind(desk);
    return desk;
  } catch (e) {
    console.info('This browser has no sound to offer.', e);
    return null;
  }
}

function pluck({ context, out }: Desk, source: AudioNode, at: number, gain: number, attack: number, length: number) {
  const level = new GainNode(context, { gain: 0 });
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(gain, at + attack);
  level.gain.exponentialRampToValueAtTime(SILENCE, at + length);
  source.connect(level).connect(out);
}

export class Sound {
  private desk: Desk | null = null;

  start() {
    if (this.desk) void this.desk.context.resume();
    else this.desk = openDesk();
  }

  pause() {
    void this.desk?.context.suspend();
  }

  private get playing() {
    return this.desk?.context.state === 'running' ? this.desk : null;
  }

  private burst(type: BiquadFilterType, frequency: number, q: number, gain: number, length: number, delay = 0) {
    const desk = this.playing;
    if (!desk) return;
    const { context, noise } = desk;
    const at = context.currentTime + delay;
    const source = new AudioBufferSourceNode(context, { buffer: noise, playbackRate: 0.8 + Math.random() * 0.4 });
    const filter = new BiquadFilterNode(context, { type, frequency: frequency * (0.9 + Math.random() * 0.2), Q: q });
    pluck(desk, source.connect(filter), at, gain, 0.008, length);
    source.start(at, Math.random(), length + TAIL);
  }

  private tones(notes: readonly Note[], type: OscillatorType, gain: number, length: number) {
    const desk = this.playing;
    if (!desk) return;
    for (const [frequency, delay] of notes) {
      const at = desk.context.currentTime + delay;
      const voice = new OscillatorNode(desk.context, { type, frequency });
      pluck(desk, voice, at, gain, 0.015, length);
      voice.start(at);
      voice.stop(at + length + TAIL);
    }
  }

  step(surface: Surface, loudness: number) {
    const v = Math.min(0.5, 0.03 + loudness * 0.022);
    const [type, f, q, len] = FOOTSTEPS[surface];
    this.burst(type, f, q, v, len);
    this.burst('lowpass', 130, 0.8, v * 1.1, 0.09);
    if (surface === 'gravel' || surface === 'leaves') this.burst(type, f * 1.3, q, v * 0.5, len * 0.8, 0.045);
  }

  thud(k: number) {
    this.burst('lowpass', 170, 1, Math.min(0.8, k), 0.22);
    this.burst('bandpass', 900, 0.5, Math.min(0.3, k * 0.4), 0.16);
  }

  cloth() {
    this.burst('bandpass', 2600, 0.7, 0.13, 0.2);
    this.burst('bandpass', 1800, 0.7, 0.1, 0.18, 0.13);
  }

  tick() {
    this.burst('bandpass', 3200, 2, 0.07, 0.04);
  }

  whoosh() {
    this.burst('bandpass', 1100, 1.4, 0.2, 0.16);
    this.burst('bandpass', 2100, 1.2, 0.1, 0.12, 0.05);
  }

  impact(kind: ItemKind, near: number, hard: number) {
    const volume = near * (0.25 + 0.75 * hard);
    const { thumps, ring } = IMPACTS[kind];
    for (const [[type, frequency, q, length], share] of thumps) this.burst(type, frequency, q, volume * share, length);
    if (ring) this.tones(ring.notes, 'triangle', volume * ring.volume, ring.length);
  }

  sense(on: boolean) {
    this.tones(on ? [[98, 0], [147, 0.03]] : [[147, 0], [98, 0.03]], 'sine', 0.2, 0.5);
    this.burst('bandpass', on ? 700 : 400, 1.5, 0.12, 0.3);
  }

  curious() {
    this.tones([[233, 0], [247, 0.16]], 'triangle', 0.13, 0.5);
  }

  alert() {
    this.tones([[110, 0], [116.5, 0], [165, 0.13], [174.6, 0.13], [98, 0.28]], 'sawtooth', 0.075, 0.9);
    this.thud(0.5);
  }

  closeCall() {
    this.tones([[740, 0], [784, 0.02], [92, 0], [92, 0.42], [87, 0.84]], 'triangle', 0.15, 0.7);
    this.burst('bandpass', 520, 0.8, 0.22, 0.9);
  }

  slipped() {
    this.tones([[294, 0], [220, 0.14]], 'sine', 0.11, 0.6);
  }

  bleat() {
    const desk = this.playing;
    if (!desk) return;
    const { context: c, out } = desk;
    const t = c.currentTime;
    const pitch = 310 + Math.random() * 50;
    const voice = new OscillatorNode(c, { type: 'sawtooth', frequency: pitch });
    voice.frequency.linearRampToValueAtTime(pitch * 0.82, t + 0.6);
    const quaver = new OscillatorNode(c, { frequency: 9.5 });
    const depth = new GainNode(c, { gain: 0.09 });
    const mouth = new BiquadFilterNode(c, { type: 'bandpass', frequency: 1150, Q: 1.3 });
    const level = new GainNode(c, { gain: 0 });
    level.gain.linearRampToValueAtTime(0.2, t + 0.05);
    level.gain.setValueAtTime(0.2, t + 0.4);
    level.gain.linearRampToValueAtTime(0, t + 0.66);
    quaver.connect(depth).connect(level.gain);
    voice.connect(mouth).connect(level).connect(out);
    for (const o of [voice, quaver]) {
      o.start(t);
      o.stop(t + 0.68);
    }
  }

  calm() {
    this.tones([[330, 0], [247, 0.2]], 'sine', 0.08, 0.7);
  }

  reached() {
    this.tones([[196, 0], [294, 0.16], [392, 0.32], [494, 0.5]], 'triangle', 0.11, 1.4);
  }
}
