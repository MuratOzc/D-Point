import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { beforeEach } from 'node:test';
import { Rng } from '../../src/core/math.ts';

let battle: Rng, chance: Rng;
export const fixedBattle = (seed = 1): void => { battle = new Rng(seed); chance = new Rng(seed); };

fixedBattle();
crypto.randomInt = ((max: number) => battle.int(max)) as typeof crypto.randomInt;
syncBuiltinESMExports();
Math.random = () => chance.next();
beforeEach(() => fixedBattle());
