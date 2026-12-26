import type { VolumeMix } from '../../../../sound/index.ts';
import type { MapId } from '../../../../core/types/ids.ts';
import type { SurfaceKind } from '../../../../core/types/events.ts';
import type { SoundStage } from './soundStage.ts';

export interface Scene { sec: number; era: 'ww2' | 'modern'; map?: MapId; weather?: string; volumes?: VolumeMix; build(s: SoundStage): void; }
export const ramp = (t: number, pts: [number, number][]) => {
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (t - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
};

export const SURFACES: readonly SurfaceKind[] = ['dirt', 'grass', 'sand', 'snow', 'ice', 'rock', 'road', 'concrete', 'brick', 'wood', 'glass', 'metal', 'water'];
