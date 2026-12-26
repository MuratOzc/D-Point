import { LOOP_PRE_S, MANIFEST } from '../content/sounds/manifest.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { asset } from '../core/files.ts';
import type { Era, MapId } from '../core/types/ids.ts';
import { PLACE_SOUNDS } from './beds.ts';

export interface Clip { buffer: AudioBuffer; lufs: number; dur: number; loop: boolean; }
type Entry = readonly [lufs: number, dur: number, loop?: boolean];
export const fileOf = (name: SoundName, i: number): string => `${name}_${i + 1}.ogg`;

const NAMES = Object.keys(MANIFEST) as SoundName[];
const PLACES = new Set<SoundName>(Object.values(PLACE_SOUNDS).flat());
const MODERN = /^(turbine_|diesel_|jet_|rotor_|heli_|tracks_pad|gun_(gau8|m61|gsh)|missile_|autoloader|flare_pop|seeker_|warn_missile)/;
const WW2 = /^(petrol_|prop_|ski_|turret_crank|gun_(mgs|mixed))/;
const FIRST = /^(ui_|cannon_|end_|petrol_|v2_|prop_|turbine_|diesel_|jet_|rotor_|heli_|tracks_|ski_|he_|mg_|ac_)/;
const PARALLEL = 20;

const MENU = NAMES.filter((n) => n.startsWith('ui_'));
const eraOf = (n: SoundName): Era | null => (MODERN.test(n) ? 'modern' : WW2.test(n) ? 'ww2' : null);
export function battleSounds(map: MapId, era: Era | null): SoundName[] {
  const here = new Set(PLACE_SOUNDS[map]);
  return NAMES.filter((n) => (PLACES.has(n) ? here.has(n) : eraOf(n) === null || eraOf(n) === era || (era === 'ww2' && n === 'gun_gsh')));
}
export const menuSounds = (): readonly SoundName[] => MENU;

export class Bank {
  private readonly clips = new Map<SoundName, (Clip | null)[]>();
  private readonly last = new Map<SoundName, number>();
  private readonly asked = new Map<SoundName, Promise<void>>();
  private readonly waiting: (() => void)[] = [];
  private busy = 0;
  private closed = false;
  private readonly ctx: BaseAudioContext;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
  }

  async load(names: readonly SoundName[]) {
    const order = [...names].sort((a, b) => Number(FIRST.test(b)) - Number(FIRST.test(a)));
    await Promise.all(order.map((n) => this.fetch(n)));
  }
  private fetch(name: SoundName): Promise<void> {
    let p = this.asked.get(name);
    if (!p) {
      const list = MANIFEST[name] as readonly Entry[], out: (Clip | null)[] = list.map(() => null);
      this.clips.set(name, out);
      p = Promise.all(list.map((e, i) => this.decode(fileOf(name, i), e).then((c) => { out[i] = c; }))).then(() => {});
      this.asked.set(name, p);
    }
    return p;
  }
  private async decode(file: string, [lufs, dur, loop = false]: Entry): Promise<Clip | null> {
    if (this.busy >= PARALLEL) await new Promise<void>((r) => { this.waiting.push(r); });
    this.busy++;
    try {
      if (this.closed) return null;
      const r = await fetch(asset(`audio/${file}`));
      if (!r.ok) throw new Error(`${r.status}`);
      const buffer = await this.ctx.decodeAudioData(await r.arrayBuffer());
      return { buffer, lufs: lufs + (buffer.numberOfChannels > 1 ? 3 : 0), dur, loop };
    } catch (err) {
      if (!this.closed) console.warn(`sound ${file} unavailable`, err);
      return null;
    } finally {
      this.busy--;
      this.waiting.shift()?.();
    }
  }

  keep(names: readonly SoundName[]) {
    const wanted = new Set([...names, ...MENU]);
    for (const n of this.asked.keys()) if (!wanted.has(n)) { this.asked.delete(n); this.clips.delete(n); }
  }
  get(name: SoundName) {
    const list = this.clips.get(name);
    if (!list) { void this.fetch(name); return null; }
    const n = list.length;
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === this.last.get(name)) i = (i + 1) % n;
    for (let k = 0; k < n; k++, i = (i + 1) % n) {
      const c = list[i];
      if (c) { this.last.set(name, i); return c; }
    }
    return null;
  }
  close() {
    this.closed = true;
    this.clips.clear();
    for (const r of this.waiting.splice(0)) r();
  }
}

export function startLoop(ctx: BaseAudioContext, c: Clip, at: number, random: boolean): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = c.buffer;
  s.loop = true;
  s.loopStart = LOOP_PRE_S;
  s.loopEnd = LOOP_PRE_S + c.dur;
  s.start(at, LOOP_PRE_S + (random ? Math.random() * c.dur : 0));
  return s;
}
