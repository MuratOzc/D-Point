import type { DeepPartial } from '../index.ts';
import type { Words } from '../en/index.ts';
import { common } from './common.ts';
import { crafts } from './crafts.ts';
import { deploy } from './deploy.ts';
import { garage } from './garage.ts';
import { gear } from './gear.ts';
import { graphics } from './graphics.ts';
import { names } from './names.ts';
import { news } from './news.ts';
import { options } from './options.ts';
import { parts } from './parts.ts';
import { phrases } from './phrases.ts';
import { signs } from './signs.ts';
import { start } from './start.ts';
import { tips } from './tips.ts';
import { war } from './war.ts';

export const tr: DeepPartial<Words> = {
  common, start, options, graphics, deploy, garage, war, phrases,
  names: { ...common.zones, ...names, ...gear, ...parts, ...crafts },
  news: { ...news, ...signs, ...tips },
};
