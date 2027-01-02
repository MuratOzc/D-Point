import * as THREE from 'three';
import type { V3 } from '../../core/types/ids.ts';
import { Shared } from '../../core/shared.ts';
import { AssetPack, type Model } from '../gpu/assets.ts';
import { phone } from '../gpu/phone.ts';
import type { Bones } from './pose.ts';

export const FACES = ['hale', 'brandt', 'veit'] as const;
export type Face = (typeof FACES)[number];
export const OUTFITS = {
  flyer: ['trousers', 'jacket', 'helmet_a11', 'mask_a14', 'jacket_a2', 'vest_b4', 'harness', 'scarf', 'boots_a6'],
  luftwaffe: ['trousers', 'jacket', 'helmet_a11', 'jacket_a2', 'vest_b4', 'harness', 'scarf', 'boots_black'],
  soviet: ['trousers', 'blouse', 'helmet_a11', 'padded', 'scarf_grey', 'boots_black'],
  jet: ['trousers', 'blouse', 'suit', 'helmet_jet', 'mask_jet', 'vest_jet', 'scarf_grey', 'boots_black'],
  jetBlue: ['trousers', 'blouse', 'suit', 'helmet_jet', 'mask_jet', 'vest_jet', 'scarf_grey', 'boots_black'],
  jetGreen: ['trousers', 'blouse', 'suit', 'helmet_jet', 'mask_jet', 'vest_jet', 'scarf_grey', 'boots_black'],
  apache: ['trousers', 'blouse', 'suit', 'helmet_ah', 'vest_jet', 'scarf_grey', 'boots_a6'],
  alligator: ['trousers', 'blouse', 'suit', 'helmet_jet', 'vest_jet', 'scarf_grey', 'boots_black'],
  gunner: ['trousers', 'blouse', 'cap_m43', 'headset', 'wrap', 'scarf_grey', 'boots_black'],
  loader: ['trousers', 'blouse', 'helmet_m40', 'wrap', 'scarf_grey', 'boots_black'],
  american: ['trousers', 'blouse', 'helmet_m1', 'jacket_us', 'scarf', 'boots_a6'],
  americanGoggles: ['trousers', 'blouse', 'helmet_a11', 'jacket_us', 'scarf', 'boots_a6'],
  sledge: ['trousers', 'blouse', 'helmet_ru', 'padded', 'scarf_grey', 'boots_black'],
  sledgeWhite: ['trousers', 'blouse', 'helmet_ru', 'padded', 'scarf_grey', 'boots_black'],
} as const;
export type Outfit = keyof typeof OUTFITS;
const cloth = (blouse: V3, over: string, trousers: V3): Partial<Record<string, V3>> => ({ blouse, [over]: blouse, trousers });
const DYED: Partial<Record<Outfit, Partial<Record<string, V3>>>> = {
  gunner: { trousers: [0.86, 0.95, 0.98] }, loader: { trousers: [0.86, 0.95, 0.98] },
  luftwaffe: { jacket: [0.62, 0.72, 0.86], jacket_a2: [0.62, 0.72, 0.86], helmet_a11: [0.66, 0.68, 0.72], vest_b4: [0.94, 0.95, 1.1], trousers: [0.66, 0.78, 1.16] },
  soviet: { ...cloth([1.18, 1.0, 0.72], 'padded', [0.98, 0.94, 0.8]), helmet_a11: [0.74, 0.7, 0.66] },
  jet: cloth([0.94, 0.98, 0.9], 'suit', [0.9, 1.06, 1.1]),
  jetBlue: { ...cloth([0.68, 0.9, 1.18], 'suit', [0.65, 0.97, 1.44]), helmet_jet: [1.18, 1.18, 1.18], vest_jet: [1.2, 0.95, 0.75] },
  jetGreen: { ...cloth([0.94, 1.0, 0.76], 'suit', [0.9, 1.08, 0.92]), helmet_jet: [1.18, 1.18, 1.18], vest_jet: [1.2, 0.95, 0.75] },
  apache: cloth([0.98, 1.0, 0.86], 'suit', [0.94, 1.08, 1.04]),
  alligator: { ...cloth([0.94, 1.0, 0.76], 'suit', [0.9, 1.08, 0.92]), helmet_jet: [0.42, 0.46, 0.4], vest_jet: [0.8, 0.86, 0.7] },
  american: cloth([1.22, 1.08, 0.86], 'jacket_us', [1.02, 1.0, 0.9]), americanGoggles: { ...cloth([1.22, 1.08, 0.86], 'jacket_us', [1.02, 1.0, 0.9]), helmet_a11: [0.98, 1.16, 1.0] },
  sledge: cloth([1.12, 1.0, 0.74], 'padded', [0.94, 0.92, 0.8]), sledgeWhite: cloth([2.2, 2.05, 2.2], 'padded', [2.1, 2.2, 2.6]),
};
const GLOVES: Partial<Record<Outfit, V3>> = { luftwaffe: [0.2, 0.17, 0.15], soviet: [0.24, 0.18, 0.13], jet: [0.36, 0.39, 0.31], jetBlue: [0.2, 0.2, 0.2], jetGreen: [0.2, 0.2, 0.2], alligator: [0.2, 0.2, 0.2], apache: [0.36, 0.39, 0.31], sledge: [0.24, 0.2, 0.16], sledgeWhite: [0.24, 0.2, 0.16] };
const LEATHER = 2;

const blank = (rgba: number[], srgb: boolean) => {
  const t = new THREE.DataArrayTexture(new Uint8Array(rgba), 1, 1, 1);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};
const flat = [128, 128, 128, 255];
export const sheets = {
  tFace: { value: blank([180, 140, 115, 140], true) as THREE.Texture }, tFold: { value: blank(flat, false) as THREE.Texture },
  tStuff: { value: blank([188, 188, 188, 160], true) as THREE.Texture }, tStuffForm: { value: blank(flat, false) as THREE.Texture },
};
const STUFF = ['paint', 'metal', 'leather', 'cloth', 'bakelite', 'trim'], FOLDS = ['jacket', 'blouse', 'trousers'];
const pack = new AssetPack();
let model: Model | null = null, bones: Map<Face, Bones> | null = null;
const loading = new Shared();

export const menReady = (): boolean => model !== null;
export async function loadMen(small = false): Promise<void> {
  const big = phone.on ? 256 : small ? 512 : 1024, stuff = phone.on ? 128 : small ? 256 : 512;
  return loading.get(() => Promise.all([
    pack.model('men/men.glb'), pack.json<{ names: string[]; up: number[]; men: Record<Face, V3[]> }>('men/men.json'),
    pack.array(FACES.map((f) => `men/face_${f}.webp`), { size: big, srgb: true, repeat: false, shared: true }), pack.array(FOLDS.map((f) => `men/form_${f}.webp`), { size: big, repeat: false, shared: true }),
    pack.array(STUFF.map((f) => `air/cabin/${f}.webp`), { size: stuff, srgb: true, shared: true }), pack.array(STUFF.map((f) => `air/cabin/${f}_n.webp`), { size: stuff, shared: true }),
  ]).then(([m, b, face, fold, stuff, form]) => {
    sheets.tFace.value = face;
    sheets.tFold.value = fold;
    sheets.tStuff.value = stuff;
    sheets.tStuffForm.value = form;
    bones = new Map(FACES.map((f) => [f, { names: b.names, up: b.up, at: b.men[f] }]));
    model = m;
  }));
}
export const menPictures = (): THREE.Texture[] => Object.values(sheets).map((t) => t.value);
export const bonesOf = (face: Face): Bones => bones!.get(face)!;

const dressed = new Map<string, THREE.BufferGeometry>();
export function dress(face: Face, outfit: Outfit, step: 0 | 1): THREE.BufferGeometry {
  const key = `${face}|${outfit}|${step}`, had = dressed.get(key);
  if (had) return had;
  const parts = (['head', 'hands', ...OUTFITS[outfit]]).map((n) => ({ n, g: model!.parts.get(`${n}.${face}`)!.lods[step][0].geometry }));
  const total = parts.reduce((s, { g }) => s + g.getAttribute('position').count, 0), out = new THREE.BufferGeometry(), idx: number[] = [];
  const pos = new Float32Array(total * 3), nor = new Int8Array(total * 3), uv = new Float32Array(total * 2), uv1 = new Float32Array(total * 2), col = new Uint8Array(total * 4), bone = new Uint8Array(total * 4), share = new Uint8Array(total * 4);
  let base = 0;
  for (const { n, g } of parts) {
    const a = (name: string): THREE.BufferAttribute => g.getAttribute(name) as THREE.BufferAttribute, count = a('position').count, dye = DYED[outfit]?.[n] ?? [1, 1, 1];
    const copy = (from: THREE.BufferAttribute, to: Float32Array | Uint8Array | Int8Array, w: number, k: number): void => { for (let i = 0; i < count; i++) for (let q = 0; q < w; q++) to[(base + i) * w + q] = k === 1 ? from.getComponent(i, q) : Math.min(k, Math.round(from.getComponent(i, q) * k * (from === a('color') && q < 3 ? dye[q] : 1))); };
    copy(a('position'), pos, 3, 1);
    copy(a('normal'), nor, 3, 127);
    copy(a('uv'), uv, 2, 1);
    copy(a('uv1'), uv1, 2, 1);
    copy(a('color'), col, 4, 255);
    const glove = n === 'hands' ? GLOVES[outfit] : undefined;
    if (glove) for (let i = base; i < base + count; i++) { uv1.set([LEATHER, 7], i * 2); for (let q = 0; q < 3; q++) col[i * 4 + q] = Math.round(glove[q] * 255); }
    copy(a('color_1'), bone, 4, 255);
    copy(a('color_2'), share, 4, 255);
    for (const i of g.index!.array) idx.push(base + i);
    base += count;
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)).setAttribute('uv', new THREE.BufferAttribute(uv, 2)).setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 4, true)).setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4)).setAttribute('skinWeight', new THREE.BufferAttribute(share, 4, true)).setIndex(idx);
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.2, 0.1), 1.3);
  dressed.set(key, out);
  return out;
}
export function freeze(g: THREE.BufferGeometry, matrices: Float32Array): THREE.BufferGeometry {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), b = g.getAttribute('skinIndex'), w = g.getAttribute('skinWeight'), out = new THREE.BufferGeometry(), pos = new Float32Array(p.count * 3), nor = new Int8Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    v.set(0, 0, 0);
    let a = 0, c = 0, d = 0;
    for (let q = 0; q < 4; q++) {
      const k = w.getComponent(i, q), m = b.getComponent(i, q) * 16;
      if (k === 0) continue;
      const e = (r: number) => matrices[m + r];
      v.x += k * (e(0) * x + e(4) * y + e(8) * z + e(12)); v.y += k * (e(1) * x + e(5) * y + e(9) * z + e(13)); v.z += k * (e(2) * x + e(6) * y + e(10) * z + e(14));
      a += k * (e(0) * nx + e(4) * ny + e(8) * nz); c += k * (e(1) * nx + e(5) * ny + e(9) * nz); d += k * (e(2) * nx + e(6) * ny + e(10) * nz);
    }
    v.toArray(pos, i * 3);
    const l = 127 / (Math.hypot(a, c, d) || 1);
    nor.set([a * l, c * l, d * l], i * 3);
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
  for (const k of ['uv', 'uv1', 'color']) out.setAttribute(k, g.getAttribute(k));
  out.setIndex(g.index);
  out.computeBoundingSphere();
  return out;
}
