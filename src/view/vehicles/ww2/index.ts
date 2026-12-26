import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { GroundId } from '../../../core/types/ids.ts';
import type { ModelBuilder } from '../kit.ts';
import { buildIS1 } from './ussr/is1.ts';
import { buildSU100 } from './ussr/su100.ts';
import { buildKV2 } from './ussr/kv2.ts';
import { buildM18 } from './usa/m18.ts';
import { buildM24 } from './usa/m24.ts';
import { buildM19 } from './usa/m19.ts';
import { buildM26 } from './usa/m26.ts';
import { buildNKL } from './ussr/nkl26.ts';
import { buildNKL42 } from './ussr/nkl42.ts';
import { buildJagdpanther, buildPanther } from './germany/panther.ts';
import { buildPanzer4H } from './germany/panzer4h.ts';
import { buildPuma } from './germany/puma.ts';
import { buildSherman } from './usa/sherman76.ts';
import { buildStuG3G } from './germany/stug3g.ts';
import { buildBrummbar } from './germany/brummbar.ts';
import { buildT34 } from './ussr/t34_85.ts';
import { buildTiger } from './germany/tiger1.ts';
import { buildToilet } from './toilet/index.ts';
import { buildWirbelwind } from './germany/wirbelwind.ts';

export const WW2_MODELS = {
  is1: buildIS1, su100: buildSU100, kv2: buildKV2, m18: buildM18, puma: buildPuma, wirbelwind: buildWirbelwind, m24: buildM24, m19: buildM19, m26: buildM26, nkl26: buildNKL, nkl26s: buildNKL, nkl42: buildNKL42, nkl42s: buildNKL42,
  t34_85: buildT34, sherman76: buildSherman, tiger1: buildTiger, panther_g: buildPanther, panzer4h: buildPanzer4H, jagdpanther: buildJagdpanther,
  stug3g: buildStuG3G,
  brummbar: buildBrummbar,
  toilet: buildToilet,
} satisfies Partial<Record<GroundId, ModelBuilder<GroundDef>>>;
