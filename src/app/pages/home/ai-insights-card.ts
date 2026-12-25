import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { ApiService } from '../../core/api.service';

/** AI insights for School Admin / teachers: who needs attention (attendance, marks, fees) + a short briefing. */
@Component({
  selector: 'app-ai-insights-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  template: `
    @if (d(); as d) {
      <section class="ins tq-card" data-testid="ai-insights">
        <div class="hd"><b><ion-icon name="sparkles-outline" /> AI insights</b><button (click)="load(true)" [disabled]="busy()">{{ busy() ? '…' : 'Refresh' }}</button></div>
        <p class="sum">{{ d.summary }}</p>
        <div class="kpi">
          <div><b>{{ d.stats.attendance ?? '—' }}%</b><small>attendance</small></div>
          <div><b>{{ d.stats.atRiskTotal }}</b><small>need attention</small></div>
          @if (d.stats.feesOverdue != null) { <div><b>₹{{ money(d.stats.feesOverdue) }}</b><small>fees overdue</small></div> }
        </div>
        @if (open()) {
          @if (d.actions.length) { <ol>@for (a of d.actions; track a) { <li>{{ a }}</li> }</ol> }
          @for (x of d.atRisk.slice(0, 10); track x.studentId) {
            <div class="risk"><span [class]="'lv ' + x.level">{{ x.level === 'HIGH' ? 'High' : x.level === 'MEDIUM' ? 'Med' : 'Low' }}</span><div><b>{{ x.name }}</b> <small>{{ x.className }}</small><small class="why">{{ x.reasons.join(' · ') }}</small></div></div>
          }
        }
        <button class="more" (click)="open.set(!open())">{{ open() ? 'Show less' : 'See students & actions' }}</button>
      </section>
    }
  `,
  styles: [`
    .ins { padding: 14px; margin: 12px 0; background: linear-gradient(160deg, #eef2ff, #fff 70%); border: 1px solid #e0e7ff; }
    .hd { display: flex; justify-content: space-between; align-items: center; } .hd b { display: flex; gap: 6px; align-items: center; color: #4338ca; font-size: 15px; }
    .hd button { border: 1px solid #c7d2fe; background: #fff; color: #4338ca; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 700; }
    .sum { font-size: 13.5px; line-height: 1.5; margin: 8px 0; }
    .kpi { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; } .kpi div { background: #fff; border-radius: 12px; padding: 8px; text-align: center; border: 1px solid #eef2f7; }
    .kpi b { display: block; font-size: 17px; } .kpi small { font-size: 11px; color: #64748b; }
    ol { padding-left: 18px; font-size: 13px; line-height: 1.55; margin: 10px 0; }
    .risk { display: flex; gap: 8px; align-items: flex-start; padding: 7px 0; border-top: 1px solid #eef2f7; font-size: 13px; } .risk small { color: #64748b; } .risk .why { display: block; }
    .lv { flex: none; font-size: 10.5px; font-weight: 800; border-radius: 999px; padding: 2px 7px; margin-top: 2px; background: #e0f2fe; color: #0369a1; }
    .lv.HIGH { background: #fee2e2; color: #b91c1c; } .lv.MEDIUM { background: #fef3c7; color: #b45309; }
    .more { width: 100%; background: none; border: 0; color: #4338ca; font-weight: 700; padding: 8px 0 0; font-size: 13px; }
  `],
})
export class AiInsightsCard {
  private api = inject(ApiService);
  protected d = signal<any>(null);
  protected busy = signal(false);
  protected open = signal(false);
  protected money = (n: number) => Math.round(Number(n) || 0).toLocaleString('en-IN');
  constructor() { this.load(false); }
  async load(refresh: boolean) {
    this.busy.set(true);
    try { this.d.set((await this.api.get('/school/ai/insights', refresh ? { refresh: 1 } : undefined)).data); } catch { /* no access / offline: hide */ }
    finally { this.busy.set(false); }
  }
}
