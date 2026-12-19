import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonFooter, IonHeader, IonSpinner, IonTitle, IonToolbar, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { FamilyService } from '../../core/family.service';
import { UiService } from '../../core/ui.service';
import { REF_SOURCES, capWords, fmtTime } from '../../core/modules';
import { examStyles } from '../exams/exam-common';

const DAYS: [number, string][] = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']];
// Same default period times as the website.
const PRESETS: [string, string][] = [['08:00', '08:45'], ['08:45', '09:30'], ['09:45', '10:30'], ['10:30', '11:15'], ['11:30', '12:15'], ['13:00', '13:45'], ['13:45', '14:30'], ['14:30', '15:15'], ['15:15', '16:00'], ['16:00', '16:45'], ['16:45', '17:30'], ['17:30', '18:15']];
interface Row { period: number; startTime: string; endTime: string; days: Record<number, string>; }
const blank = (n: number, from = 0): Row[] => Array.from({ length: n }, (_, i) => ({ period: from + i + 1, startTime: PRESETS[from + i]?.[0] || '', endTime: PRESETS[from + i]?.[1] || '', days: {} }));

/**
 * Weekly class timetable in one screen (same as the website's "Class timetable"):
 * period times are set once, then a subject is chosen for each day. Saved in one go.
 * School Admin edits; teachers, parents and students view.
 */
@Component({
  selector: 'app-timetable',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonFooter, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Class timetable</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="pullRefresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (family.isFamily()) {
          @if (family.children().length > 1) {
            <div class="pick">@for (c of family.children(); track c._id) { <button class="chip" [class.on]="classId() === c.classId" (click)="setClass(c.classId || '')">{{ c.name.split(' ')[0] }}</button> }</div>
          }
        } @else {
          @if (isTeacher) {
            <div class="pick">
              <button class="chip" [class.on]="mine()" (click)="mine.set(true)">My week</button>
              <button class="chip" [class.on]="!mine()" (click)="mine.set(false)">Class timetable</button>
            </div>
          }
          @if (!mine()) {
          <select class="sel" [value]="classId()" (change)="setClass($any($event.target).value)" aria-label="Class">
            @if (!classes().length) { <option value="">No classes yet</option> }
            @for (c of classes(); track c._id) { <option [value]="c._id" [selected]="c._id === classId()">{{ label(c) }}</option> }
          </select>
          }
        }
        <div class="pick" style="margin-top:10px">
          @for (d of days; track d[0]) { <button class="chip" [class.on]="day() === d[0]" (click)="day.set(d[0])">{{ d[1] }}{{ d[0] === today ? ' •' : '' }}<small>{{ (mine() ? myCount(d[0]) : countFor(d[0])) || '' }}</small></button> }
        </div>
        @if (err()) { <div class="err">{{ err() }}</div> }
        @if (mine()) {
          @if (myItems() === null) { <div class="tq-empty"><ion-spinner /></div> }
          @else {
            @for (p of myDay(); track p._id || p.period + '-' + p.classId) {
              <div class="tq-card mrow" [class.now]="state(p) === 'now'" [class.next]="state(p) === 'next'" [class.past]="state(p) === 'past'">
                <div class="tm"><b>{{ fmt(p.startTime) }}</b><small>{{ fmt(p.endTime) }}</small></div>
                <div class="grow"><div class="subj">{{ subjectName(p.subjectId) }}</div><div class="muted">{{ classLabel(p.classId) }} · Period {{ p.period }}</div></div>
                @if (state(p) === 'now') { <span class="tag now">Now</span> } @else if (state(p) === 'next') { <span class="tag next">Next</span> }
              </div>
            } @empty { <div class="tq-card tq-empty"><h3>No classes</h3><p>You have no periods on this day.</p></div> }
            @if (day() === today && myDay().length) { <p class="note">You get a phone reminder 5 minutes before each period.</p> }
          }
        } @else {
        @if (!editable() && !family.isFamily() && classId()) { <div class="warn">You can view the timetable only.</div> }
        @if (loading()) {
          <div class="tq-empty"><ion-spinner /></div>
        } @else if (classId()) {
          @for (r of rows(); track r.period; let i = $index) {
            @if (editable() || r.days[day()]) {
              <div class="tq-card prow">
                <div class="ph"><b>Period {{ r.period }}</b>
                  @if (editable()) {
                    <span class="times"><input type="time" [value]="r.startTime" (change)="setTime(i, 'startTime', $any($event.target).value)" aria-label="Start time" /> – <input type="time" [value]="r.endTime" (change)="setTime(i, 'endTime', $any($event.target).value)" aria-label="End time" /></span>
                  } @else { <span class="muted">{{ fmt(r.startTime) }} – {{ fmt(r.endTime) }}</span> }
                </div>
                @if (editable()) {
                  <select class="sel" [value]="r.days[day()] || ''" (change)="setCell(i, $any($event.target).value)" [attr.aria-label]="'Subject for period ' + r.period">
                    <option value="">— Free —</option>
                    @for (s of subjectsForClass(); track s._id) { <option [value]="s._id" [selected]="r.days[day()] === s._id">{{ name(s.name) }}</option> }
                  </select>
                  @if (r.days[day()] && !teacherOf(r.days[day()])) { <small class="muted">No teacher assigned to this subject</small> }
                } @else {
                  <div class="subj">{{ subjectName(r.days[day()]) }}</div>
                }
              </div>
            }
          } @empty { <div class="tq-empty">No periods.</div> }
          @if (!editable() && !countFor(day())) { <div class="tq-card tq-empty"><h3>No classes</h3><p>Nothing is scheduled on this day.</p></div> }
          @if (editable()) {
            <div class="bar">
              <button class="link" [disabled]="rows().length >= 12" (click)="addPeriod()">+ Add period</button>
              <button class="link red" [disabled]="rows().length <= 1" (click)="removePeriod()">Remove last period</button>
            </div>
            @if (!subjectsForClass().length) { <div class="warn">Add subjects for this class before setting the timetable.</div> }
          }
        }
        }
      </div>
    </ion-content>
    @if (editable() && classId() && !loading() && !mine()) {
      <ion-footer class="ion-no-border foot">
        <button class="btn" (click)="save()" [disabled]="saving() || !dirty()">@if (saving()) { <ion-spinner name="crescent" /> } @else { {{ dirty() ? 'Save timetable' : 'Saved' }} }</button>
      </ion-footer>
    }
  `,
  styles: examStyles + `
    .mrow { display: flex; align-items: center; gap: 12px; padding: 12px; margin-bottom: 8px; border-left: 4px solid transparent; }
    .mrow.now { border-left-color: #16a34a; background: #f0fdf4; } .mrow.next { border-left-color: #f59e0b; } .mrow.past { opacity: .55; }
    .tm { display: grid; text-align: center; min-width: 64px; } .tm b { font-size: 14px; } .tm small { color: var(--tq-muted); font-size: 12px; }
    .grow { flex: 1; min-width: 0; }
    .tag { font-size: 11.5px; font-weight: 800; padding: 4px 8px; border-radius: 99px; } .tag.now { background: #16a34a; color: #fff; } .tag.next { background: #fef3c7; color: #92400e; }
    .note { text-align: center; font-size: 12.5px; color: var(--tq-muted); }
    .prow { padding: 12px; margin-bottom: 8px; display: grid; gap: 8px; }
    .ph { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .times { display: flex; align-items: center; gap: 4px; }
    .times input { height: 34px; border: 1px solid var(--tq-border); border-radius: 8px; padding: 0 6px; font: inherit; font-size: 13.5px; }
    .subj { font-size: 16px; font-weight: 650; }
    .muted { color: var(--tq-muted); font-size: 12.5px; }
    .link { background: none; border: 0; padding: 6px 4px; color: var(--tq-blue, #1447e6); font: inherit; font-weight: 700; }
    .link.red { color: #dc2626; } .link:disabled { opacity: .4; }
    .foot { padding: 4px 16px calc(12px + env(safe-area-inset-bottom)); background: #fff; border-top: 1px solid var(--tq-border); }
  `,
})
export class TimetablePage {
  /** Pull down to refresh. */
  async pullRefresh(ev: any) { try { await this.ionViewWillEnter(); if (this.classId()) await this.load(); } finally { ev?.target?.complete?.(); } }
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  protected family = inject(FamilyService);
  protected days = DAYS;
  protected fmt = fmtTime;
  protected name = capWords;
  protected label = (c: any) => REF_SOURCES.classes.label(c);

  protected classes = signal<any[]>([]);
  protected subjects = signal<any[]>([]);
  protected classId = signal('');
  protected today = Math.min(7, Math.max(1, new Date().getDay() || 7));
  protected day = signal(this.today);
  protected isTeacher = this.auth.user()?.role === 'TEACHER';
  /** Teachers start on their own week (all their classes); the 5-minute reminder opens it too. */
  protected mine = signal(this.isTeacher);
  protected myItems = signal<any[] | null>(null);
  protected myDay = computed(() => (this.myItems() || []).filter((p) => p.day === this.day()).sort((a, b) => String(a.startTime).localeCompare(String(b.startTime))));
  protected myCount = (d: number) => (this.myItems() || []).filter((p) => p.day === d).length;
  protected classLabel = (id: string) => { const c = this.classes().find((x) => String(x._id) === String(id)); return c ? REF_SOURCES.classes.label(c) : 'Class'; };
  /** past / now / next for today's periods. */
  protected state(p: any) {
    if (this.day() !== this.today) return '';
    const n = new Date(), t = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
    if (p.endTime && t >= p.endTime) return 'past';
    if (p.startTime && t >= p.startTime) return 'now';
    const next = this.myDay().find((x) => x.startTime > t);
    return next === p ? 'next' : '';
  }
  private async loadMine() {
    try {
      const prof = (await this.api.get('/school/my-teacher-profile')).data.profile;
      if (!prof?._id) { this.myItems.set([]); this.err.set('Your teacher profile is not linked to this login. Ask the school office.'); return; }
      this.myItems.set((await this.api.get('/school/timetable', { teacherId: prof._id, limit: 200 })).data.items || []);
    } catch (e: any) { this.myItems.set([]); this.err.set(e.message); }
  }
  protected rows = signal<Row[]>(blank(8));
  protected loading = signal(false);
  protected saving = signal(false);
  protected dirty = signal(false);
  protected err = signal('');
  protected editable = computed(() => {
    if (this.auth.user()?.role !== 'SCHOOL_ADMIN') return false;
    const p = this.auth.permissions()?.['TIMETABLE'];
    return !Array.isArray(p) || p.includes('edit');
  });
  protected subjectsForClass = computed(() => this.subjects().filter((s) => !s.classId || String(s.classId) === String(this.classId())));

  async ionViewWillEnter() {
    if (this.family.isFamily()) {
      const kids = await this.family.load();
      if (!this.classId()) this.setClass((this.family.selected() || kids[0])?.classId || '', true);
      return;
    }
    try {
      const [c, s] = await Promise.all([this.api.get('/school/classes', { limit: 100 }), this.api.get('/school/subjects', { limit: 100 })]);
      this.classes.set(c.data.items || []);
      this.subjects.set(s.data.items || []);
      if (this.isTeacher) this.loadMine();
      if (!this.classId() && this.classes()[0]) this.setClass(this.classes()[0]._id, true);
    } catch (e: any) { this.err.set(e.message); }
  }

  async setClass(id: string, force = false) {
    if (!force && this.dirty() && !(await this.ui.confirm('Unsaved changes', 'Discard the timetable changes for this class?', 'Discard'))) return;
    this.classId.set(id);
    if (id) await this.load();
  }

  private async load() {
    this.loading.set(true); this.err.set('');
    try {
      const r = await this.api.get(`/school/timetable/class/${this.classId()}`);
      const items: any[] = r.data.items || [];
      const rows = blank(Math.max(8, ...items.map((x) => Number(x.period) || 0)));
      const timed = new Set<number>();
      for (const it of items) {
        const row = rows[it.period - 1];
        if (!row) continue;
        if (!timed.has(it.period)) { row.startTime = it.startTime || ''; row.endTime = it.endTime || ''; timed.add(it.period); }
        row.days[it.day] = String(it.subjectId || '');
        // parents / teachers may not be able to list subjects: keep the names sent with the timetable
        if (it.subjectName && !this.subjects().some((s) => String(s._id) === String(it.subjectId))) this.subjects.update((l) => [...l, { _id: String(it.subjectId), name: it.subjectName }]);
      }
      this.rows.set(rows);
      this.dirty.set(false);
    } catch (e: any) { this.err.set(e.message); } finally { this.loading.set(false); }
    if (this.family.isFamily() && !this.subjects().length) {
      try { this.subjects.set((await this.api.get('/school/subjects', { limit: 100 })).data.items || []); } catch { /* names shown as "Subject" */ }
    }
  }

  protected countFor(d: number) { return this.rows().filter((r) => r.days[d]).length; }
  protected teacherOf(subjectId: string) { return this.subjects().find((s) => String(s._id) === String(subjectId))?.teacherId; }
  protected subjectName(id: string) { const s = this.subjects().find((x) => String(x._id) === String(id)); return s ? capWords(s.name) : 'Subject'; }

  setTime(i: number, key: 'startTime' | 'endTime', v: string) { this.rows.update((rs) => rs.map((r, j) => (j === i ? { ...r, [key]: v } : r))); this.dirty.set(true); }
  setCell(i: number, subjectId: string) {
    const d = this.day();
    this.rows.update((rs) => rs.map((r, j) => { if (j !== i) return r; const days = { ...r.days }; if (subjectId) days[d] = subjectId; else delete days[d]; return { ...r, days }; }));
    this.dirty.set(true);
  }
  addPeriod() { if (this.rows().length < 12) { this.rows.update((rs) => [...rs, ...blank(1, rs.length)]); this.dirty.set(true); } }
  removePeriod() { if (this.rows().length > 1) { this.rows.update((rs) => rs.slice(0, -1)); this.dirty.set(true); } }

  async save() {
    const items = this.rows().flatMap((r) => DAYS.filter(([d]) => r.days[d]).map(([d]) => ({ day: d, period: r.period, startTime: r.startTime, endTime: r.endTime, subjectId: r.days[d] })));
    const bad = this.rows().find((r) => DAYS.some(([d]) => r.days[d]) && (!r.startTime || !r.endTime || r.endTime <= r.startTime));
    if (bad) { this.err.set(`Period ${bad.period} needs a start time and a later end time.`); return; }
    if (!items.length && !(await this.ui.confirm('Clear timetable?', 'No subjects are chosen. This clears the whole timetable for this class.', 'Clear'))) return;
    this.saving.set(true); this.err.set('');
    try {
      const r = await this.api.put(`/school/timetable/class/${this.classId()}`, { items });
      this.dirty.set(false);
      await this.ui.toast(r.message || 'Timetable saved', 'success');
    } catch (e: any) { this.err.set(e.message); } finally { this.saving.set(false); }
  }
}
