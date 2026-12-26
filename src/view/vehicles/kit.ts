import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polyNormal } from '../../content/blueprint.ts';
import type { ArmorPlate, PartGroup } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleLook, VehicleState } from '../../core/types/state.ts';
import { AIR_GLSL, airUniform } from '../env/air.ts';
import type { Seat } from '../men/man.ts';
import { GRAIN_GLSL, grainMap } from '../gpu/grain.ts';
import { CHAR_GLSL } from './char.ts';
import { type Livery, type Scheme, soil } from './livery.ts';
import { noScars, SCAR_GLSL, type ScarShape } from './scars.ts';
import { loadSkin, SKIN_GLSL, skinMap } from './skin.ts';

export type MatKey =
  | 'paint' | 'dark' | 'steel' | 'rubber' | 'glass' | 'canvas' | 'wood' | 'light'
  | 'cast' | 'track' | 'rust' | 'white' | 'black' | 'red' | 'lens' | 'base'
  | 'grip' | 'weld' | 'tarp' | 'tan' | 'net' | 'coat' | 'lamp' | 'redlamp' | 'zimm' | 'skin' | 'ply' | 'signal' | 'teal' | 'blond' | 'tin' | 'pipe' | 'bright' | 'drab';
export type RigGroup = PartGroup | 'barrel';

export const ORIGIN: V3 = [0, 0, 0];
export const turnOr = <T extends number | (() => void)>(turn: V3 | T, next?: T): [V3, T] => (typeof turn === 'object' ? [turn, next!] : [ORIGIN, turn]);

export class Assembler {
  readonly reactive: string[] = [];
  private readonly bins = new Map<string, THREE.BufferGeometry[]>();
  private made = 0;
  private eraBit = 0;

  add(group: RigGroup, mat: MatKey, geo: THREE.BufferGeometry, m?: THREE.Matrix4): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g = g.clone().applyMatrix4(m);
    const count = g.getAttribute('position').count;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('edge')) g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(count), 1));
    const surface = SURFACES[mat];
    if (!g.getAttribute('surf')) g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(count).fill((surface?.[0] ?? 0) + toneOf(++this.made)), 1));
    if (this.eraBit) { g = g.clone(); g.setAttribute('surf', new THREE.BufferAttribute(Float32Array.from(g.getAttribute('surf').array, (v) => v + 32 * this.eraBit), 1)); }
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'edge', 'surf'].includes(name)) g.deleteAttribute(name);
    const key = `${group}|${surface ? 'paint' : mat}`;
    const bin = this.bins.get(key);
    if (bin) bin.push(g); else this.bins.set(key, [g]);
    return this;
  }
  era(id: string, fn: () => void) {
    if (!this.reactive.includes(id)) this.reactive.push(id);
    if (this.reactive.length > 64) throw new Error('more than 64 reactive tiles');
    this.eraBit = this.reactive.indexOf(id) + 1;
    fn();
    this.eraBit = 0;
    return this;
  }
  box(group: RigGroup, mat: MatKey, c: V3, s: V3, rot: V3 | number = ORIGIN, bevel = 0.018) {
    const [turn, edge] = turnOr(rot, bevel);
    return this.add(group, mat, bevelBox(s[0], s[1], s[2], edge), xf(c, turn));
  }
  cyl(group: RigGroup, mat: MatKey, c: V3, r0: number, r1: number, len: number, rot: V3 = [0, 0, 0], seg = 20, open = false) {
    const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open).rotateX(Math.PI / 2);
    return this.add(group, mat, g, xf(c, rot));
  }
  lathe(group: RigGroup, mat: MatKey, pts: [number, number][], c: V3 | number = ORIGIN, rot: V3 | number = ORIGIN, seg = 24) {
    const [turn, n] = turnOr(rot, seg), [at, sides] = turnOr(c, n);
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), sides).rotateX(Math.PI / 2);
    return this.add(group, mat, g, xf(at, turn));
  }
  extrude(group: RigGroup, mat: MatKey, pts: [number, number][], depth: number, c: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], bevel = 0.012) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), {
      depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
    });
    return this.add(group, mat, g, xf(c, rot));
  }
  tube(group: RigGroup, mat: MatKey, pts: V3[], r: number, seg = 6) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1);
    return this.add(group, mat, new THREE.TubeGeometry(curve, Math.max(2, pts.length * 4), r, seg, false));
  }
  plates(plates: readonly ArmorPlate[], coat?: (p: ArmorPlate) => MatKey | undefined): this {
    for (const g of ['hull', 'turret', 'gun'] as const) {
      const list = plates.filter((p) => p.group === g && !p.hidden && p.material !== 'track');
      if (list.length) this.add(g, 'paint', plateGeometry(list, 0.018, (i) => { const p = list[i]; return SURFACES[coat?.(p) ?? (p.material === 'cast' ? 'cast' : 'paint')]![0] + toneOf(i * 3); }));
    }
    return this;
  }
  build() {
    const out = new Map<RigGroup, Map<MatKey, THREE.BufferGeometry>>();
    for (const [key, list] of this.bins) {
      const [g, m] = key.split('|') as [RigGroup, MatKey];
      const merged = mergeGeometries(list, false);
      if (!merged) throw new Error(`merge failed for ${key}`);
      merged.computeBoundingSphere();
      if (!out.has(g)) out.set(g, new Map());
      out.get(g)!.set(m, merged);
    }
    return out;
  }
}

/** Every part and plate gets its own slight shade. Must stay below 0.5: `surf` is rounded to find the surface. */
const toneOf = (i: number) => ((i * 0.618034) % 1) * 0.42;

export function xf(c: V3, rot: V3 = [0, 0, 0], s = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...c),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')),
    new THREE.Vector3(s, s, s),
  );
}

export function bevelBox(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const q = (vs: V3[]): ArmorPlate => ({ id: '', name: '', group: 'hull', material: 'rha', thicknessMm: 0, verts: vs });
  return plateGeometry([
    q([[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]), q([[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]]),
    q([[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]]), q([[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]]),
    q([[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]]), q([[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]]),
  ], Math.min(b, w * 0.3, h * 0.3, d * 0.3));
}

export function blockGeo([w, h, d]: V3, faces = 'XxYyZz', shine: Partial<Record<string, number>> = {}): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], edge: number[] = [], half = [w / 2, h / 2, d / 2];
  for (const f of faces) {
    const a = 'xyz'.indexOf(f.toLowerCase()), k = f === f.toLowerCase() ? -1 : 1, u = (a + 1) % 3, v = (a + 2) % 3;
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      const at = [0, 0, 0], n = [0, 0, 0];
      at[a] = k * half[a]; at[u] = p * k * half[u]; at[v] = q * half[v]; n[a] = k;
      pos.push(...at); nor.push(...n); edge.push(shine[f] ?? 0);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
}

/** The `edge` attribute must stay 1 on real edges only: the paint shader chips and brightens there. */
export function plateGeometry(plates: readonly ArmorPlate[], bevel = 0.018, surfOf?: (plate: number) => number): THREE.BufferGeometry {
  const faces = plates.map((p) => {
    const n = new THREE.Vector3(...polyNormal(p.verts)), vs = p.verts.map((v) => new THREE.Vector3(...v));
    const c = vs.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(vs.length);
    return { n, vs, c, r: Math.max(...vs.map((v) => v.distanceTo(c))) };
  });
  const pos: number[] = [], nor: number[] = [], edge: number[] = [], surf: number[] = [];
  let id = 0;
  const push = (v: THREE.Vector3, n: THREE.Vector3, e: number) => {
    pos.push(v.x, v.y, v.z);
    nor.push(n.x, n.y, n.z);
    edge.push(e);
    surf.push(id);
  };
  const e1 = new THREE.Vector3(), d = new THREE.Vector3();
  const covers = (f: (typeof faces)[number], p: THREE.Vector3) => {
    if (d.copy(p).sub(f.c).length() > f.r + 0.01 || Math.abs(d.dot(f.n)) > 0.004) return false;
    return f.vs.every((v, i) => e1.copy(f.vs[(i + 1) % f.vs.length]).sub(v).normalize().cross(d.copy(p).sub(v)).dot(f.n) > -0.004);
  };
  for (const [at, f] of faces.entries()) {
    const { vs, n } = f, len = vs.length;
    id = surfOf?.(at) ?? 0;
    const along = vs.map((v, i) => vs[(i + 1) % len].clone().sub(v).normalize());
    const inward = along.map((a) => n.clone().cross(a));
    const reach = Math.min(...vs.map((v, i) => d.copy(f.c).sub(v).dot(inward[i])));
    const b = Math.min(bevel, Math.max(0, reach) * 0.4);
    const rim = vs.map((v, i) => {
      const mid = v.clone().add(vs[(i + 1) % len]).multiplyScalar(0.5);
      const out = n.clone();
      for (const g of faces) {
        if (g === f || !covers(g, mid)) continue;
        const k = g.n.dot(n);
        if (k > 0.999) return null;
        if (k > -0.9) out.add(g.n);
      }
      return out.normalize();
    });
    const inner = vs.map((v, i) => {
      const p = (i + len - 1) % len, o0 = rim[p] ? b : 0, o1 = rim[i] ? b : 0;
      const k = inward[p].dot(inward[i]), det = 1 - k * k;
      if (det < 0.01) return v.clone().addScaledVector(inward[i], Math.max(o0, o1));
      return v.clone().addScaledVector(inward[p], (o0 - k * o1) / det).addScaledVector(inward[i], (o1 - k * o0) / det);
    });
    for (let k = 1; k < len - 1; k++) { push(inner[0], n, 0); push(inner[k], n, 0); push(inner[k + 1], n, 0); }
    rim.forEach((r, i) => {
      if (!r || b < 1e-4) return;
      const j = (i + 1) % len;
      push(vs[i], r, 1); push(vs[j], r, 1); push(inner[j], n, 0);
      push(vs[i], r, 1); push(inner[j]!, n, 0); push(inner[i]!, n, 0);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  if (surfOf) g.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 1));
  return g;
}

export const thermalUniform = { value: 0 };

export type Stain = [x: number, y: number, z: number, radius: number];
export type Life = THREE.Vector4;
export interface PaintOptions {
  base: number; camo: [number, number]; livery?: Livery; roughness?: number; metal?: number;
  dirt?: number; wear?: number;
  origin?: V3;
  mud?: number;
  ao?: AOVolume | null;
  stains?: readonly Stain[];
  engine?: Stain;
  life?: Life;
  seed?: THREE.Vector3;
  spent?: THREE.Vector2;
  scars?: typeof noScars;
  burns?: readonly [THREE.Vector4, THREE.Vector4];
  charred?: THREE.Vector4;
}
const NOT_CHARRED = new THREE.Vector4(0, 0, 0, 0);
const NO_BURNS = [new THREE.Vector4(), new THREE.Vector4()] as const;
export interface AOVolume { tex: THREE.Data3DTexture; min: THREE.Vector3; inv: THREE.Vector3; }
const blankAO = ((): AOVolume => {
  const tex = new THREE.Data3DTexture(new Uint8Array([255]), 1, 1, 1);
  tex.format = THREE.RedFormat;
  tex.needsUpdate = true;
  return { tex, min: new THREE.Vector3(), inv: new THREE.Vector3(1, 1, 1) };
})();

const SURFACES: Partial<Record<MatKey, [id: number, color: number, rough: number, metal: number]>> = {
  paint: [0, 0xffffff, 0.75, 0.1], cast: [1, 0xffffff, 0.8, 0.1], dark: [2, 0x191a18, 0.82, 0.25], steel: [3, 0x6a6760, 0.4, 0.9],
  rubber: [4, 0x1d1c1b, 0.94, 0], canvas: [5, 0x6a6546, 0.97, 0], wood: [6, 0x5a4630, 0.88, 0], track: [7, 0x3a322a, 0.62, 0.7],
  rust: [8, 0x3a261b, 0.92, 0.25], white: [9, 0xc9c6ba, 0.8, 0], black: [10, 0x1a1a1a, 0.8, 0], red: [11, 0x7c2018, 0.75, 0],
  lens: [12, 0x0c1a1e, 0.08, 0.3], base: [13, 0xffffff, 0.78, 0.08], grip: [14, 0xffffff, 0.9, 0], weld: [15, 0xffffff, 0.7, 0.1],
  tarp: [16, 0x33382a, 0.82, 0], tan: [17, 0x786845, 0.95, 0], net: [18, 0x474a30, 1, 0], coat: [19, 0x2a1408, 0.05, 0.4], lamp: [20, 0xb9b6ac, 0.12, 0.5], redlamp: [21, 0x5c0d08, 0.2, 0.1],
  zimm: [22, 0xffffff, 0.92, 0], skin: [23, 0x7d604d, 0.66, 0], ply: [24, 0xffffff, 0.86, 0], signal: [25, 0x98100b, 0.5, 0], teal: [26, 0x46635c, 0.55, 0.1], blond: [27, 0x957343, 0.5, 0], tin: [28, 0xffffff, 0.66, 0.1], pipe: [29, 0x3d2519, 0.5, 0.35], bright: [30, 0x7d7a73, 0.4, 0.75], drab: [31, 0x4a473c, 0.62, 0.2],
};
export const PAINTED: ReadonlySet<number> = new Set([0, 1, 13, 14, 15, 22, 24, 28]);
const surfaceTable = () => {
  const rows = Object.values(SURFACES).sort((a, b) => a[0] - b[0]).map((s) => { const c = new THREE.Color(s[1]); return [c.r, c.g, c.b, s[2], s[3]].map((v) => v.toFixed(4)); });
  return `const vec3 SC[${rows.length}]=vec3[${rows.length}](${rows.map((r) => `vec3(${r.slice(0, 3).join()})`).join()});
const vec2 SM[${rows.length}]=vec2[${rows.length}](${rows.map((r) => `vec2(${r.slice(3).join()})`).join()});`;
};

const LEVELS = ((): Float32Array => {
  const d = grainMap.value.image.data as Uint8Array, out = new Float32Array(4096), at = (x: number, y: number, z: number) => d[(x & 31) + 32 * ((y & 31) + 32 * (z & 31))] / 255;
  const vn = (x: number, y: number, z: number) => {
    const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)], [u, v, w] = [x - i, y - j, z - k].map((f) => f * f * (3 - 2 * f)) as [number, number, number];
    const mix = (a: number, b: number, t: number) => a + (b - a) * t, face = (q: number) => mix(mix(at(i, j, q), at(i + 1, j, q), u), mix(at(i, j + 1, q), at(i + 1, j + 1, q), u), v);
    return mix(face(k), face(k + 1), w);
  };
  for (let n = 0; n < out.length; n++) { const x = (n * 0.7549) % 32, y = (n * 0.5698) % 32, z = (n * 0.3819) % 32; out[n] = vn(x, y, z) * 0.7 + vn(x * 2.03 + 5, y * 2.03 + 5, z * 2.03 + 5) * 0.3; }
  return out;
})();
const flat = [...LEVELS].sort((a, b) => a - b), around = [...LEVELS].map((v) => -Math.abs(v - 0.5)).sort((a, b) => a - b);
const level = (list: readonly number[], share: number) => (share <= 0 ? 9 : list[Math.floor((1 - Math.min(share, 1)) * (list.length - 1))]);
const PATTERNS = { plain: 0, bands: 1, patches: 2 } as const, CLEAN: Livery = { base: 0, camo: [0, 0], pattern: 'plain', size: 1, cover: [0, 0], soft: 0.03 };

const PAINT_PARS = /* glsl */ `
uniform vec3 cA,cB,cC,cW,cMud,cDust,seed,aoMin,aoInv; uniform vec4 camo,life,engine,stains[6]; uniform vec2 share;
uniform vec4 charred; uniform float dirt,wear,burnt,thermal,mud,wash,aoOn; uniform mediump sampler3D aoT; uniform mat3 normalMatrix;
varying float vEdge; flat varying float vSurf; varying vec3 vObj; varying vec3 vObjN; varying vec3 vHull; varying vec3 vAo;
flat varying vec3 vRx; flat varying vec3 vRy; flat varying vec3 vRz;
#ifdef INK
uniform sampler2D artMap; varying vec3 vArt;
#endif
${AIR_GLSL}${GRAIN_GLSL}${SKIN_GLSL}${SCAR_GLSL}${CHAR_GLSL}
${surfaceTable()}
float camoField(vec3 q){return vn(q)*.7+vn(q*2.03+5.)*.3;}
vec3 scheme(vec3 p,float fray){
  if(camo.x<.5) return cA;
  vec3 q=p*camo.y*vec3(.95,1.1,.8)+seed;
  q+=(vec3(vn(q*.8+11.),vn(q*.8+23.),vn(q*.8+37.))-.5)*1.3;
  float s=camo.z, a=camoField(q)+fray*s*.7, b=camoField(q*.93+vec3(19.,5.,41.))-fray*s*.7;
  if(camo.x<1.5){a=-abs(a-.5); b=-abs(b-.5);}
  return mix(mix(cA,cB,smoothstep(share.x-s,share.x+s,a)),cC,smoothstep(share.y-s,share.y+s,b));
}
float blob(vec3 p,vec4 at){vec3 d=(p-at.xyz)/max(abs(at.w),1e-3); return exp(-dot(d,d)*1.7);}`;

const PAINT_COLOR = /* glsl */ `
int sid=int(vSurf+.5); float tone=vSurf-float(sid); bool painted=sid<2||(sid>12&&sid<16)||sid==22||sid==24||sid==28, glassy=sid==12||(sid>18&&sid<22);
vec3 oN=normalize(vObjN); Skin sk=skinAt(vObj,oN,1.4);
float macro=vn(vObj*1.7+seed)*.6+vn(vObj*.57+seed.zxy)*.4, up=clamp(oN.y,0.,1.), side=1.-abs(oN.y);
#ifdef USE_INSTANCING
up=.25; side=.5;
#endif
float occ=1.;
if(aoOn>.5) occ=smoothstep(.02,.5,texture(aoT,(vAo-aoMin)*aoInv).r);
float cav=1.-occ, low=1.-smoothstep(.3,1.45,vHull.y), haze=1.-smoothstep(.5,2.3,vHull.y), warm=blob(vHull,engine)*life.w;
float rough=roughness, metal=metalness, chip=0., under=0., white=0., ridge=0., paste=0.;
vec3 pc=SC[sid];
if(painted){
  pc=sid==13?cA:scheme(vHull,sk.grunge*2.-1.);
#ifdef INK
  vec4 ink=texture2D(artMap,vArt.xy); if(ink.a<.01&&vArt.z<.5) discard;
  pc=mix(pc,ink.rgb*.95,ink.a);
#endif
  pc*=.93+.3*tone;
  pc=mix(pc,vec3(dot(pc,vec3(.35,.45,.2)))*.55+pc*.62+.012,up*.22*smoothstep(.2,.8,macro*.6+sk.grunge*.4));
  pc*=.84+.3*sk.grunge;
  if(wash>0.){
    white=smoothstep(.40,.50,sk.grunge*.34+sk.chip*.2+mix(sk.streak,sk.mud,up)*.26+macro*.3+(wash-.78)-.34*vEdge*vEdge-.1*low);
#ifdef INK
    white*=1.-ink.a;
#endif
    pc=mix(pc,cW*(.78+.26*sk.grunge),white*.94);
  }
  if(sid==14){pc*=.86+.2*sk.chip; rough+=.08;}
  if(sid==22){
    float along=abs(oN.x)>abs(oN.z)?vObj.z:vObj.x, col=along*8.+.5*sk.mud; ridge=vObj.y*44.+.55*sk.grunge+.5*step(.5,fract(col*.5));
    paste=(1.-smoothstep(.2,.65,fwidth(vObj.y*44.)))*side; pc*=1.-.2*paste*(.5+.5*sin(ridge*6.2832+1.4)); pc*=1.-.12*paste*smoothstep(.9,1.,abs(fract(col)*2.-1.)); rough+=.1;
  }
  rough+=(sk.grunge-.5)*.24-tone*.1-sk.scratch*.12+white*.1;
  float e=max(vEdge*vEdge*vEdge,sid==15?.5:0.), k=wear*(.006+e*.5*smoothstep(.32,.66,macro+.22*(sk.grunge-.5))+.085*smoothstep(.6,.78,macro)*(.35+.65*up));
#ifdef INK
  k*=1.-.8*ink.a;
#endif
  chip=smoothstep(1.-k-.02,1.-k+.01,sk.chip); under=smoothstep(1.-k*1.8-.03,1.-k*1.8+.01,sk.chip);
  pc=mix(pc,pc*1.45+.02,sk.scratch*wear*.5*smoothstep(.42,.68,macro));
  float rst=smoothstep(.45,.75,sk.rust);
  if(sid==24||sid==28){
    float grain=vn(vec3(vObj.x*9.,vObj.y*62.,vObj.z*2.2)+seed), rub=smoothstep(.3,.75,vEdge), bald=wear*(.006+rub*(.045+.27*smoothstep(.42,.74,macro))), fine=skinAt(vObj*2.7+seed,oN,1.4).chip;
    pc*=.95+.08*grain; pc=mix(pc,pc*vec3(.46,.45,.42),wear*1.25*smoothstep(.52,.72,sk.scratch)*smoothstep(.36,.54,macro));
    pc=mix(pc,vec3(.085,.072,.06),.9*smoothstep(.0,.012,fine-(sid==28?.958:.972)+.03*rub));
    chip=smoothstep(1.-bald-.02,1.-bald+.01,sk.chip);
    pc=mix(pc,sid==24?vec3(.30,.195,.085)*(.55+.8*grain):vec3(.07,.055,.045)*(.6+.9*sk.grunge),chip); rough=mix(rough,.88,chip); metal=0.; chip=0.;
  }else{
  pc=mix(pc,vec3(.13,.042,.024)*(.7+.6*sk.grunge),under);
  pc=mix(pc,mix(vec3(.16,.152,.14),vec3(.1,.047,.025),rst),chip);
  rough=mix(rough,.56+.3*rst,chip); metal=mix(metal,.55*(1.-rst),chip);
  }
}else{
  rough=SM[sid].x; metal=SM[sid].y;
  pc*=.72+.5*sk.grunge+.3*tone;
  if(sid==3||sid==7||sid==8){
    float rst=smoothstep(sid==8?.2:sid==7?.42:.6,sid==8?.6:.85,sk.rust*.7+sk.grunge*.35), pol=vEdge*vEdge*(sid==7?.9:.45);
    pc=mix(pc,mix(vec3(.075,.036,.02),vec3(.19,.085,.036),sk.chip),rst*.85);
    pc=mix(pc,vec3(.4,.385,.36),pol*(1.-.5*rst));
    rough=clamp(rough+rst*.4-pol*.22+(sk.grunge-.5)*.2,.2,1.); metal*=1.-rst*.8;
  }else if(sid==4){pc=mix(pc,vec3(.075,.07,.064),.3*sk.grunge+.3*vEdge); rough-=.1*(1.-sk.grunge);}
  else if(sid==5||(sid>15&&sid<19)){pc*=.8+.45*smoothstep(.2,.8,macro); pc=mix(pc,pc*.45,cav*.6); if(sid==18) pc*=mix(vec3(.45,.5,.4),vec3(1.5,1.3,.9),smoothstep(.35,.7,sk.mud));}
  else if(sid==27){float g=vn(vec3(vEdge*30.,(vObj.x+vObj.y+vObj.z)*1.7,2.)+seed)*.6+vn(vec3(vEdge*85.,(vObj.x+vObj.y-vObj.z)*2.6,9.)+seed)*.4; pc*=mix(.5,1.3,g); pc=mix(pc,pc*vec3(.42,.36,.3),smoothstep(.62,.86,sk.grunge*.6+sk.mud*.4)*.7); rough+=.25*(g-.5);}
  else if(sid==6){pc*=mix(.62,1.25,sk.streak); pc=mix(pc,vec3(.05,.036,.022),.5*sk.grunge);}
}
float st=smoothstep(.52,.96,sk.streak)*side*smoothstep(.32,.68,macro)*float(painted);
pc*=1.-.3*st;
pc=mix(pc,pc*.3+vec3(.01,.008,.006),cav*(.3+.45*sk.grunge));
float soot=0., oil=0.;
for(int i=0;i<4;i++){if(stains[i].w>0.) soot=max(soot,blob(vHull,stains[i])*(.5+.9*sk.grunge)*(.62+.5*life.z)); else if(stains[i].w<0.) oil=max(oil,blob(vHull,stains[i])*smoothstep(.35,.65,sk.grunge));}
for(int i=4;i<6;i++) if(stains[i].w>0.) soot=max(soot,blob(vHull,stains[i])*(.95+.5*sk.grunge)*(sid==3?1.-.85*vEdge:1.));
soot=clamp(soot,0.,.94);
pc=mix(pc,pc*.4,oil*.8); rough=mix(rough,.34,oil*.7);
pc=mix(pc,vec3(.014,.0125,.0115),soot); rough=mix(rough,.95,soot); metal*=1.-soot;
float hold=glassy?.12:sid==3?.55:1., dust=clamp(life.y*dirt*1.7*hold*(up*(.12+.8*sk.grunge)*.7+haze*.75*(.3+sk.grunge)+cav*.4+mud*.8+st*.25),0.,.86)*(1.-.75*chip);
float cake=clamp(life.x*dirt*1.55*hold*(low*low*1.05+mud*1.1)-(sid==7?.45*vEdge:.12*vEdge),0.,.95), lay=sk.mud*.62+sk.grunge*.18+macro*.2;
float splash=cake>.01?smoothstep(.92-cake*1.15,1.12-cake*.75,lay)*.72:0., clod=cake>.01?smoothstep(.84-cake*.52,1.06-cake*.5,lay):0.;
vec3 earth=mix(cMud,cDust,.18+.5*smoothstep(.35,.95,sk.grunge));
pc=mix(pc,earth*(.72+.35*sk.grunge),splash); rough=mix(rough,.94,splash); metal*=1.-splash;
pc=mix(pc,cDust*(.62+.6*sk.grunge),dust); rough=mix(rough,.97,dust); metal*=1.-dust;
pc=mix(pc,mix(earth,cMud,.35)*(.58+.6*sk.mud*sk.mud+.2*sk.rust),clod*.92); rough=mix(rough,.93,clod); metal*=1.-clod;
if(burnt>0.){
  float mott=sk.grunge*.6+sk.chip*.4;
  vec3 bc=mix(vec3(.085,.035,.018),vec3(.235,.100,.043),smoothstep(.2,.8,sk.rust*.55+sk.grunge*.45));
  bc=mix(bc,bc*.42,smoothstep(.45,.9,sk.streak)*side*.8);
  float smut=smoothstep(.30,.74,.22*macro+.46*smoothstep(.5,2.1,vHull.y)+.26*sk.streak*side+.10*up+.85*blob(vHull,engine));
  bc=mix(bc,vec3(.011,.0098,.009)+.016*mott,smut*.94);
  bc=mix(bc,vec3(.21,.20,.185)*(.6+.6*mott),up*up*.42*smoothstep(.38,.82,macro*.5+sk.grunge*.5));
  pc=mix(pc,bc,burnt); rough=mix(rough,.93,burnt); metal*=1.-burnt*.85;
  if(!gl_FrontFacing) pc*=.55;
}
if(charred.w>.5){
  vec2 th=burnThrough(vHull); float age=charred.x, frame=float(sid==27||sid==8), left=th.x-age;
  if(left<0.&&frame<.5&&vHull.y>.3) discard;
  float wood=float(sid==24||sid==6||sid==27||sid==5||sid==9||(sid>15&&sid<19)), since=age-.25-2.3*length((vHull-vec3(0.,.95,-.9))*vec3(1.,.8,1.))-2.4*(sk.grunge-.5), done=smoothstep(-.5,1.1,since)*(vHull.y<.12&&wood>.5&&vHull.z>.6?.8:1.);
  float cell=abs(vn(vObj*vec3(41.,29.,41.)+seed)-.5), crack=smoothstep(.05,.01,cell)*smoothstep(.42,.7,vn(vObj*11.+seed*3.))*wood, ash=smoothstep(.5,.85,macro*.45+sk.grunge*.55)*(.25+.75*up);
  vec3 coal=mix(vec3(.0085,.0078,.0074),vec3(.030,.0275,.026),smoothstep(.3,.8,sk.grunge)*(.4+.6*vEdge))*(1.-.6*crack); coal=mix(coal,vec3(.17,.163,.155)*(.6+.5*sk.mud),ash*.5*smoothstep(12.,45.,age));
  vec3 iron=mix(vec3(.022,.021,.021),vec3(.115,.110,.106),smoothstep(.25,.85,sk.grunge*.5+sk.streak*.3+macro*.2)); iron=mix(iron,vec3(.062,.055,.062),smoothstep(.55,.8,sk.rust)*.5); iron=mix(iron,vec3(.24,.23,.215),ash*.35);
  float flakes=painted&&wood<.5?smoothstep(.62,.74,sk.mud*.55+(1.-low)*-.15+low*.2+macro*.3)*.55:0.;
  pc=mix(pc,mix(mix(iron,pc*.42,flakes),coal,wood),done); rough=mix(rough,.94,done); metal=mix(metal,(1.-wood)*.25,done);
  float lip=frame>.5?smoothstep(.72,.5,th.y)*.3*crack:smoothstep(1.9,.05,left)*step(.0,left)*step(left,900.)+smoothstep(1.015+.05*sk.grunge,1.,th.y)*step(1.,th.y)*smoothstep(8.,18.,age);
  lip*=.35+.65*smoothstep(.3,.62,vn(vObj*vec3(63.,57.,63.)+vec3(0.,airTime*.25,0.)));
  float pulse=.55+.6*vn(vec3(vHull.xy*9.,vHull.z*9.+airTime*1.3)), sweep=smoothstep(.5,.0,abs(since-.1))*wood*.6;
  totalEmissiveRadiance+=vec3(3.3,.5,.05)*(lip*lip*pulse*1.25+sweep*sk.chip+.09*crack*smoothstep(1.3,1.02,th.y)*pulse*smoothstep(6.,14.,age))*charred.y;
  if(!gl_FrontFacing) pc*=.7;
}
Scar sc=scarAt(vHull,normalize(vAo-vHull)); float torn=0.;
if(scarSet.x>.5){
  float old=max(burnt,charred.w)*.75, soft=sid>3&&sid<7||sid>15&&sid<19||sid==23?1.:0.;
  torn=max(sc.soot*.8,max(sc.flake,sc.bare));
  pc=mix(pc,vec3(.0135,.0122,.0113),sc.soot); rough=mix(rough,.95,sc.soot); metal*=1.-sc.soot;
  sc.flake*=1.-soft; sc.bare*=1.-.85*soft;
  pc=mix(pc,vec3(.105,.046,.03)*(.6+.8*sk.grunge),sc.flake*(painted?.9:.5)); rough=mix(rough,.85,sc.flake);
  pc=mix(pc,mix(vec3(.40,.385,.36)*(.55+.7*sk.scratch),vec3(.12,.06,.035),old),sc.bare); rough=mix(rough,mix(.42,.85,old),sc.bare); metal=mix(metal,.75*(1.-old),sc.bare);
  pc*=1.-.97*sc.hole; rough=mix(rough,1.,sc.hole); metal*=1.-sc.hole;
  totalEmissiveRadiance+=scarGlow(sc.heat);
}
diffuseColor.rgb=pc;`;

const PAINT_NORMAL = /* glsl */ `
{
  vec3 b=sid==1?sk.iron*.6:sid==24||sid==28?sk.plate*.16:painted?sk.plate*.34:sid==7||sid==8?sk.iron*1.1:sid==4||sid==6?sk.iron*.35:sid==5||(sid>15&&sid<19)?sk.iron*.5+sk.crust*(sid==18?2.2:.35):vec3(0.);
  if(sid==14) b+=sk.iron*1.5; if(sid==15) b+=sk.iron*.45; if(paste>0.) b.y+=paste*.42*cos(ridge*6.2832);
  if(sid==5||sid==16||sid==17){vec3 q=vObj*1500.; float f=1.-smoothstep(.4,1.6,length(fwidth(q))); if(f>0.) b+=.28*f*vec3(sin(q.x+q.z*.5),sin(q.y),sin(q.z-q.x*.5));}
  b=mix(b+(sk.iron*.5)*chip,sk.crust*1.5,clod)*(glassy?0.:1.)+burnt*sk.crust*.5+charred.w*sk.crust*.9;
  float wetness=airWet*(.3+.7*occ)*(1.-.5*warm), film=wetness*(1.-clod);
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  if(wetness>.003){
    diffuseColor.rgb*=mix(1.,mix(painted?.82:.7,.5,max(dust,clod)),wetness);
    float runs=smoothstep(.35,.75,texture(tSkin,vec3((abs(oN.x)>abs(oN.z)?vObj.z:vObj.x)*1.9,vObj.y*.5+airTime*.21,0.)).a)*side*airRain*float(!painted?0:1);
    roughnessFactor=mix(roughnessFactor,mix(painted?.3-.16*runs:roughnessFactor*.6,.5,max(dust,clod)*.8),film*.92);
    b*=1.-.5*film;
  }
  if(sid==12||sid==19){float g=1.-abs(dot(normal,normalize(vViewPosition))); diffuseColor.rgb=(sid==12?mix(vec3(.008,.024,.027),vec3(.085,.035,.1),g*g):mix(vec3(.05,.021,.009),vec3(.06,.008,.024),g))+.03*dust*cDust; roughnessFactor=.05+.4*dust; metalnessFactor=.4;}
  normal=normalize(normal+mat3(vRx,vRy,vRz)*(b-oN*dot(b,oN))*(1.-.8*sc.bare)*(gl_FrontFacing?1.:-1.)+normalMatrix*sc.tilt*(gl_FrontFacing?1.:-1.));
  if(airCover>.003){
    float lie=smoothstep(.40,.66,wn.y*.86+(sk.grunge-.5)*.3+(sk.mud-.5)*.12+(airCover-1.)*.34)*smoothstep(0.,.25,airCover)*smoothstep(.12,.55,occ)*(1.-smoothstep(.2,.7,warm))*(glassy?.25:1.)*(1.-torn)*(1.-charred.w*(1.-charred.z))*(.2+.8*smoothstep(.55,.78,macro));
#ifdef USE_INSTANCING
    lie*=.35;
#endif
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.74,.80),lie); roughnessFactor=mix(roughnessFactor,.84,lie); metalnessFactor*=1.-lie;
    normal=normalize(mix(normal,nonPerturbedNormal,lie*.7));
  }
}`;

/** One program for every painted thing: whatever differs must be a uniform, or a shader is compiled in the middle of a battle. */
export function paintMaterial(o: PaintOptions): THREE.MeshStandardMaterial {
  void loadSkin().catch(() => {});
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.roughness ?? 0.72, metalness: o.metal ?? 0.06 }), ao = o.ao ?? blankAO, l = o.livery ?? { ...CLEAN, base: o.base, camo: o.camo };
  const freq = 2.1 / l.size, list = l.pattern === 'bands' ? around : flat;
  const u = {
    cA: { value: new THREE.Color(l.base) }, cB: { value: new THREE.Color(l.camo[0]) }, cC: { value: new THREE.Color(l.camo[1]) }, cW: { value: new THREE.Color(l.washColor ?? 0xc3c6c2) },
    camo: { value: new THREE.Vector4(PATTERNS[l.pattern], freq, Math.max(l.soft * freq * 0.3, 0.004), 0) }, share: { value: new THREE.Vector2(level(list, l.cover[0]), level(list, l.cover[1])) }, wash: { value: l.wash ?? 0 },
    dirt: { value: o.dirt ?? 0.55 }, wear: { value: o.wear ?? 0.6 }, burnt: { value: 0 }, charred: { value: o.charred ?? NOT_CHARRED }, mud: { value: o.mud ?? 0 }, seed: { value: o.seed ?? new THREE.Vector3() }, life: { value: o.life ?? new THREE.Vector4(0.35, 0.4, 0, 0) },
    origin: { value: new THREE.Vector3(...(o.origin ?? [0, 0, 0])) }, engine: { value: new THREE.Vector4(...(o.engine ?? [0, -99, 0, 1])) },
    stains: { value: [...Array.from({ length: 4 }, (_, i) => new THREE.Vector4(...(o.stains?.[i] ?? [0, 0, 0, 0]))), ...(o.burns ?? NO_BURNS)] },
    aoT: { value: ao.tex }, aoMin: { value: ao.min }, aoInv: { value: ao.inv }, aoOn: { value: o.ao ? 1 : 0 }, spent: { value: o.spent ?? new THREE.Vector2() }, scars: { value: (o.scars ?? noScars).scars.value }, scarSet: { value: (o.scars ?? noScars).scarSet.value },
  };
  Object.assign(m.userData, { uniforms: u, dry: true });
  m.customProgramCacheKey = () => 'vehicle-paint-8';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { thermal: thermalUniform, tGrain: grainMap, tSkin: skinMap, uAtmo: airUniform, cMud: soil.mud, cDust: soil.dust });
    const put = (stage: 'vertexShader' | 'fragmentShader', chunk: string, text: string) => {
      const mark = `#include <${chunk}>`;
      if (!s[stage].includes(mark)) throw new Error(`three.js shader changed: ${chunk}`);
      s[stage] = s[stage].replace(mark, () => text.replace('@', mark));
    };
    put('vertexShader', 'common', `@
attribute float edge; attribute float surf; uniform vec3 origin; uniform highp uvec2 spent;
varying float vEdge; flat varying float vSurf; varying vec3 vObj; varying vec3 vObjN; varying vec3 vHull; varying vec3 vAo;
flat varying vec3 vRx; flat varying vec3 vRy; flat varying vec3 vRz;
#ifdef INK
attribute vec3 art; varying vec3 vArt;
#endif`);
    put('vertexShader', 'begin_vertex', `@
int tile=int(surf+.5)>>5;
if(tile>0&&(((tile<33?spent.x:spent.y)>>uint((tile-1)&31))&1u)==1u) transformed=vec3(0.);
vEdge=edge; vSurf=surf-32.*float(tile); vObjN=normal; vHull=position+origin; vObj=vHull; vAo=vHull+normal*.1;
mat3 toView=normalMatrix;
#ifdef USE_INSTANCING
mat3 placed=mat3(instanceMatrix);
vHull=(instanceMatrix*vec4(position,1.)).xyz; vAo=vHull+placed*normal*.1; toView=normalMatrix*placed;
vObj=position+fract(float(gl_InstanceID)*vec3(.618,.414,.732))*9.;
#endif
vRx=toView[0]; vRy=toView[1]; vRz=toView[2];
#ifdef INK
vArt=art;
#endif`);
    put('fragmentShader', 'common', `@${PAINT_PARS}`);
    put('fragmentShader', 'color_fragment', `@${PAINT_COLOR}`);
    put('fragmentShader', 'roughnessmap_fragment', 'float roughnessFactor=clamp(rough,.05,1.);');
    put('fragmentShader', 'metalnessmap_fragment', 'float metalnessFactor=clamp(metal,0.,1.);');
    put('fragmentShader', 'normal_fragment_maps', `@${PAINT_NORMAL}`);
    put('fragmentShader', 'aomap_fragment', `@
reflectedLight.indirectDiffuse*=occ; reflectedLight.indirectSpecular*=occ*occ;
reflectedLight.directDiffuse*=mix(.62,1.,occ); reflectedLight.directSpecular*=mix(.4,1.,occ);`);
    put('fragmentShader', 'opaque_fragment', `@
gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3((sid==23?2.45:sid==4||sid==7?2.22:2.)+.9*max(burnt,charred.w*charred.y)+.2*(sk.grunge-.5)+.12*oN.y+.34*warm+.6*sc.heat),thermal);`);
  };
  return m;
}

export function makeMaterials(o: PaintOptions): Record<'paint' | 'glass' | 'light', THREE.Material> {
  return {
    paint: paintMaterial(o),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b1a1c, roughness: 0.06, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.6 }),
    light: new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc36a, emissiveIntensity: 0.4, roughness: 0.3 }),
  };
}

const AO_CELL = 0.07;
export function bakeAO(list: { geo: THREE.BufferGeometry; m?: THREE.Matrix4 }[], floorY: number): AOVolume {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const soups = list.map(({ geo, m }) => {
    const p = geo.getAttribute('position').array, ix = geo.index?.array, n = ix ? ix.length : p.length / 3, e = m?.elements, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const k = (ix ? ix[i] : i) * 3, x = p[k], y = p[k + 1], z = p[k + 2];
      for (let q = 0; q < 3; q++) {
        const v = e ? e[q] * x + e[4 + q] * y + e[8 + q] * z + e[12 + q] : q === 0 ? x : q === 1 ? y : z;
        out[i * 3 + q] = v;
        if (v < lo[q]) lo[q] = v;
        if (v > hi[q]) hi[q] = v;
      }
    }
    return out;
  });
  const C = AO_CELL, REACH = 9, PAD = REACH + 1, [x0, y0, z0] = lo.map((v) => v - C * 3) as [number, number, number];
  const [nx, ny, nz] = hi.map((v, q) => Math.ceil((v - lo[q]) / C + 6)) as [number, number, number];
  const sx = nx + PAD * 2, sy = ny + PAD * 2, sz = nz + PAD * 2, solidAt = new Uint8Array(sx * sy * sz), at = (x: number, y: number, z: number) => x + PAD + sx * (y + PAD + sy * (z + PAD));
  for (const t of soups) for (let i = 0; i < t.length; i += 9) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2], ux = t[i + 3] - ax, uy = t[i + 4] - ay, uz = t[i + 5] - az, vx = t[i + 6] - ax, vy = t[i + 7] - ay, vz = t[i + 8] - az;
    const steps = Math.max(1, Math.min(80, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / (C * 0.8))));
    for (let u = 0; u <= steps; u++) for (let w = 0; w <= steps - u; w++) {
      const s = u / steps, r = w / steps;
      solidAt[at(Math.floor((ax + ux * s + vx * r - x0) / C), Math.floor((ay + uy * s + vy * r - y0) / C), Math.floor((az + uz * s + vz * r - z0) / C))] = 1;
    }
  }
  let near = solidAt;
  for (const step of [1, sx, sx * sy]) {
    const wide = new Uint8Array(near.length);
    for (let i = step * 2; i < near.length - step * 2; i++) wide[i] = near[i] | near[i - step] | near[i + step] | near[i - step * 2] | near[i + step * 2];
    near = wide;
  }
  const dirs: { d: number; dy: number; w: number }[] = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) dirs.push({ d: x + sx * (y + sy * z), dy: y, w: 1 + 0.35 * y });
  const total = dirs.reduce((s, d) => s + d.w, 0), floor = Math.floor((floorY - y0) / C);
  const open = new Float32Array(solidAt.length).fill(-1);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = at(x, y, z);
    if (solidAt[i]) continue;
    if (!near[i]) { open[i] = 0.6; continue; }
    let sum = 0;
    for (const { d, dy, w } of dirs) {
      let free = 1;
      for (let s = 1; s <= REACH; s++) {
        if (y + dy * s < floor) { free = 0.25 + 0.05 * s; break; }
        if (solidAt[i + d * s]) { free = (s - 1) / 12; break; }
      }
      sum += free * w;
    }
    open[i] = sum / total;
  }
  const around = dirs.map((d) => d.d), out = new Uint8Array(nx * ny * nz);
  for (let z = 0, o = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, o++) {
    const i = at(x, y, z), own = open[i];
    let s = own >= 0 ? own * 6 : 0, n = own >= 0 ? 6 : 0;
    for (const d of around) { const v = open[i + d]; if (v >= 0) { s += v; n++; } }
    out[o] = Math.round(255 * Math.min(1, n ? s / n : 0.2));
  }
  const tex = new THREE.Data3DTexture(out, nx, ny, nz);
  tex.format = THREE.RedFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return { tex, min: new THREE.Vector3(x0, y0, z0), inv: new THREE.Vector3(1 / (nx * C), 1 / (ny * C), 1 / (nz * C)) };
}

export interface Contact { pos: THREE.Vector3; nor: THREE.Vector3; off: number; mark: ((shape: ScarShape) => void) | null; }

export interface VehicleRig {
  readonly def: VehicleDef;
  readonly root: THREE.Group;
  update(state: VehicleState, dt: number, height?: (x: number, z: number) => number): void;
  recoil(weapon: number): void;
  setWreck(cause: string, age?: number): boolean;
  setFirstPerson(on: boolean): void;
  setOccluded(on: boolean): void;
  reset(look?: VehicleLook): boolean;
  setLook(look: VehicleLook | undefined, force?: boolean): boolean;
  enlist(crisp: boolean): void;
  rustle(dt: number): void;
  struck(state: VehicleState, at: V3, dir: V3): Contact | null;
  muzzle(weapon: number, index: number, outPos: THREE.Vector3, outDir: THREE.Vector3): void;
  dispose(): void;
}

export type PartGeo = Map<MatKey, THREE.BufferGeometry>;
export interface WheelSpot { y: number; z: number; r: number; dx?: number; }
export interface RunningGear {
  roadWheels: WheelSpot[];
  steers?: number;
  pivotZ?: number;
  sprocket?: WheelSpot;
  idler?: WheelSpot;
  rollers?: WheelSpot[];
  wheelGeo: PartGeo;
  sprocketGeo?: PartGeo;
  idlerGeo?: PartGeo;
  rollerGeo?: PartGeo;
  linkGeo?: PartGeo;
  linkPitch?: number;
  sag?: number;
  linkOffset?: number;
  extra?: { spots: WheelSpot[]; geo: PartGeo; sprung?: boolean }[];
  arms?: { spots: WheelSpot[]; geo: PartGeo; from: [y: number, z: number] }[];
  grip?: number;
}
export interface VehicleModel {
  groups: Map<RigGroup, PartGeo>;
  running?: RunningGear;
  cockpit?: PartGeo;
  materials?: (def: VehicleDef, wreck: boolean) => Record<string, THREE.Material>;
  nodes?: AnimatedNode[];
  men?: readonly Seat[];
  livery?: Scheme;
  stains?: Stain[];
  charred?: () => VehicleModel;
  reactive?: readonly string[];
  animate?: (parts: MovingParts) => (s: VehicleState, dt: number, first: boolean, height?: (x: number, z: number) => number) => void;
}
export interface MovingParts { def: VehicleDef; nodes: readonly { def: AnimatedNode; obj: THREE.Group }[]; cockpit: THREE.Group; }
export interface AnimatedNode {
  name: 'prop' | 'elevator' | 'aileron_l' | 'aileron_r' | 'rudder' | 'flap' | 'radar' | 'gear' | 'burner' | 'propdisc' | 'own' | 'flush' | 'crew';
  tag?: string;
  group: RigGroup;
  pivot: V3;
  axis: V3;
  parts: PartGeo;
  gain: number;
}
export type ModelBuilder<D extends VehicleDef = VehicleDef> = (def: D) => VehicleModel;
