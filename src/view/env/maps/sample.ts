import type { MapLook } from './index.ts';

export const look: MapLook = {
  soil: { sand: {}, pave: {}, ice: {}, lush: { mean: [0.13, 0.125, 0.052] } },
  water: { shallow: [0.10, 0.30, 0.30], deep: [0.012, 0.06, 0.10], clarity: 6, swell: 0.5, foam: 1 },
  grass: { species: 'macchia', height: 0.8, density: 0.6 },
};
