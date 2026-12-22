import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { FamilyService } from '../../core/family.service';
import { OnlinePayService } from '../../core/online-pay.service';
import { UiService } from '../../core/ui.service';
import { CountUpDirective } from '../shared/count-up.directive';
import { ChildSwitchComponent, MON3, money, shortDate } from './child-common';

const due = (i: any) => Math.max(0, Math.round(((i.amount || 0) - (i.discount || 0) - (i.paid || 0)) * 100) / 100);
const COLORS = ['#2563eb', '#99e6d4', '#65b21e', '#eab308'];

/** Parent / student: all fees of a child – totals, each invoice (status), and a month-by-month table (details). */
@Component({
  selector: 'app-child-fees',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent, CountUpDirective, ChildSwitchComponent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Fees<small class="sub">{{ family.selected()?.name }}</small></ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <app-child-switch (changed)="load()" />
        <section class="hero fx-up">
          <div class="hl"><small>Balance due</small><b [appCountUp]="money(totals().balance)"></b>
            <span>{{ totals().open }} open invoice{{ totals().open === 1 ? '' : 's' }}{{ nextDue() ? ' · next due ' + sd(nextDue()!.dueDate) : '' }}</span></div>
          <div class="pie" [style.background]="'conic-gradient(#fff ' + totals().pct * 3.6 + 'deg, rgba(255,255,255,.25) 0)'"><i>{{ totals().pct }}%<small>paid</small></i></div>
          <div class="row3">
            <div><small>Total</small><b>{{ money(totals().total) }}</b></div><div><small>Paid</small><b>{{ money(totals().paid) }}</b></div><div><small>Discount</small><b>{{ money(totals().discount) }}</b></div>
          </div>
          @if (payOn() && totals().balance > 0 && nextDue()) {
            <a class="paybtn" [routerLink]="['/m/fee-invoices', nextDue()!._id]"><ion-icon name="card-outline" /> Pay online</a>
          }
        </section>

        <div class="seg" role="tablist">
          <button role="tab" [class.on]="tab() === 'status'" (click)="tab.set('status')">Status</button>
          <button role="tab" [class.on]="tab() === 'details'" (click)="tab.set('details')">Month-wise details</button>
        </div>

        @if (loading() && !items().length) { <div class="tq-empty"><ion-spinner /></div> }
        @if (tab() === 'status') {
          @for (i of items(); track i._id; let n = $index) {
            <a class="inv tq-card" [routerLink]="['/m/fee-invoices', i._id]" [style.animation-delay]="(n < 12 ? n * 35 : 0) + 'ms'">
              <div class="it"><b>{{ i.title || 'Fee invoice' }}</b><small>{{ i.category === 'TRANSPORT' ? 'Transport' : 'School fees' }} · due {{ sd(i.dueDate) }}</small>
                <div class="bar"><i [style.width.%]="paidPct(i)" [class.full]="i.status === 'PAID'"></i></div>
                <small>{{ money(i.paid || 0) }} paid of {{ money((i.amount || 0) - (i.discount || 0)) }}</small></div>
              <div class="ir"><span [class]="'chip ' + state(i)">{{ stateLabel(i) }}</span><b>{{ i.status === 'PAID' ? money(i.amount - (i.discount || 0)) : money(bal(i)) }}</b>
                @if (i.status !== 'PAID' && payOn()) { <span class="go">Pay <ion-icon name="chevron-forward" /></span> }</div>
            </a>
          } @empty { @if (!loading()) { <div class="tq-card tq-empty"><div class="ico"><ion-icon name="wallet-outline" /></div><p>No fee invoices yet.</p></div> } }
        } @else {
          <section class="grid tq-card fx-up">
            <div class="gh">
              <button (click)="page.set(page() - 1)" [disabled]="page() === 0" aria-label="Earlier months"><ion-icon name="chevron-back" /></button>
              <b>{{ yearLabel() }}</b>
              <button (click)="page.set(page() + 1)" [disabled]="page() >= 2" aria-label="Later months"><ion-icon name="chevron-forward" /></button>
            </div>
            <table>
              <thead><tr><th>Fee</th>@for (m of shown(); track m.key; let c = $index) { <th [style.background]="colors[c]" [style.color]="c === 1 ? '#0f172a' : '#fff'">{{ m.label }}</th> }</tr></thead>
              <tbody>
                @for (r of rows(); track r.name) {
                  <tr><td class="fn">{{ r.name }}</td>
                    @for (m of shown(); track m.key) {
                      <td>@for (c of r.cells[m.key] || []; track c._id) { <a [routerLink]="['/m/fee-invoices', c._id]" [class]="'amt ' + state(c)">{{ num(c.amount - (c.discount || 0)) }}</a> } @empty { <span class="dash">–</span> }</td>
                    }
                  </tr>
                } @empty { <tr><td [attr.colspan]="5" class="none">No fees in these months.</td></tr> }
              </tbody>
              <tfoot><tr><td>Total</td>@for (m of shown(); track m.key) { <td>{{ monthTotal(m.key) ? num(monthTotal(m.key)) : '–' }}</td> }</tr></tfoot>
            </table>
            <div class="leg"><span><i class="PAID"></i>Paid</span><span><i class="DUE"></i>To pay</span><span><i class="OVERDUE"></i>Overdue</span><span><i class="PART"></i>Part paid</span></div>
          </section>
        }
        @if (err()) { <div class="tq-card tq-empty">{{ err() }}</div> }
      </div>
    </ion-content>
  `,
  styles: `
    .sub { display: block; font-size: 12px; font-weight: 500; opacity: .85; }
    .hero { position: relative; padding: 18px; border-radius: 24px; color: #fff; background: linear-gradient(135deg, #f97316, #ea580c 50%, #db2777); box-shadow: 0 14px 32px rgba(234,88,12,.3); margin-bottom: 12px; overflow: hidden; }
    .hero::after { content: ''; position: absolute; right: -40px; top: -40px; width: 160px; height: 160px; border-radius: 50%; background: rgba(255,255,255,.1); }
    .hl { display: grid; gap: 2px; max-width: 64%; } .hl small { opacity: .85; } .hl b { font-size: 30px; line-height: 1.1; } .hl span { font-size: 12.5px; opacity: .9; }
    .pie { position: absolute; right: 18px; top: 18px; width: 78px; height: 78px; border-radius: 50%; display: grid; place-items: center; transition: background 1s; }
    .pie i { width: 60px; height: 60px; border-radius: 50%; background: #ea580c; display: grid; place-items: center; align-content: center; font-style: normal; font-weight: 800; font-size: 16px; line-height: 1; } .pie small { font-size: 10px; font-weight: 600; opacity: .85; }
    .row3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 16px; } .row3 div { background: rgba(255,255,255,.16); border-radius: 14px; padding: 8px 10px; display: grid; } .row3 small { font-size: 11.5px; opacity: .85; } .row3 b { font-size: 14px; }
    .paybtn { position: relative; z-index: 1; margin-top: 12px; display: flex; align-items: center; justify-content: center; gap: 8px; height: 46px; border-radius: 14px; background: #fff; color: #c2410c; font-weight: 800; text-decoration: none; box-shadow: 0 6px 16px rgba(0,0,0,.12); }
    .seg { display: flex; gap: 6px; background: #eef2f7; border-radius: 14px; padding: 4px; margin-bottom: 12px; }
    .seg button { flex: 1; height: 40px; border: 0; border-radius: 11px; background: none; font: inherit; font-weight: 700; font-size: 13.5px; color: #64748b; transition: all .2s; }
    .seg button.on { background: #fff; color: var(--tq-blue); box-shadow: 0 2px 8px rgba(15,23,42,.08); }
    .inv { display: flex; gap: 10px; padding: 14px; margin-bottom: 10px; text-decoration: none; color: inherit; animation: fxUp .35s var(--ease-out) both; }
    .it { flex: 1; display: grid; gap: 4px; min-width: 0; } .it b { font-size: 15.5px; } .it small { color: #64748b; font-size: 12.5px; }
    .bar { height: 7px; border-radius: 99px; background: #eef2f7; overflow: hidden; margin: 4px 0 0; } .bar i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #f59e0b, #f97316); transition: width 1s var(--ease-out); } .bar i.full { background: linear-gradient(90deg, #10b981, #22c55e); }
    .ir { display: grid; justify-items: end; align-content: space-between; gap: 6px; } .ir b { font-size: 16px; }
    .chip { font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 99px; }
    .chip.PAID { background: #dcfce7; color: #15803d; } .chip.DUE { background: #e0e7ff; color: #3730a3; } .chip.OVERDUE { background: #fee2e2; color: #b91c1c; } .chip.PART { background: #fef3c7; color: #b45309; }
    .go { display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; font-weight: 800; color: var(--tq-blue); }
    .grid { padding: 10px 0 12px; overflow: hidden; } .gh { display: flex; align-items: center; justify-content: space-between; padding: 0 10px 10px; } .gh b { font-size: 15px; }
    .gh button { width: 38px; height: 38px; border-radius: 50%; border: 0; background: #64748b; color: #fff; font-size: 18px; opacity: .85; } .gh button:disabled { opacity: .2; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; } th, td { text-align: center; padding: 14px 4px; font-size: 13.5px; }
    th { font-weight: 700; color: #fff; } th:first-child { background: #fff; color: #475569; width: 31%; font-size: 12.5px; text-align: center; }
    td.fn { color: #1d4ed8; font-weight: 700; font-size: 13px; } tbody tr { border-bottom: 1px solid #f1f5f9; animation: fxUp .35s var(--ease-out) both; }
    .amt { display: block; text-decoration: none; font-weight: 600; color: #0f172a; } .amt.PAID { color: #16a34a; text-decoration: line-through; } .amt.OVERDUE { color: #dc2626; } .amt.PART { color: #b45309; }
    .dash { color: #94a3b8; } .none { color: #64748b; padding: 22px; }
    tfoot td { background: #cdeef0; font-weight: 800; } tfoot td:first-child { background: #0f9d8a; color: #fff; }
    .leg { display: flex; gap: 12px; flex-wrap: wrap; padding: 10px 12px 0; font-size: 11.5px; color: #475569; } .leg span { display: inline-flex; gap: 5px; align-items: center; } .leg i { width: 10px; height: 10px; border-radius: 50%; }
    .leg .PAID { background: #16a34a; } .leg .DUE { background: #0f172a; } .leg .OVERDUE { background: #dc2626; } .leg .PART { background: #b45309; }
  `,
})
export class ChildFeesPage {
  private api = inject(ApiService);
  protected family = inject(FamilyService);
  private pay = inject(OnlinePayService);
  private ui = inject(UiService);
  protected items = signal<any[]>([]);
  protected loading = signal(false);
  protected err = signal('');
  protected tab = signal<'status' | 'details'>('status');
  protected page = signal(0);
  protected payOn = signal(false);
  protected colors = COLORS;
  protected money = money;
  protected sd = shortDate;
  protected bal = due;
  protected num = (n: number) => Number(n || 0).toLocaleString('en-IN');
  protected paidPct = (i: any) => { const net = (i.amount || 0) - (i.discount || 0); return net > 0 ? Math.min(100, ((i.paid || 0) / net) * 100) : 100; };
  protected state(i: any) {
    if (i.status === 'PAID' || due(i) <= 0) return 'PAID';
    if (i.dueDate && new Date(i.dueDate) < new Date(new Date().toDateString())) return 'OVERDUE';
    return (i.paid || 0) > 0 ? 'PART' : 'DUE';
  }
  protected stateLabel(i: any) { return { PAID: 'Paid', OVERDUE: 'Overdue', PART: 'Part paid', DUE: 'To pay' }[this.state(i)]; }

  protected totals = computed(() => {
    const t = { total: 0, paid: 0, discount: 0, balance: 0, open: 0, pct: 0 };
    for (const i of this.items()) { t.total += i.amount || 0; t.paid += i.paid || 0; t.discount += i.discount || 0; const b = due(i); t.balance += b; if (b > 0) t.open++; }
    const net = t.total - t.discount; t.pct = net > 0 ? Math.round((t.paid / net) * 100) : 0;
    return t;
  });
  protected nextDue = computed(() => this.items().filter((i) => due(i) > 0).sort((a, b) => +new Date(a.dueDate || '2100-01-01') - +new Date(b.dueDate || '2100-01-01'))[0] || null);

  /** School year April → March, around the invoices (or this year). */
  private startYear = computed(() => {
    const dates = this.items().map((i) => new Date(i.dueDate || i.createdAt)).filter((d) => !isNaN(+d));
    const ref = dates.length ? new Date(Math.min(...dates.map(Number))) : new Date();
    return ref.getMonth() >= 3 ? ref.getFullYear() : ref.getFullYear() - 1;
  });
  protected yearLabel = computed(() => `${this.startYear()}-${String((this.startYear() + 1) % 100).padStart(2, '0')} · ${this.shown()[0].label}–${this.shown()[3].label}`);
  private months = computed(() => Array.from({ length: 12 }, (_, k) => { const d = new Date(this.startYear(), 3 + k, 1); return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MON3[d.getMonth()] }; }));
  protected shown = computed(() => this.months().slice(this.page() * 4, this.page() * 4 + 4));
  private monthOf = (i: any) => { const d = new Date(i.dueDate || i.createdAt); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  protected rows = computed(() => {
    const by = new Map<string, { name: string; cells: Record<string, any[]> }>();
    for (const i of this.items()) {
      const name = (i.title || (i.category === 'TRANSPORT' ? 'Transport' : 'Fees')).toUpperCase();
      const r = by.get(name) || { name, cells: {} as Record<string, any[]> };
      (r.cells[this.monthOf(i)] ||= []).push(i);
      by.set(name, r);
    }
    return [...by.values()];
  });
  protected monthTotal = (key: string) => this.items().filter((i) => this.monthOf(i) === key).reduce((a, i) => a + (i.amount || 0) - (i.discount || 0), 0);

  ionViewWillEnter() { this.load(); }
  async load() {
    const kids = await this.family.load();
    const child = this.family.selected() || kids[0];
    if (!child) { this.err.set('No student is linked to this account yet.'); return; }
    this.loading.set(true); this.err.set('');
    this.pay.feesAvailable().then((a) => this.payOn.set(a.on));
    const q = { studentId: child._id, limit: 100 };
    const cached = this.api.peek('/school/fee-invoices', q);
    if (cached) this.items.set(cached.data.items || []);
    try {
      this.items.set((await this.api.get('/school/fee-invoices', q)).data.items || []);
      // start the month table at the page with the next payment
      const nd = this.nextDue();
      if (nd) { const k = this.months().findIndex((m) => m.key === this.monthOf(nd)); if (k >= 0) this.page.set(Math.floor(k / 4)); }
    } catch (e: any) { this.err.set(e.message || 'Could not load fees.'); }
    finally { this.loading.set(false); }
  }
}
