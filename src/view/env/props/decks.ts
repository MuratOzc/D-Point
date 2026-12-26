import type { V3 } from '../../../core/types/ids.ts';
import { M } from './buildings.ts';
import { hash01 } from '../plants/forest.ts';
import { Kit, mat } from './kit.ts';
import type { Site } from './registry.ts';

export function viaduct(half: V3, variant: number, seed: number, lod: number): Kit {
  const k = new Kit(), [hx, hy, hz] = half, H = hy * 2, deck = Math.min(0.42, H * 0.5), steel = M.steel(0x5b625c), asphalt = mat('concrete', 3.4, 0x6a6a68), L = hx * 2;
  k.occ = (_x, y) => (y < H - deck - 0.02 ? 0.62 : 1);
  k.box(0, H - deck / 2, 0, L, deck, hz * 2, M.concrete, { skip: 'Y' });
  if (H - deck > 0.12) for (let i = 0, n = Math.max(2, Math.round(hz / 1.5)); i < n; i++) k.box(0, (H - deck) / 2, (i / (n - 1) - 0.5) * 2 * (hz - 0.55), L, H - deck, 0.5, M.concrete, { skip: 'Y' });
  const top = variant === 2 ? mat('rock_moss', 4, 0x8d9470) : variant === 1 ? mat('rubble', 2.2, 0xb8b0a4) : variant === 3 ? M.concrete : asphalt;
  k.poly([[-hx, H, hz], [hx, H, hz], [hx, H, -hz], [-hx, H, -hz]], top);
  if (variant >= 2) return k;
  if (variant === 0) {
    for (const s of [1, -1]) {
      k.box(0, H + 0.07, s * (hz - 0.75), L, 0.14, 0.9, M.trim, { skip: 'y' });
      k.box(0, H + 0.5, s * (hz - 0.16), L, 1.0, 0.24, M.concrete, { skip: 'y' });
      k.box(0, H + 1.04, s * (hz - 0.16), L, 0.12, 0.36, M.trim);
      if (!lod) for (let x = -hx + 1.5; x < hx; x += 3) k.box(x, H + 0.5, s * (hz - 0.02), 0.34, 1.0, 0.08, M.trim, { skip: 'yz' });
    }
    if (!lod) for (let x = -hx + 1.5; x < hx - 1; x += 6) k.poly([[x, H + 0.012, 0.07], [x + 2.4, H + 0.012, 0.07], [x + 2.4, H + 0.012, -0.07], [x, H + 0.012, -0.07]], mat('plaster', 2, 0xd8d6cc));
    return k;
  }
  for (const track of hz > 3.6 ? [-1, 1] : [0]) for (const r of [-0.72, 0.72]) k.box(0, H + 0.2, track * hz * 0.45 + r, L, 0.14, 0.07, steel, { along: 0 });
  if (!lod) for (const track of hz > 3.6 ? [-1, 1] : [0]) for (let x = -hx + 0.3, i = 0; x < hx; x += 0.62, i++) k.box(x, H + 0.06, track * hz * 0.45 + (hash01(seed, i) - 0.5) * 0.06, 0.24, 0.16, 2.4, M.beam(0x5c5046), { along: 2, seed: i });
  for (const s of [1, -1]) {
    for (const y of [0.55, 1.05]) k.box(0, H + y, s * (hz - 0.12), L, 0.05, 0.05, steel, { along: 0 });
    for (let x = -hx + 0.6; x < hx; x += lod ? 4.8 : 2.4) k.box(x, H + 0.53, s * (hz - 0.12), 0.07, 1.06, 0.07, steel);
  }
  return k;
}
export function pillar(half: V3, variant: number, _seed: number, lod: number): Kit {
  const k = new Kit(), [hx, hy, hz] = half, H = hy * 2;
  if (variant === 1) {
    const steel = M.steel(0x59635b);
    for (const s of [-1, 1]) {
      k.box(0, H / 2, s * (hz - 0.25), 0.4, H, 0.4, steel);
      k.box(0, 0.3, s * (hz - 0.25), hx * 2, 1.2, 1, M.concrete);
    }
    k.box(0, H - 0.3, 0, 0.5, 0.6, hz * 2, steel, { along: 2 });
    if (!lod) for (let y = 1; y < H - 2.5; y += 3) for (const s of [-1, 1]) k.beam([0, y, s * (hz - 0.3)], [0, y + 2.8, -s * (hz - 0.3)], 0.08, 0.16, steel, { caps: false });
    return k;
  }
  k.box(0, H / 2 - 0.5, 0, hx * 1.5, H + 1, hz * 1.5, M.concrete, { skip: 'y' });
  k.box(0, H - 0.35, 0, hx * 2, 0.7, hz * 2, M.concrete);
  if (!lod) k.box(0, 0.2, 0, hx * 2, 0.8, hz * 1.5 + 0.5, M.concrete, { taper: 0.15 });
  return k;
}
export function pier(half: V3, variant: number, seed: number, lod: number, site: Site): Kit {
  const k = new Kit(), [hx, hy, hz] = half, H = hy * 2, wood = M.planks(0x8f8476), dark = M.beam(0x4c443a);
  k.occ = (_x, y) => (y < H - 0.3 ? 0.7 : 1);
  if (variant === 1) { k.box(0, H / 2, 0, hx * 2, H, hz * 2, M.concrete); for (const s of [1, -1]) k.box(0, H + 0.1, s * (hz - 0.2), hx * 2, 0.2, 0.4, M.trim, { skip: 'y' }); }
  else {
    const w = lod ? hx * 2 : 0.24;
    for (let x = -hx, i = 0; x < hx - 0.01; x += w, i++) if (lod || hash01(seed, i) > 0.02) k.box(x + w / 2, H - 0.05 + (lod ? 0 : (hash01(seed, 60 + i) - 0.5) * 0.02), 0, w * 0.94, 0.1, hz * 2, wood, { along: 2, seed: i % 23, skip: lod ? '' : 'y' });
    for (const s of [1, 0, -1]) k.box(0, H - 0.28, s * (hz - 0.3), hx * 2, 0.34, 0.24, dark, { along: 0 });
  }
  for (let x = -hx + 1; x < hx; x += 4) for (const s of [1, -1]) {
    const z = s * (hz - 0.3), bed = Math.min(site.ground(x, z), site.water) - 1.2, r = variant === 1 ? 0.4 : 0.16;
    k.tube([[x, bed, z], [x, variant === 1 || lod ? H - 0.2 : H + 0.35, z]], r, lod ? 5 : 9, variant === 1 ? M.concrete : dark);
  }
  return k;
}
