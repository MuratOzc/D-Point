import type { Era, MapId, VehicleId } from '../../core/types/ids.ts';
import { getDef, startsForward } from '../../content/index.ts';
import { cleanLook } from '../../content/looks.ts';
import { QUALITY } from '../../view/gpu/quality.ts';
import { isMapId, mapInfo } from '../../world/maps/list.ts';
import { weatherFrom } from '../../world/weather.ts';
import type { ViewMode } from '../hud/frame.ts';
import type { Life } from '../life.ts';
import type { Picture } from '../stage/picture.ts';
import type { Station } from '../station.ts';
import { store } from '../store.ts';
import type { Battle } from './battle.ts';
import type { Launch } from './launch.ts';

export async function autoplay(p: URLSearchParams, { battle, picture, launch, life, station }: { battle: Battle; picture: Picture; launch: Launch; life: Life; station: Station }): Promise<void> {
  battle.autoplay = picture.pace.off = true;
  if (p.has('q')) picture.quality = QUALITY[p.get('q') as keyof typeof QUALITY];
  const id = isMapId(p.get('map')) ? p.get('map') as MapId : 'valley', seed = Number(p.get('seed') ?? 7);
  store.set({
    callsign: store.get().callsign || 'Commander',
    solo: { map: id, era: (p.get('era') as Era) ?? 'ww2', sleds: p.has('sleds'), countries: p.has('countries'), difficulty: 'regular', own: Math.max(1, Number(p.get('bots') ?? 8)), foes: Number(p.get('foes') ?? p.get('bots') ?? 8), weather: 'changing', daytime: 'afternoon' },
  });
  await launch.startSolo(id, seed, weatherFrom(p.get('weather') ?? 'golden', mapInfo(id).climate, seed));
  const veh = p.get('veh') as VehicleId | null;
  if (!veh) return;
  station.startView = p.get('view') as ViewMode | null;
  const s = battle.session!;
  s.world.players.get(s.localPlayerId)!.sp = 3000;
  const err = life.spawn(veh, { point: startsForward(getDef(veh)) ? Number(p.get('point') ?? 1) : 'air', look: cleanLook({ foliage: p.get('foliage'), decal: p.get('decal') }, getDef(veh).kind) });
  if (err) console.warn(`[auto] ${err}`);
}
