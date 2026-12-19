import { Directive, ElementRef, effect, inject, input } from '@angular/core';

/**
 * Counts a number up when it first appears or changes: "92%", "₹1,20,000", "18 / 20" keep their format.
 * Text without a number is shown as is. Respects "reduce motion".
 */
@Directive({ selector: '[appCountUp]' })
export class CountUpDirective {
  readonly appCountUp = input<string | number | null | undefined>('');
  private el = inject(ElementRef<HTMLElement>);
  private raf = 0;
  private shown = '';

  constructor() {
    effect(() => {
      const text = String(this.appCountUp() ?? '');
      cancelAnimationFrame(this.raf);
      const m = /-?[\d,]+(\.\d+)?/.exec(text);
      const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!m || reduce || text === this.shown) { this.set(text); return; }
      const target = Number(m[0].replace(/,/g, ''));
      const decimals = (m[1] || '').length ? m[1]!.length - 1 : 0;
      const grouped = m[0].includes(',');
      const pre = text.slice(0, m.index), post = text.slice(m.index + m[0].length);
      const fmt = (v: number) => (grouped ? v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : v.toFixed(decimals));
      const start = performance.now(), dur = Math.min(1100, 500 + Math.log10(Math.abs(target) + 1) * 180);
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - t, 3);
        this.el.nativeElement.textContent = pre + fmt(target * e) + post;
        if (t < 1) this.raf = requestAnimationFrame(tick); else this.set(text);
      };
      this.raf = requestAnimationFrame(tick);
    });
  }
  private set(text: string) { this.shown = text; this.el.nativeElement.textContent = text; }
}
