import { BUILT, madeMaps } from './made-maps.ts';

madeMaps();
process.env.MAPS_FOLDER = BUILT;
const { startServer } = await import('../server/index.ts');

const server = await startServer({ port: Number(process.env.PORT), host: process.env.HOST, countries: false, testHook: true });
process.on('message', (m) => { if (m === 'stop') void server.close().then(() => process.exit(0)); });
process.on('disconnect', () => process.exit(0));
