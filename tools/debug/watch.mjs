const QUIET = /X3595|WebSocket connection to|READ-usage buffer was written|status of (404|500)/, FALLS = /^THREE\.WebGLProgram: Shader Error|^THREE\.WebGLRenderer: Context Lost/;
export class Fault extends Error {}

/** One line for a shader that does not compile: its material, what is wrong and the line it is in. */
export function shaderFault(text) {
  const name = /Material Name: *(\S+)/.exec(text)?.[1] ?? /Material Type: *(\S+)/.exec(text)?.[1] ?? 'without a name', wrong = /ERROR: [^\n]*/.exec(text)?.[0] ?? /(?:error|warning) [^\n]*/i.exec(text)?.[0] ?? text.split('\n').filter(Boolean)[1] ?? '', at = /^> \d+: *(.*)$/m.exec(text)?.[1];
  return `the shader ${name} does not compile: ${wrong.trim()}${at ? `   in: ${at.trim()}` : ''}`.slice(0, 400);
}
/** The first place in the game's own code that a stack names. */
export function placeIn(stack, where) {
  const all = [...String(stack ?? '').matchAll(/(https?:\/\/[^\s()]+?):(\d+):(\d+)/g)], own = all.find((m) => /\/src\//.test(m[1])) ?? null;
  if (!own) return '';
  try { return ` at ${where(own[1], Number(own[2]), Number(own[3]))}`; } catch { return ''; }
}

/** Listens to a page. What goes wrong while an order runs ends that order at once. */
export class Watch {
  constructor(page, { say, tag = '', where = (url, line) => `${new URL(url).pathname.slice(1)}:${line}`, refused = () => null }) {
    Object.assign(this, { say, tag, where, page, late: [], told: new Map() });
    page.on('pageerror', (e) => this.fall(`script error: ${String(e.message ?? e).split('\n')[0]}${placeIn(e.stack, where)}`));
    page.on('error', () => this.fall('the page crashed'));
    page.on('response', async (r) => { if (r.status() >= 500) this.fall(await Promise.resolve(refused(r.url())).then((why) => why ?? `${r.status()} ${r.url()}`)); });
    page.on('console', (m) => {
      const text = m.text();
      if (!['error', 'warn', 'warning'].includes(m.type()) || QUIET.test(text)) return;
      if (FALLS.test(text)) { this.fall(text.startsWith('THREE.WebGLProgram') ? shaderFault(text) : 'the graphics card has dropped the page'); return; }
      const line = text.replace(/\s+/g, ' ').slice(0, 300), n = (this.told.get(line) ?? 0) + 1;
      this.told.set(line, n);
      if (n === 1) this.say(`${tag}${m.type()} ${line}`);
    });
  }
  fall(text) {
    if (this.no) { this.no(new Fault(`${this.tag}${text}`)); this.no = null; } else if (!this.fell) this.late.push(`${this.tag}${text}`);
    this.fell = true;
  }
  async during(work) {
    if (this.late.length) throw new Fault(this.late.splice(0)[0]);
    this.fell = false;
    const fault = new Promise((_, no) => { this.no = no; });
    fault.catch(() => {});
    const done = work();
    done.catch(() => {});
    try { return await Promise.race([done, fault]); } finally { this.no = null; }
  }
}
