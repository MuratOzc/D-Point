import { en } from '../../words/en/index.ts';

type Told = keyof typeof en.graphics.told;
const SCENE: ReadonlySet<string> = new Set<Told>(['textures', 'distance', 'grass', 'shadows', 'clouds', 'effects', 'debris']);
/** A battle has to build its scene anew for it. */
export const needsScene = (k: Told): boolean => SCENE.has(k);
export const isTold = (k: string): k is Told => k in en.graphics.told;
