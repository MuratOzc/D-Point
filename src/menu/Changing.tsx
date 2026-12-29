import { t } from '../words/index.ts';
import { useStore } from './parts.tsx';

export function Changing() {
  const { changing } = useStore();
  if (!changing) return null;
  const { f, held } = changing;
  return <div className={held ? 'held' : 'quiet'}><p className="say" role="status">{t().start.changingGraphics(Math.round(f * 100))}<i style={{ transform: `scaleX(${f})` }} /></p></div>;
}
