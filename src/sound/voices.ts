import type { Bank } from './bank.ts';
import type { SoundName } from '../content/sounds/names.ts';
import type { Ear, Point } from './ear.ts';
import { db, glide, type Bus, type Mixer } from './mixer.ts';

export interface Play {
  name: SoundName;
  lufs: number;
  bus: Bus;
  at?: number;
  from?: number;
  rise?: number;
  pos?: Point;
  pan?: number;
  lp?: number;
  rate?: number;
  echo?: number;
  prio?: number;
  near?: boolean;
}
interface Chain {
  gain: GainNode; tone: BiquadFilterNode; send: GainNode; out: AudioNode; pan: StereoPannerNode | null; head: PannerNode | null;
  src: AudioBufferSourceNode | null; bus: Bus | null; name: SoundName | null; end: number; rank: number; pos: Point | null; fading: boolean;
}
const LIMIT = 20, HEAD_LIMIT = 3, SPARE = 6, FLOOR = -66;

export class Voices {
  dropped = 0;
  stolen = 0;
  private readonly chains: Chain[] = [];
  private readonly ctx: BaseAudioContext;
  private readonly bank: Bank;
  private readonly mix: Mixer;
  private readonly ear: Ear;

  constructor(ctx: BaseAudioContext, bank: Bank, mix: Mixer, ear: Ear) {
    this.ctx = ctx;
    this.bank = bank;
    this.mix = mix;
    this.ear = ear;
    for (let i = 0; i < LIMIT + SPARE; i++) this.chains.push(this.make(false));
    for (let i = 0; i < HEAD_LIMIT * 2; i++) this.chains.push(this.make(true));
  }
  private make(near: boolean): Chain {
    const { ctx } = this, tone = ctx.createBiquadFilter(), gain = ctx.createGain(), send = ctx.createGain();
    tone.type = 'lowpass';
    tone.Q.value = -3;
    // The filter comes after the gain so that its ringing fades with a stolen voice.
    gain.connect(tone);
    tone.connect(send);
    send.connect(this.mix.echo);
    const pan = near ? null : ctx.createStereoPanner(), head = near ? ctx.createPanner() : null;
    if (pan) pan.pan.automationRate = 'k-rate';
    if (head) {
      head.panningModel = 'HRTF';
      head.distanceModel = 'linear';
      head.rolloffFactor = 0;
    }
    const out = (pan ?? head)!;
    tone.connect(out);
    return { gain, tone, send, out, pan, head, src: null, bus: null, name: null, end: 0, rank: 0, pos: null, fading: false };
  }
  get active(): number {
    const t = this.ctx.currentTime;
    let n = 0;
    for (const c of this.chains) if (c.end > t && !c.fading) n++;
    return n;
  }

  play(p: Play) {
    if (!(p.lufs > FLOOR)) return false;
    const now = this.ctx.currentTime, rank = p.lufs + (p.prio ?? 0);
    let free: Chain | null = null, weakest: Chain | null = null, busy = 0;
    for (const c of this.chains) {
      if (!!p.near !== !!c.head) continue;
      if (c.end <= now) { free ??= c; continue; }
      if (c.fading) continue;
      busy++;
      if (!weakest || c.rank < weakest.rank) weakest = c;
    }
    const full = busy >= (p.near ? HEAD_LIMIT : LIMIT);
    if (!free || (full && weakest!.rank >= rank)) { this.dropped++; return false; }
    const clip = this.bank.get(p.name);
    if (!clip) return false;
    if (full) {
      this.stolen++;
      this.fade(weakest!, now, 0.004, 0.03);
    }
    const c = free, { ctx } = this, at = Math.max(p.at ?? now, now), rate = p.rate ?? 1, src = ctx.createBufferSource();
    src.buffer = clip.buffer;
    src.playbackRate.value = rate;
    src.connect(c.gain);
    src.onended = () => src.disconnect();
    if (c.bus !== p.bus) {
      c.out.disconnect();
      c.out.connect(this.mix.bus[p.bus]);
      c.bus = p.bus;
    }
    const loud = db(p.lufs - clip.lufs);
    this.set(c.gain.gain, p.rise ? 0 : loud, now);
    if (p.rise) {
      c.gain.gain.setValueAtTime(0, at);
      c.gain.gain.linearRampToValueAtTime(loud, at + p.rise);
    }
    this.set(c.tone.frequency, Math.min(p.lp ?? 22000, ctx.sampleRate / 2), now);
    this.set(c.send.gain, p.echo === undefined ? 0 : db(p.echo), now);
    c.pos = p.pos ? { x: p.pos.x, y: p.pos.y, z: p.pos.z } : null;
    this.aim(c, p.pan ?? 0, now, 0);
    src.start(at, p.from ?? 0);
    c.src = src;
    c.name = p.name;
    c.end = at + (clip.buffer.duration - (p.from ?? 0)) / rate + 0.02;
    c.rank = rank;
    c.fading = false;
    return true;
  }
  private set(p: AudioParam, v: number, at: number) {
    p.cancelScheduledValues(at);
    p.setValueAtTime(v, at);
  }
  private fade(c: Chain, now: number, tc: number, over: number) {
    c.gain.gain.cancelScheduledValues(now);
    glide(c.gain.gain, 0, now, tc);
    c.src?.stop(now + over);
    c.end = now + over + 0.02;
    c.fading = true;
  }
  private aim(c: Chain, pan: number, at: number, tc: number) {
    const put = (a: AudioParam, v: number) => { if (tc) glide(a, v, at, tc); else this.set(a, v, at); };
    if (c.pan) put(c.pan.pan, c.pos ? this.ear.pan(c.pos) : pan);
    else if (c.head) {
      const d = this.ear.local(c.pos ?? this.ear.pos);
      put(c.head.positionX, d.x);
      put(c.head.positionY, d.y);
      put(c.head.positionZ, d.z);
    }
  }
  update() {
    const now = this.ctx.currentTime;
    for (const c of this.chains) if (c.pos && c.end > now && !c.fading) this.aim(c, 0, now, 0.025);
  }
  stop(name: SoundName) {
    const now = this.ctx.currentTime;
    for (const c of this.chains) if (c.name === name && c.end > now && !c.fading) this.fade(c, now, 0.08, 0.35);
  }
  stopAll() {
    const now = this.ctx.currentTime;
    for (const c of this.chains) if (c.end > now && !c.fading && c.bus !== 'ui' && c.bus !== 'cine') this.fade(c, now, 0.04, 0.25);
  }
  dispose() {
    for (const c of this.chains) {
      try { c.src?.stop(); } catch { }
      for (const n of [c.gain, c.tone, c.send, c.out]) n.disconnect();
    }
  }
}
