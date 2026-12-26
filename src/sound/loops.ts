import { startLoop, type Bank } from './bank.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { db, glide, type Bus, type Mixer } from './mixer.ts';

interface Chain { src: AudioBufferSourceNode; tone: BiquadFilterNode; gain: GainNode; out: StereoPannerNode; ref: number; rate: number; lp: number; pan: number; level: number; }
interface Loop { name: SoundName; bus: Bus; lufs: number; rate: number; lp: number; pan: number; asked: number; chain: Chain | null; }
const MAX = 17, ON = -60, OFF = -66, KEEP_DB = 3;

export class Loops {
  private readonly all = new Map<number, Loop>();
  private readonly order: Loop[] = [];
  private frame = 0;
  private readonly ctx: BaseAudioContext;
  private readonly bank: Bank;
  private readonly mix: Mixer;

  constructor(ctx: BaseAudioContext, bank: Bank, mix: Mixer) {
    this.ctx = ctx;
    this.bank = bank;
    this.mix = mix;
  }
  get active(): number {
    let n = 0;
    for (const l of this.all.values()) if (l.chain) n++;
    return n;
  }
  want(key: number, name: SoundName, bus: Bus, lufs: number, rate = 1, lp = 22000, pan = 0) {
    if (!(lufs > OFF)) return;
    let l = this.all.get(key);
    if (!l) this.all.set(key, (l = { name, bus, lufs, rate, lp, pan, asked: 0, chain: null }));
    if (l.name !== name || l.bus !== bus) {
      this.stop(l, this.ctx.currentTime);
      l.name = name;
      l.bus = bus;
    }
    l.lufs = lufs;
    l.rate = rate;
    l.lp = Math.min(lp, this.ctx.sampleRate / 2);
    l.pan = pan;
    l.asked = this.frame;
  }
  flush() {
    const now = this.ctx.currentTime, order = this.order;
    order.length = 0;
    for (const [key, l] of this.all) {
      if (l.asked === this.frame) { order.push(l); continue; }
      this.stop(l, now);
      this.all.delete(key);
    }
    order.sort((a, b) => b.lufs + (b.chain ? KEEP_DB : 0) - a.lufs - (a.chain ? KEEP_DB : 0));
    order.forEach((l, i) => {
      if (i >= MAX || l.lufs < (l.chain ? OFF : ON)) this.stop(l, now);
      else if (l.chain) this.steer(l, l.chain, now);
      else this.start(l, now);
    });
    this.frame++;
  }
  private start(l: Loop, now: number) {
    const clip = this.bank.get(l.name);
    if (!clip) return;
    const { ctx } = this, src = startLoop(ctx, clip, now, true), tone = ctx.createBiquadFilter(), gain = ctx.createGain(), out = ctx.createStereoPanner(), level = db(l.lufs - clip.lufs);
    src.playbackRate.value = l.rate;
    tone.type = 'lowpass';
    tone.Q.value = -3;
    tone.frequency.value = l.lp;
    gain.gain.value = 0;
    out.pan.automationRate = 'k-rate';
    out.pan.value = l.pan;
    src.connect(tone).connect(gain).connect(out).connect(this.mix.bus[l.bus]);
    glide(gain.gain, level, now, 0.045);
    l.chain = { src, tone, gain, out, ref: clip.lufs, rate: l.rate, lp: l.lp, pan: l.pan, level };
  }
  private steer(l: Loop, c: Chain, now: number) {
    const level = db(l.lufs - c.ref);
    if (Math.abs(l.rate - c.rate) > 0.0015) glide(c.src.playbackRate, (c.rate = l.rate), now, 0.04);
    if (Math.abs(l.lp / c.lp - 1) > 0.02) glide(c.tone.frequency, (c.lp = l.lp), now, 0.05);
    if (Math.abs(l.pan - c.pan) > 0.004) glide(c.out.pan, (c.pan = l.pan), now, 0.04);
    if (Math.abs(level / c.level - 1) > 0.012) glide(c.gain.gain, (c.level = level), now, 0.045);
  }
  /** The old chain fades out on its own nodes; a restart must never reuse them while they still sound. */
  private stop(l: Loop, now: number) {
    const c = l.chain;
    if (!c) return;
    l.chain = null;
    glide(c.gain.gain, 0, now, 0.05);
    c.src.stop(now + 0.45);
    c.src.onended = () => { for (const n of [c.src, c.tone, c.gain, c.out]) n.disconnect(); };
  }
  clear() {
    const now = this.ctx.currentTime;
    for (const l of this.all.values()) this.stop(l, now);
    this.all.clear();
  }
}
