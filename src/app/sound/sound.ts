import type { Surface } from '../../engine/surface';
import type { ItemKind } from '../../engine/items';

export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private wind!: GainNode;

  start() {
    if (this.ctx) return void this.ctx.resume();
    try {
      const c = new AudioContext();
      this.ctx = c;
      this.out = new GainNode(c, { gain: 0.7 });
      this.out.connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = new AudioBufferSourceNode(c, { buffer: this.noise, loop: true });
      const low = new BiquadFilterNode(c, { type: 'lowpass', frequency: 420, Q: 0.4 });
      this.wind = new GainNode(c, { gain: 0.05 });
      src.connect(low).connect(this.wind).connect(this.out);
      src.start();
      const lfo = new OscillatorNode(c, { frequency: 0.11 });
      const depth = new GainNode(c, { gain: 0.03 });
      lfo.connect(depth).connect(this.wind.gain);
      lfo.start();
    } catch {
      this.ctx = null;
    }
  }

  pause() {
    void this.ctx?.suspend();
  }

  private burst(type: BiquadFilterType, freq: number, q: number, gain: number, length: number, delay = 0) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime + delay;
    const src = new AudioBufferSourceNode(c, { buffer: this.noise, playbackRate: 0.8 + Math.random() * 0.4 });
    const f = new BiquadFilterNode(c, { type, frequency: freq * (0.9 + Math.random() * 0.2), Q: q });
    const g = new GainNode(c, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random(), length + 0.05);
  }

  step(surface: Surface, loudness: number) {
    const v = Math.min(0.5, 0.03 + loudness * 0.022);
    const tone: Record<Surface, [BiquadFilterType, number, number, number]> = {
      grass: ['bandpass', 1500, 0.6, 0.13],
      leaves: ['highpass', 2300, 0.5, 0.17],
      mud: ['lowpass', 480, 1.4, 0.16],
      gravel: ['bandpass', 2800, 0.9, 0.12],
      rock: ['bandpass', 900, 0.9, 0.08],
      concrete: ['bandpass', 700, 1, 0.07],
      metal: ['bandpass', 1200, 6, 0.2],
    };
    const [type, f, q, len] = tone[surface];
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
    const v = near * (0.25 + 0.75 * hard);
    if (kind === 'rock') {
      this.burst('bandpass', 1300, 3, v * 0.7, 0.07);
      this.burst('lowpass', 320, 1, v * 0.6, 0.1);
    } else if (kind === 'brick') {
      this.burst('lowpass', 260, 1.2, v * 0.95, 0.17);
      this.burst('bandpass', 950, 1.6, v * 0.6, 0.1);
    } else if (kind === 'bottle') {
      this.burst('highpass', 4200, 1, v * 0.6, 0.28);
      this.tones([[2637, 0], [3520, 0.02], [4186, 0.05], [3136, 0.09]], 'triangle', v * 0.09, 0.22);
    } else this.tones([[830, 0], [1245, 0], [2090, 0.008]], 'triangle', v * 0.13, 0.2);
  }

  sense(on: boolean) {
    this.tones(on ? [[98, 0], [147, 0.03]] : [[147, 0], [98, 0.03]], 'sine', 0.2, 0.5);
    this.burst('bandpass', on ? 700 : 400, 1.5, 0.12, 0.3);
  }

  private tones(notes: [number, number][], type: OscillatorType, gain: number, length: number) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    for (const [freq, at] of notes) {
      const t = c.currentTime + at;
      const o = new OscillatorNode(c, { type, frequency: freq });
      const g = new GainNode(c, { gain: 0 });
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      o.connect(g).connect(this.out);
      o.start(t);
      o.stop(t + length + 0.05);
    }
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
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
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
    voice.connect(mouth).connect(level).connect(this.out);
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
