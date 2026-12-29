import type { ActionId } from '../../play/input/keys.ts';
import { t } from '../../words/index.ts';

export function shortName(id: ActionId, rotor: boolean): string {
  const o = t().options, s = o.halves[id] ?? o.actions[id] ?? id;
  return typeof s === 'string' ? s : s[rotor ? 1 : 0];
}
