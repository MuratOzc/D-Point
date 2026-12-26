import type { MapId } from '../../core/types/ids.ts';
import type { MapRecipe } from '../design/recipe.ts';

const valley = (): Promise<{ recipe: MapRecipe }> => import('./valley.ts');
const RECIPES: Partial<Record<MapId, () => Promise<{ recipe: MapRecipe }>>> = {
  valley,
  city: () => import('./city.ts'),
  desert: () => import('./desert.ts'),
  snow: () => import('./snow.ts'),
  coast: () => import('./coast.ts'),
};
export const loadRecipe = async (id: MapId): Promise<MapRecipe> => (await (RECIPES[id] ?? valley)()).recipe;
