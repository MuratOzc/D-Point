import { asset } from '../../core/files.ts';
import type { Era } from '../../core/types/ids.ts';
import type { ShellDef, ShellType, WeaponDef } from '../../core/types/weapons.ts';

export const BAR_ART = [
  'ap', 'aphe', 'apcr', 'apds', 'apfsds', 'heat', 'he', 'hevt', 'hesh', 'belt_ap', 'belt_apcr', 'belt_apds', 'belt_he', 'atgm', 'sam',
  'bomb_old', 'bomb_new', 'cluster', 'rocket_old', 'rocket_pod', 'aam', 'agm', 'nuke_old', 'nuke_new',
  'smoke', 'artillery', 'repair', 'extinguisher', 'tow', 'thermal', 'flares', 'flaps', 'gear', 'hover', 'service', 'gun_mg', 'gun_heavy', 'gun_auto',
] as const;
export type ArtId = (typeof BAR_ART)[number];

const SHELL: Partial<Record<ShellType, ArtId>> = { AP: 'ap', APHE: 'aphe', SAP: 'aphe', APCR: 'apcr', APDS: 'apds', APFSDS: 'apfsds', HEAT: 'heat', HE: 'he', HEVT: 'hevt', HESH: 'hesh', ATGM: 'atgm', IRAAM: 'sam' };
const BELT: Partial<Record<ShellType, ArtId>> = { AP: 'belt_ap', APHE: 'belt_ap', SAP: 'belt_ap', APCR: 'belt_apcr', APDS: 'belt_apds', APFSDS: 'belt_apds', HE: 'belt_he', HEVT: 'hevt', MG: 'belt_ap' };
export function roundArt(w: WeaponDef, s: ShellDef): ArtId {
  if (w.kind === 'rockets') return 'rocket_old';
  const id = (w.kind === 'autocannon' || w.kind === 'mg' ? BELT : SHELL)[s.type];
  if (!id) throw new Error(`No picture for ${s.type} in ${w.name}`);
  return id;
}
export function storeArt(w: WeaponDef, era: Era): ArtId {
  const old = era === 'ww2', { shell, count } = w.ammo[0];
  if (w.kind === 'bombs') return shell.type === 'HEAT' ? 'cluster' : old ? 'bomb_old' : 'bomb_new';
  if (w.kind === 'rockets') return count > 8 ? 'rocket_pod' : 'rocket_old';
  return w.kind === 'aam' ? 'aam' : w.kind === 'nuke' ? (old ? 'nuke_old' : 'nuke_new') : 'agm';
}
export const gunArt = (w: WeaponDef): ArtId => (w.kind !== 'mg' ? 'gun_auto' : w.ammo[0].shell.caliberMm < 11 ? 'gun_mg' : 'gun_heavy');

const SHARPEN = 0.55, GUN_LIGHT = 2;
export class Pictures {
  private readonly masters = new Map<ArtId, ImageBitmap>();
  private readonly made = new Map<string, ImageBitmap>();
  private px = 0;

  async load() {
    await Promise.all(BAR_ART.filter((id) => !this.masters.has(id)).map(async (id) => {
      const r = await fetch(asset(`hud/${id}.webp`));
      if (!r.ok) throw new Error(`hud/${id}.webp: ${r.status}`);
      this.masters.set(id, await createImageBitmap(await r.blob()));
    })).catch((e: unknown) => { console.warn('pictures of the bar unavailable', e); });
  }
  at(id: ArtId, px: number, dim: boolean) {
    const m = this.masters.get(id);
    if (!m) return null;
    if (this.px !== px && !id.startsWith('gun_')) { this.px = px; for (const c of this.made.values()) c.close(); this.made.clear(); }
    const key = `${id}.${px}.${dim}`;
    let c = this.made.get(key);
    if (!c) this.made.set(key, (c = shrink(m, px, dim, id.startsWith('gun_') ? GUN_LIGHT : 1)));
    return c;
  }
}
function shrink(m: ImageBitmap, w: number, dim: boolean, light: number) {
  const h = Math.round((w * m.height) / m.width), cv = new OffscreenCanvas(w, h), c = cv.getContext('2d', { willReadFrequently: true })!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(m, 0, 0, w, h);
  const im = c.getImageData(0, 0, w, h), d = im.data, s = new Uint8ClampedArray(d);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const o = (y * w + x) * 4;
    if (s[o + 3] < 250 || s[o - 1] < 250 || s[o + 7] < 250 || s[o + 3 - w * 4] < 250 || s[o + 3 + w * 4] < 250) continue;
    for (let q = o; q < o + 3; q++) d[q] = s[q] + SHARPEN * (s[q] - (s[q - 4] + s[q + 4] + s[q - w * 4] + s[q + w * 4]) / 4);
  }
  if (light !== 1) for (let o = 0; o < d.length; o++) if (o % 4 < 3) d[o] = 26 + d[o] * light;
  c.putImageData(im, 0, 0);
  if (dim) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(30,36,32,.62)'; c.fillRect(0, 0, w, h); }
  return cv.transferToImageBitmap();
}
