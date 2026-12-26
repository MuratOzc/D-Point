import { clamp, lerp } from '../../core/math.ts';
import { db } from '../mixer.ts';

export interface Transmission { until: number; stop(): void; }

const LUFS = -27.5, CHAIN_LUFS = -2.5;
const KEY_S = 0.11, TAIL_S = 0.19, FADE_S = 0.03;
const LOW_HZ = 360, HIGH_HZ = 2900, HISS = -50, SQUELCH = -13;

function noise(ctx: BaseAudioContext, sec: number) {
  const b = ctx.createBuffer(1, Math.ceil(sec * ctx.sampleRate), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function overdrive(k: number) {
  const n = 2049, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = x > 0 ? Math.tanh(k * x) : 0.82 * Math.tanh((k * 1.35 * x) / 0.82); }
  return c;
}

export class RadioSet {
  private readonly ctx: BaseAudioContext;
  private readonly out: AudioNode;
  private readonly static: AudioBuffer;

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
    this.static = noise(ctx, 2.3);
  }

  speak(clip: AudioBuffer, far: number): Transmission {
    const { ctx } = this, k = clamp(far, 0, 1), at = ctx.currentTime + 0.01, from = at + KEY_S, end = from + clip.duration, until = end + TAIL_S;
    const used: AudioNode[] = [], sources: AudioBufferSourceNode[] = [];
    const keep = <T extends AudioNode>(n: T) => { used.push(n); return n; };
    const gain = (v: number) => { const g = keep(ctx.createGain()); g.gain.value = v; return g; };
    const tone = (type: BiquadFilterType, hz: number, q = 0.7, boost = 0) => { const f = keep(ctx.createBiquadFilter()); f.type = type; f.frequency.value = hz; f.Q.value = q; f.gain.value = boost; return f; };
    const chain = (...n: AudioNode[]) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); };
    const source = (buffer: AudioBuffer, start: number, stop: number, loop = false, offset = 0) => {
      const s = keep(ctx.createBufferSource());
      s.buffer = buffer;
      s.loop = loop;
      s.start(start, offset);
      s.stop(stop);
      sources.push(s);
      return s;
    };

    const air = gain(1), agc = keep(ctx.createDynamicsCompressor()), shaper = keep(ctx.createWaveShaper()), high = lerp(HIGH_HZ, HIGH_HZ - 300, k), out = gain(1);
    agc.threshold.value = -34;
    agc.ratio.value = 7;
    agc.knee.value = 4;
    agc.attack.value = 0.003;
    agc.release.value = 0.11;
    shaper.oversample = '4x';
    shaper.curve = overdrive(lerp(4, 4.8, k));
    const voice = source(clip, from, end + 0.05);
    chain(voice, tone('highpass', LOW_HZ, 1.5), tone('highpass', LOW_HZ, 1.5), tone('peaking', 1900, 0.9, 7), air);
    // The hiss goes through the automatic gain with the voice, so it swells whenever nobody speaks.
    const hiss = gain(0), h = hiss.gain, loud = db(HISS + 5 * k);
    chain(source(this.static, at, until + 0.02, true, Math.random() * 2), tone('bandpass', 1700, 0.5), hiss, air);
    h.setValueAtTime(loud, at);
    chain(air, agc, gain(0.9), shaper, tone('lowpass', high, 1), tone('lowpass', high, 1), tone('highpass', LOW_HZ * 0.65), tone('peaking', 1150, 1.8, 3.5), gain(db(LUFS - CHAIN_LUFS)), out);
    out.connect(this.out);

    const burst = (t: number, len: number, hz: number, q: number, level: number) => {
      const g = gain(0);
      chain(source(this.static, t, t + len + 0.05, true, Math.random() * 2), tone('bandpass', hz, q), g, tone('lowpass', high, 1), tone('highpass', LOW_HZ), out);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(db(LUFS + level), t + 0.002);
      g.gain.setTargetAtTime(0, t + len * 0.6, len * 0.16);
    };
    burst(at, 0.012, 1300, 1.2, 10);
    burst(at + 0.03, 0.05, 1900, 0.7, SQUELCH + 9);
    burst(end + 0.01, 0.01, 1000, 1.2, 9);
    burst(end + 0.02, TAIL_S - 0.05, 1800, 0.6, SQUELCH + 12);
    out.gain.setValueAtTime(1, until - 0.02);
    out.gain.linearRampToValueAtTime(0, until);

    voice.onended = () => { setTimeout(() => { for (const n of used) n.disconnect(); }, 500); };
    return {
      until,
      stop: () => {
        const t = ctx.currentTime;
        if (t >= until) return;
        out.gain.cancelScheduledValues(t);
        out.gain.setValueAtTime(1, t);
        out.gain.linearRampToValueAtTime(0, t + FADE_S);
        for (const s of sources) s.stop(t + FADE_S + 0.01);
      },
    };
  }
}
