import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

const LABEL: Record<string, string> = { PAID: 'Paid', CREATED: 'Not finished', FAILED: 'Not completed' };

/** School Admin: fees paid by parents online (Razorpay). Each one is also on its invoice with a receipt. */
@Component({
  selector: 'app-online-payments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Online payments</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (off()) { <a class="warn tq-card" routerLink="/school-settings"><ion-icon name="alert-circle-outline" /> Online payment is off. Turn it on in School settings → Online payments.</a> }
        <section class="sum tq-card fx-up">
          <span class="si"><ion-icon name="wallet-outline" /></span>
          <div><small>{{ filter() === 'PAID' ? 'Received online' : 'Shown' }}</small><b>{{ money(total()) }}</b><small>{{ items().length }} payment(s)</small></div>
        </section>
        <div class="chips">@for (f of filters; track f[0]) { <button [class.on]="filter() === f[0]" (click)="setFilter(f[0])">{{ f[1] }}</button> }</div>
        @if (loading()) { <div class="tq-empty"><ion-spinner /></div> }
        @for (p of items(); track p._id; let i = $index) {
          <div class="row tq-card" [style.animation-delay]="(i < 12 ? i * 30 : 0) + 'ms'">
            <div class="grow"><b>{{ p.student || 'Student' }}{{ p.admissionNo ? ' (' + p.admissionNo + ')' : '' }}</b>
              <small>{{ p.title }}</small>
              <small>{{ when(p.paidAt || p.createdAt) }}{{ p.method ? ' · ' + p.method.toUpperCase() : '' }}{{ p.receiptNo ? ' · ' + p.receiptNo : '' }}</small></div>
            <div class="r"><b>{{ money(p.amount) }}</b><span [class]="'st ' + p.status">{{ label[p.status] || p.status }}</span></div>
          </div>
        } @empty { @if (!loading()) { <div class="tq-card tq-empty">No online payments here yet.</div> } }
      </div>
    </ion-content>
  `,
  styles: `
    .warn { display: flex; gap: 8px; align-items: center; padding: 12px 14px; margin-bottom: 10px; color: #92400e; background: #fffbeb; text-decoration: none; font-size: 13.5px; }
    .sum { display: flex; gap: 12px; align-items: center; padding: 14px; margin-bottom: 10px; }
    .si { width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 23px; color: #fff; background: linear-gradient(135deg, #16a34a, #22c55e); }
    .sum div { display: grid; } .sum small { color: #64748b; font-size: 12.5px; } .sum b { font-size: 22px; }
    .chips { display: flex; gap: 8px; margin-bottom: 10px; }
    .chips button { border: 1px solid #e2e8f0; background: #fff; border-radius: 99px; padding: 8px 14px; font: inherit; font-weight: 700; font-size: 13px; color: #475569; }
    .chips button.on { background: var(--tq-blue); border-color: var(--tq-blue); color: #fff; }
    .row { display: flex; gap: 10px; padding: 12px 14px; margin-bottom: 8px; animation: fxUp .35s var(--ease-out) both; }
    .grow { flex: 1; display: grid; gap: 2px; min-width: 0; } .grow small { color: #64748b; font-size: 12.5px; }
    .r { display: grid; justify-items: end; gap: 4px; } .r b { font-size: 15.5px; }
    .st { font-size: 11.5px; font-weight: 700; padding: 3px 8px; border-radius: 99px; } .st.PAID { color: #15803d; background: #dcfce7; } .st.CREATED { color: #b45309; background: #fef3c7; } .st.FAILED { color: #64748b; background: #f1f5f9; }
  `,
})
export class OnlinePaymentsPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected filters: [string, string][] = [['PAID', 'Paid'], ['CREATED', 'Not finished'], ['', 'All']];
  protected label = LABEL;
  protected filter = signal('PAID');
  protected items = signal<any[]>([]);
  protected loading = signal(true);
  protected off = signal(false);
  protected total = computed(() => this.items().filter((p) => p.status === 'PAID').reduce((a, p) => a + Number(p.amount || 0), 0));
  protected money = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  protected when = (d: string) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }) : '');
  ionViewWillEnter() { this.load(); this.api.get('/school/online-payments/available').then((r) => this.off.set(!r.data.enabled)).catch(() => {}); }
  setFilter(f: string) { this.filter.set(f); this.load(); }
  async load() {
    this.loading.set(true);
    try { this.items.set((await this.api.get('/school/online-payments', this.filter() ? { status: this.filter() } : {})).data.items || []); }
    catch (e) { this.ui.error(e); } finally { this.loading.set(false); }
  }
}
