import { join } from 'node:path';
import { BUILT, madeMaps } from '../made-maps.ts';

if (process.env.DIST) process.env.MAPS_FOLDER = join(process.env.DIST, 'maps'); else { madeMaps(); process.env.MAPS_FOLDER = BUILT; }
const { startServer } = await import(process.env.GAME_SERVER ?? '../../server/index.ts');

const server = await startServer({ port: Number(process.env.PORT), host: process.env.HOST, dist: process.env.DIST || undefined, bots: process.env.BOTS || undefined, countries: process.env.COUNTRIES === '1', testHook: true });
process.on('message', (m) => { if (m === 'stop') void server.close().then(() => process.exit(0)); });
process.on('disconnect', () => process.exit(0));
