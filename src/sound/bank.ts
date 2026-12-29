import { LOOP_PRE_S, MANIFEST } from '../content/sounds/manifest.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { asset, shipped } from '../core/files.ts';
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
const PARALLEL = 8;
/** Of a sound with many long versions this many are unpacked at a time; each one played makes room for another. */
const HELD = 2, LONG_S = 0.7;

const shuffled = (list: readonly number[]): number[] => list.map((i) => [Math.random(), i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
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
  private readonly packed = new Map<SoundName, Map<number, ArrayBuffer>>();
  private readonly swapping = new Set<SoundName>();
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
      const long = list.flatMap(([, dur, loop], i) => (loop || dur < LONG_S ? [] : [i])), waits = new Set(long.length > HELD ? shuffled(long).slice(HELD) : []), packed = new Map<number, ArrayBuffer>();
      if (waits.size) this.packed.set(name, packed);
      p = Promise.all(list.map((e, i) => this.read(fileOf(name, i), async (file) => {
        if (waits.size && long.includes(i)) packed.set(i, file.slice(0));
        if (!waits.has(i)) out[i] = await this.unpack(file, e);
      }))).then(() => {});
      this.asked.set(name, p);
    }
    return p;
  }
  private async unpack(file: ArrayBuffer, [lufs, dur, loop = false]: Entry): Promise<Clip> {
    const buffer = await this.ctx.decodeAudioData(file);
    return { buffer, lufs: lufs + (buffer.numberOfChannels > 1 ? 3 : 0), dur, loop };
  }
  private async read(file: string, use: (bytes: ArrayBuffer) => Promise<void>): Promise<void> {
    if (!shipped(`audio/${file}`)) return;
    if (this.busy >= PARALLEL) await new Promise<void>((r) => { this.waiting.push(r); });
    this.busy++;
    try {
      if (this.closed) return;
      const r = await fetch(asset(`audio/${file}`));
      if (!r.ok) throw new Error(`${r.status}`);
      await use(await r.arrayBuffer());
    } catch (err) {
      if (!this.closed) console.warn(`sound ${file} unavailable`, err);
    } finally {
      this.busy--;
      this.waiting.shift()?.();
    }
  }

  keep(names: readonly SoundName[]) {
    const wanted = new Set([...names, ...MENU]);
    for (const n of this.asked.keys()) if (!wanted.has(n)) { this.asked.delete(n); this.clips.delete(n); this.packed.delete(n); }
  }
  get(name: SoundName) {
    const list = this.clips.get(name);
    if (!list) { void this.fetch(name); return null; }
    const here = list.flatMap((c, i) => (c ? [i] : [])), others = here.filter((i) => i !== this.last.get(name)), from = others.length ? others : here;
    if (!from.length) return null;
    const i = from[Math.floor(Math.random() * from.length)];
    this.last.set(name, i);
    this.swap(name, i);
    return list[i];
  }
  /** Unpacks another version in the place of the one just played, which can still be heard until then. */
  private swap(name: SoundName, played: number) {
    const packed = this.packed.get(name), out = this.clips.get(name)!, rest = [...packed?.keys() ?? []].filter((i) => !out[i]);
    if (!packed?.has(played) || !rest.length || this.swapping.has(name)) return;
    const next = rest[Math.floor(Math.random() * rest.length)];
    this.swapping.add(name);
    void this.unpack(packed.get(next)!.slice(0), (MANIFEST[name] as readonly Entry[])[next]).then((c) => { out[next] = c; out[played] = null; }, () => {}).finally(() => { this.swapping.delete(name); });
  }
  close() {
    this.closed = true;
    this.clips.clear();
    this.packed.clear();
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
