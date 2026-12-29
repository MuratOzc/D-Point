import * as THREE from 'three';
import { getDef } from '../../content/index.ts';
import { DECALS } from '../../content/looks.ts';
import type { MapId } from '../../core/types/ids.ts';
import type { GameMap } from '../../world/map.ts';
import { knownLook, readLook } from '../env/maps/index.ts';
import { iceGround, iceWater } from '../env/terrain/ice.ts';
import { bakeGroundMaterial } from '../env/terrain/bakedGround.ts';
import { bakes, tiled } from '../env/terrain/index.ts';
import { tileMaterial, tiledGroundMaterial } from '../env/terrain/tiledGround.ts';
import { layoutOf } from '../env/terrain/layout.ts';
import { adoptMaterial } from '../env/sky/chunks.ts';
import { boltPasses } from '../env/sky/bolt.ts';
import { cloudPasses } from '../env/sky/clouds.ts';
import { coverPasses } from '../env/sky/cover.ts';
import { envPasses } from '../env/sky/envmap.ts';
import { fallPasses } from '../env/sky/fall.ts';
import { lightMapPasses } from '../env/sky/lightmap.ts';
import { blankLook } from '../env/sky/look.ts';
import { domeMaterial, skyPasses } from '../env/sky/atmosphere.ts';
import { isLite, sunTaps } from '../env/sky/index.ts';
import { bakedGroundMaterial, groundDepth, groundMaterial } from '../env/terrain/ground.ts';
import { waterMaterial } from '../env/terrain/water.ts';
import { makeTreeDepthMaterial, makeTreeMaterial } from '../env/plants/foliageMaterial.ts';
import { bladeMaterial } from '../env/plants/grass.ts';
import { herbMaterial } from '../env/plants/undergrowth.ts';
import { bakeMaterial, makeImpostorDepthMaterial, makeImpostorMaterial } from '../env/plants/impostor.ts';
import { makeBedMaterial, makeChunkDepthMaterial, makeChunkMaterial } from '../env/houses/loose.ts';
import { houseUniforms, makeHouseDepthMaterial, makeHouseMaterial } from '../env/houses/material.ts';
import { posterMaterial } from '../env/houses/posters.ts';
import { trampleMaterial } from '../env/plants/trample.ts';
import { ballastMaterial, woodMaterial } from '../env/terrain/roads.ts';
import { makePressDepthMaterial, strips } from '../env/props/press.ts';
import { makeBakedMaterial, makePaneMaterial, makeStructMaterial } from '../env/props/structMaterial.ts';
import { wireMaterial } from '../env/props/wires.ts';
import { atlasPasses } from '../fx/bake.ts';
import { picture } from '../gpu/depth.ts';
import { FxSystem } from '../fx/index.ts';
import { flashCount } from '../fx/lights.ts';
import { PostFX } from '../post/index.ts';
import { makeMenMaterial } from '../men/material.ts';
import { menPictures } from '../men/stock.ts';
import { atOnce, inPieces, type Pieces } from '../gpu/pieces.ts';
import type { Quality } from '../gpu/quality.ts';
import { squeezeMaterial } from '../gpu/squeeze.ts';
import { cabinMaterial, cabinPictures } from '../vehicles/air/interior.ts';
import { airMaterials, instrumentMaterial } from '../vehicles/air/materials.ts';
import { withoutPaint } from '../vehicles/air/skins.ts';
import { casterMaterial } from '../vehicles/air/sunmap.ts';
import { makeMaterials, paintMaterial } from '../vehicles/kit.ts';
import { decalMaterial } from '../vehicles/look/decal.ts';
import { leafMaterial, leafShadow, leafUniforms, sheet as leafSheet } from '../vehicles/look/leaves.ts';
import { skinMap } from '../vehicles/skin.ts';

type Program = NonNullable<THREE.WebGLRenderer['info']['programs']>[number] & { usedTimes: number; isReady(): boolean; destroy(): void };
interface Stock { key: string; lit: Iterable<THREE.Material>; bare: Iterable<THREE.Material>; held: Program[]; }

const camera = new THREE.PerspectiveCamera(), target = new THREE.WebGLRenderTarget(1, 1), main = picture(new THREE.WebGLRenderTarget(1, 1)), geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12), 4));
const FINISH = 'finish', FLAT = { height: () => 0, waterLevel: -1, size: 1, zones: [] } as unknown as GameMap;
let stock: Stock | null = null, coming: Stock | null = null, earth: { key: string; mats: THREE.Material[] } | null = null;
const programs = (r: THREE.WebGLRenderer) => r.info.programs as unknown as Program[];

/** A scene three cannot tell from the battle: programs are keyed by light counts, fog and the size of the environment map. */
function stand(q: Quality, fog = true) {
  const s = new THREE.Scene(), sun = new THREE.DirectionalLight(), env = new THREE.Texture();
  sun.castShadow = q.shadowCascades > 0;
  s.add(sun, sun.target, new THREE.LightProbe());
  for (let i = 0; i < flashCount(q.levels.effects); i++) s.add(new THREE.PointLight());
  env.mapping = THREE.CubeUVReflectionMapping;
  env.image = { width: 768, height: 1024 };
  s.environment = env;
  if (fog) s.fog = new THREE.FogExp2(0);
  return s;
}
function compile(r: THREE.WebGLRenderer, o: THREE.Object3D, scene: THREE.Scene, into: THREE.WebGLRenderTarget | null = target) {
  if (r.getContext().isContextLost()) return;
  const old = r.getRenderTarget(), tone = r.toneMapping;
  r.toneMapping = THREE.NoToneMapping;
  r.setRenderTarget(into);
  r.compile(o, camera, scene);
  r.setRenderTarget(old);
  r.toneMapping = tone;
}
function* barePieces(r: THREE.WebGLRenderer, mats: Iterable<THREE.Material>): Pieces<void> { for (const m of mats) { compileBare(r, [m]); yield; } }
function compileBare(r: THREE.WebGLRenderer, mats: Iterable<THREE.Material>) {
  const inner = new THREE.Group(), last = new THREE.Group();
  for (const m of mats) {
    if (m.name === FINISH) last.add(new THREE.Mesh(geometry, m));
    else if (m.name === 'grade') { inner.add(new THREE.Mesh(geometry, m)); last.add(new THREE.Mesh(geometry, m)); }
    else inner.add(new THREE.Mesh(geometry, m));
  }
  compile(r, inner, new THREE.Scene());
  compile(r, last, new THREE.Scene(), null);
}

function several(m: THREE.Material, painted: boolean) {
  const s = new THREE.InstancedMesh(geometry, m, 1);
  if (painted) s.setColorAt(0, new THREE.Color());
  return s;
}
function batch(m: THREE.Material, tinted: boolean) {
  const b = new THREE.BatchedMesh(1, 3, 3, m);
  if (tinted) b.setColorAt(b.addInstance(b.addGeometry(geometry)), new THREE.Color());
  return b;
}
function drop(s: Stock) {
  for (const m of s.lit) m.dispose();
  for (const m of s.bare) m.dispose();
}

/** A program that goes while it is still being linked leaves errors behind, and the effects take those for their own. */
function dropLinked(r: THREE.WebGLRenderer, mats: Iterable<THREE.Material>) { void ready(r).then(() => { for (const m of mats) m.dispose(); }); }

/** For a card that has lost all programs: there is nothing left to give back. */
export function forgetPrograms(): void { stock = coming = earth = null; }
export function prime(r: THREE.WebGLRenderer, q: Quality, snow: boolean): void { atOnce(priming(r, q, snow)); }
export function* priming(r: THREE.WebGLRenderer, q: Quality, snow: boolean): Pieces<void> {
  const work = primed(r, q, snow);
  try { while (!withoutPaint(() => work.next()).done) yield; } finally { work.return(); }
}
function* primed(r: THREE.WebGLRenderer, q: Quality, snow: boolean): Pieces<void> {
  const key = `${q.key}|${snow}`;
  if (stock?.key === key || coming?.key === key) return;
  const lit = new THREE.Group(), dark = new THREE.Group(), mats: THREE.Material[] = [], seen = new Set<THREE.Material>(), bare = new Set<THREE.Material>();
  let whole = false;
  try {
    yield* gather();
    whole = true;
  } finally { if (!whole) dropLinked(r, [...mats, ...seen, ...bare]); }
  if (coming) dropLinked(r, [...coming.lit, ...coming.bare]);
  coming = { key, lit: [...mats, ...seen], bare, held: [] };
  function* gather(): Pieces<void> {
    const put = (m: THREE.Material, as: 'mesh' | 'many' | 'painted' | 'batch' | 'tinted' | 'boned' = 'mesh') => {
      adoptMaterial(m, sunTaps(q.levels.shadows), snow, isLite(q));
      mats.push(m);
      (m instanceof THREE.MeshDepthMaterial ? dark : lit).add(as === 'mesh' ? new THREE.Mesh(geometry, m) : as === 'boned' ? new THREE.SkinnedMesh(geometry, m) : as === 'many' || as === 'painted' ? several(m, as === 'painted') : batch(m, as === 'tinted'));
    };
    const shadow = (side: THREE.Side): THREE.Material => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side });
    const back = <M extends THREE.Material>(m: M): M => Object.assign(m, { side: THREE.BackSide });
    const sheet = { texture: null as unknown as THREE.Texture }, atlas = { color: sheet, normal: sheet };
    const ground = makeMaterials({ base: 0, camo: [0, 0] }), plane = getDef('p51d'), air = airMaterials(plane, false), burnt = paintMaterial({ base: 0, camo: [0, 0] }), art = DECALS[0].id;
    Object.assign(burnt, { side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    for (const m of [domeMaterial({}), ...fallPasses(), ...boltPasses(), new THREE.MeshBasicMaterial(), ground.paint, burnt, decalMaterial(getDef('tiger1'), ground.paint, art), decalMaterial(plane, air.paint, art), ground.glass, ground.light, ...Object.values(air), airMaterials(plane, true).paint, cabinMaterial('fw190a8'), instrumentMaterial('fw190a8'), leafMaterial(leafUniforms()), makeImpostorMaterial(atlas), wireMaterial({ value: 1 }), leafShadow(leafUniforms()), makeImpostorDepthMaterial(atlas), shadow(THREE.BackSide), shadow(THREE.DoubleSide)]) put(m);
    yield;
    for (const m of [paintMaterial({ base: 0, camo: [0, 0] }), makeTreeMaterial(), makeTreeDepthMaterial(), makeHouseMaterial(houseUniforms()), back(makeHouseDepthMaterial(houseUniforms())), makeChunkMaterial(houseUniforms()), back(makeChunkDepthMaterial()), shadow(THREE.BackSide)]) put(m, 'many');
    yield;
    for (const m of [makeStructMaterial(), makeBakedMaterial(), makePaneMaterial(), back(makePressDepthMaterial(strips(1)))]) put(m, 'tinted');
    for (const m of [makeHouseMaterial(houseUniforms()), back(makeHouseDepthMaterial(houseUniforms())), shadow(THREE.BackSide)]) put(m, 'batch');
    for (const m of [new THREE.MeshStandardMaterial(), Object.assign(ballastMaterial(), { map: new THREE.Texture(), normalMap: new THREE.Texture() }), posterMaterial(new THREE.Texture()), makeBedMaterial(houseUniforms()), woodMaterial()]) put(m);
    for (const m of [woodMaterial(), makeStructMaterial()]) put(m, 'many');
    put(new THREE.MeshStandardMaterial(), 'painted');
    yield;
    for (const cabin of [undefined, 'b29'] as const) put(makeMenMaterial(cabin), 'boned');
    put(makeMenMaterial());
    if (q.grass > 0) { put(bladeMaterial({}), 'batch'); put(herbMaterial({})); }
    yield;
    const scene = new THREE.Scene();
    for (const m of [...cloudPasses(q.levels.clouds, q.clouds), ...skyPasses(), ...lightMapPasses(q.levels.shadows), ...(q.levels.shadows === 'low' ? [] : coverPasses()), ...envPasses(r), ...atlasPasses(), bakeMaterial(), squeezeMaterial(), casterMaterial(), trampleMaterial({})]) bare.add(m);
    const sky = [...bare];
    yield* barePieces(r, sky);
    const fx = new FxSystem(FLAT, q), lights: THREE.Object3D[] = [];
    yield;
    scene.userData.sky = { look: blankLook(), clouds: { live: q.clouds, setSize: () => {} } };
    const was = { toneMapping: r.toneMapping, autoClear: r.autoClear }, post = new PostFX(r, scene, camera, q, new THREE.Vector3());
    Object.assign(r, was);
    fx.group.traverse((o) => { if (o instanceof THREE.Light) lights.push(o); });
    for (const o of lights) o.removeFromParent();
    yield;
    reach(fx.group, new Set(), seen);
    for (const m of seen) adoptMaterial(m, sunTaps(q.levels.shadows), snow, isLite(q));
    lit.add(...fx.group.children, ...scene.children);
    const day = stand(q), night = stand(q, false);
    for (const o of lit.children) { compile(r, o, day, main); yield; }
    if (q.shadowCascades > 0) for (const o of dark.children) { compile(r, o, night); yield; }
    reach([post.passes, fx.nested], new Set<unknown>([scene]), bare);
    yield* barePieces(r, [...bare].filter((m) => !sky.includes(m)));
  }
}

export async function primeGround(r: THREE.WebGLRenderer, q: Quality, id: MapId, snow: boolean): Promise<void> {
  const key = `${q.key}|${id}`, was = earth;
  if (was?.key === key) return;
  const own = earth = { key, mats: [] as THREE.Material[] };
  const look = knownLook(id) ?? await readLook(id);
  if (earth !== own) { dropLinked(r, was?.mats ?? []); return; }
  const at = layoutOf(id), baked = bakes(q, at), day = stand(q), lit = [groundMaterial({}, at, look), ...(baked ? [bakedGroundMaterial({}, at, look, tiled(q))] : []), ...(tiled(q) ? [tiledGroundMaterial({}, at, look)] : []), waterMaterial({}, at), ...(at.ledges ? [groundMaterial({}, at, look, true)] : []), ...(at.iceFields ? [iceGround(groundMaterial({}, at, look, true), at.iceFields, {}), iceWater(waterMaterial({}, at), at.iceFields, {})] : [])];
  for (const m of lit) { adoptMaterial(m, sunTaps(q.levels.shadows), snow, isLite(q)); compile(r, new THREE.Mesh(geometry, m), day, main); }
  own.mats.push(...lit);
  if (baked) { const m = tiled(q) ? tileMaterial({}, at, look) : bakeGroundMaterial({}, at, look); compileBare(r, [m]); own.mats.push(m); }
  if (q.shadowCascades > 0) { const m = Object.assign(groundDepth({}, at), { side: THREE.BackSide }); compile(r, new THREE.Mesh(geometry, m), stand(q, false)); own.mats.push(m); }
  dropLinked(r, was?.mats ?? []);
}

function reach(from: unknown, seen: Set<unknown>, out: Set<THREE.Material>, depth = 0) {
  if (!from || typeof from !== 'object' || seen.has(from) || depth > 9) return;
  seen.add(from);
  const o = from as Record<string, unknown>;
  if (o.isMaterial) { out.add(from as THREE.Material); return; }
  if (o.isObject3D) { (from as THREE.Object3D).traverse((c) => { const m = (c as THREE.Mesh).material; if (m && !Array.isArray(m)) out.add(m); }); return; }
  if (o.isTexture || o.isBufferGeometry || o.isWebGLRenderer || o.isRenderTarget || ArrayBuffer.isView(from) || from instanceof Element) return;
  for (const v of Array.isArray(from) ? from : Object.values(o)) reach(v, seen, out, depth + 1);
}
function twin(m: THREE.ShaderMaterial): THREE.ShaderMaterial {
  const t = (m as unknown as { isRawShaderMaterial?: boolean }).isRawShaderMaterial ? new THREE.RawShaderMaterial() : new THREE.ShaderMaterial();
  THREE.Material.prototype.copy.call(t, m);
  t.userData = {};
  return Object.assign(t, { depthPacking: (m as unknown as { depthPacking?: number }).depthPacking, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, defines: { ...m.defines }, glslVersion: m.glslVersion, lights: m.lights, fog: m.fog, uniforms: {} });
}

/** Chrome answers for the last 128 programs at once; asked about an older one, the page stands still until the graphics process is free. */
const ASKED = 100;
/** Resolves when no program is still being linked; drawing with one that is would stop the frame. */
export async function ready(r: THREE.WebGLRenderer, part?: (f: number) => void): Promise<void> {
  const late = performance.now() + 20000, count = (l: Program[]) => l.filter((p) => !p.isReady()).length, open = () => count(programs(r).slice(-ASKED)) || count(programs(r)), all = open();
  for (let n = all; n > 0 && performance.now() < late; n = open()) { part?.(1 - n / Math.max(n, all)); await new Promise((f) => { setTimeout(f, 8); }); }
  part?.(1);
}

export interface Drawn { scene: THREE.Scene; bare: unknown[]; }
function sort(d: Drawn) {
  const lit = new Set<THREE.Material>(), bare = new Set<THREE.Material>();
  reach(d.scene, new Set(), lit);
  reach(d.bare, new Set<unknown>([d.scene]), bare);
  for (const m of lit) bare.delete(m);
  return { lit, bare };
}
export function early(r: THREE.WebGLRenderer, scene: THREE.Scene, bare: Iterable<THREE.Material>): void {
  compile(r, scene, scene, main);
  compileBare(r, bare);
}
/** What all vehicles share. */
export function* sharedPictures(r: THREE.WebGLRenderer): Pieces<void> {
  for (const t of [...cabinPictures(), ...menPictures(), skinMap.value, leafSheet]) { yield; r.initTexture(t); }
}
export async function linkMore(r: THREE.WebGLRenderer, scene: THREE.Scene, more: unknown[], live: () => boolean): Promise<void> {
  const mats = new Set<THREE.Material>();
  reach(more, new Set<unknown>([scene]), mats);
  await inPieces(barePieces(r, mats), live, 12);
  await ready(r);
}
export async function link(r: THREE.WebGLRenderer, d: Drawn, part?: (f: number) => void): Promise<void> {
  compile(r, d.scene, d.scene, main);
  compileBare(r, sort(d).bare);
  await ready(r, part);
}
export function hold(r: THREE.WebGLRenderer, d: Drawn, q: Quality, snow: boolean): void {
  const key = `${q.key}|${snow}`, was = stock, now = sort(d);
  if (coming?.key === key) {
    for (const m of coming.lit) now.lit.add(m);
    for (const m of coming.bare) now.bare.add(m);
  }
  const twins = (set: Set<THREE.Material>) => {
    const had = new Map<string, THREE.Material>();
    for (const m of set) if (m instanceof THREE.ShaderMaterial) {
      const id = [m.vertexShader, m.fragmentShader, JSON.stringify(m.defines), m.side, m.blending, m.transparent, m.fog].join('|');
      if (!had.has(id)) had.set(id, twin(m));
    }
    return [...had.values()];
  };
  const lit = twins(now.lit), bare = twins(now.bare), g = new THREE.Group();
  for (const m of lit) g.add(new THREE.Mesh(geometry, m));
  compile(r, g, d.scene, main);
  compileBare(r, bare);
  const release = (s: Stock) => {
    for (const p of s.held) {
      if (--p.usedTimes > 0) continue;
      const list = programs(r);
      list.splice(list.indexOf(p), 1);
      p.destroy();
    }
    drop(s);
  };
  // Before `held` is taken, or the programs of the older quality would be kept with the new ones for good.
  if (was && was.key !== key) release(was);
  const held = [...programs(r)];
  for (const p of held) p.usedTimes++;
  stock = { key, lit, bare, held };
  if (was?.key === key) release(was);
  if (coming) drop(coming);
  coming = null;
}
