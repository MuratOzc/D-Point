import type { Bloc, Era, MapId } from '../../core/types/ids.ts';
import type { ShellType } from '../../core/types/weapons.ts';
import type { Difficulty } from '../../battle/bots/index.ts';
import type { Daytime, WeatherChoice } from '../../world/weather.ts';

export const common = {
  back: 'Back',
  apply: 'Apply',
  close: 'Close',
  done: 'Done',
  stay: 'Stay',
  leave: 'Leave',
  yes: 'Yes',
  no: 'No',
  reload: 'Reload',
  tryAgain: 'Try again',
  choose: 'Choose',
  more: 'More',
  none: 'None',
  undo: 'Undo',
  off: 'Off',
  on: 'On',
  automatic: 'Automatic',
  copied: 'Copied',
  leaveBattle: 'Leave battle',
  leaveBattleQ: 'Leave battle?',
  eras: { ww2: 'Second World War', modern: 'Modern' } satisfies Record<Era, string>,
  ww2Short: 'World War II',
  blocs: { germany: 'Germany', allies: 'Allies', nato: 'NATO', russia: 'Russia' } satisfies Record<Bloc, string>,
  sides: { blue: 'Blue', red: 'Red' },
  kinds: {
    light: 'Light tank', car: 'Armoured car', medium: 'Medium tank', heavy: 'Heavy tank',
    mbt: 'Battle tank', ifv: 'Fighting vehicle', td: 'Tank destroyer', spaa: 'Anti-aircraft',
    sled: 'Sled', fighter: 'Fighter', attacker: 'Attack aircraft', bomber: 'Bomber', helicopter: 'Helicopter',
  },
  groups: {
    light: 'Light', car: 'Light', medium: 'Medium', heavy: 'Heavy',
    mbt: 'Battle tanks', ifv: 'Fighting vehicles', td: 'Tank destroyers', spaa: 'Anti-aircraft',
    sled: 'Sleds', fighter: 'Fighters', attacker: 'Attack aircraft', bomber: 'Bombers', helicopter: 'Helicopters',
  },
  maps: {
    valley: 'Saint-Orme', desert: 'Qasr Hadid', snow: 'Hvitdal', city: 'Varnburg', coast: 'Porto Sereno',
  } satisfies Record<MapId, string>,
  zones: {
    Watermill: 'Watermill', Quarry: 'Quarry', Oasis: 'Oasis', 'Old Town': 'Old Town', Refinery: 'Refinery',
    Mine: 'Mine', Sawmill: 'Sawmill', Ironworks: 'Ironworks', 'Tram Square': 'Tram Square',
    'Central Station': 'Central Station', Harbour: 'Harbour', Piazza: 'Piazza', Monastery: 'Monastery',
    'West Road': 'West Road', 'East Road': 'East Road', 'Caravan Road': 'Caravan Road',
    'Mine Road': 'Mine Road', 'Lake Shore': 'Lake Shore', 'West Bank': 'West Bank',
    'Station Road': 'Station Road', 'Harbour Street': 'Harbour Street', 'Upper Town': 'Upper Town',
  } as Record<string, string>,
  difficulty: {
    cook: 'Cook', recruit: 'Recruit', regular: 'Regular', veteran: 'Veteran',
  } satisfies Record<Difficulty, string>,
  weather: {
    changing: 'Changing', clear: 'Clear', fair: 'Fair', overcast: 'Overcast', rain: 'Rain',
    storm: 'Storm', fog: 'Fog', snow: 'Snow', blizzard: 'Blizzard', dust: 'Dust storm',
  } satisfies Record<WeatherChoice, string>,
  daytime: {
    dawn: 'Dawn', morning: 'Morning', noon: 'Noon', afternoon: 'Afternoon', evening: 'Evening',
  } satisfies Record<Daytime, string>,
  roundShort: {
    AP: 'solid shot', APHE: 'bursts inside', SAP: 'bursts inside', APCR: 'thick plate, close',
    APDS: 'thick plate', APFSDS: 'thick plate', HEAT: 'same at any distance', HE: 'houses, light vehicles',
    HEVT: 'aircraft', HESH: 'plate and houses', MG: 'light targets', ATGM: 'thick plate, far',
  } satisfies Partial<Record<ShellType, string>>,
  shellKind: {
    AP: 'solid shot', APHE: 'bursts inside', APCR: 'tungsten core', APDS: 'sabot', APFSDS: 'long rod',
    HEAT: 'shaped charge', HE: 'high explosive', HESH: 'squash head', ATGM: 'guided missile',
    SAP: 'explosive', HEVT: 'proximity fuse', ROCKET: 'rocket', BOMB: 'bomb', GBU: 'guided bomb',
    IRAAM: 'heat seeker', NUKE: 'nuclear', MG: 'ball',
  } satisfies Record<ShellType, string>,
  percent: (n: number) => `${n} %`,
  againIn: (s: number) => `Again in ${s} s`,
  againInNum: (s: number) => `Again in ${s}`,
  pointsShort: (n: number) => `${n} points short`,
  shortNum: (n: number) => `${n} short`,
  ofTotal: (a: number, b: number) => `${a} of ${b}`,
  startsIn: (clock: string) => `Starts in ${clock}`,
  battleOver: 'Battle over',
};
