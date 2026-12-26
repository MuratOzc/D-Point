import type { Team } from '../core/types/ids.ts';

export const C = {
  paper: '#f0eadb', dim: '#cbc6b6', faint: '#98968a', hair: 'rgba(240,234,219,.17)',
  ink: '#0c100e', plate: 'rgba(12,16,14,.8)', halo: 'rgba(8,11,9,.84)',
  etch: '#11150f', rim: 'rgba(244,240,228,.62)',
  signal: '#ead94e', blue: '#74b6f7', red: '#f4584f', phosphor: '#b9f2a6', amber: '#ffd98a',
};
export const TEAM_INK: Record<Team, string> = { blue: '#1f5fa8', red: '#b0261c' };
export const teamColor = (t: Team | null): string => (t === 'blue' ? C.blue : t === 'red' ? C.red : C.paper);
