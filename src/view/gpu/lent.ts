import type * as THREE from 'three';
import { gpu } from '../xray/gpu.ts';
import { drop } from './drop.ts';

/** Pictures that the battle and the hangar both draw, each on a graphics context of its own: they leave the page once the battle has sent them, and `recall` reads them again for the hangar. */
interface Loan { read: () => Promise<void>; state: 'here' | 'gone' | 'back'; coming: Promise<void> | null; }
const loans = new Map<THREE.Texture, Loan>();

const sent = (r: THREE.WebGLRenderer, t: THREE.Texture) => r.properties.has(t) && (r.properties.get(t) as { __version?: number }).__version === t.version;

export function lend(t: THREE.Texture, read: () => Promise<void>): void { loans.set(t, { read, state: 'here', coming: null }); }

/** For a picture that another one replaces. */
export function forget(t: THREE.Texture): void {
  if (loans.delete(t)) (t.image as ImageBitmap | null)?.close?.();
  t.dispose();
}

export function settle(r: THREE.WebGLRenderer): void {
  for (const [t, l] of loans) {
    if (l.state === 'gone' || !sent(r, t) || (l.state === 'back' && !sent(gpu(), t))) continue;
    const image = t.image as ImageBitmap & { data?: unknown };
    image.close?.();
    if ('data' in image) { drop(image.data as ArrayBufferView | null); image.data = null; } else t.image = null;
    l.state = 'gone';
  }
}

export async function recall(list: Iterable<THREE.Texture>): Promise<void> {
  await Promise.all([...list].map((t) => {
    const l = loans.get(t);
    if (l?.state !== 'gone' || sent(gpu(), t)) return null;
    return l.coming ??= l.read().then(() => { l.state = 'back'; }).finally(() => { l.coming = null; });
  }));
}
