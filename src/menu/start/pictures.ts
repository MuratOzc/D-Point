import type { Era, MapId } from '../../core/types/ids.ts';
import { asset } from '../../core/files.ts';
import type { Daytime, WeatherChoice } from '../../world/weather.ts';
import { DAYTIME } from '../words.ts';

export const battlePicture = (era: Era, map: MapId): string => asset(`menu/at-${era}-${map}.webp`);
export const tilePicture = (era: Era, map: MapId): string => asset(`menu/tile-${era}-${map}.webp`);
export const loadPicture = (map: MapId): string => asset(`menu/load-${map}.webp`);
const held = new Map<MapId, HTMLImageElement>();
/** Fetched and decoded ahead: while a battle loads the page is too busy and the screen would stay black. */
export function holdPicture(map: MapId): void {
  if (held.has(map)) return;
  const im = new Image();
  held.set(map, im);
  im.src = loadPicture(map);
  im.decode().catch(() => { held.delete(map); });
}
export const skyPicture = (map: MapId, weather: WeatherChoice, daytime: Daytime): string => asset(`menu/solo/${map}-${weather === 'changing' ? 'fair' : weather}-${DAYTIME.findIndex((d) => d.id === daytime)}.webp`);
/** The sites in the pictures of `loadPicture`, counted from the middle in picture heights, up is positive. */
export const SITES: Record<MapId, readonly (readonly [letter: string, name: string, x: number, y: number])[]> = {
  valley: [['A', 'Watermill', -0.579, 0.012], ['B', 'Saint-Orme', -0.006, 0.022], ['D', 'Quarry', 0.588, 0.02]],
  desert: [['A', 'Oasis', -0.6101, -0.0814], ['B', 'Old Town', 0.0695, 0], ['D', 'Refinery', 0.5553, 0.0473]],
  snow: [['A', 'Mine', -0.6507, 0.02], ['B', 'Hvitdal', -0.0784, 0.005], ['D', 'Sawmill', 0.5133, 0]],
  city: [['A', 'Ironworks', -0.5474, -0.006], ['B', 'Tram Square', 0.0186, 0.004], ['D', 'Central Station', 0.5441, 0]],
  coast: [['A', 'Harbour', -0.474, -0.01], ['B', 'Piazza', -0.0864, 0], ['D', 'Monastery', 0.506, 0.048]],
};
