import type { ActionId } from '../../play/input/keys.ts';
import { t } from '../../words/index.ts';
import type { Tab } from './Keys.tsx';

export function shortName(id: ActionId, tab: Tab): string {
  const o = t().options, s = (tab === 'air' && o.halves[`air_${id}`]) || o.halves[id] || o.actions[id] || id;
  return typeof s === 'string' ? s : s[tab === 'rotor' ? 1 : 0];
}
