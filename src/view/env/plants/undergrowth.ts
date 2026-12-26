import * as THREE from 'three';
import { ORDER } from '../order.ts';
import { Rng, clamp, smooth } from '../../../core/math.ts';
import type { GameMap } from '../../../world/map.ts';
import type { AssetPack } from '../../gpu/assets.ts';
import type { Pieces } from '../../gpu/pieces.ts';
import type { Quality } from '../../gpu/quality.ts';
import { lookOf, type GrassLook } from '../maps/index.ts';
import { FIELD_GLSL, type Field } from '../props/field.ts';
import { LEAF_LIGHT_GLSL, after, patchMaterial } from './foliageMaterial.ts';
import type { Trample } from './trample.ts';

const CELL = 16, TAU = Math.PI * 2, STRIDE = 8, CELLS_PER_FRAME = 3;
const NEAR = 0.22, THIN = 1.25;
const RISE = 0.7, STEP = 3;
export const share = (d: number, far: number): number => Math.pow(Math.min(1, (NEAR * far) / Math.max(d, 0.01)), THIN);

const PIC = { fern: 0, dock: 1, nettle: 2, maizeLeaf: 3, tassel: 4, sunHead: 5, sunLeaf: 6, beet: 7, lavender: 8, reed: 9, umbel: 10, poppy: 11, daisy: 12, dry: 13, litter: 14, rock: 15 } as const;

class Kit {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly kit: number[] = [];
  private readonly idx: number[] = [];
  private put(x: number, y: number, z: number, n: readonly [number, number, number], pic: number, s: number, t: number, sway: number, ao: number, sort = 0) {
    this.pos.push(x, y, z); this.nor.push(...n); this.kit.push(sway, ao, sort);
    this.uv.push(((pic % 4) + 0.012 + 0.976 * s) / 4, 1 - (Math.floor(pic / 4) + 0.012 + 0.976 * t) / 4);
    return this.pos.length / 3 - 1;
  }
  strip(o: { at?: readonly [number, number, number]; yaw: number; rise: number; length: number; width: number; curl?: number; pic: number; seg?: number; ao?: number; s?: readonly [number, number]; t?: readonly [number, number] }) {
    const { yaw, length, width, pic, curl = 0, seg = 1, ao = 1 } = o, [s0, s1] = o.s ?? [0, 1], [t0, t1] = o.t ?? [0, 1], cx = Math.cos(yaw), cz = Math.sin(yaw);
    let [x, y, z] = o.at ?? [0, 0, 0], a = o.rise, last = -1;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, n = [-Math.sin(a) * cx, Math.cos(a) + 0.35, -Math.sin(a) * cz] as const, sway = clamp(y * 0.8 + t * 0.3, 0, 1), dark = ao * (0.45 + 0.55 * Math.min(1, t * 1.3 + y));
      const p = this.put(x - cz * width * 0.5, y, z + cx * width * 0.5, n, pic, s0, t0 + (t1 - t0) * t, sway, dark);
      this.put(x + cz * width * 0.5, y, z - cx * width * 0.5, n, pic, s1, t0 + (t1 - t0) * t, sway, dark);
      if (last >= 0) this.idx.push(last, last + 1, p + 1, last, p + 1, p);
      last = p;
      x += (Math.cos(a) * cx * length) / seg; y += (Math.sin(a) * length) / seg; z += (Math.cos(a) * cz * length) / seg;
      a -= curl / seg;
    }
    return this;
  }
  cards(pic: number, width: number, height: number, n: number, lean = 0) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI + 0.3;
      this.strip({ yaw: a, rise: Math.PI / 2 - lean * (k % 2 ? 1 : -1), length: height, width, pic, seg: 2 });
    }
    return this;
  }
  flat(pic: number, size: number) {
    const n = 2, o = this.pos.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) this.put((i / n - 0.5) * size, 0.02, (j / n - 0.5) * size, [0, 1, 0], pic, i / n, j / n, 0, 1, 1);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = o + j * (n + 1) + i; this.idx.push(q, q + n + 1, q + n + 2, q, q + n + 2, q + 1); }
    return this;
  }
  stone(rng: Rng) {
    const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.getAttribute('position'), dirs = Array.from({ length: 7 }, () => new THREE.Vector3(rng.range(-1, 1), rng.range(-0.6, 1), rng.range(-1, 1)).normalize());
    const corner = (i: number): [THREE.Vector3, THREE.Vector3] => {
      const v = new THREE.Vector3().fromBufferAttribute(p, i), n = v.clone().normalize();
      for (const d of dirs) { const over = v.dot(d) - 0.36; if (over > 0) v.addScaledVector(d, -over * 0.85); }
      return [v.set(v.x, v.y * 0.72 + 0.14, v.z * 0.85), n];
    };
    for (let i = 0; i < p.count; i += 3) {
      const face = [corner(i), corner(i + 1), corner(i + 2)], [x, y, z] = face.reduce((a, [, n]) => a.add(n), new THREE.Vector3()).toArray().map(Math.abs) as [number, number, number];
      for (const [v, n] of face) {
        const [a, b] = x > y && x > z ? [v.z, v.y] : y > z ? [v.x, v.z] : [v.x, v.y];
        this.idx.push(this.put(v.x, v.y, v.z, [n.x, n.y, n.z], PIC.rock, 0.5 + a * 0.8, 0.5 + b * 0.8, 0, clamp(0.4 + v.y * 1.4, 0.35, 1), 2));
      }
    }
    g.dispose();
    return this;
  }
  build() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aKit', new THREE.Float32BufferAttribute(this.kit, 3));
    g.setIndex(this.idx);
    return g;
  }
}
const rosette = (rng: Rng, n: number, pic: number, length: number, width: number, rise: readonly [number, number], curl: number, seg = 3) => {
  const k = new Kit();
  for (let i = 0; i < n; i++) k.strip({ yaw: i * 2.39996 + rng.range(-0.2, 0.2), rise: rise[0] + (rise[1] - rise[0]) * (i / n), length: length * rng.range(0.8, 1.15), width: width * rng.range(0.85, 1.15), curl: curl * rng.range(0.7, 1.2), pic, seg });
  return k;
};
const stalk = (k: Kit, height: number, width: number) => {
  for (const yaw of [0.4, 0.4 + Math.PI / 2]) k.strip({ yaw, rise: Math.PI / 2, length: height, width, pic: PIC.tassel, s: [0.485, 0.53], t: [0.01, 0.3] });
  return k;
};
interface Kind { far: number; most: number; make(rng: Rng): Kit; }
const KINDS = {
  fern: { far: 75, most: 5000, make: (r) => rosette(r, 11, PIC.fern, 0.85, 0.27, [0.5, 1.3], 1.25) },
  dock: { far: 55, most: 3000, make: (r) => rosette(r, 7, PIC.dock, 0.40, 0.17, [0.5, 1.2], 0.9) },
  nettle: { far: 70, most: 4000, make: () => new Kit().cards(PIC.nettle, 0.52, 0.85, 3, 0.06) },
  umbel: { far: 85, most: 4000, make: () => new Kit().cards(PIC.umbel, 0.75, 1.0, 2, 0.04) },
  poppy: { far: 75, most: 6000, make: () => new Kit().cards(PIC.poppy, 0.46, 0.58, 2, 0.05) },
  daisy: { far: 70, most: 6000, make: () => new Kit().cards(PIC.daisy, 0.44, 0.50, 2, 0.05) },
  dry: { far: 80, most: 6000, make: () => new Kit().cards(PIC.dry, 0.55, 0.72, 2, 0.05) },
  scrub: { far: 190, most: 5000, make: () => new Kit().cards(PIC.dry, 1.05, 0.95, 3, 0.16) },
  litter: { far: 50, most: 5000, make: () => new Kit().flat(PIC.litter, 1.35) },
  stone: { far: 150, most: 5000, make: (r) => new Kit().stone(r) },
  lavender: { far: 170, most: 17000, make: () => new Kit().cards(PIC.lavender, 0.72, 0.62, 4, 0.22) },
  reed: { far: 190, most: 9000, make: () => new Kit().cards(PIC.reed, 1.15, 2.35, 3, 0.05) },
  beet: { far: 75, most: 47000, make: (r) => rosette(r, 8, PIC.beet, 0.40, 0.17, [0.55, 1.35], 0.8, 2) },
  maize: {
    far: 130, most: 54000, make: (r) => {
      const k = stalk(new Kit(), 1.95, 0.05);
      for (let i = 0; i < 9; i++) k.strip({ at: [0, 0.22 + i * 0.185, 0], yaw: (i % 2) * Math.PI + r.range(-0.55, 0.55), rise: 1.05, length: r.range(0.62, 0.86), width: 0.105, curl: 1.75, pic: PIC.maizeLeaf, seg: 2, ao: 0.6 + i * 0.045 });
      for (const yaw of [0.2, 1.77]) k.strip({ at: [0, 1.82, 0], yaw, rise: Math.PI / 2, length: 0.42, width: 0.34, pic: PIC.tassel });
      return k;
    },
  },
  sunflower: {
    far: 130, most: 52000, make: (r) => {
      const k = stalk(new Kit(), 1.5, 0.055);
      for (let i = 0; i < 8; i++) k.strip({ at: [0, 0.3 + i * 0.14, 0], yaw: i * 2.3 + r.range(-0.3, 0.3), rise: 0.5, length: 0.36 - i * 0.012, width: 0.26 - i * 0.01, curl: 0.95, pic: PIC.sunLeaf, seg: 2, ao: 0.6 + i * 0.05 });
      return k.strip({ at: [0.13, 1.34, 0], yaw: 0, rise: 1.95, length: 0.36, width: 0.36, pic: PIC.sunHead });
    },
  },
} satisfies Record<string, Kind>;
export type HerbKind = keyof typeof KINDS;

interface Growth { kind: HerbKind; where: 'wood' | 'open' | 'both'; density: number; patch: number; size: readonly [number, number]; }
const MIX: Record<GrassLook['species'], readonly Growth[]> = {
  meadow: [
    { kind: 'litter', where: 'wood', density: 0.55, patch: 0.2, size: [0.8, 1.3] }, { kind: 'fern', where: 'wood', density: 0.8, patch: 0.62, size: [0.5, 1.3] }, { kind: 'nettle', where: 'both', density: 0.12, patch: 0.9, size: [0.7, 1.2] },
    { kind: 'dock', where: 'both', density: 0.06, patch: 0.6, size: [0.7, 1.3] }, { kind: 'poppy', where: 'open', density: 0.34, patch: 0.93, size: [0.8, 1.2] }, { kind: 'daisy', where: 'open', density: 0.40, patch: 0.85, size: [0.75, 1.2] },
    { kind: 'umbel', where: 'open', density: 0.16, patch: 0.85, size: [0.7, 1.15] }, { kind: 'stone', where: 'both', density: 0.014, patch: 0.5, size: [0.15, 0.55] },
  ],
  steppe: [
    { kind: 'dry', where: 'both', density: 0.24, patch: 0.7, size: [0.6, 1.15] }, { kind: 'daisy', where: 'open', density: 0.12, patch: 0.92, size: [0.6, 1] }, { kind: 'nettle', where: 'both', density: 0.06, patch: 0.92, size: [0.6, 1.05] },
    { kind: 'litter', where: 'wood', density: 0.4, patch: 0.3, size: [0.7, 1.2] }, { kind: 'stone', where: 'both', density: 0.05, patch: 0.6, size: [0.12, 0.5] },
  ],
  dune: [{ kind: 'dry', where: 'both', density: 0.09, patch: 0.85, size: [0.5, 1.05] }, { kind: 'stone', where: 'both', density: 0.11, patch: 0.7, size: [0.1, 0.6] }],
  winter: [{ kind: 'dry', where: 'both', density: 0.12, patch: 0.75, size: [0.7, 1.2] }, { kind: 'scrub', where: 'both', density: 0.035, patch: 0.7, size: [0.7, 1.5] }, { kind: 'stone', where: 'both', density: 0.02, patch: 0.5, size: [0.15, 0.6] }],
  macchia: [
    { kind: 'lavender', where: 'open', density: 0.13, patch: 0.88, size: [0.7, 1.2] }, { kind: 'dry', where: 'both', density: 0.16, patch: 0.7, size: [0.6, 1.1] }, { kind: 'poppy', where: 'open', density: 0.14, patch: 0.93, size: [0.7, 1.05] },
    { kind: 'daisy', where: 'open', density: 0.12, patch: 0.9, size: [0.6, 1] }, { kind: 'stone', where: 'both', density: 0.09, patch: 0.6, size: [0.12, 0.6] },
  ],
};
const CROPS: Record<number, { kind: HerbKind; step: number; row: number; size: readonly [number, number] }> = {
  3: { kind: 'beet', step: 0.27, row: 0.5, size: [0.8, 1.15] }, 4: { kind: 'maize', step: 0.27, row: 0.75, size: [0.88, 1.12] }, 5: { kind: 'sunflower', step: 0.36, row: 0.75, size: [0.85, 1.12] }, 7: { kind: 'lavender', step: 0.42, row: 1.45, size: [0.9, 1.15] },
};

const PRELIT = /* glsl */`varying vec2 vFuv; varying vec3 vPaint; varying vec2 vKit; float leafAo; float leafThin;`;
export function herbMaterial(u: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  m.name = 'herb';
  m.userData.backlit = true;
  patchMaterial(m, 'herb', (s) => {
    Object.assign(s.uniforms, u);
    let v = after(s.vertexShader, 'common', `${FIELD_GLSL}\nattribute vec4 iRoot, iForm; attribute vec3 aKit; ${PRELIT}`);
    v = v.replace('#include <beginnormal_vertex>', /* glsl */`
      vec2 root = iRoot.xy, turn = vec2( cos( iForm.z ), sin( iForm.z ) );
      vec4 gr = gGround( root );
      float dist = length( uEye - vec3( root.x, gr.w, root.y ) ) * uZoom, part = aKit.z > 1.5 ? 1.0 : pow( min( 1.0, ${NEAR.toFixed(3)} * iForm.w / max( dist, 0.01 ) ), ${THIN.toFixed(3)} );
      float grown = clamp( ( part * ${(1 + RISE).toFixed(2)} - iRoot.z ) / ( part * ${RISE.toFixed(2)} ), 0.0, 1.0 ) * ( 1.0 - smoothstep( 0.8, 0.98, dist / iForm.w ) );
      vec3 objectNormal = vec3( normal.x * turn.x - normal.z * turn.y, normal.y, normal.x * turn.y + normal.z * turn.x );
      objectNormal = normalize( aKit.z < 0.5 ? objectNormal * 0.6 + gr.xyz : aKit.z < 1.5 ? gr.xyz : objectNormal );`);
    v = v.replace('#include <begin_vertex>', /* glsl */`
      vec3 tr = gTrample( root ), q = position * vec3( iForm.x, iForm.y, iForm.x ) * ( aKit.z < 0.5 ? vec3( grown, step( 0.001, grown ) * mix( 0.7, 1.0, grown ), grown ) : vec3( grown ) ) * vec3( min( 1.7, pow( part, -0.3 ) ), 1.0, min( 1.7, pow( part, -0.3 ) ) );
      vec2 o = vec2( q.x * turn.x - q.z * turn.y, q.x * turn.y + q.z * turn.x );
      vec3 transformed;
      if ( aKit.z < 0.5 ) transformed = vec3( root.x + o.x, gr.w - 0.03 + q.y * ( 1.0 - 0.9 * tr.z ), root.y + o.y ) + vec3( mix( gWind( root, iRoot.w ) * 0.34 * aKit.x, tr.xy, tr.z ) * q.y, 0.0 ).xzy;
      else if ( aKit.z < 1.5 ) transformed = vec3( root + o, ( gr.w < - 5000.0 ? gr.w : max( gr.w - 0.4, gGround( root + o ).w ) ) + 0.035 ).xzy;
      else transformed = vec3( root.x + o.x, gr.w + q.y - 0.18 * iForm.y, root.y + o.y );
      vFuv = uv; vKit = aKit.yz;
      vPaint = aKit.z < 1.5 ? mix( vec3( 0.86, 0.94, 0.88 ), vec3( 1.14, 1.05, 0.88 ), iRoot.w ) : mix( gSoil( root ).rgb / 0.16, vec3( 1.0 ), 0.65 ) * ( 0.75 + 0.5 * iRoot.w );`);
    s.vertexShader = v;
    let f = after(s.fragmentShader, 'common', `\n#define HD_BARE ( vKit.y < 0.5 ? 0.72 : 0.0 )\n${PRELIT} uniform sampler2D tHerb, tHerbN; uniform float uFaded;`);
    f = after(f, 'lights_physical_pars_fragment', `${LEAF_LIGHT_GLSL}\n#undef RE_Direct\n#define RE_Direct RE_Direct_Leaf`);
    f = after(f, 'map_fragment', /* glsl */`
      vec4 hn = texture2D( tHerbN, vFuv );
      if ( hn.z < 0.42 ) discard;
      vec3 hc = texture2D( tHerb, vFuv ).rgb;
      diffuseColor.rgb = ( vKit.y < 0.5 ? mix( hc, dot( hc, vec3( 0.4, 0.5, 0.1 ) ) * vec3( 1.9, 1.45, 0.85 ), uFaded ) : hc ) * vPaint;
      leafAo = vKit.x; leafThin = vKit.y < 0.5 ? 1.0 : 0.0;`);
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`
      normal = normalize( vNormal );
      nonPerturbedNormal = normal;
      normal = normalize( normal + ( viewMatrix * vec4( hn.x * 2.0 - 1.0, 0.0, hn.y * 2.0 - 1.0, 0.0 ) ).xyz * 0.45 );`);
    s.fragmentShader = after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= mix( 0.4, 1.0, leafAo ); reflectedLight.indirectSpecular *= leafAo * 0.2;');
  });
  return m;
}

interface Layer { kind: HerbKind; far: number; mesh: THREE.Mesh; data: Float32Array; root: THREE.InterleavedBuffer; n: number; }
type Square = Map<HerbKind, Float32Array>;
const hash = (i: number, j: number, k: number) => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(k + 11, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
};
const lattice = (x: number, z: number, k: number) => {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p: number, q: number) => (hash(p, q, k) % 4096) / 4096;
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
};
export type Ground = Pick<GameMap, 'crop' | 'rows' | 'grass' | 'forest' | 'shore' | 'height' | 'waterLevel' | 'surface' | 'road'>;
export function plantSquare(map: Ground, species: GrassLook['species'], reeds: boolean, density: number, i: number, j: number): Square {
  const rng = new Rng(hash(i, j, 0)), x0 = i * CELL, z0 = j * CELL, out = new Map<HerbKind, number[][]>();
  const add = (kind: HerbKind, x: number, z: number, size: number, tall: number, yaw: number) => { let l = out.get(kind); if (!l) out.set(kind, (l = [])); l.push([x, z, 0, rng.next(), size, tall, yaw, KINDS[kind].far]); };
  const fields = new Set<number>();
  for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) fields.add(map.crop(x0 + (a * CELL) / 4, z0 + (b * CELL) / 4));
  for (const id of fields) {
    const c = CROPS[id];
    if (!c) continue;
    const mx = x0 + CELL / 2, mz = z0 + CELL / 2, yaw = map.rows(mx, mz), cs = Math.cos(yaw), sn = Math.sin(yaw), u0 = mx * cs + mz * sn, v0 = mz * cs - mx * sn, r = CELL * 0.71;
    for (let v = Math.ceil((v0 - r) / c.row); v * c.row <= v0 + r; v++) for (let u = Math.ceil((u0 - r) / c.step); u * c.step <= u0 + r; u++) {
      const n = hash(u, v, 5), pu = u * c.step + ((n & 255) / 255 - 0.5) * c.step * 0.5, pv = v * c.row + (((n >>> 8) & 255) / 255 - 0.5) * 0.09, x = pu * cs - pv * sn, z = pu * sn + pv * cs;
      if (x < x0 || z < z0 || x >= x0 + CELL || z >= z0 + CELL || map.crop(x, z) !== id || (density < 1 && ((n >>> 16) & 255) / 255 > density)) continue;
      const s = c.size[0] + (c.size[1] - c.size[0]) * rng.next();
      add(c.kind, x, z, s, s * (0.94 + 0.12 * rng.next()), c.kind === 'sunflower' ? rng.range(-0.35, 0.35) : rng.next() * TAU);
    }
  }
  for (const [k, g] of MIX[species].entries()) {
    const step = Math.sqrt(1 / (g.density * density)), n = Math.ceil(CELL / step);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const x = x0 + ((a + rng.next()) * CELL) / n, z = z0 + ((b + rng.next()) * CELL) / n, luck = rng.next(), s = g.size[0] + (g.size[1] - g.size[0]) * rng.next(), yaw = rng.next() * TAU;
      const wood = map.forest(x, z), open = map.grass(x, z), stand = g.where === 'wood' ? smooth(0.2, 0.55, wood) : g.where === 'open' ? smooth(0.35, 0.8, open) * (1 - smooth(0.15, 0.4, wood)) : Math.max(smooth(0.25, 0.6, wood), smooth(0.2, 0.6, open));
      const clump = lattice(x * 0.085, z * 0.085, k) * 0.65 + lattice(x * 0.27, z * 0.27, k + 31) * 0.35;
      if (luck > stand * (g.patch > 0 ? smooth(g.patch * 0.62, g.patch * 0.62 + 0.16, clump) : 1) || map.crop(x, z) > 0 || (g.kind !== 'litter' && map.road(x, z)) || map.height(x, z) < map.waterLevel + 0.15 || (stand > 0 && open < 0.05 && map.surface(x, z) !== 'grass' && wood < 0.3)) continue;
      add(g.kind, x, z, s, s * rng.range(0.85, 1.15), yaw);
    }
  }
  const wet = reeds && Math.abs(map.shore(x0 + CELL / 2, z0 + CELL / 2)) < CELL;
  if (wet || fields.has(8)) for (let a = 0; a < 26; a++) for (let b = 0; b < 26; b++) {
    const x = x0 + ((a + rng.next()) * CELL) / 26, z = z0 + ((b + rng.next()) * CELL) / 26, luck = rng.next(), deep = map.waterLevel - map.height(x, z), bank = map.shore(x, z);
    if (deep > 0.95 || map.surface(x, z) === 'road' || map.road(x, z) || !(map.crop(x, z) === 8 || (wet && bank < 1.4 && bank > -5 && deep > -0.45 && lattice(x * 0.06, z * 0.06, 77) > 0.47 && luck < 0.8))) continue;
    const s = rng.range(0.75, 1.15);
    add('reed', x, z, s, s * rng.range(0.85, 1.15), rng.next() * TAU);
  }
  const done: Square = new Map();
  for (const [kind, list] of out) {
    for (let q = list.length - 1; q > 0; q--) { const w = rng.int(q + 1), t = list[q]; list[q] = list[w]; list[w] = t; }
    const d = new Float32Array(list.length * STRIDE);
    list.forEach((p, q) => { p[2] = (q + 0.5) / list.length; d.set(p, q * STRIDE); });
    done.set(kind, d);
  }
  return done;
}

export class Undergrowth {
  readonly group = new THREE.Group();
  readonly stats = { herbs: 0 };
  private readonly map: GameMap;
  private readonly field: Field;
  private readonly species: GrassLook['species'] | null;
  private readonly reeds: boolean;
  private readonly density: number;
  private readonly reach: number;
  private readonly layers = new Map<HerbKind, Layer>();
  private readonly squares = new Map<string, Square>();
  private readonly sheets: readonly THREE.Texture[];
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly seen = new Float64Array(5).fill(NaN);
  private readonly look = new THREE.Vector3();
  constructor(map: GameMap, q: Quality, field: Field, trample: Trample, sheets: { color: THREE.Texture; normal: THREE.Texture }) {
    const look = lookOf(map.id);
    this.map = map;
    this.field = field;
    this.species = q.grass > 0 ? look.grass === null ? null : look.grass?.species ?? 'meadow' : null;
    this.reeds = look.grass?.reeds !== false && !(look.water?.swell && look.water.swell > 0.1);
    this.density = q.tier === 'low' ? 0.5 : q.tier === 'medium' ? 0.75 : 1;
    this.reach = q.tier === 'low' ? 0.45 : q.tier === 'medium' ? 0.7 : q.tier === 'ultra' ? 1.2 : 1;
    this.sheets = [sheets.color, sheets.normal];
    this.mat = herbMaterial({ ...field.uniforms, ...trample.uniforms, tHerb: { value: sheets.color }, tHerbN: { value: sheets.normal }, uFaded: { value: look.grass?.species === 'winter' ? 0.9 : 0 } });
    if (!this.species) return;
    const rng = new Rng(41);
    for (const kind of Object.keys(KINDS) as HerbKind[]) {
      const k: Kind = KINDS[kind], g = k.make(rng).build(), most = Math.round(k.most * Math.max(0.35, this.density * this.reach ** 2)), data = new Float32Array(most * STRIDE), root = new THREE.InstancedInterleavedBuffer(data, STRIDE).setUsage(THREE.DynamicDrawUsage), mesh = new THREE.Mesh(g, this.mat);
      g.setAttribute('iRoot', new THREE.InterleavedBufferAttribute(root, 4, 0));
      g.setAttribute('iForm', new THREE.InterleavedBufferAttribute(root, 4, 4));
      g.instanceCount = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = ORDER.herbs;
      this.group.add(mesh);
      this.layers.set(kind, { kind, far: k.far * this.reach, mesh, data, root, n: 0 });
    }
  }
  *uploads(renderer: THREE.WebGLRenderer): Pieces<void> {
    if (this.species) for (const t of this.sheets) { renderer.initTexture(t); yield; }
  }
  clear(x: number, z: number, r: number) {
    for (const [key, s] of this.squares) {
      const [i, j] = key.split(',').map(Number) as [number, number];
      if (Math.abs(i * CELL + CELL / 2 - x) > r + CELL || Math.abs(j * CELL + CELL / 2 - z) > r + CELL) continue;
      for (const [kind, d] of s) {
        let n = 0;
        for (let o = 0; o < d.length; o += STRIDE) if (Math.hypot(d[o] - x, d[o + 1] - z) > r) d.copyWithin(STRIDE * n++, o, o + STRIDE);
        s.set(kind, d.slice(0, n * STRIDE));
      }
    }
    this.seen[0] = NaN;
  }
  update(cam: THREE.PerspectiveCamera) {
    if (!this.species) return;
    const { field, seen } = this, { x, z } = cam.position, { zoom, lift } = field, most = Math.min(field.reach, (190 * this.reach) / zoom);
    this.group.visible = lift < most;
    if (!this.group.visible) return;
    cam.getWorldDirection(this.look);
    const yaw = Math.atan2(this.look.z, this.look.x), turned = Math.abs(((yaw - seen[2] + Math.PI * 3) % TAU) - Math.PI);
    const still = Math.hypot(x - seen[0], z - seen[1]) < STEP && turned < 0.1 && Math.abs(zoom / seen[3] - 1) < 0.04 && Math.abs(lift - seen[4]) < 4;
    if (still && !this.owed) return;
    for (const l of this.layers.values()) l.n = 0;
    const todo = this.missing(cam, most, lift, (s, d) => { this.show(s, d * zoom); });
    const first = this.squares.size === 0 || Math.hypot(x - seen[0], z - seen[1]) > 100;
    for (const [d, i, j] of first ? todo : todo.slice(0, CELLS_PER_FRAME)) this.show(this.plant(i, j), d * zoom);
    this.owed = !first && todo.length > CELLS_PER_FRAME;
    const n = Math.ceil(most / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    if (this.squares.size > 900) for (const key of this.squares.keys()) { const [i, j] = key.split(',').map(Number) as [number, number]; if (Math.abs(i - ci) > n + 2 || Math.abs(j - cj) > n + 2) this.squares.delete(key); }
    this.stats.herbs = 0;
    for (const l of this.layers.values()) {
      (l.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = l.n;
      l.mesh.visible = l.n > 0;
      l.root.clearUpdateRanges();
      if (l.n) { l.root.addUpdateRange(0, l.n * STRIDE); l.root.needsUpdate = true; }
      this.stats.herbs += l.n;
    }
    seen.set([x, z, yaw, zoom, lift]);
  }
  private owed = false;
  expect(cam: THREE.PerspectiveCamera) {
    if (!this.species) return;
    const { zoom, lift } = this.field.seenFrom(cam), most = Math.min(this.field.reach, (190 * this.reach) / zoom);
    if (lift < most) for (const [, i, j] of this.missing(cam, most, lift).slice(0, CELLS_PER_FRAME)) this.plant(i, j);
  }
  private plant(i: number, j: number) {
    const s = plantSquare(this.map, this.species!, this.reeds, this.density, i, j);
    this.squares.set(`${i},${j}`, s);
    return s;
  }
  private missing(cam: THREE.PerspectiveCamera, most: number, lift: number, there?: (s: Square, d: number) => void): [number, number, number][] {
    const { x, z } = cam.position, { look } = this, todo: [number, number, number][] = [];
    cam.getWorldDirection(look);
    const n = Math.ceil(most / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), yaw = Math.atan2(look.z, look.x), flat = Math.hypot(look.x, look.z), half = Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(1, cam.aspect)) + 0.16;
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      const mx = (i + 0.5) * CELL - x, mz = (j + 0.5) * CELL - z, away = Math.hypot(mx, mz), d = Math.hypot(Math.max(0, away - CELL * 0.71), lift);
      if (d > most) continue;
      if (away > CELL * 1.5 && flat > 0.35) {
        const off = Math.abs(((Math.atan2(mz, mx) - yaw + Math.PI * 3) % TAU) - Math.PI);
        if (off > half / flat + Math.asin(Math.min(1, (CELL * 0.71) / away))) continue;
      }
      const s = this.squares.get(`${i},${j}`);
      if (s) there?.(s, d); else todo.push([d, i, j]);
    }
    return todo.sort((a, b) => a[0] - b[0]);
  }
  private show(s: Square, d: number) {
    for (const [kind, data] of s) {
      const l = this.layers.get(kind)!, far = l.far;
      if (d >= far) continue;
      const count = data.length / STRIDE, take = Math.min(kind === 'stone' ? count : Math.ceil(count * Math.min(1, share((d - STEP) * 0.95, far) * (1 + RISE))), l.data.length / STRIDE - l.n);
      if (take <= 0) continue;
      l.data.set(data.subarray(0, take * STRIDE), l.n * STRIDE);
      if (this.reach !== 1) for (let k = 0; k < take; k++) l.data[(l.n + k) * STRIDE + 7] = far;
      l.n += take;
    }
  }
  dispose() {
    for (const l of this.layers.values()) l.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
export const loadHerbs = async (pack: AssetPack, low: boolean): Promise<{ color: THREE.Texture; normal: THREE.Texture }> => {
  const o = { flipY: false, repeat: false, max: low ? 1024 : 2048 }, [color, normal] = await Promise.all([pack.texture('foliage/herbs.webp', { ...o, srgb: true }), pack.texture('foliage/herbs_n.webp', o)]);
  return { color, normal };
};
