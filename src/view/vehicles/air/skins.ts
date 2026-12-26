import * as THREE from 'three';
import { unpacking } from '../../gpu/drop.ts';
import type { AirId } from '../../../core/types/ids.ts';
import { asset } from '../../../core/files.ts';
import { forget, lend } from '../../gpu/lent.ts';
import { phone } from '../../gpu/phone.ts';

type Slot = { value: THREE.Texture };
interface Skin { skin: Slot; form: Slot; loading: Promise<void> | null; half: boolean; }
const plain = (rgba: number[], srgb: boolean): THREE.Texture => {
  const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};
const skins = new Map<AirId, Skin>(), marks: { slot: Slot; loading: Promise<void> | null; half: boolean } = { slot: { value: plain([0, 0, 0, 0], true) }, loading: null, half: false };
let small = false, unseen = false;

async function picture(name: string, half: boolean): Promise<ImageBitmap> {
  const r = await fetch(asset(`air/${name}.webp`));
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const o: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }, file = await r.blob();
  return unpacking(async () => {
    const full = await createImageBitmap(file, o), part = phone.on ? 4 : 2, img = half ? await createImageBitmap(full, { ...o, resizeWidth: full.width / part, resizeHeight: full.height / part, resizeQuality: 'high' }) : full;
    if (img !== full) full.close();
    return img;
  });
}
async function read(slot: Slot, name: string, srgb: boolean, half: boolean): Promise<void> {
  const t = new THREE.Texture(await picture(name, half));
  Object.assign(t, { flipY: false, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, needsUpdate: true });
  lend(t, async () => { t.image = await picture(name, half); });
  forget(slot.value);
  slot.value = t;
}
export function airSkin(id: AirId): Skin {
  let s = skins.get(id);
  if (!s) skins.set(id, (s = { skin: { value: plain([120, 124, 126, 255], true) }, form: { value: plain([128, 128, 200, 255], false) }, loading: null, half: false }));
  return s;
}
export const airMarks = (): Slot => marks.slot;
/** Who names a size gets it: pictures of the other size are read again. */
function want(s: { loading: Promise<void> | null; half: boolean }, size: boolean | undefined, read: (half: boolean) => Promise<unknown>): Promise<void> {
  if (!s.loading || (size !== undefined && s.half !== size)) {
    const half = size ?? small, p = Promise.resolve(s.loading).then(() => read(half)).then(() => {});
    s.half = half;
    s.loading = p;
    p.catch(() => { if (s.loading === p) s.loading = null; });
  }
  return s.loading;
}
export function loadAirSkin(id: AirId, half?: boolean): Promise<void> {
  if (unseen) return Promise.resolve();
  const s = airSkin(id);
  return Promise.all([
    want(marks, half, (half) => read(marks.slot, 'marks', true, half)),
    want(s, half, (half) => Promise.all([read(s.skin, `${id}_skin`, true, half), read(s.form, `${id}_form`, false, half)])),
  ]).then(() => {});
}
export const paintAtHalf = (half: boolean): void => { small = half; };
/** Builds something that nobody sees yet; its pictures stay on the disk. */
export function withoutPaint<T>(make: () => T): T {
  unseen = true;
  try { return make(); } finally { unseen = false; }
}
