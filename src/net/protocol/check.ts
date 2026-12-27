import { clamp } from '../../core/math.ts';
import { RADIO_MSGS, type PlayerAction } from '../../core/types/input.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import type { BotFill } from '../../core/types/lobby.ts';
import { AIR_IDS, GROUND_IDS, getDef } from '../../content/index.ts';
import { cleanLook } from '../../content/looks.ts';
import { isMapId } from '../../world/maps/list.ts';
import type { Wish } from '../sides.ts';
import { MIN_PLAYERS, MAX_PLAYERS, NAME_LEN, LOBBY_NAME_LEN, CHAT_LEN, type ClientMsg } from './messages.ts';

const JUNK = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu;
export const cleanText = (v: unknown, max: number): string => {
  if (typeof v !== 'string') return '';
  const s = v.slice(0, max * 8).normalize('NFKC').replace(/[\r\n\t]/g, ' ').replace(JUNK, '').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, max).join('').trim();
};
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const int = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b ? v : null);
const num = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : null);
const RADIO = new Set<string>(RADIO_MSGS);
const VEHICLES = new Set<string>([...GROUND_IDS.ww2, ...GROUND_IDS.modern, ...AIR_IDS.ww2, ...AIR_IDS.modern]);
export const CRUSH_MAX = 64;
const LOBBY_ID = /^[\w-]{1,24}$/, PLAYER_ID = /^p\d{1,9}$/;
export interface InviteLink { lobby: string; by: string | null; }
export function invitedTo(search: string): InviteLink | null {
  const q = new URLSearchParams(search), lobby = q.get('join'), by = q.get('by');
  return lobby && LOBBY_ID.test(lobby) ? { lobby, by: by && PLAYER_ID.test(by) ? by : null } : null;
}
export const inviteQuery = (l: InviteLink): string => `/?join=${l.lobby}${l.by ? `&by=${l.by}` : ''}`;
const wish = (v: unknown): Wish => (v === 'blue' || v === 'red' ? v : 'auto');
const FILLS: readonly BotFill[] = ['off', 'easy', 'mixed', 'hard'];
const BARE = new Set(['repair', 'extinguish', 'smoke', 'range', 'flares', 'gear', 'flaps', 'tow', 'lock', 'bail']);

export function parseAction(v: unknown): PlayerAction | null {
  const a = obj(v);
  if (!a || typeof a.type !== 'string') return null;
  if (BARE.has(a.type)) return { type: a.type } as PlayerAction;
  switch (a.type) {
    case 'selectWeapon': { const weapon = int(a.weapon, 0, 31); return weapon === null ? null : { type: 'selectWeapon', weapon }; }
    case 'salvo': { const weapon = int(a.weapon, 0, 31), count = int(a.count, 1, 200); return weapon === null || count === null ? null : { type: 'salvo', weapon, count }; }
    case 'selectAmmo': { const weapon = int(a.weapon, 0, 31), ammo = int(a.ammo, 0, 15); return weapon === null || ammo === null ? null : { type: 'selectAmmo', weapon, ammo }; }
    case 'scout': { const targetId = int(a.targetId, 0, 1e9); return targetId === null ? null : { type: 'scout', targetId }; }
    case 'artillery': case 'ping': { const x = num(a.x, -2e4, 2e4), z = num(a.z, -2e4, 2e4); return x === null || z === null ? null : { type: a.type, x, z }; }
    case 'radio': return typeof a.msg === 'string' && RADIO.has(a.msg) ? ({ type: 'radio', msg: a.msg } as PlayerAction) : null;
    case 'chat': { const text = cleanText(a.text, CHAT_LEN); return text ? { type: 'chat', text, teamOnly: a.teamOnly === true } : null; }
    default: return null;
  }
}
export function parseClientMsg(raw: string): ClientMsg | null {
  let j: unknown;
  try { j = JSON.parse(raw); } catch { return null; }
  const m = obj(j);
  if (!m) return null;
  switch (m.t) {
    case 'hello': return { t: 'hello', v: int(m.v, 0, 1e6) ?? -1, data: num(m.data, 0, 2 ** 32) ?? -1, name: cleanText(m.name, NAME_LEN), who: typeof m.who === 'string' && /^[\w-]{16,40}$/.test(m.who) ? m.who : null };
    case 'name': return { t: 'name', name: cleanText(m.name, NAME_LEN) };
    case 'list': return { t: 'list' };
    case 'leave': return { t: 'leave' };
    case 'join': {
      if (typeof m.lobby !== 'string' || !LOBBY_ID.test(m.lobby)) return null;
      return { t: 'join', lobby: m.lobby, token: typeof m.token === 'string' && /^[\w-]{16,64}$/.test(m.token) ? m.token : null, side: wish(m.side), by: typeof m.by === 'string' && PLAYER_ID.test(m.by) ? m.by : null };
    }
    case 'create': {
      if ((m.era !== 'ww2' && m.era !== 'modern') || (m.map !== null && !isMapId(m.map))) return null;
      const max = num(m.max, -1e6, 1e6);
      return max === null ? null : { t: 'create', name: cleanText(m.name, LOBBY_NAME_LEN), era: m.sleds === true ? 'ww2' : m.era, ...(m.sleds === true && { sleds: true }), ...(m.countries === true && { countries: true }), max: clamp(Math.round(max), MIN_PLAYERS, MAX_PLAYERS), map: m.map, private: m.private === true, bots: FILLS.includes(m.bots as BotFill) ? (m.bots as BotFill) : 'mixed' };
    }
    case 'side': return { t: 'side', side: wish(m.side) };
    case 'take': { const req = int(m.req, 0, 1e9), vehicle = int(m.vehicle, 1, 2 ** 24); return req === null || vehicle === null ? null : { t: 'take', req, vehicle }; }
    case 'ride': { const vehicle = m.vehicle === null ? null : int(m.vehicle, 1, 2 ** 24); return vehicle === null && m.vehicle !== null ? null : { t: 'ride', vehicle }; }
    case 'kick': return typeof m.player === 'string' && PLAYER_ID.test(m.player) ? { t: 'kick', player: m.player } : null;
    case 'vote': return isMapId(m.map) ? { t: 'vote', map: m.map } : null;
    case 'here': { const match = int(m.match, 0, 1e9); return match === null ? null : { t: 'here', match }; }
    case 'ready': { const match = int(m.match, 0, 1e9); return match === null ? null : { t: 'ready', match, ...(typeof m.map === 'string' && { map: m.map.slice(0, 40) }) }; }
    case 'spawn': {
      const o = obj(m.opts), req = int(m.req, 0, 1e9);
      if (!o || req === null || typeof m.def !== 'string' || !VEHICLES.has(m.def)) return null;
      const point = o.point === 'air' || o.point === 'runway' ? o.point : int(o.point, 0, 2);
      const ammo = Array.isArray(o.ammo) && o.ammo.length <= 8 ? o.ammo.map((n) => int(n, 0, 1e5)) : undefined;
      if (point === null || (o.ammo !== undefined && !ammo) || ammo?.includes(null)) return null;
      return { t: 'spawn', req, def: m.def as VehicleId, opts: { point, ...(ammo ? { ammo: ammo as number[] } : {}), ...(o.stores === 'guns' ? { stores: 'guns' } : {}), ...(o.nuke === true ? { nuke: true } : {}), ...(o.look ? { look: cleanLook(o.look, getDef(m.def as VehicleId)) } : {}) } };
    }
    case 'act': { const a = parseAction(m.a); return a && { t: 'act', a }; }
    case 'crush': {
      const ids = Array.isArray(m.ids) && m.ids.length <= CRUSH_MAX ? m.ids.map((n) => int(n, 0, 1e6)) : [];
      return ids.length && !ids.includes(null) ? { t: 'crush', ids: ids as number[] } : null;
    }
    default: return null;
  }
}
