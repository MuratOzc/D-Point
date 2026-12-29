import type { Speech } from '../speech.ts';
import { common } from './common.ts';
import { deploy } from './deploy.ts';
import { garage } from './garage.ts';
import { graphics } from './graphics.ts';
import { options } from './options.ts';
import { start } from './start.ts';
import { war } from './war.ts';

const spokenWhereWritten: { names: Speech; news: Speech; phrases: Speech } = { names: {}, news: {}, phrases: {} };
export const en = { common, start, options, graphics, deploy, garage, war, ...spokenWhereWritten };
export type Words = typeof en;
