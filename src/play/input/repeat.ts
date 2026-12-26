const PAUSE_MS = 340;
export interface Pace { slow: number; steps: number; fast: number; }

export function repeat(step: () => void, { slow, steps, fast }: Pace): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const next = (n: number) => { timer = setTimeout(() => { next(n + 1); step(); }, n === 0 ? PAUSE_MS : n < steps ? slow : fast); };
  next(0);
  step();
  return () => clearTimeout(timer);
}
