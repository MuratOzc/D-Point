import type { Difficulty } from '../battle/bots/index.ts';
import type { Daytime, WeatherChoice } from '../world/weather.ts';
import type { Era } from '../core/types/ids.ts';
import type { ShellType } from '../core/types/weapons.ts';

export const ERA_NAME: Record<Era, string> = { ww2: 'Second World War', modern: 'Modern' };
export const DIFFICULTY: { id: Difficulty; name: string; note: string }[] = [
  { id: 'cook', name: 'Cook', note: 'Gets lost and hits nothing.' },
  { id: 'recruit', name: 'Recruit', note: 'Slow, often misses the first shot.' },
  { id: 'regular', name: 'Regular', note: 'Uses cover and holds the sites.' },
  { id: 'veteran', name: 'Veteran', note: 'Aims for weak plates and flanks.' },
];
export const WEATHER: { id: WeatherChoice; name: string; note: string }[] = [
  { id: 'changing', name: 'Changing', note: 'The day moves on while you fight. Storms arrive and pass.' },
  { id: 'clear', name: 'Clear', note: 'Long sight lines and hard shadows.' },
  { id: 'fair', name: 'Fair', note: 'Drifting clouds, sun and shade.' },
  { id: 'overcast', name: 'Overcast', note: 'Flat light and few shadows.' },
  { id: 'rain', name: 'Rain', note: 'Short sight lines. Good for flanking.' },
  { id: 'storm', name: 'Storm', note: 'Wind, thunder and heavy rain.' },
  { id: 'fog', name: 'Fog', note: 'You meet the enemy at close range.' },
  { id: 'snow', name: 'Snow', note: 'Soft light, tracks and short views.' },
  { id: 'blizzard', name: 'Blizzard', note: 'Almost nothing to see. Listen.' },
  { id: 'dust', name: 'Dust storm', note: 'The desert closes in. Thermal sights help.' },
];
export const DAYTIME: { id: Daytime; name: string; note: string }[] = [
  { id: 'dawn', name: 'Dawn', note: 'Low sun in the east.' },
  { id: 'morning', name: 'Morning', note: 'Clear air, long shadows.' },
  { id: 'noon', name: 'Noon', note: 'High sun.' },
  { id: 'afternoon', name: 'Afternoon', note: 'Warm light from the side.' },
  { id: 'evening', name: 'Evening', note: 'Low sun in the west. Watch the glare.' },
];

export const ROUND_USE: Partial<Record<ShellType, string>> = {
  AP: 'little damage behind the plate', APHE: 'bursts inside', APCR: 'thick plate, up close', APDS: 'thick plate, little effect behind it', APFSDS: 'the thickest plate at any distance',
  HEAT: 'the same at any distance', HE: 'For light vehicles, open tops and buildings', HESH: 'For flat armour and buildings', HEVT: 'Bursts beside an aircraft',
};

export const ROUND_SHORT: Partial<Record<ShellType, string>> = {
  AP: 'solid shot', APHE: 'bursts inside', SAP: 'bursts inside', APCR: 'thick plate, close', APDS: 'thick plate', APFSDS: 'thick plate', HEAT: 'same at any distance', HE: 'houses, light vehicles', HEVT: 'aircraft', HESH: 'plate and houses', MG: 'light targets', ATGM: 'thick plate, far',
};
