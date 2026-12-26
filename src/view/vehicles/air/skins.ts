import * as THREE from 'three';
import type { AirId } from '../../../core/types/ids.ts';
import { asset } from '../../../core/files.ts';
import { lend } from '../../gpu/lent.ts';

type Slot = { value: THREE.Texture };
interface Skin { skin: Slot; form: Slot; loading: Promise<void> | null; }
const plain = (rgba: number[], srgb: boolean): THREE.Texture => {
  const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};
const skins = new Map<AirId, Skin>(), marks: Slot = { value: plain([0, 0, 0, 0], true) };
let marking: Promise<void> | null = null, small = false;

async function picture(name: string, half: boolean): Promise<ImageBitmap> {
  const r = await fetch(asset(`air/${name}.webp`));
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const o: ImageBitmapOptions = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }, full = await createImageBitmap(await r.blob(), o);
  const img = half ? await createImageBitmap(full, { ...o, resizeWidth: full.width / 2, resizeHeight: full.height / 2, resizeQuality: 'high' }) : full;
  if (img !== full) full.close();
  return img;
}
async function read(slot: Slot, name: string, srgb: boolean): Promise<void> {
  const half = small, t = new THREE.Texture(await picture(name, half));
  Object.assign(t, { flipY: false, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, needsUpdate: true });
  lend(t, async () => { t.image = await picture(name, half); });
  slot.value.dispose();
  slot.value = t;
}
export function airSkin(id: AirId): Skin {
  let s = skins.get(id);
  if (!s) skins.set(id, (s = { skin: { value: plain([120, 124, 126, 255], true) }, form: { value: plain([128, 128, 200, 255], false) }, loading: null }));
  return s;
}
export const airMarks = (): Slot => marks;
export function loadAirSkin(id: AirId, half = small): Promise<void> {
  small = half;
  const s = airSkin(id);
  marking ??= read(marks, 'marks', true);
  s.loading ??= Promise.all([read(s.skin, `${id}_skin`, true), read(s.form, `${id}_form`, false)]).then(() => {});
  return Promise.all([s.loading, marking]).then(() => {});
}
