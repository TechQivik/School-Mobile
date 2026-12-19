import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonButtons, IonContent, IonHeader, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { BarsComponent } from '../shared/bars.component';

const inr = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

/** School Admin: reports & analytics (GET /school/reports/overview, needs the REPORTS module). */
@Component({
  selector: 'app-school-reports',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSpinner, IonRefresher, IonRefresherContent, BarsComponent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Reports</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().then(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (err()) {
          <div class="tq-card tq-pad err">{{ err() }}</div>
        } @else if (!r()) {
          <div class="tq-empty"><ion-spinner /></div>
        } @else {
          <div class="kpis">
            <div class="tq-card k"><small>Students</small><b>{{ r().totals.students }}</b></div>
            <div class="tq-card k"><small>Teachers</small><b>{{ r().totals.teachers }}</b></div>
            <div class="tq-card k"><small>Attendance (30 days)</small><b>{{ r().attendanceLast30Days.presentPercentage === null ? '—' : r().attendanceLast30Days.presentPercentage + '%' }}</b></div>
            <div class="tq-card k"><small>Fees collected</small><b>{{ r().fees.collectionRate }}%</b></div>
          </div>
          <div class="tq-section-title">Fees</div>
          <div class="tq-card tq-pad">
            <app-bars [rows]="feeRows()" color="linear-gradient(90deg,#34d399,#16a34a)" />
          </div>
          @if (r().feesByClass?.length) {
            <div class="tq-section-title">Fees by class</div>
            <div class="tq-card tq-pad">
              @for (x of r().feesByClass; track x.label + x.category) {
                <div class="fc">
                  <div class="fl"><b>{{ x.label }}</b>@if (x.category === 'TRANSPORT') { <span class="tq-chip">Transport</span> }<span class="fr">{{ pctOf(x.collected, x.billed) }}%</span></div>
                  <div class="fb"><span class="tq-grow" [style.width.%]="pctOf(x.collected, x.billed)"></span></div>
                  <small>{{ inr(x.collected) }} collected of {{ inr(x.billed) }} · {{ inr(x.due) }} due · {{ x.invoices }} invoice(s)</small>
                </div>
              }
            </div>
          }
          @if (r().feedbackByCategory?.length || r().feedbackByClass?.length) {
            <div class="tq-section-title">Feedback</div>
            <div class="tq-card tq-pad">
              <app-bars [rows]="fbRows()" color="linear-gradient(90deg,#fbbf24,#f59e0b)" />
              @if (r().feedbackByClass?.length) {
                <div class="sub">By class</div>
                @for (x of r().feedbackByClass; track x.label) {
                  <div class="fbc"><span>{{ x.label }}</span><span>{{ x.count }} · ★ {{ x.averageRating }}{{ x.open ? ' · ' + x.open + ' open' : '' }}</span></div>
                }
              }
            </div>
          }
          <div class="tq-section-title">Students by class</div>
          <div class="tq-card tq-pad"><app-bars [rows]="classRows()" /></div>
          <div class="tq-section-title">Admissions</div>
          <div class="tq-card tq-pad"><app-bars [rows]="admRows()" color="linear-gradient(90deg,#a78bfa,#7c3aed)" /></div>
          @if (r().academicByClass?.length) {
            <div class="tq-section-title">Academic performance by class</div>
            @for (x of r().academicByClass; track x.label) {
              <div class="tq-card crow"><b>{{ x.label }}</b>
                <span>{{ x.students }} students · average {{ x.averagePercentage == null ? '—' : x.averagePercentage + '%' }} · pass {{ x.passRate == null ? '—' : x.passRate + '%' }}{{ x.exams != null ? ' · ' + x.exams + ' exam(s)' : '' }}</span></div>
            }
          }
          @if (r().activitiesByClass?.length) {
            <div class="tq-section-title">Activities by class</div>
            @for (x of r().activitiesByClass; track x.label) {
              <div class="tq-card crow"><b>{{ x.label }}</b>
                <span>{{ x.dailyActivities }} daily activities · {{ x.achievements }} achievements{{ cats(x.categories) ? ' · ' + cats(x.categories) : '' }}</span></div>
            }
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .fc + .fc { margin-top: 12px; } .fl { display: flex; align-items: center; gap: 8px; font-size: 14px; } .fr { margin-left: auto; font-weight: 700; }
    .fb { height: 8px; border-radius: 99px; background: #fee2e2; margin: 5px 0 3px; overflow: hidden; } .fb span { display: block; height: 100%; background: linear-gradient(90deg,#34d399,#16a34a); border-radius: 99px; }
    .fc small { color: var(--tq-muted); font-size: 12px; }
    .sub { font-size: 12px; font-weight: 700; color: var(--tq-muted); text-transform: uppercase; letter-spacing: .4px; margin: 14px 0 6px; }
    .fbc { display: flex; justify-content: space-between; font-size: 13.5px; padding: 6px 0; border-top: 1px solid #f1f5f9; }
    .crow { padding: 12px 14px; margin-bottom: 8px; display: grid; gap: 3px; } .crow span { font-size: 13px; color: var(--tq-muted); }
    .kpis { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .k { padding: 14px; } .k small { display: block; font-size: 12px; color: var(--tq-muted); } .k b { font-size: 22px; letter-spacing: -0.5px; }
    .err { color: #b45309; }
  `,
})
export class SchoolReportsPage {
  private api = inject(ApiService);
  protected r = signal<any>(null);
  protected err = signal('');
  protected inr = inr;
  protected pctOf = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  protected fbRows = computed(() => (this.r()?.feedbackByCategory || []).map((x: any) => ({ label: x.category.charAt(0) + x.category.slice(1).toLowerCase(), value: x.count, text: `${x.count} · ★ ${x.averageRating}` })));
  protected feeRows = computed(() => {
    const f = this.r()?.fees;
    return f ? [{ label: 'Billed', value: f.billed, text: inr(f.billed) }, { label: 'Collected', value: f.collected, text: inr(f.collected) }, { label: 'Due', value: f.due, text: inr(f.due) }] : [];
  });
  protected classRows = computed(() => (this.r()?.studentsByClass || []).map((c: any) => ({ label: `${c.label}${c.board ? ' · ' + c.board : ''}`, value: c.students })));
  protected cats = (c: Record<string, number> = {}) => Object.entries(c || {}).map(([k, v]) => `${k.replaceAll('_', ' ').toLowerCase()} ${v}`).join(', ');
  protected admRows = computed(() => Object.entries(this.r()?.admissionsByStatus || {}).map(([k, v]) => ({ label: k, value: v as number })));

  ionViewWillEnter() {
    this.load();
  }
  async load() {
    try {
      this.r.set((await this.api.get('/school/reports/overview')).data);
      this.err.set('');
    } catch (e: any) {
      this.err.set(e.message);
    }
  }
}
