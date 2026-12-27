import type { Team } from '../core/types/ids.ts';

export const C = {
  paper: '#f4f1ea', dim: '#c3c6c0', faint: '#8d918d', hair: 'rgba(244,241,234,.17)',
  ink: '#0e1113', plate: 'rgba(14,17,19,.76)', halo: 'rgba(14,17,19,.6)',
  etch: '#11150f', rim: 'rgba(244,240,228,.62)',
  signal: '#ead94e', blue: '#5cadff', red: '#ff6a5c', phosphor: '#b9f2a6', amber: '#ffa347',
};
export const TEAM_INK: Record<Team, string> = { blue: '#1f5fa8', red: '#b0261c' };
export const side: { us: Team } = { us: 'blue' };
export const teamColor = (t: Team | null): string => (t === null ? C.paper : t === side.us ? C.blue : C.red);
export const teamInk = (t: Team): string => TEAM_INK[t === side.us ? 'blue' : 'red'];
