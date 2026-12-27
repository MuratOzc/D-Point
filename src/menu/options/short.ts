import type { ActionId } from '../../play/input/keys.ts';

/** What an action is called where there is little room; the second word is for helicopters. */
export const SHORT: Partial<Record<ActionId, string | [string, string]>> = {
  forward: 'Drive', left: 'Steer', gearUp: 'Cruise faster', gearDown: 'Cruise slower', tow: 'Tow', powerUp: ['Power', 'Climb, sink'], rollLeft: ['Roll', 'Slide'], rudderLeft: ['Rudder', 'Turn'], noseUp: ['Nose', 'Fly ahead'], flaps: ['Flaps', 'Hover'], landingGear: ['Landing gear', ''],
  fire: 'Fire', mg: 'Machine guns', sight: 'Sight', magnify: 'Magnify', range: 'Distance', zeroUp: 'Sight farther', zeroDown: 'Sight nearer', round1: 'Round 1', round2: 'Round 2', round3: 'Round 3', round4: 'Round 4', switchWeapon: 'Next weapon', thermal: 'Thermal',
  drop: 'Drop, launch', store1: 'Weapon 1', store2: 'Weapon 2', store3: ['Weapon 3', ''], store4: ['Weapon 4', ''], store5: ['Weapon 5', ''], salvo: 'Salvo', lock: ['Lock', ''], flares: 'Flares', zoom: 'Zoom', freeLook: 'Look around', binoculars: 'Binoculars', camNear: 'Camera closer', camFar: 'Camera back',
  scout: 'Mark enemy', cockpit: 'Cockpit', follow: 'Follow bomb', artillery: 'Artillery', extinguish: 'Extinguisher', repair: 'Repair', smoke: 'Smoke', map: 'Map', ping: 'Show point', radio: 'Radio', chat: 'Chat', scores: 'Scores', bail: 'Leave vehicle', hideTips: 'Hide tips',
};
const HALVES: Partial<Record<ActionId, string | [string, string]>> = {
  forward: 'Forwards', back: 'Brake, reverse', left: 'Left', right: 'Right', powerUp: ['More power', 'Climb'], powerDown: ['Less power', 'Sink'], rollLeft: ['Roll left', 'Slide left'], rollRight: ['Roll right', 'Slide right'],
  rudderLeft: ['Rudder left', 'Turn left'], rudderRight: ['Rudder right', 'Turn right'], noseUp: ['Nose up', 'Fly ahead'], noseDown: ['Nose down', 'Brake, back'],
};
export function shortName(id: ActionId, rotor: boolean): string { const s = HALVES[id] ?? SHORT[id] ?? id; return typeof s === 'string' ? s : s[rotor ? 1 : 0]; }
