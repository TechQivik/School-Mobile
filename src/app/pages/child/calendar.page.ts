import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { FamilyService } from '../../core/family.service';
import { ChildSwitchComponent, WEEK, addMonths, longDate, monthCells, monthTitle, swipe, ym, ymd } from './child-common';

export type Item = { kind: 'HOLIDAY' | 'EVENT' | 'EXAM' | 'WEEKOFF'; _id: string; title: string; from: string; to: string; note?: string; days: string[] };
const KIND: Record<string, string> = { HOLIDAY: 'Holiday', EVENT: 'Event', EXAM: 'Exam', WEEKOFF: 'Week off' };

/** School calendar: holidays, events, exams and Sundays (week off) – month grid or a schedule list. */
@Component({
  selector: 'app-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonRefresher, IonRefresherContent, ChildSwitchComponent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Calendar</ion-title>
        <ion-buttons slot="end"><button class="tdy" (click)="toToday()" aria-label="Go to today"><ion-icon name="calendar-clear-outline" /><i>{{ todayN }}</i></button></ion-buttons></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (family.isFamily()) { <app-child-switch (changed)="load()" /> }
        <section class="cal tq-card fx-up" #cal>
          <div class="mh"><button (click)="go(-1)" aria-label="Previous month"><ion-icon name="chevron-back" /></button>
            <div class="mt"><b>{{ title() }}</b><small>{{ counts().HOLIDAY }} holiday day(s) · {{ counts().EVENT }} event(s) · {{ counts().EXAM }} exam(s)</small></div>
            <button (click)="go(1)" aria-label="Next month"><ion-icon name="chevron-forward" /></button></div>
          <div class="wk">@for (w of week; track w) { <span [class.sun]="w === 'Sun'">{{ w.charAt(0) }}</span> }</div>
          <div class="grid">
            @for (c of cells(); track $index) {
              @if (c) {
                <button class="cell" [class.hol]="isHol(c)" [class.sun]="isSun(c)" [class.today]="c === today" [class.sel]="c === sel()" (click)="sel.set(c)" [attr.aria-label]="long(c)">
                  <span class="n">{{ +c.slice(8) }}</span>
                  <span class="dots">@for (k of kindsOn(c); track k) { <i [class]="k"></i> }</span>
                </button>
              } @else { <span></span> }
            }
          </div>
          <div class="legend"><span><i class="WEEKOFF"></i>Week off</span><span><i class="HOLIDAY"></i>Holiday</span><span><i class="EVENT"></i>Event</span><span><i class="EXAM"></i>Exam</span></div>
        </section>

        <!-- the chosen day -->
        <section class="dayd fx-up">
          <div class="dhd"><span class="bd">{{ +sel().slice(8) }}</span><div><b>{{ sel() === today ? 'Today' : weekday(sel()) }}</b><small>{{ long(sel()) }}</small></div></div>
          @for (it of on(sel()); track it._id) {
            <div [class]="'li ' + it.kind"><i></i><div><b>{{ it.kind === 'WEEKOFF' ? 'Week off' : it.title }}</b><small>{{ kind(it.kind) }}{{ it.note ? ' · ' + it.note : '' }}{{ it.from !== it.to ? ' · ' + short(it.from) + ' – ' + short(it.to) : '' }}</small></div></div>
          } @empty { <p class="reg"><ion-icon name="school-outline" /> Regular school day</p> }
        </section>

        <!-- this month -->
        <div class="lh"><b>This month</b>
          <div class="chips">@for (f of filters; track f[0]) { <button [class.on]="filter() === f[0]" (click)="filter.set(f[0])">{{ f[1] }}</button> }</div></div>
        <section class="list">
          @for (it of shownItems(); track it._id; let i = $index) {
            <button [class]="'row tq-card ' + it.kind" [style.animation-delay]="(i < 14 ? i * 30 : 0) + 'ms'" (click)="pick(it.from)">
              <div class="dt"><b>{{ +it.from.slice(8) }}</b><small>{{ mon(it.from) }}</small></div>
              <div class="tx"><b>{{ it.title }}</b><small>{{ weekday(it.from) }}{{ it.from !== it.to ? ' – ' + short(it.to) + ' (' + span(it) + ' days)' : '' }}{{ it.note ? ' · ' + it.note : '' }}</small></div>
              <span [class]="'k ' + it.kind">{{ kind(it.kind) }}</span>
            </button>
          } @empty { <div class="tq-card tq-empty"><div class="ico"><ion-icon name="calendar-outline" /></div><p>Nothing {{ filter() ? 'of this kind ' : '' }}this month.</p></div> }
        </section>
      </div>
    </ion-content>
  `,
  styles: `
    .tdy { position: relative; border: 0; background: none; color: #fff; font-size: 30px; margin-right: 8px; } .tdy i { position: absolute; left: 0; right: 0; bottom: 6px; font-style: normal; font-size: 11px; font-weight: 800; }
    .cal { padding: 12px 8px 14px; }
    .mh { display: flex; align-items: center; justify-content: space-between; padding: 0 4px 10px; } .mt { display: grid; justify-items: center; } .mt b { font-size: 17px; } .mt small { color: #64748b; font-size: 11.5px; }
    .mh button { width: 38px; height: 38px; border-radius: 12px; border: 0; background: #f1f5f9; font-size: 18px; }
    .wk, .grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); } .wk span { text-align: center; font-size: 12px; color: #94a3b8; font-weight: 700; padding-bottom: 6px; } .wk .sun { color: #ef4444; }
    .grid { row-gap: 4px; }
    .cell { position: relative; height: 50px; border: 0; background: none; display: grid; justify-items: center; align-content: center; gap: 4px; font: inherit; animation: fxPop .3s var(--ease-out) both; }
    .cell .n { width: 32px; height: 32px; line-height: 32px; border-radius: 50%; font-size: 14.5px; font-weight: 600; color: #334155; text-align: center; transition: all .15s; }
    .cell.sun .n { color: #ef4444; } .cell.hol::before { content: ''; position: absolute; left: 0; right: 0; top: 7px; height: 36px; background: #fef3c7; z-index: -1; }
    .cell.hol .n { color: #92400e; } .cell.today .n { background: #fde047; color: #0f172a; font-weight: 800; }
    .cell.sel .n { background: var(--tq-blue); color: #fff; box-shadow: 0 6px 14px rgba(var(--ion-color-primary-rgb), .35); }
    .dots { display: flex; gap: 3px; height: 6px; } .dots i { width: 6px; height: 6px; border-radius: 50%; }
    i.WEEKOFF { background: #94a3b8; } i.HOLIDAY { background: #f59e0b; } i.EVENT { background: #8b5cf6; } i.EXAM { background: #ec4899; }
    .legend { display: flex; gap: 14px; flex-wrap: wrap; justify-content: center; font-size: 12px; color: #475569; margin-top: 10px; } .legend span { display: inline-flex; gap: 5px; align-items: center; } .legend i { width: 9px; height: 9px; border-radius: 50%; }
    .dayd { margin-top: 12px; background: #fff; border-radius: 20px; padding: 14px; box-shadow: 0 1px 4px rgba(15,23,42,.06); display: grid; gap: 10px; }
    .dhd { display: flex; gap: 12px; align-items: center; } .dhd div { display: grid; } .dhd b { font-size: 16px; } .dhd small { color: #64748b; }
    .bd { width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 20px; font-weight: 800; color: #fff; background: var(--tq-gradient); }
    .li { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 14px; background: #f8fafc; } .li > i { width: 10px; height: 10px; border-radius: 50%; margin-top: 5px; flex: none; }
    .li.HOLIDAY { background: #fffbeb; } .li.EVENT { background: #f5f3ff; } .li.EXAM { background: #fdf2f8; }
    .li div { display: grid; } .li small { color: #64748b; }
    .reg { display: flex; gap: 6px; align-items: center; margin: 0; color: #64748b; font-size: 14px; }
    .lh { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 16px 2px 8px; } .lh b { font-size: 16px; white-space: nowrap; }
    .chips { display: flex; gap: 6px; overflow-x: auto; } .chips button { border: 1px solid #e2e8f0; background: #fff; border-radius: 99px; padding: 6px 11px; font: inherit; font-size: 12.5px; font-weight: 700; color: #475569; white-space: nowrap; }
    .chips button.on { background: #0f172a; color: #fff; border-color: #0f172a; }
    .list { display: grid; gap: 8px; }
    .row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 0; width: 100%; font: inherit; text-align: left; animation: fxUp .35s var(--ease-out) both; }
    .dt { width: 48px; height: 50px; border-radius: 14px; display: grid; place-items: center; align-content: center; line-height: 1.1; background: #ede9fe; color: #6d28d9; flex: none; } .dt b { font-size: 19px; } .dt small { font-size: 10.5px; text-transform: uppercase; font-weight: 700; }
    .row.HOLIDAY .dt { background: #fef3c7; color: #b45309; } .row.EXAM .dt { background: #fce7f3; color: #be185d; }
    .tx { flex: 1; display: grid; min-width: 0; } .tx b { font-size: 15px; } .tx small { color: #64748b; font-size: 12.5px; }
    .k { font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 99px; } .k.HOLIDAY { background: #fef3c7; color: #b45309; } .k.EVENT { background: #ede9fe; color: #6d28d9; } .k.EXAM { background: #fce7f3; color: #be185d; }
  `,
})
export class CalendarPage implements AfterViewInit {
  private api = inject(ApiService);
  protected family = inject(FamilyService);
  private calEl = viewChild<ElementRef<HTMLElement>>('cal');
  protected week = WEEK;
  protected today = ymd(new Date());
  protected todayN = new Date().getDate();
  protected month = signal(ym(new Date()));
  protected filter = signal('');
  protected filters: [string, string][] = [['', 'All'], ['HOLIDAY', 'Holidays'], ['EVENT', 'Events'], ['EXAM', 'Exams']];
  protected shownItems = computed(() => this.items().filter((i) => !this.filter() || i.kind === this.filter()));
  protected counts = computed(() => { const c = { HOLIDAY: 0, EVENT: 0, EXAM: 0 }; for (const i of this.items()) c[i.kind as 'HOLIDAY' | 'EVENT' | 'EXAM'] += i.kind === 'HOLIDAY' ? i.days.length : 1; return c; });
  protected kindsOn = (d: string) => [...new Set(this.on(d).map((i) => i.kind))].slice(0, 3);
  protected isHol = (d: string) => this.on(d).some((i) => i.kind === 'HOLIDAY');
  protected isSun = (d: string) => new Date(d + 'T00:00:00').getDay() === 0;
  protected weekday = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' });
  protected span = (it: Item) => Math.round((+new Date(it.to) - +new Date(it.from)) / 864e5) + 1;
  pick(d: string) { if (d.slice(0, 7) !== this.month()) { this.month.set(d.slice(0, 7)); this.load(); } this.sel.set(d); this.calEl()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  protected items = signal<Item[]>([]);
  protected sel = signal(ymd(new Date()));
  protected title = computed(() => monthTitle(this.month()));
  protected cells = computed(() => monthCells(this.month()));
  private byDay = computed(() => {
    const m = new Map<string, Item[]>();
    for (const it of this.items()) for (const d of it.days) m.set(d, [...(m.get(d) || []), it]);
    for (const c of this.cells()) if (c && new Date(c + 'T00:00:00').getDay() === 0) m.set(c, [{ kind: 'WEEKOFF', _id: 'wo' + c, title: 'Week off', from: c, to: c, days: [c] }, ...(m.get(c) || [])]);
    return m;
  });
  protected on = (d: string) => this.byDay().get(d) || [];
  protected long = longDate;
  protected kind = (k: string) => KIND[k] || k;
  protected short = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  protected mon = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short' });

  ionViewWillEnter() { this.load(); }
  ngAfterViewInit() { this.attach(); }
  private swiped = false;
  private attach() { const el = this.calEl()?.nativeElement; if (el && !this.swiped) { this.swiped = true; swipe(el, (d) => this.go(d)); } }
  go(dir: 1 | -1) { this.month.set(addMonths(this.month(), dir)); this.sel.set(this.month() === ym(new Date()) ? this.today : this.month() + '-01'); this.load(); }
  toToday() { this.month.set(ym(new Date())); this.sel.set(this.today); this.load(); }
  async load() {
    const q: Record<string, any> = { month: this.month() };
    if (this.family.isFamily()) { const kids = await this.family.load(); const c = this.family.selected() || kids[0]; if (c) q['childId'] = c._id; }
    const cached = this.api.peek('/school/calendar', q);
    if (cached) this.items.set(cached.data.items || []);
    try { this.items.set((await this.api.get('/school/calendar', q)).data.items || []); }
    catch (e: any) {
      // Older school servers have no /calendar: build the month from Events and Exams instead.
      if (e?.status === 404) { try { this.items.set(await this.fromLists(q['childId'])); return; } catch { /* fall through */ } }
      if (!cached) this.items.set([]);
    }
    setTimeout(() => this.attach());
  }

  /** Events + exams read once per visit (max 300 each), then cut to the shown month. */
  private lists?: Promise<{ events: any[]; exams: any[] }>;
  private async all(path: string) {
    const out: any[] = [];
    for (let page = 1; page <= 3; page++) {
      const r = await this.api.get(path, { page, limit: 100 }).catch(() => null);
      const d = r?.data; if (!d) break;
      out.push(...(d.items || []));
      if (page >= (d.pagination?.pages || 1)) break;
    }
    return out;
  }
  private async fromLists(childId?: string): Promise<Item[]> {
    if (!this.lists) this.lists = Promise.all([this.all('/school/events'), this.all('/school/exams')]).then(([events, exams]) => ({ events, exams }));
    const { events, exams } = await this.lists;
    const classId = childId ? this.family.children().find((c: any) => c._id === childId)?.classId : null;
    return calendarItems(this.month(), events, exams, classId);
  }
}

const HOLIDAY_WORDS = /holiday|vacation|closed|leave for all|bandh/i;
/** Same shape as GET /school/calendar, worked out in the app (used when the server has no /calendar yet). */
export function calendarItems(month: string, events: any[], exams: any[], classId?: string | null): Item[] {
  const first = month + '-01', last = ymd(new Date(+month.slice(0, 4), +month.slice(5, 7), 0));
  const day = (v: any) => (v ? ymd(new Date(v)) : '');
  const daysIn = (from: string, to: string) => {
    const out: string[] = []; const d = new Date((from < first ? first : from) + 'T00:00:00'); const end = to > last ? last : to;
    for (let i = 0; i < 62 && ymd(d) <= end; i++) { out.push(ymd(d)); d.setDate(d.getDate() + 1); }
    return out;
  };
  const items: Item[] = [];
  for (const e of events) {
    const from = day(e.date); if (!from) continue;
    const to = day(e.endDate) > from ? day(e.endDate) : from;
    if (to < first || from > last) continue;
    const kind = e.type === 'HOLIDAY' || (!e.type && HOLIDAY_WORDS.test(e.name || '')) ? 'HOLIDAY' : 'EVENT';
    items.push({ kind, _id: e._id, title: e.name, from, to, note: e.description || '', days: daysIn(from, to) });
  }
  for (const x of exams) {
    if (classId) { const ids = (x.classIds?.length ? x.classIds : [x.classId]).map(String); if (!ids.includes(String(classId))) continue; }
    else if (!x.classId && !x.classIds?.length) continue;
    const dates = (x.schedule || []).map((s: any) => day(s.date)).filter(Boolean).sort();
    const from = dates[0] || day(x.startDate); if (!from) continue;
    const to = dates[dates.length - 1] || day(x.endDate) || from;
    if (to < first || from > last) continue;
    const ds = dates.length ? [...new Set<string>(dates)].filter((d) => d >= first && d <= last) : daysIn(from, to < from ? from : to);
    items.push({ kind: 'EXAM', _id: x._id, title: x.name, from, to: to < from ? from : to, note: x.term || '', days: ds });
  }
  return items.sort((a, b) => a.from.localeCompare(b.from));
}
