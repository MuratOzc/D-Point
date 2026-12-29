declare const ASSET_HASHES: Record<string, string>;
const hashes: Record<string, string> | null = typeof ASSET_HASHES === 'undefined' ? null : ASSET_HASHES;

/** Address of a file of `public/assets`. In a build it carries the fingerprint of the file, so that browsers and Cloudflare keep it for good; Cloudflare keeps no .glb at all, hence .bin. */
export function asset(path: string): string {
  const v = hashes?.[path];
  return v ? `/assets/${path}${path.endsWith('.glb') ? '.bin' : ''}?v=${v}` : `/assets/${path}`;
}

/** A public copy of the game is built without the sounds that may not be public. */
export const shipped = (path: string): boolean => !hashes || path in hashes;

declare const MADE_MAPS: Record<string, string>;
declare const MADE_VEHICLES: Record<string, string>;
export const madeMap = (id: string): string => `/maps/${typeof MADE_MAPS === 'undefined' ? `${id}.bin` : MADE_MAPS[id]}`;
export const madeVehicle = (id: string): string => `/vehicles/${typeof MADE_VEHICLES === 'undefined' ? `${id}.bin` : MADE_VEHICLES[id]}`;
