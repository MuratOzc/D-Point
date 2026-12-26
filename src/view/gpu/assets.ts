import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { asset } from '../../core/files.ts';
import { drop, dropCanvas, unpacking } from './drop.ts';
import { lend } from './lent.ts';
import { breathe } from './pieces.ts';

export interface Surface { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; }
export interface Part { name: string; matrix: THREE.Matrix4; lods: Surface[][]; box: THREE.Box3; radius: number; tris: number[]; }
export interface Model { url: string; parts: Map<string, Part>; materials: Map<string, THREE.MeshStandardMaterial>; }
export interface TextureOptions { srgb?: boolean; repeat?: boolean; anisotropy?: number; max?: number; flipY?: boolean; }
export interface ArrayOptions { size: number; srgb?: boolean; repeat?: boolean; anisotropy?: number; flipY?: boolean; shared?: boolean; }

interface Entry { value: Promise<unknown>; users: number; free: (v: never) => void; timer: ReturnType<typeof setTimeout> | null; }
const cache = new Map<string, Entry>(), GRACE_MS = 30000;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function free(key: string) {
  const e = cache.get(key);
  if (!e || e.users > 0) return;
  cache.delete(key);
  e.value.then((v) => e.free(v as never), () => {});
}
function take<T>(key: string, make: () => Promise<T>, dispose: (v: T) => void) {
  let e = cache.get(key);
  if (!e) {
    const made: Entry = { value: make(), users: 0, free: dispose as (v: never) => void, timer: null };
    made.value.catch(() => { if (cache.get(key) === made) cache.delete(key); });
    cache.set(key, (e = made));
  }
  e.users++;
  if (e.timer !== null) { clearTimeout(e.timer); e.timer = null; }
  return e.value as Promise<T>;
}

async function bitmap(url: string, flip: boolean, size?: number, max?: number): Promise<ImageBitmap> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const o: ImageBitmapOptions = { imageOrientation: flip ? 'flipY' : 'none', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }, blob = await r.blob();
  return unpacking(async () => {
    if (size) return createImageBitmap(blob, { ...o, resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
    const full = await createImageBitmap(blob, o), k = max ? max / Math.max(full.width, full.height) : 1;
    if (k >= 1) return full;
    const small = await createImageBitmap(full, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: 'high' });
    full.close();
    return small;
  });
}
function settle(t: THREE.Texture, srgb: boolean, repeat: boolean, anisotropy: number) {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
}
async function readTexture(url: string, o: TextureOptions) {
  const img = await bitmap(url, o.flipY ?? true, undefined, o.max), t = new THREE.Texture(img);
  t.flipY = false;
  settle(t, o.srgb ?? false, o.repeat ?? false, o.anisotropy ?? 8);
  t.onUpdate = () => { img.close(); t.image = null; t.onUpdate = null; };
  return t;
}
async function layers(urls: readonly string[], o: ArrayOptions) {
  const n = o.size, data = new Uint8Array(n * n * 4 * urls.length);
  await Promise.all(urls.map(async (url, i) => {
    const img = await bitmap(url, o.flipY ?? true, n);
    await breathe();
    const g = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    img.close();
    const { data: own } = g.getImageData(0, 0, n, n);
    data.set(own, i * n * n * 4);
    drop(own);
    dropCanvas(g);
  }));
  return data;
}
async function readArray(urls: readonly string[], o: ArrayOptions) {
  const n = o.size, t = new THREE.DataArrayTexture(await layers(urls, o), n, n, urls.length);
  t.format = THREE.RGBAFormat;
  settle(t, o.srgb ?? false, o.repeat ?? true, o.anisotropy ?? 8);
  if (o.shared) lend(t, async () => { t.image.data = await layers(urls, o); });
  else t.onUpdate = () => { const image = t.image as unknown as { data: Uint8Array | null }; drop(image.data); image.data = null; t.onUpdate = null; };
  return t;
}

export const picture = (path: string, size: number, flip = false): Promise<ImageBitmap> => bitmap(asset(path), flip, size);

const LOD = /^(.*?)_lod(\d+)$/;
async function readModel(url: string): Promise<Model> {
  const gltf = await loader.loadAsync(url), parts = new Map<string, Part>(), materials = new Map<string, THREE.MeshStandardMaterial>();
  gltf.scene.updateMatrixWorld(true);
  const nodes: { name: string; lod: number; node: THREE.Object3D; meshes: THREE.Mesh[] }[] = [];
  for (const [i, def] of ((gltf.parser.json.nodes ?? []) as { name?: string; mesh?: number }[]).entries()) {
    if (def.mesh === undefined) continue;
    const node = await gltf.parser.getDependency('node', i) as THREE.Object3D, raw = def.name ?? `node${i}`, m = LOD.exec(raw);
    const meshes = (node as THREE.Mesh).isMesh ? [node as THREE.Mesh] : node.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && gltf.parser.associations.get(c)?.nodes === undefined);
    nodes.push({ name: m ? m[1] : raw, lod: m ? Number(m[2]) : 0, node, meshes });
  }
  for (const { name, node, meshes } of nodes.sort((a, b) => a.lod - b.lod)) {
    let p = parts.get(name);
    if (!p) parts.set(name, (p = { name, matrix: node.matrixWorld.clone(), lods: [], box: new THREE.Box3(), radius: 0, tris: [] }));
    const list: Surface[] = [];
    let tris = 0;
    for (const mesh of meshes) {
      const geometry = mesh.geometry, material = mesh.material as THREE.MeshStandardMaterial;
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
      if (!p.lods.length) p.box.union(geometry.boundingBox!);
      for (const t of [material.map, material.normalMap, material.roughnessMap, material.aoMap, material.emissiveMap]) if (t) t.anisotropy = 8;
      materials.set(material.name, material);
      list.push({ geometry, material });
      tris += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
    }
    p.lods.push(list);
    p.tris.push(tris);
  }
  for (const p of parts.values()) p.radius = p.box.getBoundingSphere(new THREE.Sphere()).radius;
  return { url, parts, materials };
}
const images = (m: THREE.Material) => Object.values(m).filter((v): v is THREE.Texture => v instanceof THREE.Texture);
function freeTexture(t: THREE.Texture) { t.dispose(); (t.image as ImageBitmap | null)?.close?.(); }
function freeModel(m: Model) {
  for (const p of m.parts.values()) for (const l of p.lods) for (const s of l) { s.geometry.dispose(); images(s.material).forEach(freeTexture); s.material.dispose(); }
}

/** What no pack holds any more goes at once: its pictures have left the page for the card. */
export function forgetAssets(): void { for (const [key, e] of [...cache]) if (e.users <= 0) { if (e.timer !== null) clearTimeout(e.timer); free(key); } }

export class AssetPack {
  private readonly keys: string[] = [];
  private done = false;
  private hold<T>(key: string, make: () => Promise<T>, dispose: (v: T) => void) {
    if (this.done) return Promise.reject(new Error(`${key}: pack is disposed`));
    this.keys.push(key);
    return take(key, make, dispose);
  }
  model(path: string): Promise<Model> { return this.hold(path, () => readModel(asset(path)), freeModel); }
  texture(path: string, o: TextureOptions = {}) { return this.hold(`${path}|${JSON.stringify(o)}`, () => readTexture(asset(path), o), freeTexture); }
  array(paths: readonly string[], o: ArrayOptions) { return this.hold(`${paths.join()}|${JSON.stringify(o)}`, () => readArray(paths.map(asset), o), (t) => t.dispose()); }
  json<T>(path: string) {
    return this.hold(path, async () => { const r = await fetch(asset(path)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return await r.json() as T; }, () => {});
  }
  dispose() {
    if (this.done) return;
    this.done = true;
    for (const key of this.keys) {
      const e = cache.get(key);
      if (e && --e.users <= 0) e.timer = setTimeout(free, GRACE_MS, key);
    }
  }
}
