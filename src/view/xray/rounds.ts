import * as THREE from 'three';
import type { ShellDef, ShellType } from '../../core/types/weapons.ts';
import { INK } from './palette.ts';
import { at, Sketch } from './shapes.ts';

const TIP: Partial<Record<ShellType, number>> = {
  AP: 0x2f3a42, APHE: 0x8a3a2c, APCR: 0xc9cfd2, APDS: 0xc9cfd2, SAP: 0x8a3a2c, HE: 0x7d8a4a, HESH: 0x7d8a4a, HEVT: 0x7d8a4a, HEAT: 0x54666b, MG: 0xb87350,
};
const ogive = (r: number, z0: number, len: number, n = 5, blunt = 0.06): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n; out.push([r * Math.max(i === n ? 0 : blunt, Math.sqrt(1 - t * t) ** 0.9 * (1 - t * 0.18)), z0 + len * t]); }
  return out;
};

export function projectile(s: Sketch, type: ShellType, d: number, seg = 14): void {
  const r = d / 2, from = s.geos.length;
  const band = (z: number) => { s.turned(INK.copper, [[r, z - 0.12 * d], [r * 1.05, z - 0.1 * d], [r * 1.05, z + 0.1 * d], [r, z + 0.12 * d]], undefined, seg); };
  switch (type) {
    case 'APFSDS': {
      const rr = r * 0.42, L = d * 6.4;
      s.turned(INK.shot, [[0, -L / 2], [rr, -L / 2], [rr, L / 2 - d * 0.9]], undefined, 10);
      s.turned(0xc9cfd2, [[rr, L / 2 - d * 0.9], [rr * 0.55, L / 2 - d * 0.3], [0, L / 2]], undefined, 10);
      for (let i = 0; i < 6; i++) s.add(INK.steel, new THREE.BoxGeometry(d * 0.62, d * 0.045, d * 0.9).translate(d * 0.42, 0, -L / 2 + d * 0.5), at([0, 0, 0], [0, 0, (i * Math.PI) / 3]));
      break;
    }
    case 'HEAT': {
      const b: [number, number][] = [[0, -1.5 * d], [r * 0.7, -1.5 * d], [r, -1.1 * d], [r, 0.7 * d], [r * 0.85, 0.95 * d], [r * 0.38, 1.05 * d], [r * 0.34, 1.75 * d], [r * 0.2, 1.9 * d], [0, 1.9 * d]];
      s.turned(INK.shot, b, undefined, seg);
      for (let i = 0; i < 6; i++) s.add(INK.steel, new THREE.BoxGeometry(d * 0.42, d * 0.05, d * 0.7).translate(d * 0.36, 0, -1.65 * d), at([0, 0, 0], [0, 0, (i * Math.PI) / 3]));
      band(-0.7 * d);
      break;
    }
    case 'ATGM': case 'ROCKET': case 'IRAAM': {
      const L = d * (type === 'IRAAM' ? 16 : 7.5);
      s.turned(0xb9bfb8, [[0, -L / 2], [r * 0.8, -L / 2], [r, -L / 2 + 0.3 * d], [r, L / 2 - 1.4 * d]], undefined, seg);
      s.turned(type === 'IRAAM' ? INK.lens : TIP.HEAT!, ogive(r, L / 2 - 1.4 * d, 1.4 * d), undefined, seg);
      for (let i = 0; i < 4; i++) {
        s.add(INK.steel, new THREE.BoxGeometry(d * 0.9, d * 0.06, d * 1.0).translate(d * 0.8, 0, -L / 2 + d * 0.7), at([0, 0, 0], [0, 0, (i * Math.PI) / 2 + Math.PI / 4]));
        if (type !== 'ROCKET') s.add(INK.steel, new THREE.BoxGeometry(d * 0.6, d * 0.05, d * 0.6).translate(d * 0.7, 0, L * 0.18), at([0, 0, 0], [0, 0, (i * Math.PI) / 2 + Math.PI / 4]));
      }
      break;
    }
    case 'BOMB': case 'GBU': case 'NUKE': {
      const L = d * 3.6;
      s.turned(0x7d8a4a, [[0, -L * 0.42], [r * 0.35, -L * 0.42], [r * 0.8, -L * 0.18], [r, 0.02 * L], [r, 0.2 * L], [r * 0.86, 0.36 * L], [r * 0.5, 0.46 * L], [0, 0.5 * L]], undefined, seg);
      s.turned(0xe0c04a, [[r * 1.01, 0.2 * L], [r * 1.0, 0.24 * L]], undefined, seg);
      for (let i = 0; i < 4; i++) s.add(0x67733f, new THREE.BoxGeometry(d * 0.75, d * 0.03, d * 0.8).translate(d * 0.4, 0, -L * 0.42), at([0, 0, 0], [0, 0, (i * Math.PI) / 2 + Math.PI / 4]));
      break;
    }
    default: {
      const nose = type === 'HE' || type === 'HEVT' ? 1.5 : type === 'HESH' ? 0.9 : type === 'APCR' || type === 'APDS' ? 1.7 : 1.35;
      const body = type === 'HE' || type === 'HEVT' || type === 'HESH' ? 1.9 : 1.45;
      s.turned(INK.shot, [[0, -body * d], [r * 0.86, -body * d], [r, -(body - 0.25) * d], [r, 0]], undefined, seg);
      s.turned(TIP[type] ?? 0x2f3a42, ogive(r, 0, nose * d, 6, type === 'HESH' ? 0.4 : 0.05), undefined, seg);
      band(-(body - 0.5) * d);
    }
  }
  s.centre(from);
}

export function cartridge(s: Sketch, shell: ShellDef | null, d: number, L: number, m: THREE.Matrix4, seg = 9): void {
  const r = d / 2, neck = r * 0.72, type = shell?.type ?? 'AP';
  const nose = Math.min(L * 0.3, neck * 5), shoulder = L / 2 - nose - L * 0.08;
  s.turned(INK.brass, [[0, -L / 2], [r * 1.06, -L / 2], [r * 1.06, -L / 2 + L * 0.02], [r, -L / 2 + L * 0.03], [r * 0.94, shoulder - L * 0.05], [neck, shoulder], [neck, L / 2 - nose]], m.clone(), seg);
  s.turned(TIP[type] ?? INK.shot, ogive(neck * 0.98, L / 2 - nose, nose, 4), m.clone(), seg);
}
