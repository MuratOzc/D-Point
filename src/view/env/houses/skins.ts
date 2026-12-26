import type * as THREE from 'three';
import { picture } from '../../gpu/assets.ts';
import { squeeze, squeezed, type Fill } from '../../gpu/squeeze.ts';
import type { HouseUniforms } from './material.ts';
import { LAYER_NAMES, SKINS } from './surfaces.ts';

export class Skins {
  private maps: { color: THREE.CompressedArrayTexture; normal: THREE.CompressedArrayTexture; at: number[] } | null = null;
  private fills: Fill[] = [];
  load(size: number, worn: ReadonlySet<number>) {
    const used = LAYER_NAMES.filter((n, i) => !SKINS.has(n) || worn.has(i)), color = squeezed(size, used.length, true), normal = squeezed(size / 2, used.length, false);
    this.maps = { color, normal, at: LAYER_NAMES.map((l) => Math.max(0, used.indexOf(l))) };
    return Promise.all(used.flatMap((n, layer) => [
      picture(`houses/${n}.webp`, size, true).then((p) => ({ picture: p, to: color, layer })),
      picture(`houses/${n}_n.webp`, size / 2, true).then((p) => ({ picture: p, to: normal, layer })),
    ])).then((f) => { this.fills = f; }, (e: unknown) => { console.warn('house textures unavailable', e); });
  }
  upload(r: THREE.WebGLRenderer, u: HouseUniforms) {
    if (!this.fills.length || !this.maps) return;
    squeeze(r, this.fills);
    this.fills = [];
    for (const t of [u.tSur, u.tSurN]) t.value.dispose();
    u.tSur.value = this.maps.color;
    u.tSurN.value = this.maps.normal;
    u.uAt.value = this.maps.at;
  }
  dispose() {
    this.maps?.color.dispose(); this.maps?.normal.dispose();
    for (const f of this.fills) f.picture.close();
  }
}
