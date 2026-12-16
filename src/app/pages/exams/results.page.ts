import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar, NavController } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { FamilyService } from '../../core/family.service';
import { FilesService } from '../../core/files.service';
import { UiService } from '../../core/ui.service';
import { ExamOpt, examStyles, loadExams } from './exam-common';

/** Staff: class results, publish, report cards, remarks (with AI). Parents / students: own results + report card. */
@Component({
  selector: 'app-results',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button [defaultHref]="family.isFamily() ? '/home' : '/m/exams'" /></ion-buttons><ion-title>{{ family.isFamily() ? 'Exam results' : 'Results & report cards' }}</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="reload().then(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (err()) { <div class="err">{{ err() }}</div> }
        <!-- ======== parents / students ======== -->
        @if (family.isFamily()) {
          @if (family.children().length > 1) {
            <div class="pick">@for (c of family.children(); track c._id) { <button class="chip" [class.on]="family.selected()?._id === c._id" (click)="family.select(c._id); loadMine()">{{ c.name.split(' ')[0] }}</button> }</div>
          }
          @if (mine() === null) { <div class="tq-empty"><ion-spinner /></div> }
          @for (e of mine() || []; track e.examId) {
            <button class="tq-card exam" [class.open]="examId() === e.examId" (click)="openMine(e.examId)">
              <div><b>{{ e.name }}</b><small>{{ e.term || '' }}</small></div>
              @if (e.summary) { <div class="score"><b>{{ e.summary.percentage }}%</b><span class="pill" [class.pass]="e.summary.result === 'PASS'" [class.fail]="e.summary.result === 'FAIL'">{{ e.summary.grade }} · {{ e.summary.result === 'PASS' ? 'Pass' : e.summary.result === 'FAIL' ? 'Fail' : 'Pending' }}</span></div> }
            </button>
            @if (examId() === e.examId && d()) {
              @let me = d().results[0];
              @if (me) {
                <div class="tq-card subj">
                  @for (s of me.subjects; track s.subjectId) {
                    <div class="sr"><span>{{ s.subject }}</span><b [class.red]="s.absent || (s.marks !== null && !s.pass)">{{ s.absent ? 'Absent' : s.marks === null ? '—' : s.marks + ' / ' + s.maxMarks }}</b><small>{{ s.grade }}</small></div>
                  }
                  <div class="sr tot"><span>Total</span><b>{{ me.total }} / {{ me.max }}</b><small>{{ me.grade }}</small></div>
                  @if (me.rank) { <div class="meta">Rank {{ me.rank }} of {{ me.outOf }} · class average {{ d().stats?.classAverage }}%</div> }
                </div>
                <button class="btn" [disabled]="busy()" (click)="card(me.studentId, me.name)">{{ busy() ? 'Preparing…' : 'Download report card' }}</button>
                @if (e.acknowledgement) {
                  <div class="ok">✓ Report card acknowledged by {{ e.acknowledgement.parentName }} on {{ ackDate(e.acknowledgement.acknowledgedAt) }}</div>
                } @else if (isParent()) {
                  <button class="btn alt" [disabled]="busy()" (click)="acknowledge(e, me.studentId)">I have seen this report card</button>
                }
              }
            }
          } @empty { @if (mine()) { <div class="tq-empty">No published results yet.</div> } }
        } @else {
          <!-- ======== school admin / teachers ======== -->
          <select class="sel" [ngModel]="examId()" (ngModelChange)="pick($event)" aria-label="Exam">
            <option value="">Choose an exam…</option>
            @for (e of exams(); track e._id) { <option [value]="e._id">{{ e.name }}{{ e.className ? ' – ' + e.className : '' }}</option> }
          </select>
          @if (d(); as r) {
            @if (r.exam.classes?.length > 1) {
              <div class="pick">@for (c of r.exam.classes; track c._id) { <button class="chip" [class.on]="c._id === r.exam.classId" (click)="pickClass(c._id)">{{ c.name }}{{ c.section ? ' ' + c.section : '' }}</button> }</div>
            }
            <div class="kpis">
              <div class="tq-card k"><small>Pass %</small><b>{{ r.stats.passPercent ?? '—' }}{{ r.stats.passPercent === null ? '' : '%' }}</b></div>
              <div class="tq-card k"><small>Class average</small><b>{{ r.stats.classAverage ?? '—' }}{{ r.stats.classAverage === null ? '' : '%' }}</b></div>
              <div class="tq-card k"><small>Marks complete</small><b>{{ r.stats.complete }}/{{ r.stats.students }}</b></div>
              <div class="tq-card k"><small>Status</small><b style="font-size:16px">{{ r.exam.published ? 'Published' : 'Not published' }}</b></div>
            </div>
            <div class="pick"><button class="chip" [class.on]="tab() === 'r'" (click)="tab.set('r')">Results</button><button class="chip" [class.on]="tab() === 'm'" (click)="openRemarks()">Remarks</button></div>
            @if (tab() === 'r') {
              @for (s of r.results; track s.studentId) {
                <button class="tq-card st" (click)="open.set(open() === s.studentId ? '' : s.studentId)">
                  <span class="rk">{{ s.rank || '—' }}</span>
                  <span class="nm"><b>{{ s.name }}</b><small>Roll {{ s.rollNo || '—' }} · {{ s.total }}/{{ s.max }}</small></span>
                  <span class="score"><b>{{ s.percentage }}%</b><span class="pill" [class.pass]="s.result === 'PASS'" [class.fail]="s.result === 'FAIL'" [class.pend]="s.result !== 'PASS' && s.result !== 'FAIL'">{{ s.result === 'INCOMPLETE' ? 'Missing' : s.result === 'PENDING' ? 'No marks' : s.grade + ' · ' + (s.result === 'PASS' ? 'Pass' : 'Fail') }}</span></span>
                </button>
                @if (open() === s.studentId) {
                  <div class="tq-card subj">
                    @for (x of s.subjects; track x.subjectId) { <div class="sr"><span>{{ x.subject }}</span><b [class.red]="x.absent || (x.marks !== null && !x.pass)">{{ x.absent ? 'AB' : x.marks ?? '—' }}</b><small>{{ x.grade }}</small></div> }
                    @if (s.entered) { <button class="btn alt" [disabled]="busy()" (click)="card(s.studentId, s.name)">Report card (PDF)</button> }
                  </div>
                }
              }
              <button class="btn alt" [disabled]="busy()" (click)="card('', 'class')">{{ busy() ? 'Preparing…' : 'All report cards (PDF)' }}</button>
              @if (r.exam.published ? isAdmin() : canMarks()) {
                @if (r.exam.published) { <button class="btn alt" (click)="unpublish()">Unpublish to correct marks</button> }
                @else { <button class="btn" (click)="publish()">Publish results to parents</button> }
              }
            } @else {
              @if (remarks() === null) { <div class="tq-empty"><ion-spinner /></div> }
              @else {
                @if (canMarks()) { <button class="btn alt" [disabled]="busy()" (click)="aiRemarks()">{{ busy() ? 'Qivi is writing…' : '✨ AI: write empty remarks' }}</button> }
                @for (x of remarks(); track x.studentId; let i = $index) {
                  <div class="tq-card rm"><b>{{ x.name }}</b><small>{{ x.result === 'PENDING' ? 'No marks yet' : x.percentage + '% · ' + x.grade }}</small>
                    <textarea rows="2" maxlength="300" [disabled]="!canMarks()" [ngModel]="x.remark" (ngModelChange)="editRemark(i, $event)" placeholder="Write a remark…"></textarea></div>
                }
                @if (canMarks()) { <button class="btn" [disabled]="busy() || !remarksDirty()" (click)="saveRemarks()">Save remarks</button> }
              }
            }
          } @else if (examId()) { <div class="tq-empty"><ion-spinner /></div> }
          @else { <div class="tq-empty">Choose an exam to see results.</div> }
        }
      </div>
    </ion-content>
  `,
  styles: examStyles + `
    .kpis { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 12px 0; }
    .k { padding: 12px 14px; } .k small { display: block; font-size: 12px; color: var(--tq-muted); } .k b { font-size: 22px; }
    .st, .exam { width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 8px; border: 0; text-align: left; font: inherit; }
    .exam { justify-content: space-between; } .exam div { display: flex; flex-direction: column; } .exam small, .nm small { color: var(--tq-muted); font-size: 12px; }
    .rk { width: 30px; height: 30px; border-radius: 50%; background: #eef2ff; color: #4338ca; display: grid; place-items: center; font-weight: 800; font-size: 13px; flex: none; }
    .nm { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .score { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; } .score b { font-size: 17px; }
    .subj { padding: 6px 14px 12px; margin: -2px 0 12px; }
    .sr { display: grid; grid-template-columns: 1fr auto 40px; gap: 8px; padding: 9px 0; border-bottom: 1px solid #f1f5f9; font-size: 14.5px; }
    .sr small { text-align: right; color: var(--tq-muted); font-weight: 700; } .sr .red { color: #be123c; }
    .sr.tot { border-bottom: 0; font-weight: 800; }
    .meta { font-size: 12.5px; color: var(--tq-muted); margin-top: 4px; }
    .rm { padding: 12px 14px; margin-top: 10px; display: flex; flex-direction: column; gap: 4px; } .rm small { color: var(--tq-muted); font-size: 12px; }
    .rm textarea { width: 100%; border: 1px solid var(--tq-border); border-radius: 12px; padding: 10px; font: inherit; font-size: 14px; margin-top: 4px; }
  `,
})
export class ResultsPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private files = inject(FilesService);
  private route = inject(ActivatedRoute);
  protected family = inject(FamilyService);
  protected exams = signal<ExamOpt[]>([]);
  protected examId = signal('');
  protected d = signal<any>(null);
  protected mine = signal<any[] | null>(null);
  protected err = signal('');
  protected busy = signal(false);
  protected tab = signal<'r' | 'm'>('r');
  protected open = signal('');
  protected remarks = signal<any[] | null>(null);
  protected isAdmin = computed(() => this.auth.user()?.role === 'SCHOOL_ADMIN');
  protected isParent = computed(() => this.auth.user()?.role === 'PARENT');
  /** Exams can cover several classes: results are shown one class at a time. */
  private classId = '';
  private cq() { const c = this.d()?.exam?.classId || this.classId; return c ? { classId: c } : {}; }
  protected ackDate = (d: any) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
  async acknowledge(e: any, studentId: string) {
    if (!(await this.ui.confirm('Acknowledge report card?', 'This tells the school you have seen this report card.', 'Acknowledge'))) return;
    this.busy.set(true);
    try {
      const r = await this.api.post(`/school/exams/${e.examId}/report-card/${studentId}/acknowledge`, {});
      this.mine.update((list) => (list || []).map((x) => (x.examId === e.examId ? { ...x, acknowledgement: r.data.acknowledgement } : x)));
      this.ui.toast(r.message || 'Report card acknowledged', 'success');
    } catch (err) { this.ui.error(err); } finally { this.busy.set(false); }
  }
  async pickClass(id: string) { this.classId = id; this.remarks.set(null); this.tab.set('r'); this.d.set(null); await this.load(); }
  protected canMarks = computed(() => { const p = this.auth.permissions()?.['MARKS']; return this.isAdmin() ? !p || p.includes('edit') : !!p?.includes('edit'); });
  protected remarksDirty = computed(() => (this.remarks() || []).some((r) => r.dirty));

  async ionViewWillEnter() {
    await this.family.load();
    const id = this.route.snapshot.queryParamMap.get('exam') || '';
    if (this.family.isFamily()) { await this.loadMine(); if (id) this.openMine(id); return; }
    try { this.exams.set(await loadExams(this.api)); } catch (e: any) { this.err.set(e.message); }
    if (id && id !== this.examId()) this.pick(id);
  }
  async reload() { if (this.family.isFamily()) return this.loadMine(); if (this.examId()) return this.load(); }

  // parents
  async loadMine() {
    this.mine.set(null); this.d.set(null); this.examId.set('');
    try { const r = await this.api.get('/school/my-results', { childId: this.family.selected()?._id }); this.mine.set(r.data.exams); } catch (e: any) { this.err.set(e.message); this.mine.set([]); }
  }
  async openMine(id: string) {
    if (this.examId() === id) { this.examId.set(''); return; }
    this.examId.set(id); this.d.set(null);
    try {
      const r = await this.api.get(`/school/exams/${id}/results`);
      const kid = this.family.selected()?._id;
      this.d.set({ ...r.data, results: r.data.results.filter((x: any) => !kid || x.studentId === kid) });
    } catch (e: any) { this.err.set(e.message); }
  }

  // staff
  async pick(id: string) { this.examId.set(id); this.classId = this.route.snapshot.queryParamMap.get('class') || ''; this.d.set(null); this.remarks.set(null); this.tab.set('r'); if (id) await this.load(); }
  async load() { this.err.set(''); try { const d = (await this.api.get(`/school/exams/${this.examId()}/results`, this.classId ? { classId: this.classId } : {})).data; this.d.set(d); this.classId = d.exam?.classId || this.classId; } catch (e: any) { this.err.set(e.message); } }
  async card(studentId: string, name: string) {
    this.busy.set(true);
    try {
      const c = this.family.isFamily() ? '' : this.d()?.exam?.classId ? `?classId=${this.d().exam.classId}` : '';
      const path = (studentId ? `/school/exams/${this.examId()}/report-card/${studentId}` : `/school/exams/${this.examId()}/report-cards`) + c;
      const file = await this.files.downloadAndOpen(path, `report-card-${name}.pdf`, 'Report card');
      this.ui.toast(`Saved ${file}`, 'success');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async publish() {
    const missing = (this.d()?.stats?.subjects || []).filter((s: any) => s.entered < this.d().stats.students).map((s: any) => s.subject);
    if (!(await this.ui.confirm('Publish results?', missing.length ? `Marks are missing in ${missing.join(', ')}. Publish anyway? Parents will see the results.` : 'Parents and students will see the results. Marks will be locked.', 'Publish'))) return;
    try { const r = await this.api.post(`/school/exams/${this.examId()}/publish`, { force: true, ...this.cq() }); this.ui.toast(r.message, 'success'); this.load(); } catch (e) { this.ui.error(e); }
  }
  async unpublish() {
    if (!(await this.ui.confirm('Unpublish results?', 'Parents will stop seeing them until you publish again.', 'Unpublish'))) return;
    try { const r = await this.api.post(`/school/exams/${this.examId()}/unpublish`, {}); this.ui.toast(r.message, 'success'); this.load(); } catch (e) { this.ui.error(e); }
  }
  async openRemarks() {
    this.tab.set('m');
    if (this.remarks()) return;
    try { const r = await this.api.get(`/school/exams/${this.examId()}/remarks`, this.cq()); this.remarks.set(r.data.students.map((s: any) => ({ ...s, dirty: false }))); } catch (e: any) { this.err.set(e.message); this.remarks.set([]); }
  }
  editRemark(i: number, v: string) { this.remarks.update((rs) => (rs || []).map((r, j) => (j === i ? { ...r, remark: v, dirty: true } : r))); }
  async aiRemarks() {
    const empty = (this.remarks() || []).filter((r) => !String(r.remark || '').trim() && r.result !== 'PENDING').map((r) => r.studentId);
    if (!empty.length) { this.ui.toast('Every student already has a remark.'); return; }
    this.busy.set(true);
    try {
      const r = await this.api.post(`/school/exams/${this.examId()}/remarks/ai`, { ...this.cq(), studentIds: empty });
      const by = new Map<string, string>(r.data.remarks.map((x: any) => [String(x.studentId), x.remark]));
      this.remarks.update((rs) => (rs || []).map((x) => (by.has(String(x.studentId)) ? { ...x, remark: by.get(String(x.studentId)), dirty: true } : x)));
      this.ui.toast(`Qivi drafted ${by.size} remark(s). Read and edit, then save.`, 'success');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async saveRemarks() {
    const list = (this.remarks() || []).filter((r) => r.dirty).map((r) => ({ studentId: r.studentId, remark: r.remark }));
    try { const r = await this.api.put(`/school/exams/${this.examId()}/remarks`, { ...this.cq(), remarks: list }); this.ui.toast(r.message, 'success'); this.remarks.update((rs) => (rs || []).map((x) => ({ ...x, dirty: false }))); } catch (e) { this.ui.error(e); }
  }
}
