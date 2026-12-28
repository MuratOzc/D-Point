import * as THREE from 'three';
import type { Quality } from '../../gpu/quality.ts';
import type { MapLook } from '../maps/index.ts';
import { air } from '../air.ts';
import { bakeGroundMaterial } from './bakedGround.ts';
import type { Uniforms } from './ground.ts';
import type { Layout } from './layout.ts';
import { tileMaterial } from './tiledGround.ts';
import { GroundTiles } from './tiles.ts';
import { WideBake } from './wideBake.ts';

const MID = 180, MID_AHEAD = 110, MID_STEP = 48;
type Cut = readonly [x: number, y: number, w: number, h: number];

const _ahead = new THREE.Vector3();

/** The ground drawn once and then only looked up. Low keeps one sheet ahead of the eye, Medium the rings of `GroundTiles`; both keep the whole map coarse. */
export class GroundBakes {
  readonly mat: THREE.ShaderMaterial;
  readonly tiles: GroundTiles | null;
  drawn = false;
  private readonly mid: THREE.WebGLRenderTarget | null;
  private readonly core: THREE.WebGLRenderTarget;
  private readonly far: THREE.WebGLRenderTarget;
  private readonly wide: WideBake;
  private readonly at = new THREE.Vector4();
  private readonly half: number;
  private readonly ownCover: boolean;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private midX = NaN;
  private midZ = NaN;
  private midDirty = false;
  constructor(u: Uniforms, map: Pick<Layout, 'core' | 'splat'>, look: MapLook, q: Quality, aniso: number, wide: boolean) {
    const mk = (n: number, a = 4) => {
      const rt = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, stencilBuffer: false });
      rt.texture.anisotropy = a;
      return rt;
    };
    const whole = q.levels.textures !== 'low';
    this.half = map.core.half;
    this.ownCover = whole && look.glsl?.cover !== undefined;
    this.mid = whole ? null : mk(q.phone ? 1024 : 2048);
    this.core = mk(2048);
    this.far = mk(512, aniso);
    Object.assign(u, { tBakedMid: { value: this.mid?.texture ?? null }, tBaked: { value: this.core.texture }, tBakedFar: { value: this.far.texture }, uMidBake: { value: this.at } });
    this.wide = new WideBake(u, map.core.half, mk, aniso, wide);
    this.mat = whole ? tileMaterial(u, map, look) : bakeGroundMaterial(u, map, look);
    this.tiles = whole ? new GroundTiles(u, this.mat) : null;
    const quad = new THREE.PlaneGeometry(2, 2);
    if (whole) quad.translate(1, 1, 0).scale(0.5, 0.5, 1).setAttribute('aTile', new THREE.Float32BufferAttribute(new Float32Array(16).fill(0), 4));
    this.scene.add(new THREE.Mesh(quad, this.mat));
  }
  /** `high` is how far the eye is above the ground. */
  follow(camera: THREE.Camera, high: number): void {
    const { x, z } = camera.position;
    camera.getWorldDirection(_ahead).setY(0);
    if (_ahead.lengthSq() > 1e-8) _ahead.normalize();
    this.wide.follow(x, z);
    if (this.tiles) { this.tiles.look(camera.position, high, _ahead); return; }
    const mx = x + _ahead.x * MID_AHEAD, mz = z + _ahead.z * MID_AHEAD;
    if (Math.abs(mx - this.midX) <= MID_STEP && Math.abs(mz - this.midZ) <= MID_STEP) return;
    this.midX = Math.round(mx / 4) * 4;
    this.midZ = Math.round(mz / 4) * 4;
    this.midDirty = true;
  }
  draw(r: THREE.WebGLRenderer): void {
    if (!this.drawn) {
      this.drawn = true;
      this.bake(r, this.core, 0, 0, this.half, 120);
      this.bake(r, this.far, 0, 0, 16384, 2600);
    }
    this.wide.draw((rt, x, z, half, dist) => { this.bake(r, rt, x, z, half, dist); });
    this.tiles?.draw(r);
    if (!this.mid || !this.midDirty) return;
    this.midDirty = false;
    this.bake(r, this.mid, this.midX, this.midZ, MID, 90);
    this.at.set(this.midX, this.midZ, 1 / (2 * MID), 0);
  }
  /** The ground between these corners, in metres, has changed. */
  redraw(r: THREE.WebGLRenderer, x0: number, z0: number, x1: number, z1: number): void {
    if (!this.drawn) return;
    const { half } = this, part = (rt: THREE.WebGLRenderTarget, cx: number, cz: number, h: number, dist: number) => {
      const s = rt.width / (2 * h), a = Math.max(0, Math.floor((x0 - cx + h) * s) - 2), b = Math.max(0, Math.floor((z0 - cz + h) * s) - 2), c = Math.min(rt.width, Math.ceil((x1 - cx + h) * s) + 2), d = Math.min(rt.height, Math.ceil((z1 - cz + h) * s) + 2);
      if (c > a && d > b) this.bake(r, rt, cx, cz, h, dist, [a, b, c - a, d - b]);
    };
    part(this.core, 0, 0, half, 120);
    this.tiles?.forget(x0, z0, x1, z1);
    if (this.mid && !Number.isNaN(this.midX)) part(this.mid, this.midX, this.midZ, MID, 90);
  }
  private bake(r: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget, x: number, z: number, half: number, dist: number, cut?: Cut): void {
    const u = this.mat.uniforms, target = r.getRenderTarget(), auto = r.autoClear, tone = r.toneMapping, scissor = r.getScissorTest();
    if (this.tiles) {
      const at = (this.scene.children[0] as THREE.Mesh).geometry.getAttribute('aTile') as THREE.BufferAttribute;
      for (let i = 0; i < 4; i++) at.setXYZW(i, 0, 0, x / (2 * half) - 0.5, z / (2 * half) - 0.5);
      at.needsUpdate = true;
      u.uTile.value = 2 * half;
      u.uTiles.value = 1;
      u.uBakeFoot.value = (2 * half) / rt.width;
      (u.uBakeAir.value as THREE.Vector3).set(0, 0, this.ownCover ? air.cover : 0);
    } else {
      (u.uBakeCenter.value as THREE.Vector2).set(x, z);
      u.uBakeHalf.value = half;
    }
    u.uBakeTexel.value = (2 * half) / rt.width;
    u.uBakeDist.value = dist;
    r.autoClear = false;
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(rt);
    r.setScissorTest(cut !== undefined);
    if (cut) r.setScissor(cut[0], cut[1], cut[2], cut[3]);
    r.render(this.scene, this.camera);
    r.setScissorTest(scissor);
    r.setRenderTarget(target);
    r.autoClear = auto;
    r.toneMapping = tone;
  }
  dispose(): void {
    for (const x of [this.mid, this.core, this.far, this.wide, this.tiles, this.mat, (this.scene.children[0] as THREE.Mesh).geometry]) x?.dispose();
  }
}
