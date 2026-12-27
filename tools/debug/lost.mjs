const FREE = /^(names|cut|sheet|diff|wait|size|screen|card|compare|offline)\b/, STARTS = /^((map|page|scene|load)\b(?!\s+(deploy|pause|results)\b)|(lab|online|reload)\b)/;
const some = ({ past, inLab, online }) => past.length > 0 || !!inLab || online;
const list = (past) => `${past.slice(0, 5).map((l) => l.slice(0, 60)).join(' | ')}${past.length > 5 ? ` and ${past.length - 5} more` : ''}`;

/** The scene of a page that is no more. Until the caller begins another one, no order may run that would need it. */
export class Lost {
  constructor() { this.was = null; }
  /** The first loss counts: a second page that closes before anything began has nothing of its own to lose. */
  lose(scene, why) { if (!this.was && some(scene)) this.was = { ...scene, why }; }
  get notice() {
    const { past, inLab, online, why } = this.was, kept = inLab ? `It was: ${inLab}` : online ? 'It was an online battle' : `It was: ${list(past)}. "load last" gives these orders again`;
    return `YOUR SCENE IS GONE: ${why}. This is a fresh page. ${kept}, or begin with map, page or scene`;
  }
  bars(line) { return !!this.was && !FREE.test(line) && !STARTS.test(line); }
  begun(line) { if (STARTS.test(line)) this.was = null; }
  get orders() { if (!this.was?.past.length) throw new Error('no scene was lost: load last has nothing to give'); return this.was.past; }
}
