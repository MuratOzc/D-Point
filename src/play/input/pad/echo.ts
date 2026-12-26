const AFTER_MS = 300, LOOSE = 0.15, FIRM = 0.35, SHIFT = 0.08, DRIFT_MS = 1000, CROSS = [12, 13, 14, 15];
const MOVES = ['mousemove', 'pointermove', 'mouseover', 'mouseout', 'pointerover', 'pointerout', 'wheel'], CLICKS = ['pointerdown', 'mousedown', 'click', 'dblclick', 'auxclick', 'contextmenu'];
const KEYS = /^(Arrow(Up|Down|Left|Right)|(Numpad)?Enter|Escape|Space|Tab|Backspace|Page(Up|Down))$/;

/** Other programs (Steam, the cursor of Windows) turn a controller into mouse and keys at the same time. Releases are never taken for such a double: a button or key let go unheard would stay down. */
export class Echo {
  private moved = -Infinity;
  private pressed = -Infinity;
  private down: readonly boolean[] = [];
  private readonly rests = [{ x: 0, y: 0, since: -Infinity }, { x: 0, y: 0, since: -Infinity }];

  hear({ axes, buttons }: Gamepad, now: number): void {
    const down = buttons.map((b) => b.pressed);
    if (down.some((on, i) => on !== !!this.down[i])) this.pressed = now;
    this.down = down;
    if (CROSS.some((i) => down[i])) this.moved = now;
    this.rests.forEach((rest, i) => {
      const x = axes[i * 2] ?? 0, y = axes[i * 2 + 1] ?? 0, far = Math.hypot(x, y);
      if (Math.hypot(x - rest.x, y - rest.y) > SHIFT) Object.assign(rest, { x, y, since: now });
      if (far > FIRM || (far > LOOSE && now - rest.since < DRIFT_MS)) this.moved = now;
    });
  }
  clicked(now: number): boolean { return now - this.pressed < AFTER_MS; }
  doubles(e: Event, now: number): boolean {
    if ((e as PointerEvent).pointerType === 'touch' || (e.type === 'click' && !(e as MouseEvent).detail)) return false;
    if (CLICKS.includes(e.type)) return this.clicked(now);
    return (e.type !== 'keydown' || KEYS.test((e as KeyboardEvent).code)) && (this.clicked(now) || now - this.moved < AFTER_MS);
  }
  static readonly heard = [...MOVES, ...CLICKS, 'keydown'];
}
