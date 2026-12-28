import * as THREE from 'three';
import { ORDER } from '../order.ts';
import type { Crater } from '../../../core/types/state.ts';
import type { GameMap } from '../../../world/map.ts';
import type { Quality } from '../../gpu/quality.ts';
import type { Pieces } from '../../gpu/pieces.ts';
import { send } from '../../gpu/send.ts';
import { squeeze, squeezing, type Fill } from '../../gpu/squeeze.ts';
import { occlusion } from '../../gpu/occlusion.ts';
import { ghost } from '../../vehicles/lod.ts';
import { NOWHERE, cascades, castBy } from '../sky/csm.ts';
import { IceView } from './ice.ts';
import { LedgeView } from './ledges.ts';
import { TerrainLight, loadLight } from './light.ts';
import { lookOf } from '../maps/index.ts';
import { PATCH, PatchTree } from './quadtree.ts';
import { RoadTrim } from './roads.ts';
import { GroundBakes } from './bakes.ts';
import { bakedGroundMaterial, groundDepth, groundMaterial, type Uniforms } from './ground.ts';
import { MAX_RUNWAYS } from './soilGlsl.ts';
import { anisotropyFor, soilFor, loadNoise, noiseTexture, placeholderSoil, soilsOf, waveTexture, type SoilTextures } from './textures.ts';
import { WaterView, waterMaterial } from './water.ts';
import { Halved, type Dirty } from './halved.ts';
import { tiledGroundMaterial } from './tiledGround.ts';
import { WIDE } from '../../../world/design/wide.ts';
import { FARM_SIDE } from '../../../world/terrain/farm.ts';

const REACH: Record<Quality['tier'], readonly [low: number, high: number]> = { low: [1.5, 2.5], medium: [3.0, 3.6], high: [5.2, 5.2], ultra: [7, 7] };

function patchGeometry(nodes: Float32Array) {
  const g = new THREE.InstancedBufferGeometry(), n = PATCH + 1, pos = new Float32Array(n * n * 3), index = new Uint16Array(PATCH * PATCH * 6);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.set([i, 0, j], (j * n + i) * 3);
  for (let j = 0, q = 0; j < PATCH; j++) {
    for (let i = 0; i < PATCH; i++, q += 6) {
      const a = j * n + i;
      index.set([a, a + n, a + n + 1, a, a + n + 1, a + 1], q);
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  const inst = new THREE.InstancedBufferAttribute(nodes, 4);
  inst.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aNode', inst);
  g.instanceCount = 0;
  return g;
}
function gridTexture(data: Float32Array, n: number) {
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
function byteTexture(data: Uint8Array, n: number, aniso: number) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

/** Medium looks its ground up in tiles, near and far. */
export const tiled = (q: Quality): boolean => q.levels.textures === 'medium';
export const bakes = (q: Quality, map: Pick<GameMap, 'bores'>): boolean => tiled(q) || (q.levels.textures === 'low' && map.bores.length === 0);

export class TerrainView {
  static load(map: GameMap): Promise<unknown> { return Promise.all([loadNoise(), loadLight(map)]); }
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  readonly light: TerrainLight;
  readonly ice: IceView | null;
  private readonly map: GameMap;
  private readonly tree: PatchTree;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  private readonly farMesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial> | null;
  private readonly bakes: GroundBakes | null;
  private readonly direct: THREE.MeshStandardMaterial;
  private readonly tiledGround: THREE.MeshStandardMaterial | null;
  private readonly nearNodes: Float32Array | null;
  private readonly farNodes: Float32Array | null;
  private soilsLoaded = false;
  private readonly depth: THREE.Material;
  private readonly casters: THREE.Mesh<THREE.InstancedBufferGeometry>[];
  private readonly water: WaterView;
  private readonly trim: RoadTrim;
  private readonly ledges: LedgeView;
  private readonly heights: THREE.DataTexture;
  private readonly far: THREE.DataTexture;
  private readonly norCore: THREE.DataTexture;
  private readonly halved: Halved | null;
  private readonly norFar: THREE.DataTexture;
  private readonly road: THREE.DataTexture;
  private readonly splat: THREE.DataArrayTexture;
  private readonly wide: THREE.DataTexture;
  private readonly farm: THREE.DataTexture;
  private readonly uniforms: Uniforms;
  private readonly reach: readonly [low: number, high: number];
  private readonly dirty: Dirty[] = [];
  private placeholder: SoilTextures | null;
  private fills: Fill[] = [];
  private dead = false;
  constructor(map: GameMap, q: Quality) {
    const look = lookOf(map.id), soils = soilsOf(look), crown = look.crown ?? [[0.020, 0.032, 0.012], [0.062, 0.082, 0.026], [0.017, 0.032, 0.019]], runs = map.runways.slice(0, MAX_RUNWAYS), pad = (n: number): number[] => Array.from({ length: MAX_RUNWAYS - n }, () => 0);
    this.map = map;
    this.placeholder = placeholderSoil(soils.slots.length);
    this.reach = REACH[q.levels.distance];
    this.tree = new PatchTree(map);
    occlusion.setTerrain({
      coreData: map.core.data,
      coreN: map.core.n,
      coreHalf: map.core.half,
      coreInvCell: 1 / map.core.cell,
      coarseData: map.coarse.data,
      coarseN: map.coarse.n,
      coarseHalf: ((map.coarse.n - 1) * map.coarse.cell) / 2,
      coarseInvCell: 1 / map.coarse.cell,
      bores: map.bores.map((b) => ({ x: b.x, z: b.z, r2: (b.length + 80) * (b.length + 80) })),
    });
    this.light = new TerrainLight(map);
    const aniso = anisotropyFor(q);
    this.heights = gridTexture(map.core.data, map.core.n);
    this.far = gridTexture(map.coarse.data, map.coarse.n);
    this.halved = q.phone ? new Halved(this.light.core, map.core.n) : null;
    this.norCore = byteTexture(this.halved?.data ?? this.light.core, this.halved?.n ?? map.core.n, aniso);
    this.norFar = byteTexture(this.light.coarse, map.coarse.n, aniso);
    this.road = byteTexture(map.roadMap, map.core.n, aniso);
    const s = map.splat, layers = s.data.length / (s.n * s.n * 4);
    this.splat = new THREE.DataArrayTexture(s.data as Uint8Array<ArrayBuffer>, s.n, s.n, layers);
    this.splat.magFilter = THREE.LinearFilter;
    this.splat.minFilter = THREE.LinearMipmapLinearFilter;
    this.splat.generateMipmaps = true;
    this.splat.anisotropy = 2;
    this.splat.needsUpdate = true;
    this.uniforms = {
      tH: { value: this.heights }, tC: { value: this.far }, uCam: { value: new THREE.Vector3() }, uReach: { value: this.reach[0] },
      tNorCore: { value: this.norCore }, tNorFar: { value: this.norFar }, tSplat: { value: this.splat }, tRoad: { value: this.road },
      tAlb: { value: this.placeholder.albedo }, tNrm: { value: this.placeholder.normal }, tNoise: { value: noiseTexture() },
      uTint: { value: soils.specs.map((l) => new THREE.Vector3(...l.mean)) }, uGrain: { value: soils.specs.map((l) => new THREE.Vector4(...l.grain)) },
      uField: { value: new THREE.Vector4(Math.cos(map.fieldAngle), Math.sin(map.fieldAngle), 0, 0) },
      uRunways: { value: runs.length },
      uRunway: { value: [...runs.map((r) => new THREE.Vector4(r.x, r.z, Math.sin(r.yaw), Math.cos(r.yaw))), ...pad(runs.length).map(() => new THREE.Vector4())] },
      uRunwaySize: { value: [...runs.map((r) => new THREE.Vector3(r.length / 2, r.width / 2, r.apron ?? 0)), ...pad(runs.length).map(() => new THREE.Vector3())] },
      uCrown: { value: crown.map((c) => new THREE.Vector3(...c)) }, uSnowLine: { value: new THREE.Vector2(...(look.snowLine ?? [820, 1080])) },
      ...look.uniforms?.(map),
    };
    this.wide = byteTexture(map.wide.data.length ? map.wide.data : new Uint8Array([255, 255, 255, 0]), map.wide.data.length ? WIDE.n : 1, aniso);
    this.uniforms.tWide = { value: this.wide };
    this.farm = new THREE.DataTexture(map.wide.farm.length ? map.wide.farm : new Float32Array(FARM_SIDE * FARM_SIDE * 4), FARM_SIDE, FARM_SIDE, THREE.RGBAFormat, THREE.FloatType);
    this.farm.needsUpdate = true;
    this.uniforms.tFarm = { value: this.farm };
    if (bakes(q, map)) {
      this.bakes = new GroundBakes(this.uniforms, map, look, q, aniso, map.wide.data.length > 0);
      this.nearNodes = new Float32Array(this.tree.nodes.length);
      this.farNodes = new Float32Array(this.tree.nodes.length);
    } else this.bakes = this.nearNodes = this.farNodes = null;
    const m = this.direct = groundMaterial(this.uniforms, map, look), depth = groundDepth(this.uniforms, map);
    const g = patchGeometry(this.nearNodes ?? this.tree.nodes);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'terrain';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = ORDER.ground;
    this.mesh.onBeforeRender = (renderer) => { this.flush(renderer); };
    this.tiledGround = this.bakes?.tiles ? tiledGroundMaterial(this.uniforms, map, look) : null;
    if (this.bakes) {
      const fm = bakedGroundMaterial(this.uniforms, map, look, tiled(q));
      const fg = patchGeometry(this.farNodes!);
      this.farMesh = new THREE.Mesh(fg, fm);
      this.farMesh.name = 'terrain-far';
      this.farMesh.frustumCulled = false;
      this.farMesh.receiveShadow = true;
      this.farMesh.renderOrder = ORDER.ground;
      this.farMesh.onBeforeRender = (renderer) => { this.flush(renderer); };
    } else this.farMesh = null;
    this.depth = depth;
    this.casters = q.levels.shadows === 'low' ? [] : Array.from({ length: Math.min(4, q.shadowCascades) }, (_, i) => {
      const own = new THREE.InstancedBufferGeometry(), aNode = new THREE.InstancedBufferAttribute(new Float32Array(this.tree.nodes.length), 4).setUsage(THREE.DynamicDrawUsage);
      own.setAttribute('position', g.getAttribute('position')).setAttribute('aNode', aNode).setIndex(g.index);
      own.instanceCount = 0;
      const mesh = Object.assign(new THREE.Mesh(own, ghost), { castShadow: true, customDepthMaterial: depth });
      own.boundingSphere = NOWHERE;
      castBy(mesh, (k) => k === i && own.instanceCount > 0);
      this.group.add(mesh);
      return mesh;
    });
    const { tH, tC, tNorCore, tNorFar, uCam, uReach } = this.uniforms as Record<'tH' | 'tC' | 'tNorCore' | 'tNorFar' | 'uCam' | 'uReach', THREE.IUniform>;
    this.water = new WaterView(map, look, patchGeometry(this.tree.wet), { tH, tC, tNorCore, tNorFar, uCam, uReach }, waveTexture());
    this.trim = new RoadTrim(map);
    this.trim.load();
    this.ledges = new LedgeView(map, groundMaterial(this.uniforms, map, look, true));
    this.group.add(this.mesh, ...(this.farMesh ? [this.farMesh] : []), this.water.mesh, this.trim.group, this.ledges.group);
    this.ice = map.ice ? new IceView(map, map.ice, groundMaterial(this.uniforms, map, look, true), waterMaterial({ ...this.water.uniforms, ...IceView.water(map.ice, this.water.uniforms.uWaterK.value as THREE.Vector3) }, map)) : null;
    if (this.ice) this.group.add(this.ice.group);
    this.ready = soilFor(q, soils).then((t) => {
      if (this.dead) return;
      this.uniforms.tAlb.value = t.albedo;
      this.uniforms.tNrm.value = t.normal;
      this.fills = t.fills;
      this.soilsLoaded = true;
      this.dropPlaceholder();
    }, (e: unknown) => { console.warn('ground textures unavailable', e); });
  }
  /** What draws the ground ahead of time and never stands in the scene. */
  get bare(): THREE.Material[] { return this.bakes ? [this.bakes.mat] : []; }
  /** Every material the scene shows by turns, whichever it shows now. */
  get turns(): THREE.Material[] { return this.tiledGround ? [this.direct, this.tiledGround] : [this.direct]; }
  *uploads(renderer: THREE.WebGLRenderer): Pieces<void> {
    for (const { value: t } of [...Object.values(this.uniforms), ...Object.values(this.water.uniforms)]) if (t instanceof THREE.Texture && t.version > 0 && !t.isRenderTargetTexture) { yield; renderer.initTexture(t); }
  }
  pictures(renderer: THREE.WebGLRenderer): Pieces<void> { return squeezing(renderer, this.fills); }
  private dropPlaceholder() {
    this.placeholder?.albedo.dispose();
    this.placeholder?.normal.dispose();
    this.placeholder = null;
  }
  update(camera: THREE.PerspectiveCamera, dt: number) {
    const zoom = THREE.MathUtils.clamp(0.6 / Math.tan((camera.fov * Math.PI) / 360), 0.7, 9), { x, y, z } = camera.position;
    const reach = THREE.MathUtils.lerp(...this.reach, THREE.MathUtils.smoothstep(y - this.map.height(x, z), 60, 200)) * Math.max(1, zoom);
    this.uniforms.uReach.value = reach;
    (this.uniforms.uCam.value as THREE.Vector3).copy(camera.position);
    this.tree.select(camera, reach * this.tree.leaf, 420);
    const send = ({ geometry }: THREE.Mesh<THREE.InstancedBufferGeometry>, n: number) => {
      const a = geometry.getAttribute('aNode') as THREE.InstancedBufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = n > 0;
    };
    if (this.farMesh && this.nearNodes && this.farNodes) {
      if (this.soilsLoaded) this.bakes?.follow(camera, y - this.map.height(x, z));
      const near = this.tiledGround, drawn = this.bakes?.drawn === true && (near !== null || zoom <= 1.8), bakeDist = 45 * Math.max(1, zoom);
      if (near) this.mesh.material = drawn ? near : this.direct;
      const src = this.tree.nodes, dstN = this.nearNodes, dstF = this.farNodes;
      let nn = 0, nf = 0;
      for (let i = 0; i < this.tree.visible; i++) {
        const q = i * 4, px = src[q], pz = src[q + 1], sz = src[q + 2], lv = src[q + 3];
        const dx = Math.max(px - x, x - px - sz, 0), dz = Math.max(pz - z, z - pz - sz, 0);
        const dy = Math.max(0, y - this.map.height(Math.max(px, Math.min(px + sz, x)), Math.max(pz, Math.min(pz + sz, z))));
        if (drawn && (near ? !this.bakes!.tiles!.holds(px, pz, sz) : dx * dx + dy * dy + dz * dz >= bakeDist * bakeDist)) {
          const o = nf++ * 4;
          dstF[o] = px; dstF[o + 1] = pz; dstF[o + 2] = sz; dstF[o + 3] = lv;
        } else {
          const o = nn++ * 4;
          dstN[o] = px; dstN[o + 1] = pz; dstN[o + 2] = sz; dstN[o + 3] = lv;
        }
      }
      send(this.mesh, this.mesh.geometry.instanceCount = nn);
      send(this.farMesh, this.farMesh.geometry.instanceCount = nf);
    } else {
      send(this.mesh, this.mesh.geometry.instanceCount = this.tree.visible);
    }
    send(this.water.mesh, this.tree.flooded);
    this.casters.forEach((mesh, i) => {
      const c = cascades.list[i];
      mesh.visible = c?.staticDue ?? false;
      if (mesh.visible) send(mesh, mesh.geometry.instanceCount = this.tree.casting(c.frustum, (mesh.geometry.getAttribute('aNode') as THREE.InstancedBufferAttribute).array as Float32Array));
    });
    this.water.update(dt, this.tree.flooded);
    this.trim.update(camera);
    for (const l of this.ledges.update(camera)) this.relight(l.prop.x, l.prop.z, l.half + l.depth);
  }
  applyCrater(c: Crater) {
    if (c.depth === 0) return;
    const R = c.radius * 1.7 + 2 * this.map.core.cell;
    this.relight(c.x, c.z, R);
    this.tree.refresh(c.x - R, c.z - R, c.x + R, c.z + R);
  }
  private relight(x: number, z: number, R: number) {
    const { n, cell } = this.map.core, half = ((n - 1) * cell) / 2;
    const i0 = Math.max(0, Math.floor((x - R + half) / cell)), i1 = Math.min(n - 1, Math.ceil((x + R + half) / cell)), j0 = Math.max(0, Math.floor((z - R + half) / cell)), j1 = Math.min(n - 1, Math.ceil((z + R + half) / cell));
    if (i0 > i1 || j0 > j1) return;
    this.light.normals(i0, j0, i1, j1);
    this.dirty.push({ i0, j0, i1, j1 });
  }
  private flush(renderer: THREE.WebGLRenderer) {
    if (this.fills.length) squeeze(renderer, this.fills.splice(0));
    if (this.soilsLoaded) this.bakes?.draw(renderer);
    if (!this.dirty.length) return;
    const batch = this.dirty.splice(0, 6);
    batch.forEach((d, k) => {
      const last = k === batch.length - 1;
      for (const t of [this.heights, this.norCore, this.road]) {
        const { i0, j0, i1, j1 } = t === this.norCore && this.halved ? this.halved.draw(d) : d;
        send(renderer, t, i0, j0, i1 - i0 + 1, j1 - j0 + 1, last && t !== this.heights);
      }
      const { cell, half } = this.map.core;
      this.bakes?.redraw(renderer, d.i0 * cell - half, d.j0 * cell - half, d.i1 * cell - half, d.j1 * cell - half);
    });
  }
  dispose() {
    this.dead = true;
    occlusion.setTerrain(null);
    this.group.removeFromParent();
    this.mesh.geometry.dispose();
    this.direct.dispose();
    this.tiledGround?.dispose();
    if (this.farMesh) { this.farMesh.geometry.dispose(); this.farMesh.material.dispose(); }
    this.bakes?.dispose();
    this.depth.dispose();
    for (const m of this.casters) m.geometry.dispose();
    this.water.dispose();
    this.trim.dispose();
    this.ledges.dispose();
    this.ice?.dispose();
    this.dropPlaceholder();
    for (const t of [this.heights, this.far, this.norCore, this.norFar, this.road, this.splat, this.wide, this.farm]) t.dispose();
  }
}
