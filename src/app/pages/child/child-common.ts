import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { FamilyService } from '../../core/family.service';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const money = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const ym = (d: Date) => ymd(d).slice(0, 7);
export const longDate = (s: string) => new Date(s + (s.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
export const shortDate = (s: string) => (s ? new Date(s).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

/** Month grid: 6×7 cells (null = outside the month), Sunday first. */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = Array(first.getDay()).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}
export const addMonths = (month: string, n: number) => { const [y, m] = month.split('-').map(Number); return ym(new Date(y, m - 1 + n, 1)); };
export const monthTitle = (month: string) => { const [y, m] = month.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };

/** Swipe left / right on an element to move between months. */
export function swipe(el: HTMLElement, onSwipe: (dir: 1 | -1) => void) {
  let x = 0, y = 0;
  el.addEventListener('touchstart', (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe(dx < 0 ? 1 : -1);
  }, { passive: true });
}

/** Chips to switch child (only when a parent has more than one). */
@Component({
  selector: 'app-child-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (family.children().length > 1) {
      <div class="kids" role="tablist" aria-label="Choose child">
        @for (c of family.children(); track c._id) {
          <button role="tab" [class.on]="c._id === family.selected()?._id" [attr.aria-selected]="c._id === family.selected()?._id" (click)="pick(c._id)">
            <span class="av">{{ c.name.charAt(0) }}</span>{{ c.name.split(' ')[0] }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    .kids { display: flex; gap: 8px; overflow-x: auto; margin: 0 0 12px; padding-bottom: 2px; }
    button { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #e2e8f0; background: #fff; border-radius: 99px; padding: 5px 12px 5px 5px; font: inherit; font-weight: 700; font-size: 13.5px; color: #334155; white-space: nowrap; transition: all .2s; }
    .av { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: #e2e8f0; font-size: 12px; }
    button.on { background: var(--tq-blue); border-color: var(--tq-blue); color: #fff; } button.on .av { background: rgba(255,255,255,.25); }
  `,
})
export class ChildSwitchComponent {
  protected family = inject(FamilyService);
  readonly changed = output<string>();
  pick(id: string) { if (id === this.family.selected()?._id) return; this.family.select(id); this.changed.emit(id); }
}
