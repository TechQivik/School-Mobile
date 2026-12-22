import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { classLabel } from '../../core/modules';
import { initials, tint } from '../../core/format';

const startOf = (y: any) => new Date(y?.startDate || 0).getTime();

/** School Admin: move students who passed to a class in a later academic year, or mark them as leaving (TC issued). Same as the website. */
@Component({
  selector: 'app-promotion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Student promotion</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="init().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <p class="hint">Pick the students who passed and will continue at your school, then move them to a class in a later academic year.</p>

        <section class="tq-card box fx-up">
          <div class="step"><span class="n">1</span><b>From</b></div>
          <label class="f"><span>Current academic year</span>
            <select [value]="srcYear()" (change)="setSrcYear($any($event.target).value)">
              @for (y of years(); track y._id) { <option [value]="y._id" [selected]="y._id === srcYear()">{{ y.name }}{{ y.isCurrent ? ' (current)' : '' }}</option> }
            </select></label>
          <label class="f"><span>Current class</span>
            <select [value]="srcClass()" (change)="setSrcClass($any($event.target).value)">
              @for (c of srcClasses(); track c._id) { <option [value]="c._id" [selected]="c._id === srcClass()">{{ label(c) }}</option> }
              @empty { <option value="">No classes in this year</option> }
            </select></label>

          <div class="arrow"><ion-icon name="arrow-down" /></div>

          <div class="step"><span class="n">2</span><b>To</b></div>
          <label class="f"><span>Promote to academic year</span>
            <select [value]="dstYear()" (change)="dstYear.set($any($event.target).value); fixDst()">
              @for (y of laterYears(); track y._id) { <option [value]="y._id" [selected]="y._id === dstYear()">{{ y.name }}</option> }
              @empty { <option value="">Add the next academic year first</option> }
            </select></label>
          <label class="f"><span>Destination class</span>
            <select [value]="dstClass()" (change)="dstClass.set($any($event.target).value)">
              @for (c of dstClasses(); track c._id) { <option [value]="c._id" [selected]="c._id === dstClass()">{{ label(c) }}</option> }
              @empty { <option value="">No class with the same branch and board</option> }
            </select></label>
        </section>

        <section class="tq-card box fx-up d1">
          <div class="step"><span class="n">3</span><b>Exam rules</b></div>
          <label class="f"><span>Published exam to check</span>
            <select [value]="examId()" (change)="examId.set($any($event.target).value); check()">
              @for (e of classExams(); track e._id) { <option [value]="e._id" [selected]="e._id === examId()">{{ e.name }}</option> }
              @empty { <option value="">No published exam for this class</option> }
            </select></label>
          <label class="f"><span>Minimum overall percentage</span><input type="number" min="0" max="100" step="0.5" [value]="minPct()" (change)="minPct.set($any($event.target).value); check()" /></label>
          <label class="ck"><input type="checkbox" [checked]="allowMissing()" (change)="allowMissing.set($any($event.target).checked); check()" /> Allow missing marks</label>
          @if (elig()?.subjects?.length) { <p class="mins">Subject minimums: {{ minsText() }}</p> }
        </section>

        <section class="tq-card box fx-up d2">
          <div class="lh">
            <div class="step"><span class="n">4</span><b>Students</b> <small>{{ picked().size }} selected{{ overrides().length ? ' · ' + overrides().length + ' override(s)' : '' }}</small></div>
          </div>
          @if (loading()) { <div class="tq-empty"><ion-spinner /> Checking marks…</div> }
          @else if (!examId()) { <div class="tq-empty">Publish an exam for this class to check who can be promoted.</div> }
          @else if (elig()) {
            <div class="cnt"><span class="ok">{{ eligible().length }} eligible</span><span class="no">{{ notEligible().length }} not eligible</span></div>
            @if (eligible().length) {
              <div class="grp">Eligible<button class="all" (click)="toggleGroup(eligible())">{{ allIn(eligible()) ? 'Clear' : 'Select all' }}</button></div>
              @for (s of eligible(); track s.studentId; let i = $index) {
                <button class="st" [class.on]="picked().has(s.studentId)" (click)="toggle(s.studentId)" [style.animation-delay]="(i < 12 ? i * 30 : 0) + 'ms'">
                  <span class="cb"><ion-icon name="checkmark" /></span>
                  <span class="tq-avatar" [style.background]="tone(s.name).bg" [style.color]="tone(s.name).fg">{{ ini(s.name) }}</span>
                  <span class="grow"><b>{{ s.name }}</b><small>{{ s.admissionNo || '' }}{{ s.rollNo ? ' · Roll ' + s.rollNo : '' }}</small></span>
                  <span class="pc ok">{{ s.percentage.toFixed(1) }}%</span>
                </button>
              }
            }
            @if (notEligible().length) {
              <div class="grp bad">Not eligible – tap to override</div>
              @for (s of notEligible(); track s.studentId) {
                <button class="st" [class.on]="picked().has(s.studentId)" (click)="toggle(s.studentId)">
                  <span class="cb"><ion-icon name="checkmark" /></span>
                  <span class="tq-avatar" [style.background]="tone(s.name).bg" [style.color]="tone(s.name).fg">{{ ini(s.name) }}</span>
                  <span class="grow"><b>{{ s.name }}</b><small class="why">{{ s.reasons.join(' · ') }}</small></span>
                  <span class="pc no">{{ s.percentage.toFixed(1) }}%</span>
                </button>
              }
              @if (overrides().length) {
                <label class="f ov"><span>Reason for promoting {{ overrides().length }} not-eligible student(s) *</span>
                  <textarea rows="3" maxlength="500" [value]="reason()" (input)="reason.set($any($event.target).value)" placeholder="e.g. Re-test passed on 10 March"></textarea></label>
              }
            }
            @if (!elig()!.students.length) { <div class="tq-empty">No active students in this class.</div> }
          }
        </section>

        @if (elig()?.students?.length) {
          <div class="acts">
            <button class="go" [disabled]="!picked().size || !dstClass() || busy() || (overrides().length > 0 && !reason().trim())" (click)="promote()">
              @if (busy() === 'p') { <ion-spinner name="crescent" /> } @else { <ion-icon name="trending-up-outline" /> } Promote {{ picked().size || '' }}
            </button>
            <button class="tc" [disabled]="!picked().size || busy()" (click)="leaving()">
              @if (busy() === 't') { <ion-spinner name="crescent" /> } @else { <ion-icon name="exit-outline" /> } Mark TC issued
            </button>
          </div>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .hint { color: #64748b; font-size: 14px; margin: 4px 2px 12px; }
    .box { padding: 14px; margin-bottom: 12px; }
    .step { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; } .step small { color: #64748b; font-size: 12.5px; }
    .n { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12.5px; font-weight: 800; color: #fff; background: var(--tq-gradient); }
    .f { display: grid; gap: 4px; margin-bottom: 10px; } .f span { font-size: 12.5px; color: #475569; font-weight: 600; }
    select { width: 100%; height: 46px; border-radius: 12px; border: 1px solid #e2e8f0; padding: 0 12px; font: inherit; font-size: 15px; background: #f8fafc; color: #0f172a; }
    .arrow { display: grid; place-items: center; color: var(--tq-blue); font-size: 22px; margin: 2px 0 8px; animation: nudge 1.6s ease-in-out infinite; }
    @keyframes nudge { 50% { transform: translateY(4px); } }
    .lh { display: flex; justify-content: space-between; align-items: center; }
    .all { border: 0; background: #eef3ff; color: var(--tq-blue); font-weight: 700; border-radius: 99px; padding: 6px 12px; font: inherit; font-size: 13px; }
    .st { display: flex; align-items: center; gap: 10px; width: 100%; border: 0; background: none; padding: 9px 4px; border-top: 1px solid #f1f5f9; text-align: left; font: inherit; animation: stIn .3s ease both; }
    @keyframes stIn { from { opacity: 0; transform: translateX(-8px); } }
    .cb { width: 24px; height: 24px; border-radius: 8px; border: 2px solid #cbd5e1; display: grid; place-items: center; color: transparent; transition: all .18s cubic-bezier(.34,1.56,.64,1); flex: none; }
    .st.on .cb { background: var(--tq-blue); border-color: var(--tq-blue); color: #fff; transform: scale(1.08); }
    .grow { flex: 1; display: grid; min-width: 0; } .grow b { font-size: 15px; } .grow small { color: #64748b; font-size: 12.5px; }
    .acts { position: sticky; bottom: 10px; display: grid; grid-template-columns: 1.3fr 1fr; gap: 10px; }
    .acts button { height: 50px; border: 0; border-radius: 16px; font: inherit; font-weight: 800; font-size: 15px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
    .go { color: #fff; background: var(--tq-gradient); box-shadow: 0 10px 24px rgba(var(--ion-color-primary-rgb), .35); }
    .tc { color: #b91c1c; background: #fee2e2; } .acts button:disabled { opacity: .5; box-shadow: none; }
    ion-spinner { width: 18px; height: 18px; }
    input[type=number], textarea { width: 100%; border-radius: 12px; border: 1px solid #e2e8f0; padding: 0 12px; height: 46px; font: inherit; font-size: 15px; background: #f8fafc; } textarea { height: auto; padding: 10px 12px; }
    .ck { display: flex; gap: 8px; align-items: center; font-weight: 600; font-size: 14px; } .ck input { width: 20px; height: 20px; }
    .mins { font-size: 12.5px; color: #475569; background: #f8fafc; border-radius: 10px; padding: 8px 10px; margin: 8px 0 0; }
    .cnt { display: flex; gap: 8px; margin: 4px 0 8px; } .cnt span { font-size: 12.5px; font-weight: 800; padding: 4px 10px; border-radius: 99px; } .cnt .ok { background: #dcfce7; color: #15803d; } .cnt .no { background: #fee2e2; color: #b91c1c; }
    .grp { display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; font-weight: 800; color: #15803d; text-transform: uppercase; letter-spacing: .03em; margin: 10px 0 2px; } .grp.bad { color: #b91c1c; }
    .pc { font-size: 13px; font-weight: 800; } .pc.ok { color: #15803d; } .pc.no { color: #b91c1c; } .why { color: #b91c1c !important; }
    .ov { margin-top: 10px; }
  `,
})
export class PromotionPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected years = signal<any[]>([]);
  protected classes = signal<any[]>([]);
  protected students = signal<any[]>([]);
  protected exams = signal<any[]>([]);
  protected examId = signal('');
  protected minPct = signal('0');
  protected allowMissing = signal(false);
  protected elig = signal<any>(null);
  protected reason = signal('');
  protected classExams = computed(() => this.exams().filter((e) => [e.classId, ...(e.classIds || [])].map((x: any) => String(x?._id || x)).includes(this.srcClass())));
  protected eligible = computed(() => (this.elig()?.students || []).filter((s: any) => s.eligible));
  protected notEligible = computed(() => (this.elig()?.students || []).filter((s: any) => !s.eligible));
  protected overrides = computed(() => this.notEligible().filter((s: any) => this.picked().has(String(s.studentId))));
  protected minsText = computed(() => (this.elig()?.subjects || []).map((x: any) => `${x.subject} ${x.passMarks}/${x.maxMarks}`).join(' · '));
  protected allIn = (list: any[]) => list.length > 0 && list.every((s) => this.picked().has(String(s.studentId)));
  toggleGroup(list: any[]) { const s = new Set(this.picked()); const all = this.allIn(list); for (const x of list) all ? s.delete(String(x.studentId)) : s.add(String(x.studentId)); this.picked.set(s); }
  protected srcYear = signal('');
  protected srcClass = signal('');
  protected dstYear = signal('');
  protected dstClass = signal('');
  protected picked = signal<Set<string>>(new Set());
  protected loading = signal(false);
  protected busy = signal<'' | 'p' | 't'>('');
  protected label = classLabel;
  protected ini = initials;
  protected tone = tint;

  protected srcClasses = computed(() => this.classes().filter((c) => String(c.academicYearId?._id || c.academicYearId) === this.srcYear()));
  protected laterYears = computed(() => { const y = this.years().find((x) => x._id === this.srcYear()); return y ? this.years().filter((x) => startOf(x) > startOf(y)) : []; });
  protected dstClasses = computed(() => {
    const sc = this.classes().find((c) => c._id === this.srcClass());
    if (!sc) return [];
    const id = (v: any) => String(v?._id || v || '');
    return this.classes().filter((c) => id(c.academicYearId) === this.dstYear() && id(c.branchId) === id(sc.branchId) && c.board === sc.board);
  });
  protected allPicked = computed(() => this.students().length > 0 && this.picked().size === this.students().length);

  constructor() { this.init(); }

  private async all(path: string, query: Record<string, any> = {}) {
    const out: any[] = [];
    for (let page = 1; page <= 20; page++) {
      const d = (await this.api.get(path, { ...query, limit: 100, page })).data;
      const items = d.items || d || [];
      out.push(...items);
      if (!d.pages || page >= d.pages || items.length < 100) break;
    }
    return out;
  }

  async init() {
    try {
      const [ys, cs, ex] = await Promise.all([this.all('/school/academic-years'), this.all('/school/classes'), this.all('/school/exams').catch(() => [])]);
      this.exams.set(ex.filter((e: any) => e.published));
      ys.sort((a, b) => startOf(a) - startOf(b));
      this.years.set(ys); this.classes.set(cs);
      const cur = ys.find((y) => y.isCurrent) || ys.at(-1);
      this.setSrcYear(this.srcYear() && ys.some((y) => y._id === this.srcYear()) ? this.srcYear() : cur?._id || '');
    } catch (e) { this.ui.error(e); }
  }
  setSrcYear(id: string) {
    this.srcYear.set(id);
    const later = this.laterYears();
    if (!later.some((y) => y._id === this.dstYear())) this.dstYear.set(later[0]?._id || '');
    const list = this.srcClasses();
    this.setSrcClass(list.some((c) => c._id === this.srcClass()) ? this.srcClass() : list[0]?._id || '');
  }
  setSrcClass(id: string) { this.srcClass.set(id); this.fixDst(); if (!this.classExams().some((e) => e._id === this.examId())) this.examId.set(this.classExams()[0]?._id || ''); this.check(); }
  fixDst() { const l = this.dstClasses(); if (!l.some((c) => c._id === this.dstClass())) this.dstClass.set(l[0]?._id || ''); }

  /** Who passed the chosen exam rules (same check as the website). Eligible students start selected. */
  async check() {
    this.elig.set(null); this.picked.set(new Set()); this.reason.set('');
    if (!this.srcClass() || !this.examId() || this.minPct() === '') return;
    this.loading.set(true);
    try {
      const d = (await this.api.get('/school/students/promotion-eligibility', { sourceClassId: this.srcClass(), examId: this.examId(), minimumPercentage: this.minPct(), allowMissingMarks: String(this.allowMissing()) })).data;
      this.elig.set(d);
      this.picked.set(new Set(d.students.filter((s: any) => s.eligible).map((s: any) => String(s.studentId))));
    } catch (e) { this.ui.error(e); } finally { this.loading.set(false); }
  }

  async loadStudents() {
    this.students.set([]); this.picked.set(new Set());
    if (!this.srcClass()) return;
    this.loading.set(true);
    try { this.students.set(await this.all('/school/students', { classId: this.srcClass(), status: 'ACTIVE' })); }
    catch (e) { this.ui.error(e); }
    finally { this.loading.set(false); }
  }
  toggle(id: string) { const s = new Set(this.picked()); s.has(id) ? s.delete(id) : s.add(id); this.picked.set(s); }
  toggleAll() { this.picked.set(this.allPicked() ? new Set() : new Set(this.students().map((s) => s._id))); }

  async promote() {
    const n = this.picked().size;
    const from = this.classes().find((c) => c._id === this.srcClass()), to = this.classes().find((c) => c._id === this.dstClass());
    const year = this.years().find((y) => y._id === this.dstYear());
    if (!n || !to) return;
    if (!(await this.ui.confirm('Promote students', `Move ${n} student(s) from ${classLabel(from)} to ${classLabel(to)} for ${year?.name || 'the next year'}? Only pick students who passed. Their roll numbers will be cleared so you can give new ones.`, 'Promote'))) return;
    this.busy.set('p');
    try {
      const r = await this.api.post('/school/students/promote', { sourceClassId: this.srcClass(), destinationClassId: this.dstClass(), studentIds: [...this.picked()],
        examId: this.examId(), allowMissingMarks: this.allowMissing(), minimumPercentage: Number(this.minPct()),
        overriddenStudentIds: this.overrides().map((s: any) => String(s.studentId)), overrideReason: this.reason().trim() });
      this.ui.toast((r as any).message || r.data?.message || `${n} student(s) promoted`, 'success');
      await this.check();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async leaving() {
    const n = this.picked().size;
    if (!n) return;
    if (!(await this.ui.confirm('Mark as leaving', `Mark ${n} student(s) as TC issued? They will be removed from active student lists.`, 'Mark TC issued'))) return;
    this.busy.set('t');
    try {
      const r = await this.api.post('/school/students/mark-leaving', { sourceClassId: this.srcClass(), studentIds: [...this.picked()] });
      this.ui.toast((r as any).message || r.data?.message || `${n} student(s) marked as leaving`, 'success');
      await this.check();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
}
