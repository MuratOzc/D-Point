import * as THREE from 'three';
import { Copies, RANKS, copying, type Thinned } from './copies.ts';
import { byWidth, fine, stepOf } from './fine.ts';
import { occlusion } from './occlusion.ts';
import { Lines, giveBack, send } from './send.ts';
import { MOST_SIDES, facing, type Side } from './sides.ts';

interface Inner {
  _instanceInfo: { visible: boolean; active: boolean; geometryIndex: number }[];
  _geometryInfo: { start: number; count: number; boundingBox: THREE.Box3 | null; boundingSphere: THREE.Sphere | null }[]; _geometryCount: number;
  _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number;
  _indirectTexture: THREE.DataTexture; _matricesTexture: THREE.DataTexture; _colorsTexture: THREE.DataTexture | null;
}
interface Balls { at: Float32Array; of: Int32Array; }
const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _b = new THREE.Box3(), _sz = new THREE.Vector2(), planes = new Float64Array(24), grouped = new Copies();

function boundsOf(at: ArrayLike<number>, index: ArrayLike<number> | null, from: number, to: number) {
  const boundingBox = new THREE.Box3(), { min, max } = boundingBox, boundingSphere = new THREE.Sphere();
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, most = 0;
  for (let i = from; i < to; i++) {
    const o = (index ? index[i] : i) * 3, x = at[o], y = at[o + 1], z = at[o + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  min.set(x0, y0, z0);
  max.set(x1, y1, z1);
  const { x: cx, y: cy, z: cz } = boundingBox.getCenter(boundingSphere.center);
  for (let i = from; i < to; i++) {
    const o = (index ? index[i] : i) * 3, dx = cx - at[o], dy = cy - at[o + 1], dz = cz - at[o + 2], d = dx * dx + dy * dy + dz * dz;
    if (d > most) most = d;
  }
  boundingSphere.radius = Math.sqrt(most);
  return { boundingBox, boundingSphere };
}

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
  private copies = new Int32Array(0);
  private more = 0;
  private readonly sides: (readonly Side[] | undefined)[] = [];
  private thin: Thinned | null = null;

  constructor(count: number, verts: number, index: number, material: THREE.Material) {
    super(count, verts, index, material);
    const { _matricesTexture } = this.inner, balls = (): Balls => ({ at: new Float32Array(count * 4), of: new Int32Array(count) });
    this.shown = new Int32Array(count).fill(-1);
    this.live = new Int32Array(count);
    this.liveAt = new Int32Array(count).fill(-1);
    this.balls = balls();
    this.boxAt = new Float32Array(count * 6);
    this.castBalls = balls();
    this.matrices = new Lines(_matricesTexture);
    this.widen();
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
    const { inner } = this, calls = this.maxInstanceCount * this.sides.reduce((n, s) => Math.max(n, fine.pixels ? s?.length ?? 1 : Math.ceil((s?.length ?? 1) / 2)), 1), w = Math.ceil(Math.sqrt(calls + this.maxInstanceCount));
    inner._multiDrawStarts = new Int32Array(calls);
    inner._multiDrawCounts = new Int32Array(calls);
    this.copies = new Int32Array(calls);
    inner._indirectTexture.dispose();
    inner._indirectTexture = new THREE.DataTexture(new Uint32Array(w * w), w, w, THREE.RedIntegerFormat, THREE.UnsignedIntType);
    inner._indirectTexture.needsUpdate = true;
  }
  /** All shapes are in: their numbers leave the page as soon as the graphics card has them. */
  seal() {
    const { index, attributes } = this.geometry;
    this.wide = index?.array.BYTES_PER_ELEMENT ?? 1;
    for (const shape of this.inner._geometryInfo) Object.assign(shape, boundsOf(attributes.position.array, index?.array ?? null, shape.start, shape.start + shape.count));
    if (this.sides.length) this.widen();
    if (fine.pixels && index) this.thin = this.sorted(index.array as Uint16Array | Uint32Array, attributes.position.array);
    for (const a of [...Object.values(attributes), index]) if (a) giveBack(a as THREE.BufferAttribute);
    return this;
  }
  /** Shapes of which another one is a part, but for their sides, keep the order they came in. */
  private sorted(index: Uint16Array | Uint32Array, at: ArrayLike<number>): Thinned {
    const { _geometryInfo: shapes } = this.inner, done = new Map<string, Uint32Array>(), alone = (k: number) => shapes.every((s, i) => i === k || s.start !== shapes[k].start);
    const run = (start: number, count: number) => { const key = `${start},${count}`; if (!done.has(key)) done.set(key, byWidth(index, at, start, count)); return done.get(key)!; };
    return { kept: shapes.map((s, k) => this.sides[k]?.map((x) => run(s.start + x.start, x.count)) ?? (alone(k) ? [run(s.start, s.count)] : undefined)), stretch: new Float32Array(shapes.length), step: new Float32Array(RANKS) };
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
    if (this.thin) (this.thin.stretch as Float32Array)[shape] = Math.max(this.thin.stretch[shape], 2 * Math.log2(Math.max(1e-6, _s.radius) / Math.max(1e-6, this.getBoundingSphereAt(shape, _s)!.radius)));
    to.of[id] = shape + 1;
  }
  private pick(r: THREE.WebGLRenderer, camera: THREE.Camera, list: Int32Array, balls: Balls, sorted: boolean, bytes: number) {
    const { _geometryInfo: shapes, _multiDrawStarts: starts, _multiDrawCounts: counts, _indirectTexture: table, _matricesTexture } = this.inner, e = _matricesTexture.image.data as unknown as Float32Array, { at, of } = balls, me = camera.matrixWorld.elements, ex = me[12], ey = me[13], ez = me[14];
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const fp = _f.planes;
    for (let k = 0; k < 6; k++) { const pl = fp[k], n = pl.normal, o = k * 4; planes[o] = n.x; planes[o + 1] = n.y; planes[o + 2] = n.z; planes[o + 3] = pl.constant; }
    const pxScale = sorted ? camera.projectionMatrix.elements[5] * r.getDrawingBufferSize(_sz).y : 0, thin = sorted && !(this.material as THREE.Material).transparent ? this.thin : null;
    if (thin) for (let k = 0; k < RANKS; k++) thin.step[k] = stepOf((fine.pixels * 2 * 2 ** (k / 4)) / pxScale);
    grouped.begin(shapes.length, list.length, thin);
    const useLive = list === this.shown, len = useLive ? this.liveCount : list.length, live = this.live, alone = !copying(r, this.copies) || (this.material as THREE.Material).transparent;
    const occ = sorted && occlusion.active && occlusion.camera === camera;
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
      let rank = 0, bits = 0;
      if (sorted) {
        const dx = x - ex, dy = y - ey, dz = z - ez, d2 = dx * dx + dy * dy + dz * dz;
        if (r0 < 2.0 && d2 > 64 && r0 * r0 * pxScale * pxScale < minPx2 * d2) continue;
        rank = d2 < 36 ? 0 : Math.min(RANKS - 1, (Math.clz32(Math.min(0x7fffffff, d2 | 0)) ^ 31) * 2);
        const sides = this.sides[shape];
        if (sides) {
          const c = i * 16, vx = ex - e[c + 12], vy = ey - e[c + 13], vz = ez - e[c + 14], a0 = e[c], a1 = e[c + 1], a2 = e[c + 2], b0 = e[c + 4], b1 = e[c + 5], b2 = e[c + 6], c0 = e[c + 8], c1 = e[c + 9], c2 = e[c + 10];
          bits = facing(sides, (a0 * vx + a1 * vy + a2 * vz) / (a0 * a0 + a1 * a1 + a2 * a2), (b0 * vx + b1 * vy + b2 * vz) / (b0 * b0 + b1 * b1 + b2 * b2), (c0 * vx + c1 * vy + c2 * vz) / (c0 * c0 + c1 * c1 + c2 * c2));
          if (!bits) continue;
        }
      }
      if (occ) {
        if (r0 >= 2.5) {
          const bo = i * 6, ba = this.boxAt;
          if (occlusion.isBoxHidden(ba[bo], ba[bo + 1], ba[bo + 2], ba[bo + 3], ba[bo + 4], ba[bo + 5])) continue;
        } else if (occlusion.isHidden(x, y, z, r0 + 0.4)) continue;
      }
      grouped.add(i, shape, rank, bits, alone);
    }
    const { calls, filled, more } = grouped.write({ starts, counts, copies: this.copies, table: table.image.data as unknown as Uint32Array }, shapes, this.sides, bytes);
    this.inner._multiDrawCount = calls;
    this.more = more;
    if (calls) { const w = (table.image as { width: number }).width; send(r, table, 0, 0, w, Math.ceil(filled / w)); }
    this.matrices.send(r);
    this.colors?.send(r);
  }
  override onBeforeRender = (r: THREE.WebGLRenderer, _s: THREE.Scene, camera: THREE.Camera, g: THREE.BufferGeometry) => { this.pick(r, camera, this.shown, this.balls, true, this.wide || (g.index?.array.BYTES_PER_ELEMENT ?? 1)); };
  override onBeforeShadow = (r: THREE.WebGLRenderer, _o: THREE.Object3D, _c: THREE.Camera, light: THREE.Camera, g: THREE.BufferGeometry) => { this.pick(r, light, this.casts ?? this.shown, this.casts ? this.castBalls : this.balls, false, this.wide || (g.index?.array.BYTES_PER_ELEMENT ?? 1)); };
  private readonly sent = (r: THREE.WebGLRenderer) => { copying(r, null); r.info.render.triangles += this.more; };
  override onAfterRender = this.sent;
  override onAfterShadow = this.sent;
}
