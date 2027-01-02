import type { Era, MapId } from '../../core/types/ids.ts';
import { asset } from '../../core/files.ts';
import type { Quality } from '../gpu/quality.ts';

let worker: Worker | null = null;
const asked = new Set<string>();
let got = 0;
export const needs = () => ({ got, all: asked.size });
const idle = (p: string, { levels }: Quality) => (levels.textures === 'low' && /^terrain\/.*_n\./.test(p)) || (levels.distance === 'low' && p === 'houses/posters.webp');
export async function fetchNeeds(id?: MapId, era?: Era, q?: Quality): Promise<void> {
  if (!import.meta.env.PROD) return;
  const lists = await import('./needs.json').catch(() => null);
  if (!lists) return;
  const all: Partial<Record<string, string[]>> = lists.default;
  const fresh = [all.all, id && all[id], era && all[era]].flatMap((l) => l || []).filter((p) => !asked.has(p) && !(q && idle(p, q)));
  if (!fresh.length) return;
  for (const p of fresh) asked.add(p);
  if (!worker) {
    worker = new Worker(new URL('./needs.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = () => { if (++got === asked.size) { worker?.terminate(); worker = null; } };
  }
  worker.postMessage(fresh.map(asset));
}
