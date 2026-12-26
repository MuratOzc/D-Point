import { describe, test } from 'node:test';
import { VEHICLES } from '../../src/view/vehicles/made/make.ts';
import { proveVehicle } from '../helpers/made-vehicles.ts';

describe('every vehicle read from its file is the computed one to the last bit', () => {
  for (const id of VEHICLES) test(id, () => proveVehicle(id));
});
