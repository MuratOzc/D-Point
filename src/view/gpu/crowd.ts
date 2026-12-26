import * as THREE from 'three';
import { occlusion } from './occlusion.ts';
import { Lines, letGo, send } from './send.ts';
import { MOST_SIDES, facing, runsIn, type Side } from './sides.ts';

interface Inner {
  _instanceInfo: { visible: boolean; active: boolean; geometryIndex: number }[];
  _geometryInfo: { start: number; count: number; boundingBox: THREE.Box3 | null; boundingSphere: THREE.Sphere | null }[]; _geometryCount: number;
  _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number;
  _indirectTexture: THREE.DataTexture; _matricesTexture: THREE.DataTexture; _colorsTexture: THREE.DataTexture | null;
}
interface Balls { at: Float32Array; of: Int32Array; }
const RANKS = 48;
const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _b = new THREE.Box3(), _sz = new THREE.Vector2(), planes = new Float64Array(24), tally = new Uint32Array(RANKS + 1);
let seen = new Uint32Array(1024), rank = new Uint8Array(1024), bits = new Uint16Array(1024);

/** A BatchedMesh for thousands of things of which few move: it keeps their bounds, draws the near ones first and sends only what has changed. Its own matrix must stay the identity. */
export class Crowd extends THREE.BatchedMesh {
  private readonly shown: Int32Array;
  private readonly live: Int32Array;
  private readonly liveAt: Int32Array;
  private liveCount = 0;
  private readonly balls: Balls;
  private readonly boxAt: Float32Array;
  private readonly castBalls: Balls;
  private readonly matrices: Lines;
  private colors: Lines | null = null;
  casts: Int32Array | null = null;
  private wide = 0;
  private readonly sides: (readonly Side[] | undefined)[] = [];

  constructor(count: number, verts: number, index: number, material: THREE.Material) {
    super(count, verts, index, material);
    const { _matricesTexture, _indirectTexture } = this.inner, balls = (): Balls => ({ at: new Float32Array(count * 4), of: new Int32Array(count) });
    this.shown = new Int32Array(count).fill(-1);
    this.live = new Int32Array(count);
    this.liveAt = new Int32Array(count).fill(-1);
    this.balls = balls();
    this.boxAt = new Float32Array(count * 6);
    this.castBalls = balls();
    this.matrices = new Lines(_matricesTexture);
    _indirectTexture.needsUpdate = true;
    this.sortObjects = this.frustumCulled = false;
  }
  private get inner(): Inner { return this as unknown as Inner; }
  private look(id: number) {
    const i = this.inner._instanceInfo[id], g = i.visible && i.active ? i.geometryIndex : -1;
    this.shown[id] = g;
    const at = this.liveAt[id];
    if (g >= 0 && at < 0) {
      this.liveAt[id] = this.liveCount;
      this.live[this.liveCount++] = id;
    } else if (g < 0 && at >= 0) {
      const last = this.live[--this.liveCount];
      this.live[at] = last;
      this.liveAt[last] = at;
      this.liveAt[id] = -1;
    }
  }
  addPart(of: number, count: number) {
    const { inner } = this;
    inner._geometryInfo.push({ ...inner._geometryInfo[of], count, boundingBox: null, boundingSphere: null });
    return inner._geometryCount++;
  }
  /** From then on only the sides that look at the camera are drawn. The things of this shape may be turned and stretched, but not mirrored. */
  split(shape: number, sides: readonly Side[]) { if (sides.length <= MOST_SIDES) this.sides[shape] = sides; }
  private widen() {
    const { inner } = this, most = this.maxInstanceCount * this.sides.reduce((n, s) => Math.max(n, Math.ceil((s?.length ?? 1) / 2)), 1), w = Math.ceil(Math.sqrt(most));
    inner._multiDrawStarts = new Int32Array(most);
    inner._multiDrawCounts = new Int32Array(most);
    inner._indirectTexture.dispose();
    inner._indirectTexture = new THREE.DataTexture(new Uint32Array(w * w), w, w, THREE.RedIntegerFormat, THREE.UnsignedIntType);
    inner._indirectTexture.needsUpdate = true;
  }
  /** All shapes are in: their numbers leave the page as soon as the graphics card has them. */
  seal() {
    const { index, attributes } = this.geometry;
    this.wide = index?.array.BYTES_PER_ELEMENT ?? 1;
    for (let i = 0; i < this.inner._geometryCount; i++) { this.getBoundingBoxAt(i, _b); this.getBoundingSphereAt(i, _s); }
    if (this.sides.length) this.widen();
    for (const a of [...Object.values(attributes), index]) if (a) letGo(a as THREE.BufferAttribute);
    return this;
  }
  override addInstance(geometryId: number) {
    const { _matricesTexture: t, _colorsTexture: c } = this.inner, was = [t, c].map((x) => x && [x.version, x.source.version] as const), id = super.addInstance(geometryId);
    [t, c].forEach((x, k) => { if (x) { x.version = was[k]![0]; x.source.version = was[k]![1]; } });
    this.moved(id);
    this.colors?.touch(id);
    this.look(id);
    return id;
  }
  override deleteInstance(id: number) { super.deleteInstance(id); this.look(id); return this; }
  override setVisibleAt(id: number, on: boolean) { super.setVisibleAt(id, on); this.look(id); return this; }
  override setGeometryIdAt(id: number, geometryId: number) { super.setGeometryIdAt(id, geometryId); this.look(id); return this; }
  override setMatrixAt(id: number, m: THREE.Matrix4) {
    m.toArray(this.inner._matricesTexture.image.data as unknown as Float32Array, id * 16);
    this.moved(id);
    return this;
  }
  private moved(id: number) {
    for (let k = 0; k < 4; k++) this.matrices.touch(id * 4 + k);
    this.balls.of[id] = this.castBalls.of[id] = 0;
  }
  override setColorAt(id: number, color: THREE.Color | THREE.Vector4) {
    if (!this.colors) { super.setColorAt(id, color as THREE.Color); this.colors = new Lines(this.inner._colorsTexture!); return this; }
    color.toArray(this.inner._colorsTexture!.image.data as unknown as number[], id * 4);
    this.colors.touch(id);
    return this;
  }
  setAlphaAt(id: number, a: number) { (this.inner._colorsTexture!.image.data as unknown as Float32Array)[id * 4 + 3] = a; this.colors!.touch(id); }

  private measure(id: number, shape: number, to: Balls) {
    const e = this.inner._matricesTexture.image.data as unknown as Float32Array;
    this.getBoundingSphereAt(shape, _s)!.applyMatrix4(_m.fromArray(e, id * 16));
    to.at.set([_s.center.x, _s.center.y, _s.center.z, _s.radius], id * 4);
    if (to === this.balls) {
      const bx = this.getBoundingBoxAt(shape, _b)!;
      const cx = (bx.min.x + bx.max.x) * 0.5, cy = (bx.min.y + bx.max.y) * 0.5, cz = (bx.min.z + bx.max.z) * 0.5;
      const hx = (bx.max.x - bx.min.x) * 0.5, hy = (bx.max.y - bx.min.y) * 0.5, hz = (bx.max.z - bx.min.z) * 0.5;
      const m = id * 16, m0 = e[m], m1 = e[m + 1], m2 = e[m + 2], m4 = e[m + 4], m5 = e[m + 5], m6 = e[m + 6], m8 = e[m + 8], m9 = e[m + 9], m10 = e[m + 10];
      const wcx = m0 * cx + m4 * cy + m8 * cz + e[m + 12], wcy = m1 * cx + m5 * cy + m9 * cz + e[m + 13], wcz = m2 * cx + m6 * cy + m10 * cz + e[m + 14];
      const whx = Math.abs(m0) * hx + Math.abs(m4) * hy + Math.abs(m8) * hz + 0.35;
      const why = Math.abs(m1) * hx + Math.abs(m5) * hy + Math.abs(m9) * hz + 0.35;
      const whz = Math.abs(m2) * hx + Math.abs(m6) * hy + Math.abs(m10) * hz + 0.35;
      const bo = id * 6, ba = this.boxAt;
      ba[bo] = wcx - whx; ba[bo + 1] = wcy - why; ba[bo + 2] = wcz - whz;
      ba[bo + 3] = wcx + whx; ba[bo + 4] = wcy + why; ba[bo + 5] = wcz + whz;
    }
    to.of[id] = shape + 1;
  }
  private pick(r: THREE.WebGLRenderer, camera: THREE.Camera, list: Int32Array, balls: Balls, sorted: boolean, bytes: number) {
    const { _geometryInfo: shapes, _multiDrawStarts: starts, _multiDrawCounts: counts, _indirectTexture: table, _matricesTexture } = this.inner, e = _matricesTexture.image.data as unknown as Float32Array, order = table.image.data as unknown as Uint32Array, { at, of } = balls, me = camera.matrixWorld.elements, ex = me[12], ey = me[13], ez = me[14];
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const fp = _f.planes;
    for (let k = 0; k < 6; k++) { const pl = fp[k], n = pl.normal, o = k * 4; planes[o] = n.x; planes[o + 1] = n.y; planes[o + 2] = n.z; planes[o + 3] = pl.constant; }
    if (seen.length < list.length) { seen = new Uint32Array(list.length); rank = new Uint8Array(list.length); bits = new Uint16Array(list.length); }
    if (sorted) tally.fill(0);
    let m = 0;
    const useLive = list === this.shown, len = useLive ? this.liveCount : list.length, live = this.live;
    const occ = sorted && occlusion.active && occlusion.camera === camera;
    const pxScale = sorted ? camera.projectionMatrix.elements[5] * r.getDrawingBufferSize(_sz).y : 0;
    const minPx2 = 0.9 * 0.9;
    for (let idx = 0; idx < len; idx++) {
      const i = useLive ? live[idx] : idx, shape = list[i];
      if (shape < 0) continue;
      if (of[i] !== shape + 1) this.measure(i, shape, balls);
      const o = i * 4, x = at[o], y = at[o + 1], z = at[o + 2], r0 = at[o + 3], out = -r0;
      if (planes[0] * x + planes[1] * y + planes[2] * z + planes[3] < out) continue;
      if (planes[4] * x + planes[5] * y + planes[6] * z + planes[7] < out) continue;
      if (planes[8] * x + planes[9] * y + planes[10] * z + planes[11] < out) continue;
      if (planes[12] * x + planes[13] * y + planes[14] * z + planes[15] < out) continue;
      if (planes[16] * x + planes[17] * y + planes[18] * z + planes[19] < out) continue;
      if (planes[20] * x + planes[21] * y + planes[22] * z + planes[23] < out) continue;
      if (occ) {
        if (r0 >= 2.5) {
          const bo = i * 6, ba = this.boxAt;
          if (occlusion.isBoxHidden(ba[bo], ba[bo + 1], ba[bo + 2], ba[bo + 3], ba[bo + 4], ba[bo + 5])) continue;
        } else if (occlusion.isHidden(x, y, z, r0 + 0.4)) continue;
      }
      if (sorted) {
        const dx = x - ex, dy = y - ey, dz = z - ez, d2 = dx * dx + dy * dy + dz * dz;
        if (r0 < 2.0 && d2 > 64 && r0 * r0 * pxScale * pxScale < minPx2 * d2) continue;
        const d = d2 < 36 ? 0 : Math.min(RANKS - 1, (Math.clz32(Math.min(0x7fffffff, d2 | 0)) ^ 31) * 2);
        const sides = this.sides[shape];
        let runs = 1;
        if (sides) {
          const c = i * 16, along = (k: number) => (e[k] * (ex - e[c + 12]) + e[k + 1] * (ey - e[c + 13]) + e[k + 2] * (ez - e[c + 14])) / (e[k] * e[k] + e[k + 1] * e[k + 1] + e[k + 2] * e[k + 2]);
          runs = runsIn(bits[m] = facing(sides, along(c), along(c + 4), along(c + 8)));
          if (!runs) continue;
        }
        rank[m] = d; tally[d + 1] += runs;
      }
      seen[m++] = i;
    }
    if (sorted) for (let k = 1; k <= RANKS; k++) tally[k] += tally[k - 1];
    let n = 0;
    for (let q = 0; q < m; q++) {
      const i = seen[q], s = shapes[list[i]], sides = sorted ? this.sides[list[i]] : undefined;
      let to = sorted ? tally[rank[q]] : n;
      if (!sides) {
        starts[to] = s.start * bytes;
        counts[to] = s.count;
        order[to++] = i;
        n++;
      } else for (let k = 0, on = false; k < sides.length; k++) {
        const { start, count } = sides[k], was = on;
        on = (bits[q] & (1 << k)) !== 0;
        if (!on) continue;
        if (was) { counts[to - 1] += count; continue; }
        starts[to] = (s.start + start) * bytes;
        counts[to] = count;
        order[to++] = i;
        n++;
      }
      if (sorted) tally[rank[q]] = to;
    }
    this.inner._multiDrawCount = n;
    if (n) { const w = (table.image as { width: number }).width; send(r, table, 0, 0, w, Math.ceil(n / w)); }
    this.matrices.send(r);
    this.colors?.send(r);
  }
  override onBeforeRender = (r: THREE.WebGLRenderer, _s: THREE.Scene, camera: THREE.Camera, g: THREE.BufferGeometry) => { this.pick(r, camera, this.shown, this.balls, true, this.wide || (g.index?.array.BYTES_PER_ELEMENT ?? 1)); };
  override onBeforeShadow = (r: THREE.WebGLRenderer, _o: THREE.Object3D, _c: THREE.Camera, light: THREE.Camera, g: THREE.BufferGeometry) => { this.pick(r, light, this.casts ?? this.shown, this.casts ? this.castBalls : this.balls, false, this.wide || (g.index?.array.BYTES_PER_ELEMENT ?? 1)); };
}
