import * as THREE from 'three';
import { ORDER } from '../order.ts';
import type { Crater } from '../../../core/types/state.ts';
import type { GameMap } from '../../../world/map.ts';
import type { Quality } from '../../gpu/quality.ts';
import { send } from '../../gpu/send.ts';
import { occlusion } from '../../gpu/occlusion.ts';
import { ghost } from '../../vehicles/lod.ts';
import { NOWHERE, cascades, castBy } from '../sky/csm.ts';
import { IceView } from './ice.ts';
import { LedgeView } from './ledges.ts';
import { TerrainLight } from './light.ts';
import { lookOf, type MapLook } from '../maps/index.ts';
import { PATCH, PatchTree } from './quadtree.ts';
import { RoadTrim } from './roads.ts';
import { BAKED_GROUND_MAIN, BAKED_GROUND_PARS, bakeGroundMaterial } from './bakedGround.ts';
import { LEDGE_PARS, LEDGE_POINT, VERTEX_PARS, boreDefines, gridDefines } from './grid.ts';
import { groundShader } from './shader.ts';
import { MAX_RUNWAYS, soilDefines } from './soilGlsl.ts';
import { atmo } from '../air.ts';
import { anisotropyFor, soilFor, noiseTexture, placeholderSoil, soilsOf, waveTexture, type SoilTextures } from './textures.ts';
import { WaterView, waterMaterial } from './water.ts';

const REACH: Record<Quality['tier'], readonly [low: number, high: number]> = { low: [1.5, 2.5], medium: [3.0, 3.6], high: [5.2, 5.2], ultra: [7, 7] };
interface Dirty { i0: number; j0: number; i1: number; j1: number; }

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

type Uniforms = Record<string, THREE.IUniform>;
export function groundMaterial(u: Uniforms, map: GameMap | null = null, look: MapLook = lookOf(map?.id ?? 'valley'), ledge = false): THREE.MeshStandardMaterial {
  // The ground is drawn after the vehicles, and at 2.5 km the depth buffer is 1.5 m coarse: with "less or equal" it would cover far tanks.
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, depthFunc: THREE.LessDepth });
  const code = groundShader(look);
  m.userData.dry = true;
  Object.assign((m.defines ??= {}), gridDefines(map), boreDefines(map), soilDefines(soilsOf(look).slots), ledge ? { LEDGE: '' } : {});
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${ledge ? LEDGE_PARS : VERTEX_PARS}`).replace('#include <beginnormal_vertex>', ledge ? 'vec3 objectNormal = normal;' : 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );').replace('#include <begin_vertex>', ledge ? LEDGE_POINT : 'vec3 transformed = patchPoint();\nvWp = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${code.pars}`)
      .replace('#include <map_fragment>', code.main)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = g.r;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( ( viewMatrix * vec4( baseN, 0.0 ) ).xyz );\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( detailN, 0.0 ) ).xyz );')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tAO;\nreflectedLight.indirectSpecular *= tAO * tAO;');
  };
  m.customProgramCacheKey = () => `terrain-ground${ledge ? '-ledge' : ''}${code.pars.length}:${code.main.length}:${look.glsl?.before ?? ''}${look.glsl?.after ?? ''}${look.glsl?.cover ?? ''}`;
  return m;
}
export function bakedGroundMaterial(u: Uniforms, map: GameMap | null = null): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, depthFunc: THREE.LessDepth });
  m.userData.dry = true;
  Object.assign((m.defines ??= {}), gridDefines(map));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );').replace('#include <begin_vertex>', 'vec3 transformed = patchPoint();\nvWp = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${BAKED_GROUND_PARS}`)
      .replace('#include <map_fragment>', BAKED_GROUND_MAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gr;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( ( viewMatrix * vec4( baseN, 0.0 ) ).xyz );\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( detailN, 0.0 ) ).xyz );')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= tAO;\nreflectedLight.indirectSpecular *= tAO * tAO;');
  };
  m.customProgramCacheKey = () => 'terrain-ground-baked';
  return m;
}
export function groundDepth(u: Uniforms, map: GameMap | null = null): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  Object.assign((m.defines ??= {}), gridDefines(map));
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}`).replace('#include <begin_vertex>', 'vec3 transformed = patchPoint();');
  };
  m.customProgramCacheKey = () => 'terrain-depth';
  return m;
}

export class TerrainView {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  readonly light: TerrainLight;
  readonly ice: IceView | null;
  private readonly map: GameMap;
  private readonly tree: PatchTree;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  private readonly farMesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial> | null;
  private readonly midBake: THREE.WebGLRenderTarget | null;
  private readonly coreBake: THREE.WebGLRenderTarget | null;
  private readonly farBake: THREE.WebGLRenderTarget | null;
  private readonly bakeMat: THREE.ShaderMaterial | null;
  private readonly bakeScene: THREE.Scene | null;
  private readonly bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly nearNodes: Float32Array | null;
  private readonly farNodes: Float32Array | null;
  private readonly useBake: boolean;
  private readonly isLow: boolean;
  private midX = NaN;
  private midZ = NaN;
  private midDirty = false;
  private soilsLoaded = false;
  private bakedReady = false;
  private readonly depth: THREE.Material;
  private readonly casters: THREE.Mesh<THREE.InstancedBufferGeometry>[];
  private readonly water: WaterView;
  private readonly trim: RoadTrim;
  private readonly ledges: LedgeView;
  private readonly heights: THREE.DataTexture;
  private readonly far: THREE.DataTexture;
  private readonly norCore: THREE.DataTexture;
  private readonly norFar: THREE.DataTexture;
  private readonly road: THREE.DataTexture;
  private readonly splat: THREE.DataArrayTexture;
  private readonly uniforms: Uniforms;
  private readonly reach: readonly [low: number, high: number];
  private readonly dirty: Dirty[] = [];
  private placeholder: SoilTextures | null;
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
    this.norCore = byteTexture(this.light.core, map.core.n, aniso);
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
    this.useBake = (q.levels.textures === 'low' || q.levels.textures === 'medium') && map.bores.length === 0;
    this.isLow = q.levels.textures === 'low';
    if (this.useBake) {
      const mkRT = (n: number, a = 4) => {
        const rt = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, stencilBuffer: false });
        rt.texture.anisotropy = a;
        return rt;
      };
      this.midBake = mkRT(2048, 4);
      this.coreBake = mkRT(2048, 4);
      this.farBake = mkRT(512, aniso);
      this.uniforms.tBakedMid = { value: this.midBake.texture };
      this.uniforms.tBaked = { value: this.coreBake.texture };
      this.uniforms.tBakedFar = { value: this.farBake.texture };
      this.uniforms.uMidBake = { value: new THREE.Vector4(0, 0, 0, 0) };
      this.nearNodes = new Float32Array(this.tree.nodes.length);
      this.farNodes = new Float32Array(this.tree.nodes.length);
      this.bakeMat = bakeGroundMaterial(this.uniforms, map, look);
      this.bakeScene = new THREE.Scene();
      const qg = new THREE.PlaneGeometry(2, 2);
      this.bakeScene.add(new THREE.Mesh(qg, this.bakeMat));
    } else {
      this.midBake = this.coreBake = this.farBake = null;
      this.bakeMat = null;
      this.bakeScene = null;
      this.nearNodes = this.farNodes = null;
    }
    const m = groundMaterial(this.uniforms, map, look), depth = groundDepth(this.uniforms, map);
    const g = patchGeometry(this.nearNodes ?? this.tree.nodes);
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'terrain';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = ORDER.ground;
    this.mesh.onBeforeRender = (renderer) => { this.flush(renderer); };
    if (this.useBake) {
      const fm = bakedGroundMaterial(this.uniforms, map);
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
      this.soilsLoaded = true;
      this.dropPlaceholder();
    }, (e: unknown) => { console.warn('ground textures unavailable', e); });
  }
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
      const mw = camera.matrixWorld.elements;
      let fx = -mw[8], fz = -mw[10];
      const fl = Math.hypot(fx, fz);
      if (fl > 1e-4) { fx /= fl; fz /= fl; } else { fx = 0; fz = 0; }
      const mtx = x + fx * 110, mtz = z + fz * 110;
      if (this.midBake && this.soilsLoaded && (Math.abs(mtx - this.midX) > 48 || Math.abs(mtz - this.midZ) > 48 || Number.isNaN(this.midX))) {
        this.midX = Math.round(mtx / 4) * 4;
        this.midZ = Math.round(mtz / 4) * 4;
        this.midDirty = true;
      }
      const canBake = this.bakedReady && (this.isLow || atmo[33] <= 0.001) && zoom <= 1.8;
      const bakeDist = (this.isLow ? 45 : 110) * Math.max(1, zoom);
      const src = this.tree.nodes, dstN = this.nearNodes, dstF = this.farNodes;
      let nn = 0, nf = 0;
      for (let i = 0; i < this.tree.visible; i++) {
        const q = i * 4, px = src[q], pz = src[q + 1], sz = src[q + 2], lv = src[q + 3];
        const dx = Math.max(px - x, x - px - sz, 0), dz = Math.max(pz - z, z - pz - sz, 0);
        const dy = Math.max(0, y - this.map.height(Math.max(px, Math.min(px + sz, x)), Math.max(pz, Math.min(pz + sz, z))));
        if (canBake && dx * dx + dy * dy + dz * dz >= bakeDist * bakeDist) {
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
  private bake(renderer: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, cx: number, cz: number, half: number, dist: number, scissor?: readonly [number, number, number, number]) {
    if (!this.bakeMat || !this.bakeScene) return;
    (this.bakeMat.uniforms.uBakeCenter.value as THREE.Vector2).set(cx, cz);
    this.bakeMat.uniforms.uBakeHalf.value = half;
    this.bakeMat.uniforms.uBakeTexel.value = (2 * half) / rt.width;
    this.bakeMat.uniforms.uBakeDist.value = dist;
    const prevTarget = renderer.getRenderTarget(), prevAuto = renderer.autoClear, prevTone = renderer.toneMapping, prevScissorTest = renderer.getScissorTest();
    renderer.autoClear = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rt);
    if (scissor) {
      renderer.setScissorTest(true);
      renderer.setScissor(scissor[0], scissor[1], scissor[2], scissor[3]);
    } else {
      renderer.setScissorTest(false);
    }
    renderer.render(this.bakeScene, this.bakeCam);
    renderer.setScissorTest(prevScissorTest);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAuto;
    renderer.toneMapping = prevTone;
  }
  private flush(renderer: THREE.WebGLRenderer) {
    if (this.useBake && this.soilsLoaded && !this.bakedReady && this.coreBake && this.farBake) {
      this.bakedReady = true;
      this.bake(renderer, this.coreBake, 0, 0, this.map.core.half, 120.0);
      this.bake(renderer, this.farBake, 0, 0, 16384.0, 2600.0);
    }
    if (this.midBake && this.soilsLoaded && this.midDirty) {
      this.midDirty = false;
      this.bake(renderer, this.midBake, this.midX, this.midZ, 180.0, 90.0);
      (this.uniforms.uMidBake.value as THREE.Vector4).set(this.midX, this.midZ, 1 / 360.0, 0);
    }
    if (!this.dirty.length) return;
    const batch = this.dirty.splice(0, 6);
    batch.forEach((d, k) => {
      const last = k === batch.length - 1;
      for (const t of [this.heights, this.norCore, this.road]) send(renderer, t, d.i0, d.j0, d.i1 - d.i0 + 1, d.j1 - d.j0 + 1, last && t !== this.heights);
      if (this.bakedReady && this.coreBake) {
        const { n, cell, half } = this.map.core, s = this.coreBake.width / (n - 1);
        const x0 = Math.max(0, Math.floor(d.i0 * s) - 2), y0 = Math.max(0, Math.floor(d.j0 * s) - 2);
        const x1 = Math.min(this.coreBake.width, Math.ceil(d.i1 * s) + 2), y1 = Math.min(this.coreBake.height, Math.ceil(d.j1 * s) + 2);
        if (x1 > x0 && y1 > y0) this.bake(renderer, this.coreBake, 0, 0, half, 120.0, [x0, y0, x1 - x0, y1 - y0]);
        const wx0 = d.i0 * cell - half, wx1 = d.i1 * cell - half, wz0 = d.j0 * cell - half, wz1 = d.j1 * cell - half;
        if (this.midBake && !Number.isNaN(this.midX) && wx1 >= this.midX - 180 && wx0 <= this.midX + 180 && wz1 >= this.midZ - 180 && wz0 <= this.midZ + 180) {
          const ns = this.midBake.width / 360;
          const nx0 = Math.max(0, Math.floor((wx0 - (this.midX - 180)) * ns) - 2), ny0 = Math.max(0, Math.floor((wz0 - (this.midZ - 180)) * ns) - 2);
          const nx1 = Math.min(this.midBake.width, Math.ceil((wx1 - (this.midX - 180)) * ns) + 2), ny1 = Math.min(this.midBake.height, Math.ceil((wz1 - (this.midZ - 180)) * ns) + 2);
          if (nx1 > nx0 && ny1 > ny0) this.bake(renderer, this.midBake, this.midX, this.midZ, 180, 90, [nx0, ny0, nx1 - nx0, ny1 - ny0]);
        }
      }
    });
  }
  dispose() {
    this.dead = true;
    occlusion.setTerrain(null);
    this.group.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    if (this.farMesh) { this.farMesh.geometry.dispose(); this.farMesh.material.dispose(); }
    this.midBake?.dispose();
    this.coreBake?.dispose();
    this.farBake?.dispose();
    this.bakeMat?.dispose();
    if (this.bakeScene) (this.bakeScene.children[0] as THREE.Mesh).geometry.dispose();
    this.depth.dispose();
    for (const m of this.casters) m.geometry.dispose();
    this.water.dispose();
    this.trim.dispose();
    this.ledges.dispose();
    this.ice?.dispose();
    this.dropPlaceholder();
    for (const t of [this.heights, this.far, this.norCore, this.norFar, this.road, this.splat]) t.dispose();
  }
}
