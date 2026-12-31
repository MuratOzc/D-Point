import type { LobbyInfo } from '../core/types/lobby.ts';

export const isFull = (b: LobbyInfo): boolean => b.players >= b.max;
export const leftS = (b: LobbyInfo): number => (b.asleep ? b.clock : Math.max(0, b.clock - (performance.now() - (b.heardAt ?? performance.now())) / 1000));
const FEWER_AT_SMALL = 0.3;
const worth = (b: LobbyInfo) => b.players / b.max - (b.size === 6 ? FEWER_AT_SMALL : 0) + (b.phase === 'battle' || b.asleep ? 0 : 1);
export const quickest = (list: readonly LobbyInfo[]): LobbyInfo | null => list.filter((b) => b.official && !b.sleds && !isFull(b)).reduce<LobbyInfo | null>((a, b) => (a && worth(a) >= worth(b) ? a : b), null);
