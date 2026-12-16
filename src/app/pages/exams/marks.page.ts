import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonFooter, IonHeader, IonSpinner, IonTitle, IonToggle, IonToolbar, NavController } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { ExamOpt, examStyles, loadExams } from './exam-common';

interface Row { studentId: string; name: string; rollNo: string; value: string; absent: boolean; saved: boolean; dirty: boolean; }

/** Teachers: enter marks for one subject – whole class on one screen, Absent switch, checks before saving. */
@Component({
  selector: 'app-marks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonFooter, IonSpinner, IonToggle],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/m/exams" /></ion-buttons><ion-title>Marks entry</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        <select class="sel" [ngModel]="examId()" (ngModelChange)="pickExam($event)" aria-label="Exam">
          <option value="">Choose an exam…</option>
          @for (e of exams(); track e._id) { <option [value]="e._id">{{ e.name }}{{ e.className ? ' – ' + e.className : '' }}</option> }
        </select>
        @if (err()) { <div class="err">{{ err() }}</div> }
        @if (sheet(); as s) {
          @if (s.exam.classes?.length > 1) {
            <div class="pick" style="margin-top:10px">
              @for (c of s.exam.classes; track c._id) { <button class="chip" [class.on]="c._id === s.exam.classId" (click)="pickClass(c._id)">{{ c.name }}{{ c.section ? ' ' + c.section : '' }}</button> }
            </div>
          }
          <div class="pick" style="margin-top:10px">
            @for (x of s.schedule; track x.subjectId) { <button class="chip" [class.on]="x.subjectId === s.subject?.subjectId" (click)="pickSubject(x.subjectId)">{{ x.subject }}<small>{{ x.entered }}/{{ rows().length }}</small></button> }
          </div>
          <div class="bar"><span>Out of <b>{{ max() }}</b> · pass {{ s.subject?.passMarks }}</span><span>{{ filled() }}/{{ rows().length }} filled</span></div>
          @if (s.exam.published) { <div class="warn">Results are published, so marks are locked.</div> }
          @else if (!canEdit()) { <div class="warn">You can view marks only. Ask the School Admin for “Marks” edit access.</div> }
          @for (r of rows(); track r.studentId; let i = $index) {
            <div class="mrow tq-card" [class.bad]="bad(r)">
              <div class="who"><b>{{ r.name }}</b><small>Roll {{ r.rollNo || '—' }}{{ r.dirty ? ' · not saved' : r.saved ? ' · saved' : '' }}</small></div>
              <input [id]="'mk-' + i" class="mk" inputmode="decimal" enterkeyhint="next" [disabled]="!canEdit() || r.absent" [placeholder]="r.absent ? 'AB' : '—'" [ngModel]="r.absent ? '' : r.value" (ngModelChange)="set(i, { value: clean($event) })" (keyup.enter)="next(i)" [attr.aria-label]="'Marks for ' + r.name" />
              <label class="ab"><ion-toggle [checked]="r.absent" [disabled]="!canEdit()" (ionChange)="set(i, { absent: $any($event).detail.checked })" [attr.aria-label]="r.name + ' absent'" /><small>Absent</small></label>
              @if (bad(r)) { <div class="ce">Marks must be 0 to {{ max() }}</div> }
            </div>
          } @empty { <div class="tq-empty">No students in this class.</div> }
        } @else if (examId() && !err()) { <div class="tq-empty"><ion-spinner /></div> }
        @else if (!examId()) { <div class="tq-empty">Choose an exam to enter marks.</div> }
      </div>
    </ion-content>
    @if (sheet() && canEdit()) {
      <ion-footer class="ion-no-border"><div class="foot"><button class="btn" [disabled]="busy() || !dirty()" (click)="save()">{{ busy() ? 'Saving…' : errors() ? 'Fix ' + errors() + ' mark(s)' : 'Save marks' }}</button></div></ion-footer>
    }
  `,
  styles: examStyles + `
    .mrow { display: grid; grid-template-columns: 1fr 92px 64px; align-items: center; gap: 10px; padding: 10px 12px; margin-bottom: 8px; }
    .mrow.bad { border: 1.5px solid #e11d48; background: #fff7f8; }
    .who { display: flex; flex-direction: column; min-width: 0; } .who b { font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .who small { font-size: 12px; color: var(--tq-muted); }
    .mk { width: 92px; height: 44px; border-radius: 12px; border: 1.5px solid var(--tq-border); text-align: center; font: inherit; font-size: 18px; font-weight: 800; }
    .mk:disabled { background: #f1f5f9; }
    .ab { display: flex; flex-direction: column; align-items: center; gap: 2px; } .ab small { font-size: 11px; color: var(--tq-muted); }
    .ce { grid-column: 1 / -1; color: #e11d48; font-size: 12px; }
    .foot { padding: 8px 16px calc(8px + env(safe-area-inset-bottom)); background: var(--ion-background-color, #f6f8fc); }
  `,
})
export class MarksPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private route = inject(ActivatedRoute);
  protected exams = signal<ExamOpt[]>([]);
  protected examId = signal('');
  protected sheet = signal<any>(null);
  protected rows = signal<Row[]>([]);
  protected err = signal('');
  protected busy = signal(false);
  protected max = computed(() => this.sheet()?.subject?.maxMarks ?? 0);
  protected filled = computed(() => this.rows().filter((r) => r.absent || r.value !== '').length);
  protected dirty = computed(() => this.rows().some((r) => r.dirty));
  protected errors = computed(() => this.rows().filter((r) => this.bad(r)).length);
  protected canEdit = computed(() => {
    const p = this.auth.permissions()?.['MARKS'];
    const allowed = this.auth.user()?.role === 'SCHOOL_ADMIN' ? !p || p.includes('edit') : !!p?.includes('edit');
    return allowed && !this.sheet()?.exam?.published;
  });

  async ionViewWillEnter() {
    try { this.exams.set(await loadExams(this.api)); } catch (e: any) { this.err.set(e.message); }
    const id = this.route.snapshot.queryParamMap.get('exam');
    if (id && id !== this.examId()) this.pickExam(id);
  }
  clean = (v: string) => String(v ?? '').replace(/[^0-9.]/g, '');
  bad = (r: Row) => !r.absent && r.value !== '' && (isNaN(Number(r.value)) || Number(r.value) < 0 || Number(r.value) > this.max() || Math.round(Number(r.value) * 2) !== Number(r.value) * 2);
  set(i: number, patch: Partial<Row>) { this.rows.update((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch, dirty: true } : r))); }
  next(i: number) { (document.getElementById(`mk-${i + 1}`) as HTMLInputElement | null)?.focus(); }

  /** Exams can cover several classes: marks are entered one class at a time. */
  private classId = '';
  async pickExam(id: string) { this.examId.set(id); this.classId = this.route.snapshot.queryParamMap.get('class') || ''; this.sheet.set(null); if (id) await this.load(); }
  async pickClass(id: string) {
    if (this.dirty() && !(await this.ui.confirm('Unsaved marks', 'Leave this class without saving?', 'Leave'))) return;
    this.classId = id;
    await this.load(this.sheet()?.subject?.subjectId);
  }
  async pickSubject(sid: string) {
    if (this.dirty() && !(await this.ui.confirm('Unsaved marks', 'Leave this subject without saving?', 'Leave'))) return;
    await this.load(sid);
  }
  async load(subjectId?: string) {
    this.err.set('');
    try {
      const r = await this.api.get(`/school/exams/${this.examId()}/marks-sheet`, { ...(subjectId ? { subjectId } : {}), ...(this.classId ? { classId: this.classId } : {}) });
      this.sheet.set(r.data);
      this.classId = r.data.exam?.classId || this.classId;
      this.rows.set(r.data.students.map((s: any) => ({ studentId: s.studentId, name: s.name, rollNo: s.rollNo, value: s.marks ?? '', absent: !!s.absent, saved: !!s.saved, dirty: false })));
    } catch (e: any) { this.err.set(e.message); }
  }
  async save() {
    if (this.errors()) { this.ui.toast(`Fix ${this.errors()} mark(s) shown in red (0 to ${this.max()}).`, 'danger'); return; }
    const entries = this.rows().filter((r) => r.dirty && (r.absent || r.value !== '')).map((r) => ({ studentId: r.studentId, absent: r.absent, marks: r.absent ? undefined : Number(r.value) }));
    if (!entries.length) { this.ui.toast('Nothing new to save.'); return; }
    this.busy.set(true);
    try {
      const r = await this.api.post('/school/marks', { examId: this.examId(), classId: this.sheet().exam?.classId, subjectId: this.sheet().subject.subjectId, entries });
      this.ui.toast(r.message, 'success');
      await this.load(this.sheet().subject.subjectId);
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
