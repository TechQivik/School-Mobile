import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButtons, IonContent, IonHeader, IonMenuButton, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

/** Super Admin: create a complete sample school (LKG–12 × 3 sections × 25 students, every module filled) or delete it. Same as the website: Schools → Demo school. */
@Component({
  selector: 'app-admin-demo-school',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSpinner, FormsModule],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Demo school</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        @if (!st()) { <div class="tq-empty"><ion-spinner /></div> }
        @else {
          @if (st().job?.status === 'RUNNING') {
            <div class="tq-card tq-pad center" data-testid="dm-running"><ion-spinner /><b style="display:block;margin-top:8px">Creating the demo school…</b><p class="muted">{{ st().job.step }}. About 1–2 minutes.</p></div>
          } @else if (st().job?.status === 'DONE') {
            <div class="tq-card tq-pad" data-testid="dm-done">
              <b style="color:#15803d">✓ {{ st().job.result.name }} is ready ({{ st().job.result.academicYear }})</b>
              <div class="kpis" style="margin:10px 0">
                @for (k of stats(); track k[0]) { <div class="tq-card k"><small>{{ k[0] }}</small><b>{{ k[1] }}</b></div> }
              </div>
              @for (l of st().job.result.logins; track l.email) { <div class="lg"><small>{{ l.role }}</small><b>{{ l.email }}</b></div> }
              <p class="muted">Password for every demo login: the one you chose. {{ st().job.result.pattern }}.</p>
            </div>
          } @else {
            <div class="tq-card tq-pad">
              @if (st().job?.status === 'FAILED') { <p style="color:#c53030">Last try failed: {{ st().job.error }}</p> }
              <p class="muted" style="margin-top:0">A complete sample school: LKG to Class 12, sections A, B, C, 25 students each, all subjects, teachers, timetable, attendance, fees, marks, transport, payroll and every other module. All names are made up.</p>
              <label class="lbl">School name<input class="in" [(ngModel)]="f.name" /></label>
              <div class="two"><label class="lbl">School code<input class="in" [(ngModel)]="f.code" /></label><label class="lbl">Students / section<input class="in" type="number" [(ngModel)]="f.perSection" /></label></div>
              <label class="lbl">Password for all demo logins (min 10)<input class="in" [(ngModel)]="f.password" placeholder="e.g. Demo@2026School" data-testid="dm-password" /></label>
              <button class="btn wide" [disabled]="busy() || (f.password || '').length < 10" (click)="create()" data-testid="dm-create">Create demo school</button>
            </div>
          }
          @if (st().schools?.length) {
            <div class="tq-section-title">Demo schools</div>
            @for (s of st().schools; track s._id) {
              <div class="tq-card tq-pad row sc"><div class="grow"><b>{{ s.name }}</b><div class="muted">{{ s.code }}</div></div><button class="btn ghost" style="color:#c53030" [disabled]="st().job?.status === 'RUNNING'" (click)="remove(s)" data-testid="dm-delete">Delete</button></div>
            }
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .kpis { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .k { padding: 14px; } .k small { display: block; font-size: 12px; color: var(--tq-muted); } .k b { font-size: 20px; letter-spacing: -0.4px; }
    .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; } .sc { margin-bottom: 10px; }
    .muted { color: #64748b; font-size: 12.5px; }
    .btn { border: 0; border-radius: 12px; height: 40px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; } .btn.ghost { background: #eef2ff; color: #3730a3; } .btn:disabled { opacity: .5; } .wide { width: 100%; }
    .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 3px 9px; background: #f1f5f9; color: #475569; } .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.DRAFT, .chip.NOT_STARTED { background: #fef3c7; color: #b45309; }
    .in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
    .filters { display: flex; gap: 6px; margin-bottom: 12px; overflow-x: auto; } .filters button { border: 1px solid #dbe3f0; background: #fff; border-radius: 999px; padding: 6px 12px; font-weight: 700; color: #475569; white-space: nowrap; } .filters button.on { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; }
    .sheet { height: 100%; background: #f8fafc; display: flex; flex-direction: column; }
    .sheet-head { display: flex; align-items: center; gap: 6px; padding: calc(10px + env(safe-area-inset-top)) 10px 10px; background: #fff; border-bottom: 1px solid #e2e8f0; }
    .sheet-body { flex: 1; overflow-y: auto; padding: 14px; } .sheet-foot { padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); background: #fff; border-top: 1px solid #e2e8f0; }
    .icon-btn { border: 0; background: none; font-size: 20px; color: #475569; padding: 6px; }
    .lbl { display: grid; gap: 5px; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 12px; }
    .chk { display: flex; gap: 10px; align-items: center; margin-bottom: 12px; font-size: 14px; } .chk input { width: 20px; height: 20px; } .chk.big { font-weight: 800; font-size: 15px; background: #fff; border-radius: 12px; padding: 12px; }
    .seg { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; } .seg button { border: 1px solid #e2e8f0; background: #fff; border-radius: 12px; padding: 12px 10px; text-align: left; display: grid; gap: 3px; } .seg button.on { border-color: var(--tq-primary, #1447e6); background: #eff6ff; } .seg small { color: #64748b; font-size: 11.5px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .center { text-align: center; } .lg { padding: 8px 0; border-top: 1px solid #eef2f7; } .lg small { display: block; color: #64748b; font-size: 12px; } .lg b { font-size: 13.5px; word-break: break-all; }
  `,
})
export class AdminDemoSchoolPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected st = signal<any>(null);
  protected busy = signal(false);
  protected f: any = { name: 'Techqivik Demo School', code: 'DEMO', perSection: 25, password: '' };
  private timer: any;
  protected stats = () => { const t = this.st()?.job?.result?.totals || {}; return [['Classes', t.classes], ['Students', t.students], ['Teachers', t.teachers], ['Subjects', t.subjects], ['Fee invoices', t.feeInvoices], ['Logins', t.users]].map(([k, v]) => [k, (v || 0).toLocaleString('en-IN')]); };

  ionViewWillEnter() { this.load(); }
  ionViewWillLeave() { clearTimeout(this.timer); }
  async load() {
    try { const r = await this.api.get('/admin/demo-school'); this.st.set(r.data); clearTimeout(this.timer); if (r.data.job?.status === 'RUNNING') this.timer = setTimeout(() => this.load(), 2500); }
    catch (e) { this.ui.error(e); }
  }
  async create() {
    this.busy.set(true);
    try { await this.api.post('/admin/demo-school', { ...this.f, code: String(this.f.code || 'DEMO').toUpperCase() }); setTimeout(() => this.load(), 800); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async remove(s: any) {
    if (!(await this.ui.confirm('Delete demo school', `Delete ${s.name} and all its sample data and logins? This cannot be undone.`, 'Delete'))) return;
    try { const r = await this.api.delete(`/admin/demo-school/${s._id}`); this.ui.toast(r.message || 'Deleted.', 'success'); this.load(); } catch (e) { this.ui.error(e); }
  }
}
