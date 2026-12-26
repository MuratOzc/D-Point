import type { PropKind } from '../types.ts';

export const REMAINS: Partial<Record<PropKind, readonly [high: number, spread: number]>> = {
  car: [0.46, 0.4], lorry: [0.5, 0.45], tram: [0.5, 0.5], tractor: [0.42, 0.5], wagon: [0.45, 0.8], shovel: [0.5, 0.8], conveyor: [0.35, 0.8], fieldgun: [0.36, 0.5],
  orecart: [0.38, 0.4], loco: [0.5, 0.9], cart: [0.26, 0.5], boat: [0.28, 0.4], sledge: [0.24, 0.4], sandbags: [0.34, 0.5], barricade: [0.34, 0.6], woodpile: [0.34, 0.5],
  logstack: [0.5, 0.8], well: [0.4, 0.6], trough: [0.3, 0.4], teeth: [0.34, 0.5], crate: [0.3, 0.4], stall: [0.26, 0.6], boards: [0.28, 0.6], avfence: [0.3, 0.8], iceblock: [0.34, 0.4],
  adpillar: [0.45, 0.8], statue: [0.5, 0.9], hulk: [0.5, 0.5], spoil: [0.6, 0.3], container: [0.5, 0.4], hedgehog: [0.25, 0.3], rebar: [0.35, 0.4], planewreck: [0.5, 0.5], terrace: [0.3, 1], mudwall: [0.3, 0.7], bufferstop: [0.34, 0.5], haystack: [0.25, 0.6], wall: [0.26, 0.8], stubwall: [0.32, 1.4], shard: [0.4, 1.5], rock: [0.24, 0.3],
  trench: [0.34, 0.4], mgnest: [0.34, 0.4], ammo: [0.3, 0.3], fuel: [0.2, 0.3], kitchen: [0.5, 0.4],
  pipe: [0.4, 0.3], valves: [0.45, 0.3], vessel: [0.5, 0.6], piperack: [0.4, 0.5], pumpjack: [0.4, 0.6], watertank: [0.4, 0.6], column: [0.4, 0.5], derrick: [0.4, 0.4], flare: [0.4, 0.5], quaycrane: [0.4, 0.6], trestle: [0.35, 0.5], pylon: [0.35, 0.5],
  steamer: [0.6, 0.4], barge: [0.6, 0.3], trawler: [0.55, 0.3], lander: [0.55, 0.4], cabin: [0.4, 0.9], snowbank: [0.3, 0.5], fence: [0.16, 0.8], gate: [0.18, 0.7], hay: [0.24, 0.3], log: [0.2, 0.2], stump: [0.2, 0.25], barrel: [0.2, 0.2], implement: [0.24, 0.2],
  radio: [0.25, 0.3], tent: [0.2, 0.4], camonet: [0.14, 0.2], wire: [0.1, 0.1], bones: [0.14, 0.2], clods: [0.08, 0.1], parasol: [0.12, 0.4], mast: [0.25, 0.8], signal: [0.25, 0.7], pole: [0.2, 0.8], snowpole: [0.08, 0.2], fieldsign: [0.08, 0.2],
  lamp: [0.15, 0.6], sign: [0.1, 0.4], shrine: [0.25, 0.5], grave: [0.18, 0.4], bench: [0.2, 0.3], jars: [0.14, 0.2], wares: [0.2, 0.3], blacktent: [0.14, 0.2], palmfence: [0.1, 0.5],
  bicycle: [0.08, 0.2], ladder: [0.06, 0.2], laundry: [0.08, 0.3], handpump: [0.12, 0.3], dustbin: [0.14, 0.2], cafe: [0.14, 0.3], newsstand: [0.25, 0.4], flowerbox: [0.14, 0.2], doghouse: [0.2, 0.3], churns: [0.14, 0.2], rug: [0.08, 0.1],
};
export const RUBBLE: ReadonlySet<PropKind> = new Set<PropKind>(['spoil', 'rebar', 'clods']);
export const PRESSED: ReadonlySet<PropKind> = new Set<PropKind>(['car', 'lorry', 'tram', 'spoil', 'hulk']);
