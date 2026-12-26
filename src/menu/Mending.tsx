import { useStore } from './parts.tsx';
import './mending.css';

const DRAWN = new Set(['battle', 'deploy', 'results']), HALLS = new Set(['menu', 'solo', 'online', 'hangar']);

export function Mending() {
  const { mending, hangarOut, screen } = useStore();
  const whole = mending && DRAWN.has(screen);
  if (!whole && !(hangarOut && HALLS.has(screen))) return null;
  return <div className={`mending ${whole ? 'whole' : ''}`} role="status"><p><i aria-hidden="true" />Bringing the picture back</p></div>;
}
