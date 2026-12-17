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
                @if (e.acknowledgement || me.parentAcknowledgement; as ack) {
                  <div class="signed">
                    <div class="st">✓ Acknowledged by {{ ack.parentName }} on {{ ackDate(ack.acknowledgedAt) }}</div>
                    @if (ack.signatureImage) { <img [src]="ack.signatureImage" alt="Parent signature" /> }
                    @else if (ack.signatureName) { <div class="script">{{ ack.signatureName }}</div> }
                  </div>
                } @else if (isParent()) {
                  <button class="btn alt" [disabled]="busy()" (click)="startSign(e, me.studentId)">✍️ Sign & acknowledge report card</button>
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
            @if (r.exam.classes?.length > 1 && compare()?.length) {
              <div class="tq-card cmp">
                <div class="ch"><b>All sections</b><span>average · pass · marks done</span></div>
                @for (c of compare(); track c.classId) {
                  <button class="cr" [class.on]="c.classId === r.exam.classId" (click)="pickClass(c.classId)">
                    <span class="cn">{{ c.label }}</span>
                    <span class="bar"><i [style.width.%]="c.avg ?? 0" [class.low]="(c.avg ?? 0) < 50"></i></span>
                    <span class="cv">{{ c.avg ?? '—' }}{{ c.avg == null ? '' : '%' }}</span>
                    <span class="cv">{{ c.pass ?? '—' }}{{ c.pass == null ? '' : '%' }}</span>
                    <span class="cv sm">{{ c.complete }}/{{ c.students }}</span>
                  </button>
                }
                @if (best(); as b) { <div class="best">🏆 Top section: <b>{{ b.label }}</b> ({{ b.avg }}% average){{ b.topper ? ' · topper ' + b.topper : '' }}</div> }
              </div>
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
      @if (signFor(); as sf) {
        <div class="backdrop" (click)="signFor.set(null)"></div>
        <div class="sheet" role="dialog" aria-label="Sign report card">
          <h3>Sign the report card</h3>
          <p class="muted">Your signature tells the school you have seen {{ sf.name }}’s {{ sf.exam }} report card.</p>
          <div class="pick">
            <button class="chip" [class.on]="sigMode() === 'type'" (click)="sigMode.set('type')">Type my name</button>
            <button class="chip" [class.on]="sigMode() === 'upload'" (click)="sigMode.set('upload')">Upload signature</button>
          </div>
          @if (sigMode() === 'type') {
            <input class="sel" maxlength="60" placeholder="Your full name" [value]="sigName()" (input)="sigName.set($any($event.target).value)" />
            <div class="pad"><span class="script">{{ sigName() || 'Your signature' }}</span><small>Signature preview</small></div>
          } @else {
            <label class="pad up">
              <input type="file" accept="image/png,image/jpeg" hidden (change)="pickSig($event)" />
              @if (sigImage()) { <img [src]="sigImage()" alt="Your signature" /> <small>Tap to choose another image</small> }
              @else { <span>📷 Choose a photo of your signature</span><small>Sign on white paper, then take a clear photo (JPG or PNG)</small> }
            </label>
          }
          <label class="agree"><input type="checkbox" [checked]="agree()" (change)="agree.set($any($event.target).checked)" /> I have seen this report card</label>
          <div class="row2">
            <button class="btn alt" (click)="signFor.set(null)">Cancel</button>
            <button class="btn" [disabled]="busy() || !canSign()" (click)="submitSign()">{{ busy() ? 'Saving…' : 'Sign & submit' }}</button>
          </div>
        </div>
      }
    </ion-content>
  `,
  styles: examStyles + `
    .signed { margin-top: 10px; padding: 12px; border-radius: 14px; background: #f0fdf4; border: 1px solid #bbf7d0; }
    .signed .st { color: #15803d; font-weight: 650; font-size: 13.5px; }
    .signed img { max-height: 56px; max-width: 220px; margin-top: 8px; background: #fff; border-radius: 6px; }
    .script { font-family: 'Segoe Script', 'Brush Script MT', 'Dancing Script', cursive; font-size: 30px; color: #1e3a8a; line-height: 1.2; }
    .signed .script { font-size: 24px; margin-top: 4px; }
    .backdrop { position: fixed; inset: 0; background: rgba(15,23,42,.45); z-index: 30; }
    .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 31; background: #fff; border-radius: 22px 22px 0 0; padding: 18px 16px calc(16px + env(safe-area-inset-bottom)); display: grid; gap: 10px; box-shadow: 0 -10px 30px rgba(0,0,0,.15); }
    .sheet h3 { margin: 0; font-size: 18px; } .muted { color: var(--tq-muted); font-size: 13px; margin: 0; }
    .pad { min-height: 96px; border: 1.5px dashed #cbd5e1; border-radius: 14px; display: grid; place-items: center; align-content: center; gap: 4px; padding: 10px; background: #fbfdff; text-align: center; }
    .pad small { color: var(--tq-muted); font-size: 11.5px; } .pad.up span { color: var(--tq-primary, #1447e6); font-weight: 650; }
    .pad img { max-height: 80px; max-width: 100%; }
    .agree { display: flex; gap: 10px; align-items: center; font-size: 14px; } .agree input { width: 20px; height: 20px; }
    .row2 { display: grid; grid-template-columns: 1fr 1.4fr; gap: 10px; }
    .cmp { padding: 12px; margin-top: 10px; display: grid; gap: 4px; }
    .ch { display: flex; justify-content: space-between; font-size: 12.5px; color: var(--tq-muted); margin-bottom: 4px; } .ch b { color: #0f172a; font-size: 14px; }
    .cr { display: grid; grid-template-columns: 46px 1fr 44px 44px 50px; gap: 8px; align-items: center; background: none; border: 0; border-radius: 10px; padding: 7px 4px; font: inherit; text-align: left; }
    .cr.on { background: #eef3ff; } .cn { font-weight: 700; font-size: 13.5px; }
    .cr .bar { height: 8px; background: #eef2f7; border-radius: 99px; overflow: hidden; } .cr .bar i { display: block; height: 100%; background: linear-gradient(90deg,#60a5fa,#1447e6); border-radius: 99px; }
    .cr .bar i.low { background: linear-gradient(90deg,#fca5a5,#dc2626); }
    .cv { font-size: 13px; font-weight: 650; text-align: right; } .cv.sm { font-weight: 500; color: var(--tq-muted); font-size: 12px; }
    .best { font-size: 12.5px; color: #92400e; background: #fffbeb; border-radius: 10px; padding: 8px 10px; margin-top: 4px; }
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
  // ---- Parent signature (type the name or upload a photo of the signature), saved with the acknowledgement
  protected signFor = signal<{ e: any; studentId: string; name: string; exam: string } | null>(null);
  protected sigMode = signal<'type' | 'upload'>('type');
  protected sigName = signal('');
  protected sigImage = signal('');
  protected agree = signal(false);
  protected canSign = computed(() => this.agree() && (this.sigMode() === 'type' ? this.sigName().trim().length >= 3 : !!this.sigImage()));
  startSign(e: any, studentId: string) {
    this.sigName.set(this.auth.user()?.name || '');
    this.sigImage.set(''); this.agree.set(false); this.sigMode.set('type');
    this.signFor.set({ e, studentId, name: String(this.d()?.results?.[0]?.name || 'your child').split(' ')[0], exam: e.name });
  }
  /** Signature photo -> small white-background JPEG (max 600 × 200) so it prints cleanly and uploads fast. */
  async pickSig(ev: Event) {
    const input = ev.target as HTMLInputElement, file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) return this.ui.toast('Choose a JPG or PNG image.', 'danger');
    if (file.size > 8 * 1024 * 1024) return this.ui.toast('That image is too large (max 8 MB).', 'danger');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const k = Math.min(1, 600 / img.width, 200 / img.height);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      this.sigImage.set(c.toDataURL('image/jpeg', 0.85));
    } catch { this.ui.toast('Could not read that image.', 'danger'); } finally { URL.revokeObjectURL(url); }
  }
  async submitSign() {
    const sf = this.signFor();
    if (!sf || !this.canSign()) return;
    const body = this.sigMode() === 'type'
      ? { signatureType: 'TYPED', signatureName: this.sigName().trim() }
      : { signatureType: 'IMAGE', signatureImage: this.sigImage() };
    this.busy.set(true);
    try {
      const r = await this.api.post(`/school/exams/${sf.e.examId}/report-card/${sf.studentId}/acknowledge`, { ...body, confirmed: true });
      // show the signature straight away (the server keeps it once it stores signatures)
      const ack = { ...body, ...(r.data?.acknowledgement || {}), parentName: r.data?.acknowledgement?.parentName || this.auth.user()?.name };
      this.mine.update((list) => (list || []).map((x) => (x.examId === sf.e.examId ? { ...x, acknowledgement: ack } : x)));
      this.signFor.set(null);
      this.ui.toast(r.message || 'Report card signed and acknowledged', 'success');
    } catch (err) { this.ui.error(err); } finally { this.busy.set(false); }
  }
  /** Exam for several sections: average, pass % and marks progress of every section side by side. */
  protected compare = signal<any[] | null>(null);
  protected best = computed(() => [...(this.compare() || [])].filter((c) => c.avg != null).sort((a, b) => b.avg - a.avg)[0] || null);
  private async loadCompare() {
    const d = this.d(), classes = d?.exam?.classes || [];
    if (classes.length < 2 || this.family.isFamily()) { this.compare.set(null); return; }
    const examId = this.examId();
    const rows = await Promise.all(classes.map(async (c: any) => {
      try {
        const r = c._id === d.exam.classId ? { data: d } : await this.api.get(`/school/exams/${examId}/results`, { classId: c._id });
        const st = r.data.stats || {}, top = (r.data.results || []).find((x: any) => x.rank === 1);
        return { classId: c._id, label: `${c.name}${c.section ? c.section : ''}`, avg: st.classAverage ?? null, pass: st.passPercent ?? null, complete: st.complete ?? 0, students: st.students ?? 0, topper: top?.name?.split(' ')[0] || '' };
      } catch { return null; }
    }));
    if (this.examId() === examId) this.compare.set(rows.filter(Boolean));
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
  async pick(id: string) { this.compare.set(null); this.examId.set(id); this.classId = this.route.snapshot.queryParamMap.get('class') || ''; this.d.set(null); this.remarks.set(null); this.tab.set('r'); if (id) await this.load(); }
  async load() { this.err.set(''); try { const d = (await this.api.get(`/school/exams/${this.examId()}/results`, this.classId ? { classId: this.classId } : {})).data; this.d.set(d); this.classId = d.exam?.classId || this.classId; if (!this.compare()) this.loadCompare(); } catch (e: any) { this.err.set(e.message); } }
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
