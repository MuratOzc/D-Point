import type { Difficulty } from '../battle/bots/index.ts';
import type { Daytime } from '../world/weather.ts';

export const DIFFICULTY: readonly Difficulty[] = ['cook', 'recruit', 'regular', 'veteran'];
export const DAYTIME: readonly Daytime[] = ['dawn', 'morning', 'noon', 'afternoon', 'evening'];
