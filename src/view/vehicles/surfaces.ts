import * as THREE from 'three';

export type MatKey =
  | 'paint' | 'dark' | 'steel' | 'rubber' | 'glass' | 'canvas' | 'wood' | 'light'
  | 'cast' | 'track' | 'rust' | 'white' | 'black' | 'red' | 'lens' | 'base'
  | 'grip' | 'weld' | 'tarp' | 'tan' | 'net' | 'coat' | 'lamp' | 'redlamp' | 'zimm' | 'skin' | 'ply' | 'signal' | 'teal' | 'blond' | 'tin' | 'pipe' | 'bright' | 'drab' | 'rim';

export const SURFACES: Partial<Record<MatKey, [id: number, color: number, rough: number, metal: number]>> = {
  paint: [0, 0xffffff, 0.75, 0.1], cast: [1, 0xffffff, 0.8, 0.1], dark: [2, 0x191a18, 0.82, 0.25], steel: [3, 0x6a6760, 0.4, 0.9],
  rubber: [4, 0x1d1c1b, 0.94, 0], canvas: [5, 0x6a6546, 0.97, 0], wood: [6, 0x5a4630, 0.88, 0], track: [7, 0x3a322a, 0.62, 0.7],
  rust: [8, 0x3a261b, 0.92, 0.25], white: [9, 0xc9c6ba, 0.8, 0], black: [10, 0x1a1a1a, 0.8, 0], red: [11, 0x7c2018, 0.75, 0],
  lens: [12, 0x0c1a1e, 0.08, 0.3], base: [13, 0xffffff, 0.78, 0.08], grip: [14, 0xffffff, 0.9, 0], weld: [15, 0xffffff, 0.7, 0.1],
  tarp: [16, 0x33382a, 0.82, 0], tan: [17, 0x786845, 0.95, 0], net: [18, 0x474a30, 1, 0], coat: [19, 0x2a1408, 0.05, 0.4], lamp: [20, 0xb9b6ac, 0.12, 0.5], redlamp: [21, 0x5c0d08, 0.2, 0.1],
  zimm: [22, 0xffffff, 0.92, 0], skin: [23, 0x7d604d, 0.66, 0], ply: [24, 0xffffff, 0.86, 0], signal: [25, 0x98100b, 0.5, 0], teal: [26, 0x46635c, 0.55, 0.1], blond: [27, 0x957343, 0.5, 0], tin: [28, 0xffffff, 0.66, 0.1], pipe: [29, 0x3d2519, 0.5, 0.35], bright: [30, 0x7d7a73, 0.4, 0.75], drab: [31, 0x4a473c, 0.62, 0.2],
};
export const PAINTED: ReadonlySet<number> = new Set([0, 1, 13, 14, 15, 22, 24, 28]);
export const RIM = 0.018;
/** The paint shader folds away whatever has an edge of -1 unless a paint is chosen. */
export function rimOf(g: THREE.BufferGeometry, sign: MatKey): THREE.BufferGeometry {
  const n = g.getAttribute('position').count, fill = (v: number) => new THREE.BufferAttribute(new Float32Array(n).fill(v), 1);
  return g.setAttribute('edge', fill(-1)).setAttribute('surf', fill(SURFACES[sign === 'white' ? 'black' : 'white']![0] + 0.2));
}
export const surfaceTable = () => {
  const rows = Object.values(SURFACES).sort((a, b) => a[0] - b[0]).map((s) => { const c = new THREE.Color(s[1]); return [c.r, c.g, c.b, s[2], s[3]].map((v) => v.toFixed(4)); });
  return `const vec3 SC[${rows.length}]=vec3[${rows.length}](${rows.map((r) => `vec3(${r.slice(0, 3).join()})`).join()});
const vec2 SM[${rows.length}]=vec2[${rows.length}](${rows.map((r) => `vec2(${r.slice(3).join()})`).join()});`;
};

/** Every part and plate gets its own slight shade. Must stay below 0.5: `surf` is rounded to find the surface. */
export const toneOf = (i: number) => ((i * 0.618034) % 1) * 0.42;
