import type * as THREE from 'three';
import { picture } from '../../gpu/assets.ts';
import type { Pieces } from '../../gpu/pieces.ts';
import { squeezed, squeezing, type Fill } from '../../gpu/squeeze.ts';
import type { HouseUniforms } from './material.ts';
import { LAYER_NAMES, SKINS } from './surfaces.ts';

export class Skins {
  private maps: { color: THREE.CompressedArrayTexture; normal: THREE.CompressedArrayTexture | null; at: number[] } | null = null;
  private fills: Fill[] = [];
  /** Without `bumpy` the normals stay away: the shaders of Low (HD_LITE) never read them. */
  load(size: number, worn: ReadonlySet<number>, bumpy: boolean) {
    const used = LAYER_NAMES.filter((n, i) => !SKINS.has(n) || worn.has(i)), color = squeezed(size, used.length, true), normal = bumpy ? squeezed(size / 2, used.length, false) : null;
    this.maps = { color, normal, at: LAYER_NAMES.map((l) => Math.max(0, used.indexOf(l))) };
    return Promise.all(used.flatMap((n, layer) => [
      picture(`houses/${n}.webp`, size, true).then((p) => ({ picture: p, to: color, layer })),
      ...(normal ? [picture(`houses/${n}_n.webp`, size / 2, true).then((p) => ({ picture: p, to: normal, layer }))] : []),
    ])).then((f) => { this.fills = f; }, (e: unknown) => { console.warn('house textures unavailable', e); });
  }
  *uploads(r: THREE.WebGLRenderer, u: HouseUniforms): Pieces<void> {
    if (!this.fills.length || !this.maps) return;
    yield* squeezing(r, this.fills);
    for (const [to, map] of [[u.tSur, this.maps.color], [u.tSurN, this.maps.normal]] as const) if (map) { to.value.dispose(); to.value = map; }
    u.uAt.value = this.maps.at;
  }
  dispose() {
    this.maps?.color.dispose(); this.maps?.normal?.dispose();
    for (const f of this.fills) f.picture.close();
  }
}
