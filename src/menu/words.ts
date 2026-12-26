import { keyLabel, pairLabel } from '../play/input/keys.ts';
import { either } from '../play/input/pad/layout.ts';
import type { Difficulty } from '../battle/bots/index.ts';
import type { Daytime, WeatherChoice } from '../world/weather.ts';
import type { BotFill } from '../core/types/lobby.ts';
import type { Era, MapId } from '../core/types/ids.ts';
import type { ShellType } from '../core/types/weapons.ts';

export const ERA_NAME: Record<Era, string> = { ww2: 'Second World War', modern: 'Modern' };
export const ERA_NOTE: Record<Era, string> = {
  ww2: 'Slow guns, stadia sights, thick plate. You estimate the range yourself.',
  modern: 'Stabilised guns, lasers and thermal sights. First to see usually wins.',
};
export const DIFFICULTY: { id: Difficulty; name: string; note: string }[] = [
  { id: 'cook', name: 'Cook', note: 'Gets lost and hits nothing.' },
  { id: 'recruit', name: 'Recruit', note: 'Slow, often misses the first shot.' },
  { id: 'regular', name: 'Regular', note: 'Uses cover and holds the sites.' },
  { id: 'veteran', name: 'Veteran', note: 'Aims for weak plates and flanks.' },
];
export const FILL: { id: Exclude<BotFill, 'off'>; name: string; note: string }[] = [
  { id: 'easy', name: 'Easy', note: 'They miss a lot.' },
  { id: 'mixed', name: 'Mixed', note: 'A few clumsy, one or two good.' },
  { id: 'hard', name: 'Hard', note: 'Regulars and veterans.' },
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

const TIPS: readonly (string | (() => string))[] = [
  'Hull down means only your turret shows over the crest. It is the hardest target to kill.',
  () => `Your sight stays on the range you set. Measure with ${keyLabel('range', 'ground')}, then match it with ${pairLabel('zeroUp', 'zeroDown', 'ground')}.`,
  'Turn your hull about 30 degrees off the enemy gun. Flat armour is thin armour.',
  'The small mark is where your gun points. Fire when it settles inside the ring.',
  'Fewer rounds aboard means fewer racks that can explode.',
  'If the front will not give, aim for the lower plate, the turret ring or a track.',
  'A broken track holds a tank still long enough for a friend to flank it.',
  'Stop before you shoot. A moving hull throws the gun off target.',
  'High explosive opens thin roofs and open-topped vehicles that armour piercing passes through.',
  () => `Raise the binoculars with ${keyLabel('binoculars', 'ground')} and ${either('click', `press ${keyLabel('fire', 'ground')}`)} to turn the gun to where you look. The small ring shows where it points.`,
  () => `Look at an enemy and press ${keyLabel('scout')} to mark them for your team. You earn points when a friend hits them.`,
  'Smoke blocks sight both ways. Use it to back out, then repair.',
  'Two of the three sites are enough. The other team loses tickets while you hold them.',
  'Ten kills in one battle unlock a nuclear bomber. Expect the whole enemy team to hunt it.',
  'In the air, speed is height you have not used yet. Climb before you turn.',
  'Bombs fall short of where you point. Release when the ring at the end of the line covers the target.',
  'A heat seeker follows engines. Drop flares, then turn across its path.',
  'Craters are cover. A heavy shell can dig one where you need it.',
];
export const tip = (seed: number): string => { const t = TIPS[Math.abs(Math.floor(seed)) % TIPS.length]; return typeof t === 'string' ? t : t(); };

export const ROUND_USE: Partial<Record<ShellType, string>> = {
  AP: 'little damage behind the plate', APHE: 'bursts inside', APCR: 'thick plate, up close', APDS: 'thick plate, little effect behind it', APFSDS: 'the thickest plate at any distance',
  HEAT: 'the same at any distance', HE: 'For light vehicles, open tops and buildings', HESH: 'For flat armour and buildings', HEVT: 'Bursts beside an aircraft',
};

const MAP_TIPS: Record<MapId, readonly string[]> = {
  valley: ['The hedges hide a tank from the side and stop nothing. Move after you fire.', 'Woods cover the way to both outer sites. Slower than the road, and far safer.', 'The river can be crossed at the bridges and the fords. Expect a gun on each of them.'],
  desert: ['The dry riverbed is five metres deep. It hides a tank all the way to the oasis.', 'Dunes are ready-made cover. Climb until only your turret looks over the top.', 'When the dust wall comes, close in. Long guns lose their advantage inside it.'],
  snow: ['The ice on the lake holds. The flagged thin places break under 42 tonnes and more.', 'The forest road below the mountain leads to the mine without a single open field.', 'A squall blinds both sides. Use it to change position, not to stand still.'],
  city: ['Slipways lead down into the canal. Its bed is a hidden way across the city.', 'Walls and houses give way to high explosive. Make your own way round.', 'Each team drives into Central Station through its own arch. Expect a gun behind the other one.'],
  coast: ['A tunnel runs below the castle to the beach road. It comes out behind the harbour.', 'Cranes and containers block shells. Find the gaps before the enemy does.', 'The monastery looks down over olives and vineyards. Long guns belong there.'],
};
export const mapTip = (id: MapId, seed: number): string => { const own = MAP_TIPS[id], n = Math.floor(seed); return n % 2 ? tip(n >> 1) : own[(n >> 1) % own.length]; };
