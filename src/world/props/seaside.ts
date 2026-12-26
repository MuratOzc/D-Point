import type { ClutterInfo } from './clutter.ts';

export type SeasideKind = 'container' | 'ship' | 'trawler' | 'quayside' | 'tetrapod' | 'lander' | 'terrace' | 'tunnel' | 'cabin' | 'parasol' | 'bollard' | 'buoy';

const row = (hx: number, hy: number, hz: number, crushT: number, hp: number, variants: number, solid = true): ClutterInfo => ({ half: [hx, hy, hz], crushT, hp, variants, solid });
export const SEASIDE: Record<Exclude<SeasideKind, 'ship' | 'tunnel'>, ClutterInfo> = {
  container: row(3.05, 1.3, 1.22, Infinity, 5, 7),
  trawler: row(6.4, 2.7, 2, Infinity, 3, 4),
  quayside: row(6, 0.23, 0.42, Infinity, 14, 3),
  tetrapod: row(1.5, 1.35, 1.5, Infinity, 16, 3),
  lander: row(5.6, 1.35, 1.75, Infinity, 7, 3),
  terrace: row(5, 1.7, 0.4, 45, 1.8, 4),
  cabin: row(1.0, 1.25, 1.1, 5, 0.15, 4),
  parasol: row(1.0, 1.2, 1.0, 1, 0.05, 4, false),
  bollard: row(0.3, 0.32, 0.3, Infinity, 4, 1),
  buoy: row(1.1, 1.9, 1.1, Infinity, 1, 2),
};
