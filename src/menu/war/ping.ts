import type { PlayerState } from '../../core/types/state.ts';

export const pingText = (p: Pick<PlayerState, 'bot' | 'ping'>): string => (p.bot || p.ping <= 0 ? '—' : `${Math.round(p.ping)}`);
export const pingTone = (p: Pick<PlayerState, 'bot' | 'ping'>, me: boolean): 'amber' | 'them' | undefined => (me || p.bot || p.ping <= 200 ? undefined : p.ping > 350 ? 'them' : 'amber');
