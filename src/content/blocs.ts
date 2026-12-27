import type { Bloc, Blocs, Era, Team } from '../core/types/ids.ts';

export const BLOC: Record<Bloc, { name: string; the: string; nations: readonly string[] }> = {
  germany: { name: 'Germany', the: 'Germany', nations: ['Germany'] },
  allies: { name: 'Allies', the: 'the Allies', nations: ['USA', 'USSR'] },
  nato: { name: 'NATO', the: 'NATO', nations: ['USA', 'Germany', 'United Kingdom', 'Italy', 'Turkey'] },
  russia: { name: 'Russia', the: 'Russia', nations: ['Russia', 'USSR'] },
};
export const BLOCS: Record<Era, readonly [Bloc, Bloc]> = {
  ww2: ['germany', 'allies'],
  modern: ['nato', 'russia'],
};
export function blocsFor(era: Era, first: Team): Blocs {
  const pair = BLOCS[era];
  return { blue: pair[first === 'blue' ? 0 : 1], red: pair[first === 'red' ? 0 : 1] };
}
export const traded = (b: Blocs): Blocs => ({ blue: b.red, red: b.blue });
