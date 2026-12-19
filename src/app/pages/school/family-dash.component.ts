import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { FamilyService } from '../../core/family.service';
import { AuthService } from '../../core/auth.service';

const inr = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const DAY = 86400000;

/**
 * Parent / student charts for the selected child (shown on the family Home under "At a glance"):
 * exam progress (line chart from /school/my-results) and fees paid vs due (ring). Each only when its module is in the plan.
 */
@Component({
  selector: 'app-family-dash',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @if (trend().length > 1) {
      <div class="fx-title">Exam progress <small>Last {{ trend().length }} exams</small></div>
      <a class="fx-card box" routerLink="/exams/results" aria-label="Percentage in recent exams">
        <svg viewBox="0 0 320 130" class="line" role="img">
          @for (g of [0, 25, 50, 75, 100]; track g) {
            <line x1="28" x2="312" [attr.y1]="y(g)" [attr.y2]="y(g)" class="grid" />
            <text x="22" [attr.y]="y(g) + 3" class="ax">{{ g }}</text>
          }
          <polyline [attr.points]="points()" class="pl tq-draw" />
          @for (p of trend(); track p.name; let i = $index) {
            <circle [attr.cx]="x(i)" [attr.cy]="y(p.pct)" r="4" class="pt" />
            <text [attr.x]="x(i)" [attr.y]="y(p.pct) - 8" class="pv">{{ p.pct }}</text>
            <text [attr.x]="x(i)" y="126" class="ax mid">{{ p.short }}</text>
          }
        </svg>
        <div class="cap">{{ trendText() }}</div>
      </a>
    }

    @if (fees() !== null && feeSum().billed > 0) {
      <div class="fx-title">Fees this year</div>
      <a class="fx-card box ring" routerLink="/m/fee-invoices">
        <svg viewBox="0 0 42 42" class="donut" role="img" [attr.aria-label]="feeSum().rate + '% paid'">
          <circle cx="21" cy="21" r="15.9" class="track" />
          <circle cx="21" cy="21" r="15.9" class="val tq-ring" [attr.stroke-dasharray]="feeSum().rate + ' ' + (100 - feeSum().rate)" stroke-dashoffset="25" />
          <text x="21" y="23.5" class="dv">{{ feeSum().rate }}%</text>
        </svg>
        <div class="leg">
          <div><i class="g"></i>Paid <b>{{ inr(feeSum().paid) }}</b></div>
          <div><i class="r"></i>Due <b>{{ inr(feeSum().due) }}</b></div>
          <div class="muted">{{ feeSum().count }} invoice(s) this year</div>
        </div>
      </a>
    }
  `,
  styles: `
    .box { background: #fff; border-radius: 20px; box-shadow: 0 6px 20px rgba(15,23,42,.06); }
    .box { display: block; padding: 12px 14px; text-decoration: none; color: inherit; }
    .line { width: 100%; height: auto; } .grid { stroke: #eef2f7; stroke-width: 1; }
    .ax { font-size: 9px; fill: #94a3b8; text-anchor: end; } .ax.mid { text-anchor: middle; }
    .pl { fill: none; stroke: #1447e6; stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
    .pt { fill: #fff; stroke: #1447e6; stroke-width: 2.5; } .pv { font-size: 9.5px; font-weight: 700; fill: #0f172a; text-anchor: middle; }
    .cap { font-size: 12.5px; color: var(--tq-muted); margin-top: 4px; }
    .ring { display: flex; align-items: center; gap: 18px; }
    .donut { width: 96px; height: 96px; flex: none; transform: rotate(0deg); }
    .donut .track { fill: none; stroke: #fee2e2; stroke-width: 5; } .donut .val { fill: none; stroke: #16a34a; stroke-width: 5; stroke-linecap: round; }
    .dv { font-size: 8px; font-weight: 800; text-anchor: middle; fill: #0f172a; }
    .leg { display: grid; gap: 6px; font-size: 13.5px; } .leg i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; }
    .leg .g { background: #16a34a; } .leg .r { background: #fca5a5; } .leg b { margin-left: 4px; } .muted { color: var(--tq-muted); font-size: 12px; }
  `,
})
export class FamilyDashComponent {
  protected family = inject(FamilyService);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  protected inr = inr;
  protected exams = signal<any[] | null>(null);
  protected fees = signal<any[] | null>(null);
  protected dt = (d: any) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

  /** Oldest → newest, published exams with a result for this child (last 6). */
  protected trend = computed(() => (this.exams() || []).filter((e) => e.summary && e.summary.percentage != null).slice(0, 6).reverse()
    .map((e) => ({ name: e.name, pct: Math.round(e.summary.percentage), short: String(e.term || e.name).split(' ').map((w: string) => w[0]).join('').slice(0, 4).toUpperCase() || '—' })));
  protected x = (i: number) => { const n = this.trend().length; return n <= 1 ? 170 : 40 + (i * 264) / (n - 1); };
  protected y = (v: number) => 108 - (Math.max(0, Math.min(100, v)) * 96) / 100;
  protected points = computed(() => this.trend().map((p, i) => `${this.x(i)},${this.y(p.pct)}`).join(' '));
  protected trendText = computed(() => {
    const t = this.trend(); if (t.length < 2) return '';
    const d = t[t.length - 1].pct - t[t.length - 2].pct;
    return d === 0 ? `Same as the previous exam (${t[t.length - 1].pct}%).` : `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)} points from ${t[t.length - 2].name}.`;
  });
  protected feeSum = computed(() => {
    const list = this.fees() || [];
    let billed = 0, paid = 0, overdue = 0; let next: number | null = null;
    const now = Date.now();
    for (const i of list) {
      if (i.status === 'CANCELLED') continue;
      const amt = Number(i.amount || 0) - Number(i.discount || 0);
      const bal = i.balance != null ? Number(i.balance) : Math.max(0, amt - Number(i.paid ?? i.paidAmount ?? 0));
      billed += amt; paid += amt - bal;
      if (bal > 0 && i.dueDate) { const t = new Date(i.dueDate).getTime(); if (t < now - DAY) overdue++; else if (next === null || t < next) next = t; }
    }
    const due = Math.max(0, billed - paid);
    return { billed, paid, due, overdue, next, count: list.length, rate: billed ? Math.round((paid / billed) * 100) : 100 };
  });

  constructor() {
    effect(() => { const c = this.family.selected(); if (c) this.load(c._id); });
  }

  async load(childId: string) {
    const mods = this.auth.viewable();
    const has = (k: string) => mods.has(k);
    if (has('EXAMS')) this.api.get('/school/my-results', { childId }).then((r) => this.exams.set(r.data.exams || [])).catch(() => this.exams.set(null));
    if (has('FEES')) this.api.get('/school/fee-invoices', { limit: 100 }).then((r) => this.fees.set((r.data.items || []).filter((i: any) => String(i.studentId?._id || i.studentId) === childId))).catch(() => this.fees.set(null));
  }
}
