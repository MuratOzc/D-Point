import type { AirDef } from '../../core/types/vehicles.ts';
import { a10c } from '../modern/nato/a10c.ts';
import { ah64d } from '../modern/nato/ah64d.ts';
import { b2 } from '../modern/nato/b2.ts';
import { b29 } from '../ww2/usa/b29.ts';
import { bf109k } from '../ww2/germany/bf109k.ts';
import { f16c } from '../modern/nato/f16c.ts';
import { fw190a8 } from '../ww2/germany/fw190a8.ts';
import { he177 } from '../ww2/germany/he177.ts';
import { hs129 } from '../ww2/germany/hs129.ts';
import { il2m } from '../ww2/ussr/il2m.ts';
import { ka52 } from '../modern/russia/ka52.ts';
import { la7 } from '../ww2/ussr/la7.ts';
import { p51d } from '../ww2/usa/p51d.ts';
import { su25 } from '../modern/russia/su25.ts';
import { su27 } from '../modern/russia/su27.ts';
import { tu160 } from '../modern/russia/tu160.ts';

export const AIRCRAFT: AirDef[] = [p51d, bf109k, fw190a8, la7, il2m, hs129, b29, he177, f16c, su27, a10c, su25, b2, tu160, ah64d, ka52];
