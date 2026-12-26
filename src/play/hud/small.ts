import type { Guidance } from './approach.ts';
import type { Slot } from './bar.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import type { Hint } from './hint.ts';
import type { MapCursor } from './map/mapCursor.ts';
import type { Pen } from './pen.ts';
import type { Pictures } from './pictures.ts';

export interface Told { slots: readonly Slot[]; pictures: Pictures; feeds: Feeds; home: Guidance | null; hint: Hint | null; cursor: MapCursor; }
export interface Room {
  kills: number;
  chat: { x: number; y: number };
  loss: { x: number; top: number; wide: number };
  sites: { side: number; top: number };
  floor: number;
  hint: number;
  edge: { left: number; right: number };
  fps: { x: number; y: number };
}
export interface SmallScreen {
  room: Room;
  draw(p: Pen, f: HudFrame, told: Told): void;
}
