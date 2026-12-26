import { madeMap } from '../../core/files.ts';
import type { MapId } from '../../core/types/ids.ts';
import { MADE } from '../../world/made/list.ts';
import { mapFrom, type MadeFile } from '../../world/made/read.ts';
import type { GameMap } from '../../world/map.ts';
import type { MapNews } from './map.worker.ts';

type Tell = (label: string, f: number) => void;
const fetched = (id: MapId, tell: Tell) => new Promise<MadeFile>((ok, bad) => {
  const worker = new Worker(new URL('./map.worker.ts', import.meta.url), { type: 'module' }), end = () => worker.terminate();
  worker.onerror = (e) => { end(); bad(new Error(e.message || 'The map could not be loaded')); };
  worker.onmessage = ({ data }: MessageEvent<MapNews>) => {
    if ('part' in data) { tell('Downloading the map', data.part * 0.95); return; }
    end();
    if ('fault' in data) bad(new Error(data.fault)); else ok(data);
  };
  worker.postMessage(madeMap(id));
});

export async function openMap(id: MapId, tell: Tell): Promise<GameMap> {
  if (!MADE.includes(id)) return (await import('../../world/make.ts')).createMap(id, tell);
  tell('Downloading the map', 0);
  return mapFrom(await fetched(id, tell));
}
