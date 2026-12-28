import * as THREE from 'three';
import { air } from '../air.ts';
import type { Uniforms } from './ground.ts';

export const RINGS = 7, SIDE = 32, TEXELS = 64, FINEST = 0.012;
const N = SIDE * TEXELS, SPAN = N * FINEST, STEP = 0.04, ROOM = SIDE * SIDE;
/** Height of a pixel on level ground at 1 m, squared with the distance: a tank's eye is 5 m high. */
const FOOT = 0.0002;
/** How far a ring lies ahead of the eye, as a share of its half width: there it is looked at. */
const AHEAD = 0.45;
export const spanOf = (ring: number): number => SPAN * 2 ** ring;
export const tileDefines = (): Record<string, string | number> => ({ RINGS, RING_SIDE: SIDE.toFixed(1), RING_SPAN: SPAN.toFixed(4), RING_FAR: ((1 + AHEAD) * SPAN * 0.5).toFixed(4), FINEST: FINEST.toFixed(4) });

const FRAME_TILES = 28, LATE_TILES = 90, CUT_TILES = 500, STALE_TILES = 6, STALE = 1e3;
const wrap = (v: number) => ((v % SIDE) + SIDE) % SIDE;

interface Due { ring: number; slot: number; x: number; z: number; away: number; }

/** The finished ground around the eye in rings, each twice as wide and half as fine as the one before. A ring wraps around, so driving on draws only the new edge. */
export class GroundTiles {
  private readonly colour = sheet(4);
  private readonly slope = sheet(4);
  private readonly held = new THREE.DataArrayTexture(new Uint8Array(ROOM * RINGS), SIDE, SIDE, RINGS);
  private readonly at = new Int32Array(ROOM * RINGS * 2).fill(0x7fffffff);
  private readonly age = new Int32Array(ROOM * RINGS).fill(-1);
  private readonly targets: THREE.WebGLRenderTarget[] = [];
  private readonly frames: WebGLFramebuffer[] = [];
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly places = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly camera = new THREE.Camera();
  private readonly due: Due[] = [];
  private readonly eye = new THREE.Vector3(NaN, 0, 0);
  private version = 0;
  private late = false;
  private readonly seen = [NaN, NaN, NaN];
  private readonly settled = new Int32Array(RINGS).fill(-1);
  private readonly corner = new Int32Array(RINGS * 2).fill(0x7fffffff);
  private readonly rings = Array.from({ length: RINGS }, () => new THREE.Vector3());
  constructor(u: Uniforms, mat: THREE.ShaderMaterial) {
    this.held.format = THREE.RedFormat;
    this.held.needsUpdate = true;
    Object.assign(u, { tGround: { value: this.colour }, tGroundN: { value: this.slope }, tHeld: { value: this.held }, uRings: { value: this.rings } });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aTile', this.places);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }
  /** Whether the widest ring holds all of this square of the map. */
  holds(x: number, z: number, size: number): boolean {
    const c = this.rings[RINGS - 1], half = spanOf(RINGS - 1) * 0.495;
    return x > c.x - half && z > c.y - half && x + size < c.x + half && z + size < c.y + half;
  }
  /** Finds what the rings lack around the eye; `high` is how far it is above the ground. */
  look(eye: THREE.Vector3, high: number, ahead: THREE.Vector3): void {
    const first = this.eye.x !== this.eye.x, cut = !(this.eye.distanceTo(eye) < 40), { due, corner } = this, flags = this.held.image.data as Uint8Array;
    let room = first ? Infinity : cut ? CUT_TILES : this.late ? LATE_TILES : FRAME_TILES, lacks = 0;
    this.eye.copy(eye);
    this.weather();
    due.length = 0;
    for (let ring = RINGS - 1; ring >= 0; ring--) {
      const size = spanOf(ring) / SIDE, lead = AHEAD * SIDE / 2, ex = eye.x / size, ez = eye.z / size, cx = ex + ahead.x * lead - SIDE / 2, cz = ez + ahead.z * lead - SIDE / 2, k = ring * 2;
      const on = ring >= RINGS - 2 || high < size * SIDE / 2;
      this.rings[ring].z = on ? 1 : 0;
      if (!on) continue;
      const x0 = Math.abs(cx - corner[k] - 0.5) < 1 ? corner[k] : Math.floor(cx), z0 = Math.abs(cz - corner[k + 1] - 0.5) < 1 ? corner[k + 1] : Math.floor(cz);
      if (this.settled[ring] === this.version && corner[k] === x0 && corner[k + 1] === z0) continue;
      corner[k] = x0;
      corner[k + 1] = z0;
      this.rings[ring].set((x0 + SIDE / 2) * size, (z0 + SIDE / 2) * size, 1);
      const from = due.length;
      for (let z = z0; z < z0 + SIDE; z++) for (let x = x0; x < x0 + SIDE; x++) {
        const slot = ring * ROOM + wrap(z) * SIDE + wrap(x), right = this.at[slot * 2] === x && this.at[slot * 2 + 1] === z;
        if (right && this.age[slot] === this.version) continue;
        const dx = x + 0.5 - ex, dz = z + 0.5 - ez, away = Math.hypot(dx, dz), seen = dx * ahead.x + dz * ahead.z > 0.5 * away - 2;
        due.push({ ring, slot, x, z, away: away + (RINGS - ring) * 8 + (seen ? 0 : 64) + (right ? STALE : 0) });
        if (right) continue;
        lacks++;
        if (flags[slot]) { flags[slot] = 0; this.held.needsUpdate = true; }
      }
      if (due.length === from) this.settled[ring] = this.version;
    }
    this.late = lacks > room && lacks > 6 * FRAME_TILES;
    room = Math.min(room, lacks + STALE_TILES);
    if (due.length > room) { due.sort((a, b) => a.away - b.away); due.length = room; }
  }
  private weather(): void {
    const now = [air.wet, air.puddles, air.cover];
    if (!now.some((v, i) => !(Math.abs(v - this.seen[i]) < STEP))) return;
    now.forEach((v, i) => { this.seen[i] = v; });
    this.version++;
  }
  /** What lies there has changed and is drawn anew before anything else. */
  forget(x0: number, z0: number, x1: number, z1: number): void {
    for (let ring = 0; ring < RINGS; ring++) {
      const size = spanOf(ring) / SIDE, a = Math.floor(x0 / size), b = Math.floor(x1 / size), c = Math.floor(z0 / size), d = Math.floor(z1 / size);
      for (let z = c; z <= Math.min(d, c + SIDE - 1); z++) for (let x = a; x <= Math.min(b, a + SIDE - 1); x++) {
        const slot = ring * ROOM + wrap(z) * SIDE + wrap(x);
        if (this.at[slot * 2] === x && this.at[slot * 2 + 1] === z) { this.age[slot] = -1; this.settled[ring] = -1; }
      }
    }
  }
  /** Before everything else, for a new place: whoever looks at it sees the coarse ground first. */
  draw(r: THREE.WebGLRenderer): void {
    if (!this.due.length) return;
    this.prepare(r);
    const { uniforms: u } = this.mesh.material, flags = this.held.image.data as Uint8Array, old = r.getRenderTarget(), auto = r.autoClear, tone = r.toneMapping, shadow = r.shadowMap.needsUpdate;
    r.autoClear = false;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.needsUpdate = false;
    (u.uBakeAir.value as THREE.Vector3).fromArray(this.seen);
    for (let ring = 0; ring < RINGS; ring++) {
      let n = 0;
      for (const d of this.due) {
        if (d.ring !== ring) continue;
        const slot = d.slot - ring * ROOM;
        this.places.setXYZW(n++, slot % SIDE, Math.floor(slot / SIDE), d.x, d.z);
        this.at[d.slot * 2] = d.x;
        this.at[d.slot * 2 + 1] = d.z;
        this.age[d.slot] = this.version;
        flags[d.slot] = 255;
      }
      if (!n) continue;
      this.places.clearUpdateRanges();
      this.places.addUpdateRange(0, n * 4);
      this.places.needsUpdate = true;
      this.mesh.geometry.instanceCount = n;
      u.uTile.value = spanOf(ring) / SIDE;
      u.uTiles.value = SIDE;
      u.uBakeTexel.value = FINEST * 2 ** ring;
      u.uBakeDist.value = 0.45 * spanOf(ring);
      u.uBakeFoot.value = Math.max(FINEST * 2 ** ring, FOOT * u.uBakeDist.value ** 2);
      r.setRenderTarget(this.targets[ring]);
      r.render(this.mesh, this.camera);
    }
    this.held.needsUpdate = true;
    this.due.length = 0;
    r.setRenderTarget(old);
    r.autoClear = auto;
    r.toneMapping = tone;
    r.shadowMap.needsUpdate = shadow;
  }
  /** three binds only one layer to a target, so the two sheets are tied to each ring by hand. */
  private prepare(r: THREE.WebGLRenderer): void {
    if (this.targets.length) return;
    const gl = r.getContext() as WebGL2RenderingContext, card = (t: THREE.Texture) => { r.initTexture(t); return (r.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture; };
    const sheets = [card(this.colour), card(this.slope)], old = r.getRenderTarget();
    for (let ring = 0; ring < RINGS; ring++) {
      const frame = gl.createFramebuffer(), t = new THREE.WebGLRenderTarget(N, N, { count: 2, depthBuffer: false });
      r.state.bindFramebuffer(gl.FRAMEBUFFER, frame);
      sheets.forEach((s, i) => { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, s, 0, ring); });
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT0 + 1]);
      (r as unknown as { setRenderTargetFramebuffer(t: THREE.WebGLRenderTarget, f: WebGLFramebuffer): void }).setRenderTargetFramebuffer(t, frame);
      this.targets.push(t);
      this.frames.push(frame);
    }
    r.setRenderTarget(old);
    this.release = () => { for (const f of this.frames) gl.deleteFramebuffer(f); };
  }
  private release = (): void => {};
  dispose(): void {
    this.release();
    this.colour.dispose();
    this.slope.dispose();
    this.held.dispose();
    this.mesh.geometry.dispose();
  }
}
function sheet(aniso: number): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(null, N, N, RINGS);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso;
  t.generateMipmaps = false;
  t.source.dataReady = false;
  t.needsUpdate = true;
  return t;
}
