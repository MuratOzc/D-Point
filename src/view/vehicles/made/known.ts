export type Recipe = readonly [name: string, args: readonly unknown[] | null];
const recipes = new WeakMap<object, Recipe>(), table = new Map<string, unknown>();

export const recipeOf = (it: object): Recipe | undefined => recipes.get(it);
export function tag<T extends object>(it: T, name: string, args: readonly unknown[] | null): T { recipes.set(it, [name, args]); return it; }

/** A function that makes functions. What it returns can stand in a file of a vehicle: as this name and the arguments. */
export function known<A extends unknown[], R extends object>(name: string, make: (...args: A) => R): (...args: A) => R {
  const own = (...args: A): R => tag(make(...args), name, args);
  table.set(name, own);
  return own;
}
export function named<T extends object>(name: string, it: T): T { table.set(name, it); return tag(it, name, null); }

export function remake(name: string, args: readonly unknown[] | null): unknown {
  const it = table.get(name);
  if (it === undefined) throw new Error(`nothing is known as ${name}`);
  return args ? (it as (...a: readonly unknown[]) => unknown)(...args) : it;
}
