import type { Era, MapId } from '../../core/types/ids.ts';
import { asset } from '../../core/files.ts';
import { handheld } from '../../core/handheld.ts';
import type { Daytime, WeatherChoice } from '../../world/weather.ts';
import { DAYTIME } from '../words.ts';

const WIDE = 64 / 27, SMALL_PX = 1200;
export function backdrop(name: string): string {
  const px = Math.max(innerHeight, innerWidth / WIDE) * devicePixelRatio;
  return asset(!handheld() && px > SMALL_PX ? `menu/big/${name}.avif` : `menu/${name}.webp`);
}
export const battlePicture = (era: Era, map: MapId): string => backdrop(`at-${era}-${map}`);
export const tilePicture = (era: Era, map: MapId): string => asset(`menu/tile-${era}-${map}.webp`);
export const loadPicture = (map: MapId): string => backdrop(`load-${map}`);
const held = new Map<MapId, HTMLImageElement>();
/** Fetched and decoded ahead: while a battle loads the page is too busy and the screen would stay black. */
export function holdPicture(map: MapId): void {
  if (held.has(map)) return;
  const im = new Image();
  held.set(map, im);
  im.src = loadPicture(map);
  im.decode().catch(() => { held.delete(map); });
}
const sky = (map: MapId, weather: WeatherChoice, daytime: Daytime): string => `solo/${map}-${weather === 'changing' ? 'fair' : weather}-${DAYTIME.indexOf(daytime)}`;
export const skyPicture = (map: MapId, weather: WeatherChoice, daytime: Daytime): string => backdrop(sky(map, weather, daytime));
export const mapPicture = (map: MapId, daytime: Daytime): string => asset(`menu/${sky(map, 'clear', daytime)}.webp`);
const SCENIC: Record<MapId, Daytime> = { valley: 'morning', coast: 'morning', desert: 'afternoon', snow: 'afternoon', city: 'afternoon' };
export const scenicPicture = (map: MapId): string => skyPicture(map, 'clear', SCENIC[map]);
export const scenicTile = (map: MapId): string => mapPicture(map, SCENIC[map]);
type Marks = readonly (readonly [letter: string, name: string, x: number, y: number])[];
/** The sites in the pictures of `loadPicture`, counted from the middle in picture heights, up is positive. */
export const SITES: Record<MapId, Marks> = {
  valley: [['A', 'Watermill', -0.579, 0.012], ['B', 'Saint-Orme', -0.006, 0.022], ['D', 'Quarry', 0.588, 0.02]],
  desert: [['A', 'Oasis', -0.6101, -0.0814], ['B', 'Old Town', 0.0695, 0], ['D', 'Refinery', 0.5553, 0.0473]],
  snow: [['A', 'Mine', -0.6507, 0.02], ['B', 'Hvitdal', -0.0784, 0.005], ['D', 'Sawmill', 0.5133, 0]],
  city: [['A', 'Ironworks', -0.5474, -0.006], ['B', 'Tram Square', 0.0186, 0.004], ['D', 'Central Station', 0.5441, 0]],
  coast: [['A', 'Harbour', -0.474, -0.01], ['B', 'Piazza', -0.0864, 0], ['D', 'Monastery', 0.506, 0.048]],
};
export const SMALL_SITES: Record<MapId, Marks> = {
  valley: [['A', 'West Road', -0.2155, 0.018], ['B', 'Saint-Orme', -0.006, 0.022], ['D', 'East Road', 0.2128, 0.018]],
  desert: [['A', 'Caravan Road', -0.174, -0.017], ['B', 'Old Town', 0.0695, 0], ['D', 'East Road', 0.255, -0.008]],
  snow: [['A', 'Mine Road', -0.2837, 0.005], ['B', 'Hvitdal', -0.0784, 0.005], ['D', 'Lake Shore', 0.1173, -0.005]],
  city: [['A', 'West Bank', -0.316, 0], ['B', 'Tram Square', 0.0186, 0.004], ['D', 'Station Road', 0.355, 0]],
  coast: [['A', 'Harbour Street', -0.2795, -0.005], ['B', 'Piazza', -0.0864, 0], ['D', 'Upper Town', 0.1228, 0.01]],
};
