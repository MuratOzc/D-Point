import type { ClutterInfo } from './clutter.ts';

export type UrbanKind = 'shard' | 'stubwall' | 'tram' | 'mast' | 'adpillar' | 'barge' | 'quaycrane' | 'steamer' | 'statue' | 'bufferstop' | 'signal' | 'rebar';
const row = (hx: number, hy: number, hz: number, crushT: number, hp: number, variants: number, solid = true): ClutterInfo => ({ half: [hx, hy, hz], crushT, hp, variants, solid });

export const URBAN: Record<UrbanKind, ClutterInfo> = {
  shard: row(3.2, 4.9, 0.3, 24, 1.1, 6),
  stubwall: row(3.2, 1.7, 0.3, 19, 0.7, 5),
  tram: row(6.7, 1.72, 1.1, Infinity, 3.5, 4),
  mast: row(0.12, 3.9, 0.12, 9, 0.35, 2, false),
  adpillar: row(0.72, 1.75, 0.72, 11, 0.4, 3),
  barge: row(10, 1.35, 2.3, Infinity, 9, 2),
  quaycrane: row(2, 5.5, 2, 48, 2.5, 1, false),
  steamer: row(8.6, 2.05, 1.45, Infinity, 9, 2),
  statue: row(2.1, 3.1, 1.25, 38, 1.6, 1),
  bufferstop: row(0.7, 0.62, 1.3, 30, 0.8, 1),
  signal: row(0.2, 3.6, 0.2, 8, 0.3, 1, false),
  rebar: row(1.9, 0.6, 1.4, 45, 2, 3),
};
