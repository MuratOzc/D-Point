import type { MapId } from '../../../../core/types/ids.ts';
import type { Scene } from './scene.ts';
import { drive } from './vehicles.ts';

function calm(map: MapId, weather: string, shore = Infinity): Scene {
  return { sec: 24, era: 'ww2', map, weather, build(s) { s.world.phase = 'warmup'; s.shore = shore; s.stand([]); } };
}

export const PLACES: Record<string, Scene> = {
  thunder: {
    sec: 60, era: 'ww2', weather: 'overcast', build(s) {
      ([[0.5, 250, 1], [9, 700, 0.6], [20, 1500, 0.8], [33, 3000, 0.5], [36, 5500, 1]] as const).forEach(([t, d, power]) => s.at(t, () => s.event({ t: 'lightning', pos: [d * 0.7, 0, -d * 0.7], power })));
    },
  },
  valley_noon: calm('valley', 'fair@12'), valley_dusk: calm('valley', 'clear@19'), valley_stream: calm('valley', 'fair@12', 8), valley_rain: calm('valley', 'rain'), valley_storm: calm('valley', 'storm'),
  desert_noon: calm('desert', 'clear@12'), desert_dust: calm('desert', 'dust'), snow_noon: calm('snow', 'overcast@12'), snow_blizzard: calm('snow', 'blizzard'), city_noon: calm('city', 'overcast@12'), city_rain: calm('city', 'rain'),
  coast_noon: calm('coast', 'clear@12', 20), coast_far: calm('coast', 'clear@12', 250), coast_storm: calm('coast', 'storm', 40),
  storm_drive: { ...drive('t34_85'), weather: 'storm' }, storm_sight: { ...drive('t34_85', true), weather: 'storm' }, dust_sight: { ...drive('m1a2', true), map: 'desert', weather: 'dust' },
};
