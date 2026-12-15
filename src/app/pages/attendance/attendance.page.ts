import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { initials, tint } from '../../core/format';
import { examStyles } from '../exams/exam-common';

type Kind = 'STUDENT' | 'STAFF';
type Status = 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY' | 'LEAVE';
interface Person { personId: string; name: string; idNo?: string; status: Status | null; }
// Same five choices and colours as the website's attendance page.
const STATUS: { k: Status; short: string; label: string; fg: string; bg: string }[] = [
  { k: 'PRESENT', short: 'P', label: 'Present', fg: '#15803d', bg: '#e8f8ee' },
  { k: 'ABSENT', short: 'A', label: 'Absent', fg: '#b91c1c', bg: '#fdecec' },
  { k: 'LATE', short: 'L', label: 'Late', fg: '#b45309', bg: '#fff5e0' },
  { k: 'HALF_DAY', short: 'H', label: 'Half day', fg: '#6d28d9', bg: '#f0ebff' },
  { k: 'LEAVE', short: 'LV', label: 'Leave', fg: '#1d4ed8', bg: '#e8f0ff' },
];
const MODULE: Record<Kind, string> = { STUDENT: 'STUDENT_ATTENDANCE', STAFF: 'STAFF_ATTENDANCE' };

// Dates on the device's own clock (toISOString gives the UTC date, which is wrong before 5:30 AM in India).
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const localToday = () => ymd(new Date());

@Component({
  selector: 'app-attendance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonFooter, IonSpinner, IonIcon],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>{{ kind() === 'STAFF' ? 'Staff attendance' : 'Attendance' }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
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
            <button class="chip" [class.on]="tab() === 'mark'" (click)="tab.set('mark')">{{ canMark() ? 'Mark' : 'View' }}</button>
            <button class="chip" [class.on]="tab() === 'summary'" (click)="tab.set('summary')">Summary</button>
          </div>

          <section class="tq-card tq-pad controls">
            @if (kind() === 'STUDENT') {
              <label class="lbl">Class
                <select class="sel" [value]="classId()" (change)="classId.set($any($event.target).value)">
                  @if (!classes().length) { <option value="">No classes yet</option> }
                  @for (c of classes(); track c._id) { <option [value]="c._id" [selected]="c._id === classId()">{{ c.name }}{{ c.section ? ' – ' + c.section : '' }}</option> }
                </select>
              </label>
            } @else if (branches().length > 1) {
              <label class="lbl">Branch
                <select class="sel" (change)="branchId.set($any($event.target).value)">
                  @for (b of branches(); track b._id) { <option [value]="b._id" [selected]="b._id === branchId()">{{ b.name }}</option> }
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
              @for (s of statuses; track s.k) { <span [style.background]="s.bg" [style.color]="s.fg">{{ s.label }} {{ counts()[s.k] }}</span> }
              @if (unmarked()) { <span class="nm">Not marked {{ unmarked() }}</span> }
            </div>
            @if (sheet()?.marked) { <div class="ok">✓ Saved earlier for this day. Change and save again to update.</div> }
            @else if (canMark()) { <div class="warn">Not saved yet for this day. Tap “All present”, then change the ones who are absent.</div> }
            @if (canMark()) {
              <div class="bar"><span>{{ people().length }} {{ kind() === 'STUDENT' ? 'students' : 'staff' }}</span>
                <span><button class="link" (click)="setAll('PRESENT')">All present</button> · <button class="link" (click)="marks.set({})">Clear</button></span></div>
            }
            @for (p of people(); track p.personId) {
              <div class="row tq-card">
                <div class="top">
                  <div class="tq-avatar" [style.background]="tone(p.name).bg" [style.color]="tone(p.name).fg">{{ ini(p.name) }}</div>
                  <div class="grow"><div class="name">{{ p.name }}</div>@if (p.idNo) { <div class="sub">{{ kind() === 'STUDENT' ? 'Adm no' : 'Staff ID' }} {{ p.idNo }}</div> }</div>
                </div>
                <div class="st" role="radiogroup" [attr.aria-label]="'Attendance for ' + p.name">
                  @for (s of statuses; track s.k) {
                    <button type="button" [disabled]="!canMark()" [attr.aria-pressed]="marks()[p.personId] === s.k" [attr.aria-label]="s.label"
                      [style.background]="marks()[p.personId] === s.k ? s.fg : '#fff'" [style.border-color]="marks()[p.personId] === s.k ? s.fg : ''"
                      [style.color]="marks()[p.personId] === s.k ? '#fff' : ''" (click)="mark(p.personId, s.k)">{{ s.short }}</button>
                  }
                </div>
              </div>
            }
            @if (!canMark()) { <p class="note">You can view attendance but you do not have permission to mark it.</p> }
            <p class="note">P Present · A Absent · L Late · H Half day · LV Leave</p>
          } @else if (tab() === 'summary' && people().length) {
            @if (summary() === null) { <div class="tq-empty"><ion-spinner /></div> }
            @else {
              <div class="bar"><span>Attendance % = present + late + half of half days</span></div>
              @for (p of people(); track p.personId) {
                <div class="srow tq-card">
                  <div class="grow"><div class="name">{{ p.name }}</div>
                    <div class="sub">@if (sum(p).total) { P {{ sum(p).PRESENT || 0 }} · A {{ sum(p).ABSENT || 0 }} · L {{ sum(p).LATE || 0 }} · H {{ sum(p).HALF_DAY || 0 }} · LV {{ sum(p).LEAVE || 0 }} · {{ sum(p).total }} days } @else { No attendance in these dates }</div></div>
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
    .lbl { display: grid; gap: 6px; font-size: 13px; font-weight: 650; color: var(--tq-muted); }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .counts { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 8px; }
    .counts span { font-size: 12px; font-weight: 700; padding: 5px 9px; border-radius: 999px; }
    .counts .nm { background: #eef2f9; color: #475569; }
    .link { background: none; border: 0; padding: 0; color: var(--tq-blue, #1447e6); font: inherit; font-weight: 700; }
    .row { padding: 10px 12px; margin-bottom: 8px; }
    .top { display: flex; align-items: center; gap: 10px; }
    .grow { flex: 1; min-width: 0; }
    .name { font-weight: 650; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sub { font-size: 12.5px; color: var(--tq-muted); margin-top: 2px; }
    .st { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 10px; }
    .st button { height: 38px; border-radius: 11px; border: 1.5px solid var(--tq-border); background: #fff; font: inherit; font-weight: 750; color: #94a3b8; font-size: 13.5px; }
    .st button:disabled { opacity: 1; }
    .srow { display: flex; align-items: center; gap: 10px; padding: 12px; margin-bottom: 8px; }
    .pct { font-size: 17px; color: #15803d; } .pct.low { color: #b91c1c; }
    .note { font-size: 12.5px; color: var(--tq-muted); text-align: center; margin: 10px 0; }
    .foot { padding: 4px 16px calc(12px + env(safe-area-inset-bottom)); background: #fff; border-top: 1px solid var(--tq-border); }
  `,
})
export class AttendancePage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private route = inject(ActivatedRoute);

  protected statuses = STATUS;
  protected today = localToday();
  protected ini = initials;
  protected tone = tint;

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
  protected marks = signal<Record<string, Status>>({});
  protected summary = signal<Record<string, any> | null>(null);
  protected loading = signal(false);
  protected saving = signal(false);
  protected err = signal('');

  /** What this login may see / mark (same rule as the website: the server's User roles setting wins). */
  private allowed(k: Kind, action: string) {
    const role = this.auth.user()?.role;
    if (role !== 'SCHOOL_ADMIN' && role !== 'TEACHER') return false;
    if (!this.auth.modules().has(MODULE[k])) return false;
    const p = this.auth.permissions()?.[MODULE[k]];
    return Array.isArray(p) ? p.includes(action) : true;
  }
  protected kinds = computed(() => (['STUDENT', 'STAFF'] as Kind[]).filter((k) => this.allowed(k, 'view')));
  protected canMark = computed(() => this.allowed(this.kind(), 'create'));
  protected people = computed<Person[]>(() => this.sheet()?.people || []);
  protected counts = computed(() => {
    const c: Record<string, number> = {};
    for (const s of STATUS) c[s.k] = 0;
    for (const p of this.people()) { const s = this.marks()[p.personId]; if (s) c[s]++; }
    return c;
  });
  protected unmarked = computed(() => this.people().filter((p) => !this.marks()[p.personId]).length);
  /** Query part that picks whose sheet to load ('' = not ready yet). Teachers mark staff of their own branch. */
  private who = computed<Record<string, string> | null>(() => {
    const q: Record<string, string> = {};
    if (this.kind() === 'STUDENT') { if (!this.classId()) return null; q['classId'] = this.classId(); return q; }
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
        if (!this.classId() && c[0]) this.classId.set(c[0]._id);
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
      this.marks.set(Object.fromEntries(d.people.filter((p: Person) => p.status).map((p: Person) => [p.personId, p.status])));
    } catch (e) {
      this.sheet.set(null); this.err.set(this.msg(e));
    } finally { this.loading.set(false); }
  }

  private async loadSummary(kind: Kind, from: string, to: string, who: Record<string, string> | null) {
    if (!who) return;
    this.summary.set(null);
    try {
      const q: any = { type: kind, from, to };
      if (kind === 'STUDENT') q.classId = who['classId'];
      this.summary.set((await this.api.get('/school/attendance/summary', q)).data.summary || {});
    } catch (e) { this.summary.set({}); this.err.set(this.msg(e)); }
  }
  protected sum(p: Person) { return this.summary()?.[p.personId] || { total: 0 }; }

  mark(id: string, s: Status) { this.marks.update((m) => ({ ...m, [id]: s })); }
  setAll(s: Status) { this.marks.set(Object.fromEntries(this.people().map((p) => [p.personId, s]))); }

  async save() {
    const sh = this.sheet();
    if (!sh) return;
    if (this.unmarked()) { this.err.set(`Mark everyone before saving (${this.unmarked()} not marked). Tip: tap “All present” first.`); return; }
    this.saving.set(true); this.err.set('');
    try {
      await this.api.post('/school/attendance/mark', {
        type: this.kind(), date: this.date(), classId: sh.classId || undefined, branchId: sh.branchId,
        records: this.people().map((p) => ({ personId: p.personId, status: this.marks()[p.personId] })),
      });
      await this.ui.toast(`Attendance saved for ${this.date()}`, 'success');
      await this.loadSheet(this.kind(), this.date(), this.who());
    } catch (e) { this.err.set(this.msg(e)); } finally { this.saving.set(false); }
  }

  private msg(e: any) { return e?.error?.message || e?.message || 'Something went wrong.'; }
}
