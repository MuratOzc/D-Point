import { useStore } from './parts.tsx';

const DRAWN = new Set(['battle', 'deploy', 'results']), HALLS = new Set(['menu', 'solo', 'online', 'hangar']);

export function Mending() {
  const { mending, hangarOut, screen } = useStore();
  const whole = mending && DRAWN.has(screen);
  if (!whole && !(hangarOut && HALLS.has(screen))) return null;
  return <div className={`quiet ${whole ? 'held' : ''}`} role="status"><p className="say">Bringing the picture back</p></div>;
}
