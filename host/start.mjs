import { startServer } from './server/index.ts';

const server = await startServer({ port: 0, host: '127.0.0.1' });
let going = false;
const stop = () => {
  if (going) return;
  going = true;
  setTimeout(() => process.exit(0), 3000).unref();
  void server.close().then(() => process.exit(0));
};
process.stdin.on('end', stop).on('close', stop).on('error', stop).resume();
console.log(`READY ${server.port}`);
