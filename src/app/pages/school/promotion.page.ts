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
          <div class="lh">
            <div class="step"><span class="n">3</span><b>Students</b> <small>{{ picked().size }} of {{ students().length }} selected</small></div>
            @if (students().length) { <button class="all" (click)="toggleAll()">{{ allPicked() ? 'Clear' : 'Select all' }}</button> }
          </div>
          @if (loading()) { <div class="tq-empty"><ion-spinner /></div> }
          @else {
            @for (s of students(); track s._id; let i = $index) {
              <button class="st" [class.on]="picked().has(s._id)" (click)="toggle(s._id)" [style.animation-delay]="(i < 12 ? i * 30 : 0) + 'ms'">
                <span class="cb"><ion-icon name="checkmark" /></span>
                <span class="tq-avatar" [style.background]="tone(s.name).bg" [style.color]="tone(s.name).fg">{{ ini(s.name) }}</span>
                <span class="grow"><b>{{ s.name }}</b><small>{{ s.admissionNo || '' }}{{ s.rollNo ? ' · Roll ' + s.rollNo : '' }}</small></span>
              </button>
            } @empty { <div class="tq-empty">No active students in this class.</div> }
          }
        </section>

        @if (students().length) {
          <div class="acts">
            <button class="go" [disabled]="!picked().size || !dstClass() || busy()" (click)="promote()">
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
  `,
})
export class PromotionPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected years = signal<any[]>([]);
  protected classes = signal<any[]>([]);
  protected students = signal<any[]>([]);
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
      const [ys, cs] = await Promise.all([this.all('/school/academic-years'), this.all('/school/classes')]);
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
  setSrcClass(id: string) { this.srcClass.set(id); this.fixDst(); this.loadStudents(); }
  fixDst() { const l = this.dstClasses(); if (!l.some((c) => c._id === this.dstClass())) this.dstClass.set(l[0]?._id || ''); }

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
      const r = await this.api.post('/school/students/promote', { sourceClassId: this.srcClass(), destinationClassId: this.dstClass(), studentIds: [...this.picked()] });
      this.ui.toast((r as any).message || r.data?.message || `${n} student(s) promoted`, 'success');
      await this.loadStudents();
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
      await this.loadStudents();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
}
