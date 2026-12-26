import type { ActionId } from './keys.ts';

export const touching = { on: false, leave: () => {} };
export const onPhone = (): boolean => document.documentElement.hasAttribute('data-touch') && innerHeight <= 520;
export const codeFor = (id: ActionId): string => `@${id}`;
export const SPOKEN: Partial<Record<ActionId, string>> = {
  powerUp: 'Throttle up', powerDown: 'Throttle down', landingGear: 'Gear', flaps: 'Flaps', drop: 'Launch', flares: 'Flares', repair: 'Repair', extinguish: 'Extinguisher', smoke: 'Smoke', bail: 'Leave', sight: 'Sight',
  round1: 'Round 1', round2: 'Round 2', round3: 'Round 3', round4: 'Round 4', artillery: 'Artillery', range: 'Distance', lock: 'Lock', fire: 'Fire', map: 'Map',
};
