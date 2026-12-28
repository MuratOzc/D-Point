import type { BuildingShape } from '../../../world/structures/types.ts';
import { drawShape } from './draw.ts';
import { hang, type Fitting } from './fit.ts';
import { layered, type Packed } from './shell.ts';

export interface TearJob { key: number; shape: BuildingShape; fittings: readonly Fitting[]; }
export interface TearDone { key: number; packed: Packed; sound: number; }
self.onmessage = ({ data }: MessageEvent<TearJob>) => {
  hang(data.shape.name, data.fittings);
  const packed = drawShape(data.shape, 'broken').pack(), { sound } = layered(packed);
  (self as unknown as Worker).postMessage({ key: data.key, packed, sound } satisfies TearDone, Object.values(packed).map((a) => a.buffer as ArrayBuffer));
};
