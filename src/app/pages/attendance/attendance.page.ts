import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { FilesService } from '../../core/files.service';
import { initials, tint } from '../../core/format';
import { examStyles } from '../exams/exam-common';

type Kind = 'STUDENT' | 'STAFF';
type Ses = 'PRESENT' | 'ABSENT';
/** One person's day: the whole-day choice plus forenoon (fn) and afternoon (an) sessions — same model as the website. */
interface Mark { mode: Ses; fn: Ses; an: Ses; }
interface Person { personId: string; name: string; idNo?: string; staffCategory?: string; status: string | null; forenoon?: Ses | null; afternoon?: Ses | null; }
const whole = (m: Ses): Mark => ({ mode: m, fn: m, an: m });
const kindOf = (x: Mark) => (x.fn === 'PRESENT' && x.an === 'PRESENT' ? 'PRESENT' : x.fn === 'ABSENT' && x.an === 'ABSENT' ? 'ABSENT' : 'PARTIAL');
const TONE: Record<Ses, { fg: string; bg: string }> = { PRESENT: { fg: '#15803d', bg: '#e8f8ee' }, ABSENT: { fg: '#b91c1c', bg: '#fdecec' } };
const MODULE: Record<Kind, string> = { STUDENT: 'STUDENT_ATTENDANCE', STAFF: 'STAFF_ATTENDANCE' };

// Dates on the device's own clock (toISOString gives the UTC date, which is wrong before 5:30 AM in India).
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const localToday = () => ymd(new Date());

@Component({
  selector: 'app-attendance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonFooter, IonSpinner, IonIcon, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>{{ kind() === 'STAFF' ? 'Staff attendance' : 'Attendance' }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="pullRefresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (kinds().length > 1) {
          <div class="pick">
            <button class="chip" [class.on]="kind() === 'STUDENT'" (click)="setKind('STUDENT')">Students</button>
            <button class="chip" [class.on]="kind() === 'STAFF'" (click)="setKind('STAFF')">Staff</button>
          </div>
        }
        @if (!kinds().length) {
          <div class="tq-card tq-empty"><div class="ico"><ion-icon name="lock-closed-outline" /></div><h3>No access</h3><p>Ask your school admin to tick “View” for attendance under User roles.</p></div>
        } @else {
          <div class="pick">
            <button class="chip" [class.on]="tab() === 'mark'" (click)="tab.set('mark')">{{ canCreate() ? 'Mark' : 'View' }}</button>
            <button class="chip" [class.on]="tab() === 'summary'" (click)="tab.set('summary')">Summary</button>
            @if (canCreate()) { <a class="chip up" [routerLink]="kind() === 'STUDENT' ? '/m/student-attendance/import' : '/m/staff-attendance/import'"><ion-icon name="cloud-upload-outline" /> Bulk upload</a> }
          </div>

          <section class="tq-card tq-pad controls">
            @if (kind() === 'STUDENT') {
              <label class="lbl">Class
                <select class="sel" [value]="classId()" (change)="classId.set($any($event.target).value)">
                  @if (!classes().length) { <option value="">No classes yet</option> }
                  @for (c of classes(); track c._id) { <option [value]="c._id" [selected]="c._id === classId()">{{ c.name }}{{ c.section ? ' – ' + c.section : '' }}</option> }
                </select>
              </label>
            } @else {
              @if (branches().length > 1) {
                <label class="lbl">Branch
                  <select class="sel" (change)="branchId.set($any($event.target).value)">
                    @for (b of branches(); track b._id) { <option [value]="b._id" [selected]="b._id === branchId()">{{ b.name }}</option> }
                  </select>
                </label>
              }
              <label class="lbl">Staff category
                <select class="sel" (change)="staffCat.set($any($event.target).value)">
                  @for (c of staffCats; track c[0]) { <option [value]="c[0]" [selected]="c[0] === staffCat()">{{ c[1] }}</option> }
                </select>
              </label>
            }
            @if (tab() === 'mark') {
              <label class="lbl">Date <input class="sel" type="date" [max]="today" [value]="date()" (change)="date.set($any($event.target).value || today)" /></label>
            } @else {
              <div class="two">
                <label class="lbl">From <input class="sel" type="date" [max]="to()" [value]="from()" (change)="from.set($any($event.target).value || from())" /></label>
                <label class="lbl">To <input class="sel" type="date" [max]="today" [value]="to()" (change)="to.set($any($event.target).value || today)" /></label>
              </div>
            }
          </section>

          @if (err()) { <div class="err">{{ err() }}</div> }
          @if (loading()) {
            <div class="tq-empty"><ion-spinner /></div>
          } @else if (sheet() && !people().length) {
            <div class="tq-card tq-empty"><div class="ico"><ion-icon name="people-outline" /></div>
              <h3>{{ kind() === 'STUDENT' ? 'No students' : 'No staff' }}</h3>
              <p>{{ kind() === 'STUDENT' ? 'This class has no active students.' : 'Add staff members under Teachers first.' }}</p></div>
          } @else if (tab() === 'mark' && people().length) {
            <div class="counts">
              <span [style.background]="tone.PRESENT.bg" [style.color]="tone.PRESENT.fg">Present {{ counts().PRESENT }}</span>
              <span [style.background]="tone.ABSENT.bg" [style.color]="tone.ABSENT.fg">Absent {{ counts().ABSENT }}</span>
              <span class="one">One session {{ counts().PARTIAL }}</span>
              @if (unmarked()) { <span class="nm">Not marked {{ unmarked() }}</span> }
            </div>
            @if (sheet()?.locked) { <div class="warn lock"><ion-icon name="lock-closed-outline" /> Staff attendance older than {{ sheet()?.lockDays || 30 }} days is locked. You can view it but not change it.</div> }
            @else if (sheet()?.marked) { <div class="ok">✓ Saved earlier for this day. Change and save again to update.</div> }
            @else if (canMark()) { <div class="warn">Not saved yet for this day. Tap “All present”, then change the ones who are absent.</div> }
            @if (canMark()) {
              <div class="bar"><span>{{ people().length }} {{ kind() === 'STUDENT' ? 'students' : 'staff' }}</span>
                <span><button class="link" (click)="setAll('PRESENT')">All present</button> · <button class="link" (click)="marks.set({})">Clear</button></span></div>
            }
            @for (p of people(); track p.personId) {
              <div class="row tq-card">
                <div class="top">
                  <div class="tq-avatar" [style.background]="av(p.name).bg" [style.color]="av(p.name).fg">{{ ini(p.name) }}</div>
                  <div class="grow"><div class="name">{{ p.name }}</div>@if (p.idNo || p.staffCategory) { <div class="sub">@if (p.idNo) { {{ kind() === 'STUDENT' ? 'Adm no' : 'Staff ID' }} {{ p.idNo }} }@if (kind() === 'STAFF') { {{ p.idNo ? ' · ' : '' }}{{ p.staffCategory === 'OFFICE_STAFF' ? 'Office staff' : 'Teaching staff' }} }</div> }</div>
                </div>
                <div class="st" role="radiogroup" [attr.aria-label]="'Attendance for ' + p.name">
                  @for (k of modes; track k) {
                    <button type="button" class="day" [disabled]="!canMark()" [attr.aria-pressed]="marks()[p.personId]?.mode === k"
                      [style.background]="marks()[p.personId]?.mode === k ? tone[k].fg : '#fff'" [style.border-color]="marks()[p.personId]?.mode === k ? tone[k].fg : ''"
                      [style.color]="marks()[p.personId]?.mode === k ? '#fff' : ''" (click)="choose(p.personId, k)">{{ k === 'PRESENT' ? 'Present' : 'Absent' }}</button>
                  }
                </div>
                @if (marks()[p.personId]; as m) {
                  <div class="ses">
                    @for (x of sessions; track x.k) {
                      <button type="button" [disabled]="!canMark()" [attr.aria-pressed]="m[x.k] === m.mode"
                        [style.background]="m[x.k] === m.mode ? tone[m.mode].bg : '#fff'" [style.border-color]="m[x.k] === m.mode ? tone[m.mode].fg : ''"
                        [style.color]="m[x.k] === m.mode ? tone[m.mode].fg : ''" (click)="toggle(p.personId, x.k)">{{ m[x.k] === m.mode ? '✓ ' : '' }}{{ x.label }}</button>
                    }
                    <span class="desc">{{ describe(m) }}</span>
                  </div>
                }
              </div>
            }
            @if (!canMark() && !sheet()?.locked) { <p class="note">You can view attendance but you do not have permission to mark it.</p> }
            @if (sheet()?.marked) {
              <div class="hist tq-card">
                <button type="button" class="htog" (click)="histOpen.set(!histOpen())"><ion-icon name="time-outline" />
                  <span class="grow">Attendance history<small>Created {{ when(sheet()?.createdAt) }}@if (sheet()?.updatedAt && sheet()?.updatedAt !== sheet()?.createdAt) { · changed {{ when(sheet()?.updatedAt) }} }</small></span>
                  <ion-icon [name]="histOpen() ? 'chevron-up-outline' : 'chevron-down-outline'" /></button>
                @if (histOpen()) {
                  @for (h of sheet()?.history || []; track $index) {
                    <div class="hrow"><b>{{ h.action === 'CREATED' ? 'Created' : 'Edited' }}</b> {{ when(h.at) }}{{ h.byName ? ' by ' + h.byName : '' }}
                      @if (h.action === 'UPDATED') { @if (h.changes?.length) { <div class="hch">@for (c of h.changes; track $index) { <span>{{ c.name || 'Someone' }}: {{ c.from }} → {{ c.to }}</span> }</div> } @else { <span class="sub"> (saved again, no change)</span> } }
                    </div>
                  } @empty { <div class="hrow sub">Only the created and last-changed time is kept for days saved before this update.</div> }
                }
              </div>
            }
            <p class="note">Tap Present or Absent for the day. If the day was split, tap Forenoon or Afternoon to change that session.</p>
          } @else if (tab() === 'summary' && (people().length || sumPeople().length)) {
            @if (summary() === null) { <div class="tq-empty"><ion-spinner /></div> }
            @else {
              <div class="bar"><span>Attendance % counts forenoon + afternoon of every day marked</span></div>
              <div class="dl">
                <button class="btn alt pdf" (click)="downloadPdf()" [disabled]="pdfBusy()"><ion-icon name="download-outline" /> {{ pdfBusy() ? 'Making PDF…' : 'PDF' }}</button>
                <button class="btn alt pdf" (click)="downloadExcel()" [disabled]="xlsBusy()"><ion-icon name="grid-outline" /> {{ xlsBusy() ? 'Preparing…' : 'Excel' }}</button>
              </div>
              @if (takenBy().length) { <div class="taken"><ion-icon name="person-circle-outline" /> Taken by {{ takenBy().join(', ') }}</div> }
              @for (p of sumList(); track p.personId; let i = $index) {
                <div class="srow tq-card fx-up" [style.animation-delay]="(i < 12 ? i * 25 : 0) + 'ms'">
                  <div class="grow"><div class="name">{{ p.name }}</div>
                    <div class="sub">@if (sum(p).total) { Present {{ sum(p).PRESENT || 0 }} · Absent {{ sum(p).ABSENT || 0 }} · One session {{ sum(p).PARTIAL || 0 }} · FN {{ sum(p).FORENOON_PRESENT || 0 }} · AN {{ sum(p).AFTERNOON_PRESENT || 0 }} · {{ sum(p).total }} days } @else { No attendance in these dates }</div></div>
                  <b class="pct" [class.low]="sum(p).total && sum(p).percentage < 75">{{ sum(p).total ? sum(p).percentage + '%' : '—' }}</b>
                </div>
              }
            }
          }
        }
      </div>
    </ion-content>
    @if (tab() === 'mark' && canMark() && people().length && !loading()) {
      <ion-footer class="ion-no-border foot">
        <button class="btn" (click)="save()" [disabled]="saving()">
          @if (saving()) { <ion-spinner name="crescent" /> } @else if (unmarked()) { Mark everyone first ({{ unmarked() }} left) } @else { Save attendance }
        </button>
      </ion-footer>
    }
  `,
  styles: examStyles + `
    .controls { display: grid; gap: 10px; }
    .pdf { width: 100%; margin: 4px 0 12px; display: flex; align-items: center; justify-content: center; gap: 8px; }
    .dl { display: flex; gap: 10px; }
    .lock { display: flex; align-items: center; gap: 8px; }
    .hist { margin-top: 12px; padding: 4px 12px; }
    .htog { width: 100%; display: flex; align-items: center; gap: 10px; background: none; border: 0; padding: 10px 0; text-align: left; font-weight: 700; color: var(--tq-text, #0f1e3d); font-size: 14px; }
    .htog small { display: block; font-weight: 500; color: #64748b; font-size: 12px; margin-top: 2px; }
    .hrow { border-top: 1px solid #eef2f9; padding: 8px 0; font-size: 13px; }
    .hch { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
    .hch span { background: #eef2f9; border-radius: 6px; padding: 2px 8px; font-size: 12px; }
    .lbl { display: grid; gap: 6px; font-size: 13px; font-weight: 650; color: var(--tq-muted); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .counts { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 8px; }
    .counts span { font-size: 12px; font-weight: 700; padding: 5px 9px; border-radius: 999px; }
    .counts .nm { background: #eef2f9; color: #475569; }
    .counts .one { background: #fff3e0; color: #c2710c; }
    .link { background: none; border: 0; padding: 0; color: var(--tq-blue, #1447e6); font: inherit; font-weight: 700; }
    .row { padding: 10px 12px; margin-bottom: 8px; }
    .top { display: flex; align-items: center; gap: 10px; }
    .grow { flex: 1; min-width: 0; }
    .name { font-weight: 650; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sub { font-size: 12.5px; color: var(--tq-muted); margin-top: 2px; }
    .st { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
    .ses { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
    .ses button { height: 32px; padding: 0 12px; border-radius: 999px; border: 1.5px solid var(--tq-border); background: #fff; font: inherit; font-size: 12.5px; font-weight: 700; color: #94a3b8; }
    .ses button:disabled { opacity: 1; }
    .desc { font-size: 12px; color: var(--tq-muted); }
    .st button { height: 40px; border-radius: 11px; border: 1.5px solid var(--tq-border); background: #fff; font: inherit; font-weight: 750; color: #94a3b8; font-size: 13.5px; }
    .st button:disabled { opacity: 1; }
    .srow { display: flex; align-items: center; gap: 10px; padding: 12px; margin-bottom: 8px; }
    .pct { font-size: 17px; color: #15803d; } .pct.low { color: #b91c1c; }
    .note { font-size: 12.5px; color: var(--tq-muted); text-align: center; margin: 10px 0; }
    .foot { padding: 4px 16px calc(12px + env(safe-area-inset-bottom)); background: #fff; border-top: 1px solid var(--tq-border); }
  `,
})
export class AttendancePage {
  /** Pull down to refresh the day's sheet (or the summary). */
  async pullRefresh(ev: any) {
    try {
      await this.loadLists();
      if (this.tab() === 'summary') await this.loadSummary(this.kind(), this.from(), this.to(), this.who());
      else await this.loadSheet(this.kind(), this.date(), this.who());
    } finally { ev?.target?.complete?.(); }
  }
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private files = inject(FilesService);
  private route = inject(ActivatedRoute);

  protected modes: Ses[] = ['PRESENT', 'ABSENT'];
  protected sessions: { k: 'fn' | 'an'; label: string }[] = [{ k: 'fn', label: 'Forenoon' }, { k: 'an', label: 'Afternoon' }];
  protected tone = TONE;
  protected today = localToday();
  protected ini = initials;
  protected av = tint;

  protected tab = signal<'mark' | 'summary'>('mark');
  protected kind = signal<Kind>(this.route.snapshot.data['type'] === 'STAFF' ? 'STAFF' : 'STUDENT');
  protected classes = signal<any[]>([]);
  protected branches = signal<any[]>([]);
  protected classId = signal('');
  protected branchId = signal('');
  protected date = signal(localToday());
  protected from = signal(localToday().slice(0, 8) + '01');
  protected to = signal(localToday());
  protected sheet = signal<any>(null);
  protected marks = signal<Record<string, Mark>>({});
  protected summary = signal<Record<string, any> | null>(null);
  protected loading = signal(false);
  protected saving = signal(false);
  protected err = signal('');
  protected pdfBusy = signal(false);
  protected xlsBusy = signal(false);
  protected histOpen = signal(false);
  protected staffCat = signal('');
  protected staffCats: [string, string][] = [['', 'All staff'], ['TEACHER', 'Teaching staff'], ['OFFICE_STAFF', 'Office staff']];
  protected when = (v: any) => (v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

  /** What this login may see / mark (same rule as the website: the server's User roles setting wins). */
  private allowed(k: Kind, action: string) {
    const role = this.auth.user()?.role;
    if (role !== 'SCHOOL_ADMIN' && role !== 'TEACHER') return false;
    if (!this.auth.modules().has(MODULE[k])) return false;
    const p = this.auth.permissions()?.[MODULE[k]];
    return Array.isArray(p) ? p.includes(action) : true;
  }
  protected kinds = computed(() => (['STUDENT', 'STAFF'] as Kind[]).filter((k) => this.allowed(k, 'view')));
  protected canCreate = computed(() => this.allowed(this.kind(), 'create'));
  /** Can change this day's sheet: needs Create, and staff days older than 30 days are locked. */
  protected canMark = computed(() => this.canCreate() && !this.sheet()?.locked);
  protected people = computed<Person[]>(() => this.sheet()?.people || []);
  protected sumPeople = signal<Person[]>([]);
  protected takenBy = signal<string[]>([]);
  /** Summary rows: the server's list for the dates (includes students who left), else today's sheet. */
  protected sumList = computed<Person[]>(() => (this.sumPeople().length ? this.sumPeople() : this.people()));
  protected counts = computed(() => {
    const c = { PRESENT: 0, ABSENT: 0, PARTIAL: 0 };
    for (const p of this.people()) { const m = this.marks()[p.personId]; if (m) c[kindOf(m)]++; }
    return c;
  });
  protected unmarked = computed(() => this.people().filter((p) => !this.marks()[p.personId]).length);
  /** Query part that picks whose sheet to load ('' = not ready yet). Teachers mark staff of their own branch. */
  private who = computed<Record<string, string> | null>(() => {
    const q: Record<string, string> = {};
    if (this.kind() === 'STUDENT') { if (!this.classId()) return null; q['classId'] = this.classId(); return q; }
    if (this.staffCat()) q['staffCategory'] = this.staffCat();
    if (this.auth.user()?.role !== 'SCHOOL_ADMIN') return q;
    if (!this.branchId()) return null;
    q['branchId'] = this.branchId();
    return q;
  });

  constructor() {
    if (!this.kinds().includes(this.kind()) && this.kinds().length) this.kind.set(this.kinds()[0]);
    this.loadLists();
    // Reload the day's sheet whenever the class / branch / date / kind changes.
    effect(() => {
      const who = this.who(), date = this.date(), kind = this.kind();
      untracked(() => this.loadSheet(kind, date, who));
    });
    effect(() => {
      const who = this.who(), tab = this.tab(), from = this.from(), to = this.to(), kind = this.kind();
      if (tab === 'summary') untracked(() => this.loadSummary(kind, from, to, who));
    });
  }

  private async loadLists() {
    try {
      if (this.allowed('STUDENT', 'view')) {
        const c = (await this.api.get('/school/classes', { limit: 100 })).data.items || [];
        this.classes.set(c);
        let saved = ''; try { saved = localStorage.getItem('tq-att-class') || ''; } catch { /* */ }
        if (!this.classId() && c[0]) this.classId.set(c.some((x: any) => x._id === saved) ? saved : c[0]._id);
      }
      if (this.allowed('STAFF', 'view') && this.auth.user()?.role === 'SCHOOL_ADMIN') {
        const b = ((await this.api.get('/branches')).data.items || []).filter((x: any) => x.isActive !== false);
        this.branches.set(b);
        if (!this.branchId() && b[0]) this.branchId.set((b.find((x: any) => x.isMain) || b[0])._id);
      }
    } catch (e) { this.err.set(this.msg(e)); }
  }

  setKind(k: Kind) {
    this.kind.set(k);
    this.sheet.set(null);
    this.summary.set(null);
  }

  private async loadSheet(kind: Kind, date: string, who: Record<string, string> | null) {
    if (!who || !this.kinds().includes(kind)) { this.sheet.set(null); return; }
    this.loading.set(true); this.err.set('');
    try {
      const d = (await this.api.get('/school/attendance', { type: kind, date, ...who })).data;
      d.people = [...(d.people || [])].sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));
      this.sheet.set(d);
      this.marks.set(Object.fromEntries(d.people.filter((p: Person) => p.forenoon && p.afternoon).map((p: Person) => [p.personId, { mode: p.status === 'ABSENT' ? 'ABSENT' : 'PRESENT', fn: p.forenoon!, an: p.afternoon! } as Mark])));
    } catch (e) {
      this.sheet.set(null);
      this.err.set((e as any)?.status === 403 && kind === 'STUDENT' ? 'This class is not assigned to you. Pick one of your classes.' : this.msg(e));
    } finally { this.loading.set(false); }
    if (kind === 'STUDENT' && this.sheet() && who?.['classId']) { try { localStorage.setItem('tq-att-class', who['classId']); } catch { /* */ } }
  }

  private async loadSummary(kind: Kind, from: string, to: string, who: Record<string, string> | null) {
    if (!who) return;
    this.summary.set(null);
    try {
      const q: any = { type: kind, from, to };
      if (kind === 'STUDENT') q.classId = who['classId'];
      else { if (who['branchId']) q.branchId = who['branchId']; if (who['staffCategory']) q.staffCategory = who['staffCategory']; }
      const d = (await this.api.get('/school/attendance/summary', q)).data;
      this.sumPeople.set([...(d.people || [])].sort((a: any, b: any) => String(a.name).localeCompare(String(b.name))));
      this.takenBy.set((d.takenBy || []).map((t: any) => t.name).filter(Boolean));
      this.summary.set(d.summary || {});
    } catch (e) { this.summary.set({}); this.sumPeople.set([]); this.takenBy.set([]); this.err.set(this.msg(e)); }
  }
  /** 2.5: class-wise attendance summary PDF (made on the phone, then share / save). */
  async downloadPdf() {
    if (!this.summary()) return;
    this.pdfBusy.set(true);
    try {
      const kind = this.kind();
      const c = this.classes().find((x) => x._id === this.classId());
      const b = this.branches().find((x) => x._id === this.branchId());
      const group = kind === 'STUDENT' ? (c ? `Class ${c.name}${c.section ? ' – ' + c.section : ''}` : 'Class') : (b?.name || 'All staff');
      let school = '';
      if (this.auth.user()?.role === 'SCHOOL_ADMIN') school = await this.api.get('/school/profile').then((r) => r.data?.school?.name || r.data?.name || '').catch(() => '');
      const { attendancePdf } = await import('./attendance-pdf');
      const blob = await attendancePdf({ school, group, kind, from: this.from(), to: this.to(), rows: this.people().map((p) => ({ name: p.name, idNo: p.idNo, s: this.sum(p) })) });
      const name = `Attendance-${group.replace(/[^A-Za-z0-9]+/g, '-')}-${this.from()}-to-${this.to()}.pdf`.replace(/-+/g, '-');
      await this.files.saveBlob(blob, name, 'Attendance summary');
      this.ui.toast(`Saved ${name}`, 'success');
    } catch (e) { this.ui.error(e); } finally { this.pdfBusy.set(false); }
  }
  /** Summary as an Excel file (made by the server, same columns as the website). */
  async downloadExcel() {
    const who = this.who(); if (!who) return;
    this.xlsBusy.set(true);
    try {
      const kind = this.kind();
      const q = new URLSearchParams({ type: kind, from: this.from(), to: this.to(), ...(kind === 'STUDENT' ? { classId: who['classId'] } : { ...(who['branchId'] ? { branchId: who['branchId'] } : {}), ...(who['staffCategory'] ? { staffCategory: who['staffCategory'] } : {}) }) });
      const name = await this.files.downloadAndOpen(`/school/attendance/summary.xlsx?${q}`, `${kind === 'STUDENT' ? 'Student' : 'Staff'}-attendance-${this.from()}-to-${this.to()}.xlsx`, 'Attendance summary');
      this.ui.toast(`Saved ${name}`, 'success');
    } catch (e) { this.ui.error(e); } finally { this.xlsBusy.set(false); }
  }
  protected sum(p: Person) { return this.summary()?.[p.personId] || { total: 0 }; }

  choose(id: string, m: Ses) { this.marks.update((x) => ({ ...x, [id]: whole(m) })); }
  toggle(id: string, k: 'fn' | 'an') { this.marks.update((x) => ({ ...x, [id]: { ...x[id], [k]: x[id][k] === 'PRESENT' ? 'ABSENT' : 'PRESENT' } })); }
  setAll(m: Ses) { this.marks.set(Object.fromEntries(this.people().map((p) => [p.personId, whole(m)]))); }
  protected describe(x: Mark) { const k = kindOf(x); return k === 'PRESENT' ? 'Present all day' : k === 'ABSENT' ? 'Absent all day' : x.fn === 'PRESENT' ? 'Forenoon present, afternoon absent' : 'Forenoon absent, afternoon present'; }

  async save() {
    const sh = this.sheet();
    if (!sh) return;
    if (this.unmarked()) { this.err.set(`Mark everyone before saving (${this.unmarked()} not marked). Tip: tap “All present” first.`); return; }
    this.saving.set(true); this.err.set('');
    try {
      await this.api.post('/school/attendance/mark', {
        type: this.kind(), date: this.date(), classId: sh.classId || undefined, branchId: sh.branchId,
        records: this.people().map((p) => ({ personId: p.personId, forenoon: this.marks()[p.personId].fn, afternoon: this.marks()[p.personId].an })),
      });
      await this.ui.toast(`Attendance saved for ${this.date()}`, 'success');
      await this.loadSheet(this.kind(), this.date(), this.who());
    } catch (e) { this.err.set(this.msg(e)); } finally { this.saving.set(false); }
  }

  private msg(e: any) { return e?.error?.message || e?.message || 'Something went wrong.'; }
}
