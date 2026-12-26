import type { CrewRole } from '../../core/types/armour.ts';
import type { RadioMsg } from '../../core/types/input.ts';
import type { ShellType } from '../../core/types/weapons.ts';
import type { ZoneId } from '../../core/types/ids.ts';

export type Part = 'mate' | 'hq' | 'crew';
export const VOICES = ['drill', 'east'] as const;
export type VoiceId = (typeof VOICES)[number];
export const HQ: VoiceId = 'drill';

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}
export const mateVoice = (name: string): VoiceId => VOICES[hash(name) % VOICES.length];
export const crewVoice = (seat: number, name: string, seed: number): VoiceId => VOICES[(hash(`${name}${seed}`) + seat) % VOICES.length];

export type TeamLine =
  | 'start' | `${'took' | 'lost' | 'under'}${ZoneId}` | 'artyOwn' | 'artyFoe' | 'airOwn' | 'airFoe'
  | 'winning' | 'losing' | 'fewOurs' | 'fewTheirs' | 'nukeOwn' | 'nukeFoe' | 'victory' | 'defeat';
export type CrewLine =
  | 'loaded' | 'held' | 'through' | 'kill' | 'fire' | 'track' | 'wheel' | 'barrel' | 'gunnerOut' | 'driverOut' | 'repaired' | 'missile'
  | 'outAP' | 'outAPCR' | 'outSabot' | 'outHE' | 'outHEAT' | 'outATGM' | 'towed';
export type LineId = RadioMsg | TeamLine | CrewLine;

export interface LineRule {
  rank: number;
  gap: number;
  life: number;
  topic?: string;
  by?: readonly CrewRole[];
}
const order: LineRule = { rank: 58, gap: 12, life: 4 }, answer: LineRule = { rank: 56, gap: 6, life: 3 };
const took: LineRule = { rank: 62, gap: 40, life: 6 }, lost: LineRule = { rank: 64, gap: 40, life: 6 }, under: LineRule = { rank: 52, gap: 55, life: 5, topic: 'under' };
const out: LineRule = { rank: 60, gap: 30, life: 6, by: ['loader', 'gunner', 'commander'] };

export const LINES: Readonly<Record<LineId, LineRule>> = {
  attackA: order, attackB: order, attackD: order, defendA: order, defendB: order, defendD: order, artillery: order, cover: order, follow: order, letsGo: order, retreat: order, watchMark: order, repairMe: order, towMe: order,
  yes: answer, no: answer, thanks: answer, sorry: answer, goodShot: answer,

  start: { rank: 72, gap: 60, life: 6 },
  tookA: took, tookB: took, tookD: took,
  lostA: lost, lostB: lost, lostD: lost,
  underA: under, underB: under, underD: under,
  artyOwn: { rank: 46, gap: 70, life: 4 },
  artyFoe: { rank: 88, gap: 25, life: 3 },
  airOwn: { rank: 30, gap: 150, life: 8 },
  airFoe: { rank: 50, gap: 110, life: 6 },
  winning: { rank: 36, gap: 200, life: 15, topic: 'state' },
  losing: { rank: 38, gap: 200, life: 15, topic: 'state' },
  fewOurs: { rank: 66, gap: 600, life: 15 },
  fewTheirs: { rank: 65, gap: 600, life: 15 },
  nukeOwn: { rank: 94, gap: 20, life: 8 },
  nukeFoe: { rank: 96, gap: 20, life: 8 },
  victory: { rank: 100, gap: 30, life: 20 },
  defeat: { rank: 100, gap: 30, life: 20 },

  missile: { rank: 92, gap: 9, life: 1.5, by: ['commander', 'gunner', 'driver'] },
  fire: { rank: 90, gap: 20, life: 3, by: ['driver', 'loader', 'commander', 'tailgunner'] },
  gunnerOut: { rank: 82, gap: 20, life: 5, by: ['commander', 'loader', 'driver'] },
  driverOut: { rank: 81, gap: 20, life: 5, by: ['commander', 'gunner', 'loader'] },
  barrel: { rank: 78, gap: 30, life: 5, by: ['gunner', 'commander'] },
  track: { rank: 76, gap: 30, life: 5, by: ['driver', 'commander'] },
  wheel: { rank: 76, gap: 30, life: 5, by: ['driver', 'commander'] },
  through: { rank: 70, gap: 25, life: 2.5, by: ['commander', 'loader', 'driver', 'tailgunner'] },
  kill: { rank: 68, gap: 12, life: 3, by: ['gunner', 'commander', 'loader', 'tailgunner'] },
  outAP: out, outAPCR: out, outSabot: out, outHE: out, outHEAT: out, outATGM: out,
  repaired: { rank: 57, gap: 40, life: 4, by: ['driver', 'commander'] },
  held: { rank: 54, gap: 40, life: 2, by: ['commander', 'driver', 'loader'] },
  towed: { rank: 53, gap: 60, life: 5, by: ['driver', 'commander'] },
  loaded: { rank: 24, gap: 75, life: 1, by: ['loader'] },
};

export const ROUND_OUT: Partial<Record<ShellType, CrewLine>> = {
  AP: 'outAP', APHE: 'outAP', SAP: 'outAP', APCR: 'outAPCR', APDS: 'outSabot', APFSDS: 'outSabot', HE: 'outHE', HESH: 'outHE', HEVT: 'outHE', HEAT: 'outHEAT', ATGM: 'outATGM',
};
