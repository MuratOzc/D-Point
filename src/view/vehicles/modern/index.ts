import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { GroundId } from '../../../core/types/ids.ts';
import type { ModelBuilder } from '../kit.ts';
import { altay } from './nato/altay.ts';
import { bmp2m } from './russia/bmp2m.ts';
import { centauro } from './nato/centauro.ts';
import { challenger2 } from './nato/challenger2.ts';
import { gepard } from './nato/gepard.ts';
import { leopard2a7 } from './nato/leopard2a7.ts';
import { m1a2 } from './nato/m1a2.ts';
import { m2a3 } from './nato/m2a3.ts';
import { m901 } from './nato/m901.ts';
import { sprutsd } from './russia/sprutsd.ts';
import { tunguska } from './russia/tunguska.ts';
import { t72b3m } from './russia/t72b3m.ts';
import { t80bvm } from './russia/t80bvm.ts';
import { t90m } from './russia/t90m.ts';

export const MODERN_MODELS = { m1a2, leopard2a7, t90m, challenger2, bmp2m, m2a3, centauro, sprutsd, gepard, tunguska, t80bvm, t72b3m, altay, m901 } satisfies Partial<Record<GroundId, ModelBuilder<GroundDef>>>;
