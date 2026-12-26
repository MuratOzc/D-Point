import type { ShellDef } from '../../core/types/weapons.ts';
import { roster } from '../../content/index.ts';

const shells: ShellDef[] = [], shellIndex = new Map<ShellDef, number>();
let hash = 2166136261;
for (const era of ['ww2', 'modern'] as const) {
  for (const d of roster(era)) {
    const all = d.weapons.flatMap((w) => w.ammo.map((a) => a.shell));
    if (d.kind === 'air') for (const t of d.turrets ?? []) all.push(t.shell);
    for (const s of all) if (!shellIndex.has(s)) { shellIndex.set(s, shells.length); shells.push(s); }
    const key = [d.id, d.crew.length, ...d.modules.map((m) => m.id), ...d.weapons.flatMap((w) => [w.id, w.kind, ...w.ammo.flatMap((a) => [a.count, a.shell.id, a.shell.type])])].join();
    for (const c of key) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  }
}
/** Fingerprint of the roster; client and server must agree or indices would be wrong. Literal ids only: computed numbers differ in the last bit between engines. */
export const DATA_HASH = hash;

export const DYNAMIC_REF = 0x8000;
export class ShellTable {
  readonly dynamic = new Map<number, ShellDef>();
  private readonly ids = new Map<string, number>();
  onNew: ((ref: number, def: ShellDef) => void) | null = null;
  ref(def: ShellDef): number {
    const i = shellIndex.get(def);
    if (i !== undefined) return i;
    const key = JSON.stringify(def);
    let r = this.ids.get(key);
    if (r === undefined) {
      const same = shells.findIndex((s) => s.id === def.id && JSON.stringify(s) === key);
      r = same >= 0 ? same : DYNAMIC_REF + this.dynamic.size;
      this.ids.set(key, r);
      if (same < 0) { this.dynamic.set(r, def); this.onNew?.(r, def); }
    }
    return r;
  }
  add(ref: number, def: ShellDef) { this.dynamic.set(ref, def); }
  get(ref: number): ShellDef | null { return (ref >= DYNAMIC_REF ? this.dynamic.get(ref) : shells[ref]) ?? null; }
}
