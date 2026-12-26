import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { pipeline, type Readable } from 'node:stream';
import { createBrotliDecompress } from 'node:zlib';

const there = (path: string) => stat(path).then((s) => s.isFile(), () => false), PIECE = { highWaterMark: 1 << 20 };

export async function plain(path: string): Promise<Readable> {
  if (await there(path)) return createReadStream(path, PIECE);
  const out = createBrotliDecompress({ chunkSize: 1 << 20 });
  pipeline(createReadStream(`${path}.br`, PIECE), out, () => {});
  return out;
}
