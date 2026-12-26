import type { RunningServer } from '../../server/index.ts';
import type { RoomOptions } from '../../server/roomTypes.ts';
import './fixed-battle.ts';

export const ROOM: RoomOptions = { id: 'test', name: 'Test', official: true, private: false, era: 'ww2', max: 8, map: 'valley', first: 'valley', origin: null, seeds: [7], warmupS: 0 };
export const roomOf = (s: RunningServer, id: string) => s.manager.lobbies.get(id)!.engine!.runner!.room;
export const simOf = (s: RunningServer, id: string) => roomOf(s, id).sim!;
