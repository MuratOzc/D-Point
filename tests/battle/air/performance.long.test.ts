import { test } from 'node:test';
import { circuits } from '../../helpers/circuits.ts';
import { DEFS } from '../../helpers/flight.ts';

test('every aircraft flies circuits over the real map from its airfield', () => circuits(DEFS));
