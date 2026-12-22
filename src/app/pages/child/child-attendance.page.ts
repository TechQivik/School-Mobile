import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { FamilyService } from '../../core/family.service';
import { CountUpDirective } from '../shared/count-up.directive';
import { ChildSwitchComponent, MON3, WEEK, addMonths, longDate, monthCells, monthTitle, swipe, ym, ymd } from './child-common';

type Day = { date: string; status: 'PRESENT' | 'ABSENT' | 'PARTIAL' | 'NOT_MARKED'; forenoon?: string; afternoon?: string; remark?: string };
const LABEL: Record<string, string> = { PRESENT: 'Present', ABSENT: 'Absent', PARTIAL: 'Half day', NOT_MARKED: 'Not marked', HOLIDAY: 'Holiday', LEAVE: 'On leave', WEEKOFF: 'Week off' };

/** Parent / student: a child's attendance month by month – calendar with coloured days, month summary, absent days. */
@Component({
  selector: 'app-child-attendance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonRefresher, IonRefresherContent, CountUpDirective, ChildSwitchComponent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons><ion-title>Attendance</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <app-child-switch (changed)="load()" />
        <!-- who + overall -->
        <section class="hero fx-up">
          <div class="who"><span class="av">{{ (d()?.child?.name || '?').charAt(0) }}</span>
            <div><b>{{ d()?.child?.name || '…' }}</b><small>{{ d()?.child?.className ? 'Class ' + d().child.className : '' }}{{ d()?.range?.year ? ' · ' + d().range.year : '' }}</small></div></div>
          <div class="ov">
            <div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="bg" cx="60" cy="60" r="52" /><circle class="fg" cx="60" cy="60" r="52" [style.stroke-dashoffset]="dash(d()?.overall?.percentage)" /></svg>
              <div class="val"><b [appCountUp]="d()?.overall?.percentage ?? 0"></b><small>%</small></div></div>
            <div class="ys">
              <div><i class="PRESENT"></i><span>Present</span><b>{{ d()?.overall?.present ?? 0 }}</b></div>
              <div><i class="ABSENT"></i><span>Absent</span><b>{{ d()?.overall?.absent ?? 0 }}</b></div>
              <div><i class="PARTIAL"></i><span>Half day</span><b>{{ d()?.overall?.halfDay ?? 0 }}</b></div>
              <div class="wd"><span>School days so far</span><b>{{ d()?.overall?.workingDays ?? 0 }}</b></div>
            </div>
          </div>
        </section>

        <!-- year at a glance -->
        @if (d()?.months?.length) {
          <div class="yr" #yr role="tablist" aria-label="Months">
            @for (m of d().months; track m.month) {
              <button role="tab" [class.on]="m.month === month()" (click)="jump(m.month)" [attr.aria-selected]="m.month === month()">
                <span class="mb"><i [style.height.%]="m.percentage ?? 0" [class]="band(m.percentage)"></i></span>
                <b>{{ m.percentage === null ? '–' : round(m.percentage) + '%' }}</b><small>{{ mon(m.month) }}</small>
              </button>
            }
          </div>
        }

        <div class="seg" role="tablist">
          <button role="tab" [class.on]="tab() === 'cal'" (click)="tab.set('cal')"><ion-icon name="calendar-outline" /> Month</button>
          <button role="tab" [class.on]="tab() === 'abs'" (click)="tab.set('abs')"><ion-icon name="close-circle-outline" /> Absent days{{ d()?.absentDays?.length ? ' (' + d().absentDays.length + ')' : '' }}</button>
        </div>

        @if (tab() === 'cal') {
          <section class="cal tq-card" #cal>
            <div class="mh">
              <button (click)="go(-1)" [disabled]="!canGo(-1)" aria-label="Previous month"><ion-icon name="chevron-back" /></button>
              <div class="mt"><b>{{ title() }}</b>@if (d()?.summary?.percentage !== null && d()?.summary) { <span [class]="'pill ' + band(d().summary.percentage)">{{ d().summary.percentage }}%</span> }</div>
              <button (click)="go(1)" [disabled]="!canGo(1)" aria-label="Next month"><ion-icon name="chevron-forward" /></button>
            </div>
            <div class="wk">@for (w of week; track w) { <span [class.sun]="w === 'Sun'">{{ w.charAt(0) }}</span> }</div>
            <div class="grid" [class.loading]="loading()">
              @for (c of cells(); track $index) {
                @if (c) {
                  <button [class]="'day ' + kind(c)" [class.today]="c === today" (click)="sel.set(c)" [attr.aria-label]="long(c) + ', ' + label(kind(c))">
                    <span class="n">{{ +c.slice(8) }}</span>@if (byDate().get(c)?.remark) { <i class="dot"></i> }
                  </button>
                } @else { <span></span> }
              }
            </div>
            <div class="legend">
              @for (l of legend; track l[0]) { <span><i [class]="l[0]"></i>{{ l[1] }}@if (count(l[0])) { <b>{{ count(l[0]) }}</b> }</span> }
            </div>
          </section>

          @if (d()?.summary; as m) {
            <div class="tiles fx-up">
              <div class="t"><ion-icon name="school-outline" /><b>{{ m.workingDays }}</b><small>Working days</small></div>
              <div class="t g"><ion-icon name="checkmark-circle" /><b>{{ m.present }}</b><small>Present</small></div>
              <div class="t r"><ion-icon name="close-circle" /><b>{{ m.absent }}</b><small>Absent</small></div>
              <div class="t a"><ion-icon name="contrast" /><b>{{ m.halfDay }}</b><small>Half day</small></div>
              <div class="t i"><ion-icon name="document-text" /><b>{{ m.leavesTaken }}</b><small>Leaves taken</small></div>
              <div class="t y"><ion-icon name="sunny" /><b>{{ m.holidays }}</b><small>Holidays</small></div>
            </div>
            @if (m.notMarked) { <p class="nm"><ion-icon name="information-circle-outline" /> {{ m.notMarked }} day(s) attendance was taken but not marked for {{ first() }}.</p> }
          }
        } @else {
          <section class="abs">
            @for (a of d()?.absentDays || []; track a.date; let i = $index) {
              <button class="ar tq-card" [style.animation-delay]="(i < 14 ? i * 25 : 0) + 'ms'" (click)="openDay(a.date)">
                <span [class]="'no ' + a.status"><b>{{ +a.date.slice(8) }}</b><small>{{ mon(a.date.slice(0, 7)) }}</small></span>
                <span class="wdn"><b>{{ weekday(a.date) }}</b><small>{{ a.status === 'PARTIAL' ? 'Half day' : 'Absent full day' }}</small></span>
                <ion-icon name="chevron-forward" class="chev" />
              </button>
            } @empty { <div class="tq-card tq-empty"><div class="ico"><ion-icon name="happy-outline" /></div><p>No absent days this school year. 🎉</p></div> }
          </section>
        }
        @if (err()) { <div class="tq-card tq-empty">{{ err() }}</div> }
      </div>
    </ion-content>

    <!-- day sheet -->
    @if (sel(); as s) {
      <div class="scrim" (click)="sel.set('')"></div>
      <section [class]="'sheet ' + kind(s)" role="dialog" [attr.aria-label]="long(s)">
        <div class="grab"></div>
        <div class="dh"><span class="big">{{ +s.slice(8) }}</span><div><b>{{ full(s) }}</b><span class="st"><i></i>{{ label(kind(s)) }}</span></div>
          <button (click)="sel.set('')" aria-label="Close"><ion-icon name="close" /></button></div>
        @if (byDate().get(s); as r) {
          @if (r.status !== 'NOT_MARKED') {
            <div class="sess"><div [class.p]="r.forenoon === 'PRESENT'"><small>Forenoon</small><b>{{ r.forenoon === 'PRESENT' ? 'Present' : 'Absent' }}</b></div><div [class.p]="r.afternoon === 'PRESENT'"><small>Afternoon</small><b>{{ r.afternoon === 'PRESENT' ? 'Present' : 'Absent' }}</b></div></div>
          } @else { <p class="muted">Attendance was taken for the class, but {{ first() }} was not marked.</p> }
          @if (r.remark) { <div class="rem"><ion-icon name="chatbox-ellipses" /><div><b>Teacher's remark</b><p>{{ r.remark }}</p></div></div> }
        }
        @for (h of holidaysOn(s); track h) { <div class="rem hol"><ion-icon name="sunny" /><div><b>Holiday</b><p>{{ h }}</p></div></div> }
        @for (l of leavesOn(s); track $index) { <div class="rem lv"><ion-icon name="document-text" /><div><b>Approved {{ l.type === 'OD' ? 'OD' : 'leave' }}</b><p>{{ l.reason || 'No reason given' }}</p></div></div> }
        @if (!byDate().get(s) && !holidaysOn(s).length && !leavesOn(s).length) { <p class="muted">{{ isSunday(s) ? 'Sunday – week off.' : s > today ? 'This day has not come yet.' : 'No attendance was taken on this day.' }}</p> }
      </section>
    }
  `,
  styles: `
    .hero { padding: 16px; border-radius: 24px; color: #fff; background: linear-gradient(135deg, #047857, #10b981 60%, #34d399); box-shadow: 0 14px 30px rgba(16,185,129,.28); margin-bottom: 12px; }
    .who { display: flex; gap: 10px; align-items: center; margin-bottom: 12px; } .who div { display: grid; } .who b { font-size: 17px; } .who small { opacity: .9; font-size: 12.5px; }
    .av { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,.22); font-weight: 800; font-size: 18px; }
    .ov { display: flex; gap: 16px; align-items: center; }
    .ring { position: relative; width: 104px; height: 104px; flex: none; } .ring svg { width: 100%; height: 100%; transform: rotate(-90deg); }
    .ring circle { fill: none; stroke-width: 11; } .ring .bg { stroke: rgba(255,255,255,.25); } .ring .fg { stroke: #fff; stroke-linecap: round; stroke-dasharray: 326.7; transition: stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1); }
    .val { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; } .val b { font-size: 22px; } .val small { font-size: 12px; margin-top: 4px; }
    .ys { flex: 1; display: grid; gap: 6px; } .ys div { display: flex; align-items: center; gap: 7px; font-size: 13.5px; } .ys b { margin-left: auto; font-size: 15px; } .ys i { width: 10px; height: 10px; border-radius: 50%; border: 2px solid #fff; }
    .ys .wd { border-top: 1px solid rgba(255,255,255,.3); padding-top: 6px; opacity: .95; }
    .yr { display: flex; gap: 8px; overflow-x: auto; padding: 2px 2px 8px; margin-bottom: 4px; scroll-snap-type: x proximity; }
    .yr button { flex: none; width: 58px; border: 0; border-radius: 14px; background: #fff; padding: 8px 4px 6px; display: grid; justify-items: center; gap: 3px; font: inherit; box-shadow: 0 1px 4px rgba(15,23,42,.06); scroll-snap-align: center; transition: all .2s; }
    .yr button.on { background: #0f172a; color: #fff; transform: translateY(-2px); box-shadow: 0 8px 18px rgba(15,23,42,.25); }
    .yr b { font-size: 12.5px; } .yr small { font-size: 11px; color: #64748b; } .yr button.on small { color: #cbd5e1; }
    .mb { width: 10px; height: 34px; border-radius: 99px; background: #eef2f7; display: flex; align-items: flex-end; overflow: hidden; } .mb i { width: 100%; border-radius: 99px; transition: height .8s var(--ease-out); }
    .good { background: #10b981; } .ok { background: #f59e0b; } .low { background: #ef4444; } .none { background: #cbd5e1; }
    .seg { display: flex; gap: 6px; background: #eef2f7; border-radius: 14px; padding: 4px; margin: 6px 0 12px; }
    .seg button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 40px; border: 0; border-radius: 11px; background: none; font: inherit; font-weight: 700; font-size: 13.5px; color: #64748b; transition: all .2s; }
    .seg button.on { background: #fff; color: var(--tq-blue); box-shadow: 0 2px 8px rgba(15,23,42,.08); }
    .cal { padding: 12px 10px 14px; } .mh { display: flex; align-items: center; justify-content: space-between; padding: 0 2px 10px; }
    .mt { display: flex; align-items: center; gap: 8px; } .mt b { font-size: 17px; }
    .pill { color: #fff; font-size: 12px; font-weight: 800; padding: 3px 9px; border-radius: 99px; }
    .mh button { width: 38px; height: 38px; border-radius: 12px; border: 0; background: #f1f5f9; font-size: 18px; color: #334155; } .mh button:disabled { opacity: .3; }
    .wk, .grid { display: grid; grid-template-columns: repeat(7, 1fr); text-align: center; gap: 4px; } .wk span { font-size: 12px; color: #94a3b8; font-weight: 700; padding: 2px 0 6px; } .wk .sun { color: #ef4444; }
    .grid.loading { opacity: .45; transition: opacity .2s; }
    .day { position: relative; border: 0; aspect-ratio: 1; max-height: 46px; margin: 0 auto; width: 100%; max-width: 46px; border-radius: 50%; display: grid; place-items: center; font: inherit; background: transparent; animation: fxPop .3s var(--ease-out) both; transition: transform .15s; }
    .day:active { transform: scale(.9); } .day .n { font-size: 14.5px; font-weight: 700; color: #334155; }
    .day.PRESENT { background: #d1fae5; } .day.PRESENT .n { color: #047857; }
    .day.ABSENT { background: #ef4444; } .day.ABSENT .n { color: #fff; }
    .day.PARTIAL { background: linear-gradient(90deg, #d1fae5 50%, #fecaca 50%); } .day.PARTIAL .n { color: #92400e; }
    .day.HOLIDAY { background: #fef08a; } .day.HOLIDAY .n { color: #854d0e; }
    .day.LEAVE { background: #c7d2fe; } .day.LEAVE .n { color: #3730a3; }
    .day.NOT_MARKED { box-shadow: inset 0 0 0 2px #cbd5e1; } .day.WEEKOFF .n, .day.NONE .n { color: #cbd5e1; font-weight: 500; }
    .day.today { box-shadow: 0 0 0 2px #fff, 0 0 0 4px #0f172a; }
    .day .dot { position: absolute; top: 2px; right: 2px; width: 9px; height: 9px; border-radius: 50%; background: #f97316; border: 2px solid #fff; }
    .legend { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 2px 0; } .legend span { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; color: #475569; background: #f8fafc; border-radius: 99px; padding: 4px 9px; }
    .legend b { color: #0f172a; } .legend i { width: 10px; height: 10px; border-radius: 50%; }
    i.PRESENT { background: #34d399; } i.ABSENT { background: #ef4444; } i.PARTIAL { background: linear-gradient(90deg, #34d399 50%, #ef4444 50%); } i.HOLIDAY { background: #facc15; } i.LEAVE { background: #818cf8; } i.NOT_MARKED { background: #fff; box-shadow: inset 0 0 0 2px #cbd5e1; }
    .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 12px; }
    .t { background: #fff; border-radius: 16px; padding: 12px 8px; display: grid; justify-items: center; gap: 2px; box-shadow: 0 1px 4px rgba(15,23,42,.06); }
    .t ion-icon { font-size: 22px; color: #475569; } .t b { font-size: 22px; } .t small { color: #64748b; font-size: 11.5px; text-align: center; }
    .t.g ion-icon { color: #10b981; } .t.r ion-icon { color: #ef4444; } .t.a ion-icon { color: #f59e0b; } .t.i ion-icon { color: #6366f1; } .t.y ion-icon { color: #eab308; }
    .nm { display: flex; gap: 6px; align-items: center; color: #64748b; font-size: 12.5px; margin: 10px 4px 0; }
    .abs { display: grid; gap: 8px; }
    .ar { display: flex; align-items: center; gap: 12px; padding: 10px 14px 10px 10px; border: 0; width: 100%; font: inherit; text-align: left; animation: fxUp .35s var(--ease-out) both; }
    .no { width: 50px; height: 50px; border-radius: 14px; display: grid; place-items: center; align-content: center; color: #fff; background: #ef4444; flex: none; line-height: 1.1; } .no b { font-size: 18px; } .no small { font-size: 10.5px; text-transform: uppercase; }
    .no.PARTIAL { background: #f59e0b; }
    .wdn { flex: 1; display: grid; } .wdn b { font-size: 15.5px; } .wdn small { color: #64748b; } .chev { color: #94a3b8; }
    .scrim { position: fixed; inset: 0; z-index: 1000; background: rgba(15,23,42,.45); backdrop-filter: blur(2px); animation: f .2s ease; } @keyframes f { from { opacity: 0; } }
    .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 1001; background: #fff; border-radius: 26px 26px 0 0; padding: 8px 18px calc(20px + env(safe-area-inset-bottom)); box-shadow: 0 -16px 40px rgba(15,23,42,.25); animation: up .32s cubic-bezier(.2,.8,.2,1); max-height: 75vh; overflow-y: auto; }
    @keyframes up { from { transform: translateY(100%); } }
    .grab { width: 42px; height: 5px; border-radius: 99px; background: #e2e8f0; margin: 0 auto 12px; }
    .dh { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; } .dh > div { flex: 1; display: grid; } .dh b { font-size: 17px; }
    .big { width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; font-size: 22px; font-weight: 800; background: #e2e8f0; color: #334155; }
    .sheet.PRESENT .big { background: #d1fae5; color: #047857; } .sheet.ABSENT .big { background: #ef4444; color: #fff; } .sheet.PARTIAL .big { background: #fef3c7; color: #92400e; } .sheet.HOLIDAY .big { background: #fef08a; color: #854d0e; } .sheet.LEAVE .big { background: #c7d2fe; color: #3730a3; }
    .dh button { border: 0; background: #f1f5f9; width: 36px; height: 36px; border-radius: 50%; font-size: 18px; }
    .st { display: inline-flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; color: #475569; } .st i { width: 10px; height: 10px; border-radius: 50%; background: #94a3b8; }
    .PRESENT .st i { background: #10b981; } .ABSENT .st i { background: #ef4444; } .PARTIAL .st i { background: #f59e0b; } .HOLIDAY .st i { background: #eab308; } .LEAVE .st i { background: #6366f1; }
    .sess { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; } .sess div { border-radius: 14px; padding: 10px 12px; background: #fee2e2; color: #b91c1c; display: grid; } .sess div.p { background: #dcfce7; color: #15803d; } .sess small { opacity: .8; }
    .rem { display: flex; gap: 10px; margin: 8px 0; padding: 12px; border-radius: 14px; background: #fff7ed; } .rem ion-icon { font-size: 22px; color: #f97316; flex: none; } .rem p { margin: 2px 0 0; color: #334155; font-size: 14px; }
    .rem.hol { background: #fefce8; } .rem.hol ion-icon { color: #eab308; } .rem.lv { background: #eef2ff; } .rem.lv ion-icon { color: #6366f1; }
    .muted { color: #64748b; font-size: 14px; margin: 4px 0 8px; }
  `,
})
export class ChildAttendancePage implements AfterViewInit {
  private api = inject(ApiService);
  private family = inject(FamilyService);
  private calEl = viewChild<ElementRef<HTMLElement>>('cal');
  protected week = WEEK;
  protected today = ymd(new Date());
  protected tones = ['#0ea5e9', '#f472b6', '#facc15', '#a78bfa'];
  protected legend: [string, string][] = [['PRESENT', 'Present'], ['ABSENT', 'Absent'], ['PARTIAL', 'Half day'], ['LEAVE', 'Leave'], ['HOLIDAY', 'Holiday'], ['NOT_MARKED', 'Not marked']];
  /** How many days of the month show each colour (legend counts). */
  protected count = (k: string) => this.cells().filter((c) => c && this.kind(c) === k).length;
  protected band = (p: number | null | undefined) => (p === null || p === undefined ? 'none' : p >= 90 ? 'good' : p >= 75 ? 'ok' : 'low');
  protected round = (p: number) => Math.round(p);
  protected mon = (m: string) => MON3[Number(m.slice(5, 7)) - 1];
  protected first = () => (this.d()?.child?.name || '').split(' ')[0];
  private yrEl = viewChild<ElementRef<HTMLElement>>('yr');
  jump(m: string) { if (m === this.month()) return; this.month.set(m); this.sel.set(''); this.tab.set('cal'); this.load(); }
  protected month = signal(ym(new Date()));
  protected d = signal<any>(null);
  protected loading = signal(false);
  protected err = signal('');
  protected sel = signal('');
  protected tab = signal<'cal' | 'abs'>('cal');
  protected title = computed(() => monthTitle(this.month()));
  protected cells = computed(() => monthCells(this.month()));
  protected byDate = computed(() => new Map<string, Day>((this.d()?.days || []).map((x: Day) => [x.date, x])));
  private hol = computed(() => { const m = new Map<string, string[]>(); for (const h of this.d()?.holidays || []) m.set(h.date, [...(m.get(h.date) || []), h.name]); return m; });
  private lv = computed(() => { const m = new Map<string, any[]>(); for (const l of this.d()?.leaves || []) m.set(l.date, [...(m.get(l.date) || []), l]); return m; });
  protected long = longDate;
  protected full = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  protected label = (k: string) => LABEL[k] || '';
  protected pad = (n: number) => String(n ?? 0).padStart(2, '0');
  protected dash = (p: number | null | undefined) => 326.7 * (1 - Math.min(100, Math.max(0, p || 0)) / 100);
  protected weekday = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' });
  protected isSunday = (s: string) => new Date(s + 'T00:00:00').getDay() === 0;
  protected holidaysOn = (s: string) => this.hol().get(s) || [];
  protected leavesOn = (s: string) => this.lv().get(s) || [];

  /** What a day shows: attendance first, then leave, holiday, Sunday. */
  protected kind(s: string): string {
    const r = this.byDate().get(s);
    if (r && r.status !== 'NOT_MARKED') return r.status;
    if (this.lv().has(s)) return 'LEAVE';
    if (this.hol().has(s)) return 'HOLIDAY';
    if (r) return 'NOT_MARKED';
    return this.isSunday(s) ? 'WEEKOFF' : 'NONE';
  }

  ionViewWillEnter() { this.load(); }
  ngAfterViewInit() { this.attachSwipe(); }
  private swiped = false;
  private attachSwipe() {
    const el = this.calEl()?.nativeElement;
    if (!el || this.swiped) return;
    this.swiped = true;
    swipe(el, (dir) => { if (this.canGo(dir)) this.go(dir); });
  }

  protected canGo(dir: number) {
    const r = this.d()?.range, next = addMonths(this.month(), dir);
    if (!r) return dir < 0 || next <= ym(new Date());
    return next >= r.from.slice(0, 7) && next <= (r.to.slice(0, 7) < ym(new Date()) ? r.to.slice(0, 7) : ym(new Date()));
  }
  go(dir: 1 | -1) { this.month.set(addMonths(this.month(), dir)); this.sel.set(''); this.load(); }
  openDay(date: string) { this.month.set(date.slice(0, 7)); this.tab.set('cal'); this.load().then(() => this.sel.set(date)); }

  async load() {
    const kids = await this.family.load();
    const child = this.family.selected() || kids[0];
    if (!child) { this.err.set('No student is linked to this account yet.'); return; }
    this.loading.set(true); this.err.set('');
    const q = { childId: child._id, month: this.month() };
    const cached = this.api.peek('/school/my-attendance', q);
    if (cached) this.d.set(cached.data);
    try { this.d.set((await this.api.get('/school/my-attendance', q)).data); }
    catch (e: any) {
      this.err.set(e?.status === 404 && /route not found/i.test(e.message || '') ? 'Month-wise attendance will appear here once your school updates its server. Please check again later.' : e.message || 'Could not load attendance.');
    }
    finally {
      this.loading.set(false);
      setTimeout(() => { this.attachSwipe(); this.yrEl()?.nativeElement.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); });
    }
  }
}
