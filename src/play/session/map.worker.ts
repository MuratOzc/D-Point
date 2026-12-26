import { OUTDATED } from '../../world/made/outdated.ts';
import { Unpacker, type Cells, type Head } from '../../world/made/sheets.ts';

export type MapNews = { part: number } | { head: Head; sheets: Record<string, Cells> } | { fault: string };
const say = (m: MapNews, give: Transferable[] = []) => (self as unknown as Worker).postMessage(m, give);

async function load(url: string) {
  const r = await fetch(url);
  if (r.status === 404) throw new Error(OUTDATED);
  if (!r.ok || !r.body) throw new Error(`The server did not send the map (${r.status}). Try again`);
  const file = new Unpacker(), from = r.body.getReader();
  let told = 0;
  for (let x = await from.read(); !x.done; x = await from.read()) {
    file.push(x.value);
    if (file.part > told + 0.02) say({ part: told = file.part });
  }
  const { sheets } = file;
  say({ head: file.done(), sheets }, Object.values(sheets).map((a) => a.buffer));
}
onmessage = ({ data }: MessageEvent<string>) => { load(data).catch((e: unknown) => say({ fault: e instanceof TypeError ? 'The map could not be downloaded. Check your connection, then try again' : (e as Error).message })); };
