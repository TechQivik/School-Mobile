import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { FilesService } from '../../core/files.service';
import { UiService } from '../../core/ui.service';

const monthName = (m: string) => { const [y, mo] = String(m || '').split('-').map(Number); return y ? new Date(y, mo - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : m; };
const rs = (n: number) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

/** Staff: my payslips (month, earnings, deductions, net) with PDF download. */
@Component({
  selector: 'app-payslips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonSpinner],
  template: `
    <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
      <ion-buttons slot="start"><ion-back-button defaultHref="/profile" /></ion-buttons><ion-title>My payslips</ion-title>
    </ion-toolbar></ion-header>
    <ion-content>
      <div class="tq-page">
        @if (loading()) { <div class="center"><ion-spinner /></div> }
        @else if (err()) { <div class="err">{{ err() }}</div> }
        @else {
          @for (p of items(); track p._id) {
            <div class="slip tq-card" data-testid="slip">
              <div class="hd"><b>{{ month(p.month) }}</b><span [class.paid]="p.status === 'PAID'">{{ p.status === 'PAID' ? 'Paid' : 'Being prepared' }}</span></div>
              <div class="net">{{ rs(p.net) }}<small>net pay</small></div>
              <div class="grid">
                <div><span>Gross</span><b>{{ rs(p.gross || (p.basic + p.allowances)) }}</b></div>
                <div><span>Paid days</span><b>{{ p.paidDays ?? '—' }}</b></div>
                <div><span>LOP days</span><b>{{ p.lopDays || 0 }}</b></div>
                <div><span>Deductions</span><b>{{ rs(p.totalDeductions ?? p.deductions) }}</b></div>
              </div>
              <button class="btn" (click)="pdf(p)">⬇ Download payslip (PDF)</button>
            </div>
          } @empty { <div class="empty tq-card">No payslips yet. They appear here after the school runs payroll.</div> }
        }
      </div>
    </ion-content>
  `,
  styles: [`
    .slip { padding: 14px; margin-bottom: 12px; } .hd { display: flex; justify-content: space-between; align-items: center; }
    .hd span { font-size: 11.5px; font-weight: 700; border-radius: 999px; padding: 3px 10px; background: #fef3c7; color: #b45309; } .hd span.paid { background: #dcfce7; color: #15803d; }
    .net { font-size: 26px; font-weight: 800; color: var(--tq-primary, #1447e6); margin: 8px 0; } .net small { font-size: 12px; color: #64748b; font-weight: 600; margin-left: 6px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; font-size: 13px; } .grid div { display: flex; justify-content: space-between; } .grid span { color: #64748b; }
    .btn { width: 100%; height: 42px; margin-top: 12px; border: 1px solid #c7d2fe; background: #eef2ff; color: #3730a3; border-radius: 12px; font-weight: 700; }
    .empty { padding: 18px; color: #64748b; text-align: center; font-size: 13.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 12px; } .center { display: grid; place-items: center; padding: 30px; }
  `],
})
export class PayslipsPage {
  private api = inject(ApiService);
  private files = inject(FilesService);
  private ui = inject(UiService);
  protected loading = signal(true);
  protected err = signal('');
  protected items = signal<any[]>([]);
  protected month = monthName;
  protected rs = rs;
  async ionViewWillEnter() {
    try { this.items.set((await this.api.get('/school/payroll/mine')).data.items || []); }
    catch (e: any) { this.err.set(e?.message || 'Could not load payslips.'); }
    finally { this.loading.set(false); }
  }
  async pdf(p: any) {
    try { const n = await this.files.downloadAndOpen(`/school/payroll/${p._id}/payslip.pdf`, `payslip-${p.month}.pdf`, 'Payslip'); this.ui.toast(`Saved ${n}`, 'success'); }
    catch (e) { this.ui.error(e); }
  }
}
