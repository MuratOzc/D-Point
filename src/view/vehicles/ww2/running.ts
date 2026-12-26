import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import { xf, type MatKey, type PartGeo, type WheelSpot } from '../kit.ts';
import { Shop } from './shop.ts';

const TAU = Math.PI * 2, HALF = Math.PI / 2;
export const part = (f: (s: Shop) => void): PartGeo => { const s = new Shop(); f(s); return s.part(); };
export const row = (n: number, z0: number, step: number, y: number, r: number, dx?: number): WheelSpot[] =>
  Array.from({ length: n }, (_, i) => ({ y, z: z0 - i * step, r, dx }));

export function teeth(s: Shop, mat: MatKey, n: number, rRoot: number, rTip: number, w: number, x: number, bore = rRoot * 0.72): void {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) for (const [t, r] of [[0.26, rRoot], [0.42, rTip], [0.66, rTip], [0.82, rRoot]] as const) {
    const a = ((i + t - 0.54) / n) * TAU + HALF;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const shape = new THREE.Shape(pts);
  shape.holes.push(new THREE.Path().absarc(0, 0, bore, 0, TAU, true));
  s.add(s.g, mat, new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false, curveSegments: 5 }), xf([x - w / 2, 0, 0], [0, HALF, 0]));
}
const rimBolts = (s: Shop, n: number, r: number, x: number, size = 0.014, mat: MatKey = 'base', phase = 0) => {
  s.spokes(n, () => { s.stud([x, r, 0], [1, 0, 0], size, size * 0.8, mat); }, phase);
};

const tyre = (s: Shop, mat: MatKey, ri: number, r: number, x0: number, x1: number, seg: number, e = 0.011) => {
  s.spin(mat, [[ri, x0], [r, x0], [r, x1 - e], [r - e, x1], [ri, x1]], seg);
};
const back = (s: Shop, mat: MatKey, pts: [number, number][], seg: number) => { s.spin(mat, [...pts].reverse(), seg); };

export function dishWheel(r: number, w: number, o: { cone: number; hub: number; bolts: number; tyre?: number; hubLen?: number; seg?: number; cap?: boolean }): PartGeo {
  return part((s) => {
    const t = o.tyre ?? 0.05, seg = o.seg ?? 28, h = w / 2, ri = r - t;
    tyre(s, 'rubber', ri, r, -h, h, seg);
    s.spin('base', [[ri + 0.002, h * 0.9], [ri - 0.012, h * 1.02], [ri - 0.034, h * 0.96], [ri - 0.04, h * 0.5], [ri * 0.62, h * 0.55 - o.cone * 0.6], [o.hub * 1.25, h * 0.55 - o.cone], [o.hub, h * 0.55 - o.cone + (o.hubLen ?? 0.05)]], seg);
    back(s, 'base', [[ri + 0.002, -h * 0.9], [ri * 0.6, -h * 0.4], [0.02, -h * 0.4]], 14);
    const cx = h * 0.55 - o.cone + (o.hubLen ?? 0.05);
    s.spin('base', o.cap === false ? [[o.hub, cx], [0, cx]] : [[o.hub, cx], [o.hub * 0.94, cx + 0.018], [o.hub * 0.55, cx + 0.034], [0, cx + 0.038]], 14);
    rimBolts(s, o.bolts, ri - 0.055, h * 0.5 - o.cone * 0.06, 0.012);
    rimBolts(s, 6, o.hub * 0.78, cx + 0.02, 0.012);
  });
}
export const innerDisc = (r: number, w: number, tyre = 0.05): PartGeo => part((s) => {
  const h = w / 2, ri = r - tyre;
  s.spin('rubber', [[r, -h], [r, h], [ri, h]], 17);
  s.spin('base', [[ri, h * 0.9], [ri * 0.4, h * 0.3]], 14);
  back(s, 'base', [[ri, -h * 0.8], [0, -h * 0.2]], 12);
});

export const t34Wheel = (r: number): PartGeo => part((s) => {
  const ri = r - 0.055;
  for (const [x0, x1, face] of [[0.05, 0.21, 1], [-0.21, -0.05, 0]] as const) {
    tyre(s, 'rubber', ri, r, x0, x1, 26, 0.014);
    s.spin('base', [[ri + 0.002, x1 - 0.004], [ri - 0.026, x1], [ri - 0.034, x1 - 0.05], [0.145, x1 - 0.075], [0.13, x1 - 0.03]], face ? 26 : 12);
    back(s, 'base', [[ri, x0 + 0.004], [0.12, x0 + 0.03], [0.05, x0 + 0.03]], 12);
  }
  s.spokes(12, () => {
    s.block('base', [0.158, 0.25, 0], [0.05, 0.2, 0.024], 'XYZz');
    s.add(s.g, 'dark', new THREE.CircleGeometry(0.036, 8).rotateY(HALF), xf([0.1545, Math.cos(Math.PI / 12) * 0.268, Math.sin(Math.PI / 12) * 0.268]));
  });
  s.spin('base', [[0.13, 0.18], [0.115, 0.2], [0.085, 0.215], [0.082, 0.235], [0.03, 0.246], [0, 0.246]], 20);
  rimBolts(s, 6, 0.1, 0.206, 0.013);
  s.spin('steel', [[0.09, -0.05], [0.09, 0.05]], 14);
});
export const t34Idler = (r: number): PartGeo => part((s) => {
  for (const [x0, x1] of [[0.06, 0.2], [-0.2, -0.06]] as const) {
    tyre(s, 'steel', r - 0.04, r, x0, x1, 26);
    s.spin('base', [[r - 0.04, x1 - 0.004], [r - 0.05, x1 - 0.03], [0.13, x1 - 0.07], [0.11, x1 - 0.02], [0, x1 - 0.015]], 24);
    back(s, 'base', [[r - 0.04, x0 + 0.01], [0.05, x0 + 0.05]], 14);
  }
  s.spokes(8, () => { s.add(s.g, 'dark', new THREE.CircleGeometry(0.036, 8).rotateY(HALF), xf([0.154, r * 0.62, 0])); });
  s.spin('base', [[0.075, 0.18], [0.07, 0.215], [0, 0.222]], 14);
  rimBolts(s, 6, 0.092, 0.182, 0.011);
});
export const t34Sprocket = (r: number): PartGeo => part((s) => {
  for (const [x0, x1] of [[0.075, 0.205], [-0.205, -0.075]] as const) {
    tyre(s, 'steel', r - 0.05, r, x0, x1, 30);
    s.spin('base', [[r - 0.05, x1 - 0.004], [r - 0.06, x1 - 0.03], [0.17, x1 - 0.06], [0.15, x1 - 0.01], [0, x1 - 0.01]], 26);
    back(s, 'base', [[r - 0.05, x0 + 0.01], [0.05, x0 + 0.03]], 16);
  }
  s.spokes(6, () => {
    s.rod('steel', [-0.1, r - 0.075, 0], [0.1, r - 0.075, 0], 0.045, 9);
    s.bolt([0.176, r - 0.075, 0], [1, 0, 0], 0.03, 0.016, 'base');
    s.slab('base', [0.155, 0.2, 0], [0.03, 0.1, 0.03], [0, 0, 0]);
  });
  s.spin('base', [[0.12, 0.19], [0.11, 0.225], [0.05, 0.24], [0, 0.24]], 16);
  rimBolts(s, 8, 0.135, 0.194, 0.012);
});

export function twinWheel(r: number, w: number, gap: number, o: { hub: number; tyre: number; bolts: number; ribs?: number; cap?: number; seg?: number; mat?: MatKey }): PartGeo {
  return part((s) => {
    const ri = r - o.tyre, seg = o.seg ?? 24, m = o.mat ?? 'base', out = gap / 2 + w;
    for (const k of [1, -1]) {
      const [x0, x1] = k > 0 ? [gap / 2, out] : [-out, -gap / 2];
      if (k < 0) {
        s.spin(o.tyre > 0 ? 'rubber' : 'steel', [[ri, x0], [r, x0], [r, x1], [ri, x1]], seg);
        back(s, m, [[ri, x0 + 0.006], [0.03, x0 + w * 0.3]], 12);
        s.spin(m, [[ri, x1 - 0.004], [o.hub, x1 - w * 0.4]], 12);
        continue;
      }
      if (o.tyre > 0) tyre(s, 'rubber', ri, r, x0, x1, seg, 0.01);
      else s.spin('steel', [[r - 0.03, x0], [r, x0 + 0.006], [r, x1 - 0.006], [r - 0.03, x1]], seg);
      s.spin(m, [[ri + 0.002, x1 - 0.004], [ri - 0.018, x1 - 0.002], [ri - 0.026, x1 - w * 0.4], [o.hub * 1.25, x1 - w * 0.5], [o.hub, x1 - w * 0.2]], seg);
      back(s, m, [[ri, x0 + 0.006], [0.03, x0 + w * 0.3]], 12);
    }
    const c = o.cap ?? 0.03, x = out - w * 0.2;
    s.spin(m, [[o.hub, x], [o.hub * 0.96, x + c * 0.7], [o.hub * 0.6, x + c], [0, x + c]], 16);
    if (o.bolts) rimBolts(s, o.bolts, o.hub * 0.76, x + c * 0.86, Math.min(0.012, o.hub * 0.14));
    if (o.ribs) s.spokes(o.ribs, () => { s.slab(m, [out - w * 0.42, (ri + o.hub) / 2, 0], [w * 0.3, ri - o.hub - 0.02, 0.016]); });
    s.spin('dark', [[o.hub * 0.8, -gap / 2], [o.hub * 0.8, gap / 2]], 10);
  });
}

export function sprocket(o: { r: number; tip: number; n: number; x: number; w: number; hub: number; spokes?: number; holes?: number; bolts?: number; cap?: number; seg?: number; out?: number }): PartGeo {
  return part((s) => {
    const seg = o.seg ?? 28, f = o.out ?? o.x + 0.02;
    for (const k of [1, -1]) teeth(s, 'steel', o.n, o.r, o.tip, o.w, k * o.x);
    s.spin('base', [[o.r * 0.9, -o.x], [o.r * 0.8, -o.x * 0.4], [o.r * 0.8, o.x * 0.4], [o.r * 0.9, o.x]], seg);
    if (o.spokes) {
      s.spin('base', [[o.r * 0.9, f - 0.02], [o.r * 0.9, f + 0.016], [o.r * 0.76, f + 0.016], [o.r * 0.76, f - 0.02]], seg);
      s.spokes(o.spokes, () => { s.block('base', [f - 0.012, o.r * 0.55, 0], [0.045, o.r * 0.6, 0.07], 'XZz'); });
      s.spin('dark', [[o.r * 0.78, f - 0.07], [0.05, f - 0.07]], seg);
    } else {
      s.spin('base', [[o.r * 0.92, f - 0.006], [o.r * 0.86, f + 0.01], [o.hub * 1.35, f - 0.05], [o.hub, f - 0.01]], seg);
      if (o.holes) s.spokes(o.holes, () => { s.add(s.g, 'dark', new THREE.CircleGeometry(0.034, 8).rotateY(HALF), xf([f - 0.012, o.r * 0.66, 0], [0, 0, 0.17])); });
    }
    const c = o.cap ?? 0.06;
    s.spin('base', [[o.hub, f - 0.05], [o.hub, f + c * 0.6], [o.hub * 0.86, f + c], [0, f + c + 0.01]], 20);
    rimBolts(s, o.bolts ?? 10, o.r * 0.84, f + 0.008, 0.013);
    rimBolts(s, 8, o.hub * 0.72, f + c * 1.02, 0.011);
    back(s, 'base', [[o.r * 0.8, -f], [0.05, -f + 0.02]], 16);
  });
}

export const swingArm = ([dy, dz]: [number, number], w = 0.09, thick = 0.1, boss = 0.085): PartGeo => part((s) => {
  const l = Math.hypot(dy, dz);
  s.slab('base', [0, -dy / 2, -dz / 2], [w, thick, l], [Math.atan2(dy, -dz), 0, 0], 0.012);
  s.rod('base', [-w * 0.75, 0, 0], [w * 0.75, 0, 0], boss, 12).rod('steel', [-w * 0.85, -dy, -dz], [w * 0.85, -dy, -dz], boss * 0.62, 10);
});

export const kvWheel = (r: number): PartGeo => part((s) => {
  for (const k of [1, -1]) {
    const [x0, x1] = k > 0 ? [0.05, 0.19] : [-0.19, -0.05];
    tyre(s, 'steel', r - 0.035, r, x0, x1, 28, 0.007);
    s.spin('base', [[r - 0.035, x1 - 0.004], [r - 0.045, x1 - 0.035], [0.13, x1 - 0.05], [0.115, x1 - 0.005], [0, x1]], k > 0 ? 26 : 14);
    back(s, 'base', [[r - 0.035, x0 + 0.006], [0.05, x0 + 0.04]], 14);
  }
  s.spokes(8, () => { s.slab('base', [0.155, 0.185, 0], [0.04, 0.13, 0.022]); });
  s.spin('base', [[0.085, 0.18], [0.08, 0.215], [0.03, 0.226], [0, 0.226]], 16);
  rimBolts(s, 6, 0.1, 0.188, 0.012);
});

export interface LinkOptions {
  w: number; pitch: number; t?: number;
  horns: number[]; hornH: number; hornW?: number;
  bars?: 'single' | 'double' | 'chevron' | 'waffle' | 'pads';
  windows?: number[];
  lugs?: number;
  spare?: boolean;
}
export const steelLink = (o: LinkOptions): PartGeo => part((s) => { spareLink(s, o); });

function horn(s: Shop, x: number, y: number, z: number, w: number, l: number, h: number): void {
  const g = new THREE.BufferGeometry(), [a, b, c, d] = [w / 2, l / 2, w * 0.22, l * 0.2], pos: number[] = [], edge: number[] = [];
  const quad = (e: number, ...v: V3[]) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); edge.push(e); } };
  quad(0.85, [a, 0, b], [a, 0, -b], [c, h, -d], [c, h, d]);
  quad(0.85, [-a, 0, -b], [-a, 0, b], [-c, h, d], [-c, h, -d]);
  quad(0.2, [-a, 0, b], [a, 0, b], [c, h, d], [-c, h, d]);
  quad(0.2, [a, 0, -b], [-a, 0, -b], [-c, h, -d], [c, h, -d]);
  quad(0.7, [-c, h, d], [c, h, d], [c, h, -d], [-c, h, -d]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  g.computeVertexNormals();
  s.add(s.g, 'track', g, xf([x, y, z]));
}
function hinge(s: Shop, w: number, p: number, t: number, lugs: number) {
  const l = w / lugs, end = (i: number): string => (i === 0 ? 'x' : i === lugs - 1 ? 'X' : '');
  for (let i = 0; i < lugs; i++) {
    const fore = i % 2 === 0;
    s.block('track', [-w / 2 + l * (i + 0.5), 0, (fore ? 0.44 : -0.45) * p], [l * 0.9, t * 1.3, p * 0.28], `Yy${fore ? 'Z' : 'z'}${end(i)}`, { Y: 0.35, y: 0.5 });
  }
  for (const k of [1, -1]) s.block('steel', [k * (w / 2 + 0.006), 0, p * 0.5], [0.02, t * 0.75, t * 0.75], k > 0 ? 'X' : 'x');
}
export function spareLink(s: Shop, o: LinkOptions): void {
  const t = o.t ?? 0.03, p = o.pitch, w = o.w, foot = { y: o.spare ? 0.15 : 1 };
  s.block('track', [0, 0, -0.01 * p], [w, t, p * 0.64], 'XxYyZz', { Y: 0.45 });
  hinge(s, w, p, t, o.lugs ?? 5);
  for (const x of o.windows ?? []) s.sheet('dark', [x, -t * 0.52, 0], w * 0.075, p * 0.34, [Math.PI, 0, 0]);
  const bar = (x: number, z: number, len: number, rot = 0, h = t * 0.95, d = p * 0.15) => { s.block('track', [x, -t / 2 - h / 2, z], [len, h, d], 'XxyZz', foot, [0, rot, 0]); };
  switch (o.bars ?? 'single') {
    case 'single':
      bar(0, 0.02 * p, w * 0.95);
      break;
    case 'double': for (const z of [0.2, -0.2]) bar(0, p * z, w * 0.95); break;
    case 'chevron':
      for (const k of [1, -1]) bar(k * w * 0.24, 0, w * 0.46, k * 0.36, t * 1.05, p * 0.17);
      break;
    case 'waffle':
      for (const z of [0.24, -0.24]) bar(0, p * z, w * 0.96, 0, t * 0.6, p * 0.1);
      for (const x of [-0.42, -0.14, 0.14, 0.42]) s.block('track', [x * w, -t * 0.75, 0], [0.022, t * 0.5, p * 0.42], 'Xxy', { y: 0.8 });
      break;
    case 'pads': break;
  }
  for (const x of o.horns) horn(s, x, t / 2, 0, o.hornW ?? 0.05, p * 0.6, o.hornH);
}
/** One instance is two plates, so `linkPitch` must be twice `pin`. Rollers of the sprocket push the horn on every second plate. */
export const t34Link = (w: number, pin: number): PartGeo => part((s) => {
  const o: LinkOptions = { w, pitch: pin, t: 0.024, horns: [], hornH: 0, bars: 'waffle' };
  s.at([0, 0, pin / 2], () => { spareLink(s, o); });
  s.at([0, 0, -pin / 2], () => { spareLink(s, { ...o, horns: [0], hornH: 0.12, hornW: 0.07 }); });
});
export const usLink = (w: number, pitch: number, chevron: boolean): PartGeo => part((s) => {
  const t = 0.042;
  for (const k of [1, -1]) {
    const out = k > 0 ? 'X' : 'x', x = k * w * 0.235;
    s.block(chevron ? 'track' : 'rubber', [x, -0.004, 0], [w * 0.4, t, pitch * 0.82], 'XxYyZz', chevron ? { Y: 0.3 } : {});
    if (chevron) s.block('track', [x, -t * 0.85, 0], [w * 0.4, t * 0.6, pitch * 0.2], 'XxyZz', { y: 1 }, [0, k * 0.42, 0]);
    s.block('steel', [k * (w / 2 - 0.02), 0, pitch * 0.5], [0.042, t * 1.2, pitch * 0.56], `${out}YyZz`, { [out]: 0.7, Y: 0.6, y: 0.8 });
    s.block('steel', [k * (w / 2 + 0.006), 0, pitch * 0.5], [0.014, 0.022, 0.03], out);
  }
  s.block('track', [0, 0, pitch * 0.5], [0.075, t, pitch * 0.6], 'XxYyZz', { Y: 0.3, y: 0.6 });
  horn(s, 0, t / 2, pitch * 0.5, 0.065, pitch * 0.5, 0.1);
});
