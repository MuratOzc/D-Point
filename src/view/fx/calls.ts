import type { SurfaceKind } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { FxStage } from './stage.ts';
import * as wreckage from './wreckage.ts';

export const live = { stage: null as FxStage | null };

export interface Box { x: number; y: number; z: number; half: V3; yaw: number; }

export function crumble(stuff: SurfaceKind, b: Box, dir: V3, force: number): void { if (live.stage) wreckage.crumble(live.stage, stuff, b, dir, force); }

export function thud(stuff: SurfaceKind, x: number, y: number, z: number, size: number, speed: number): void { if (live.stage) wreckage.thud(live.stage, stuff, x, y, z, size, speed); }

export function cave(stuff: SurfaceKind, b: Box, seconds: number): void { if (live.stage) wreckage.cave(live.stage, stuff, b, seconds); }

export function trickle(stuff: SurfaceKind, x: number, y: number, z: number, width: number): void { if (live.stage) wreckage.trickle(live.stage, stuff, x, y, z, width); }
