import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { FamilyService } from '../../core/family.service';
import { ChildSwitchComponent } from './child-common';

const DAYS: [number, string][] = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat']];
const TONES = ['#5ec4c8', '#6fa8a4', '#7ea9ee', '#d68d86', '#d29ad8', '#e06b8f', '#e7915f', '#5cb7e6', '#9ccc65', '#f2b84b', '#8d9be0', '#4db6ac'];
const cap = (s: string) => String(s || '').replace(/\b\w/g, (c) => c.toUpperCase());

/** Parent / student: one day of the class timetable – period, time, subject and teacher. */
@Component({
  selector: 'app-child-timetable',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent, ChildSwitchComponent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Timetable<small class="sub">{{ family.selected()?.name }}{{ family.selected()?.className ? ' · ' + family.selected()?.className : '' }}</small></ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <app-child-switch (changed)="load()" />
        <div class="days" role="tablist">
          @for (d of days; track d[0]) {
            <button role="tab" [class.on]="day() === d[0]" [class.today]="d[0] === todayDay" (click)="day.set(d[0])">{{ d[1] }}@if (d[0] === todayDay) { <i>Today</i> }</button>
          }
        </div>
        @if (loading() && !items().length) { <div class="tq-empty"><ion-spinner /></div> }
        @if (rows().length) {
          <section class="tt">
            <div class="th"><span>Period</span><span>Subject</span><span>Teacher</span></div>
            @for (r of rows(); track r.period; let i = $index) {
              <div class="tr" [style.background]="tone(i)" [style.animation-delay]="i * 45 + 'ms'" [class.now]="isNow(r)">
                <span class="p"><b>{{ r.period }}</b>@if (r.startTime) { <small>{{ r.startTime }}{{ r.endTime ? '–' + r.endTime : '' }}</small> }</span>
                <span class="s">{{ r.subjectName ? cap(r.subjectName) : '—' }}</span>
                <span class="t">{{ r.teacherName ? cap(r.teacherName) : '—' }}</span>
              </div>
            }
          </section>
        } @else if (!loading()) {
          <div class="tq-card tq-empty"><div class="ico"><ion-icon name="time-outline" /></div><p>{{ day() === 7 ? 'Sunday – week off.' : 'No timetable for this day yet.' }}</p></div>
        }
        @if (err()) { <div class="tq-card tq-empty">{{ err() }}</div> }
      </div>
    </ion-content>
  `,
  styles: `
    .sub { display: block; font-size: 12px; font-weight: 500; opacity: .85; }
    .days { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-bottom: 12px; }
    .days button { position: relative; height: 46px; border: 0; border-radius: 12px; background: #fff; font: inherit; font-weight: 700; color: #475569; box-shadow: 0 1px 4px rgba(15,23,42,.06); display: grid; place-items: center; align-content: center; }
    .days button i { font-style: normal; font-size: 9.5px; font-weight: 700; color: var(--tq-blue); } .days button.on { background: var(--tq-gradient); color: #fff; } .days button.on i { color: #fff; }
    .tt { border-radius: 16px; overflow: hidden; box-shadow: 0 6px 20px rgba(15,23,42,.1); }
    .th, .tr { display: grid; grid-template-columns: 1fr 1.4fr 1.4fr; } .th { background: #4b5a78; color: #fff; } .th span { padding: 12px 8px; text-align: center; font-weight: 700; font-size: 14px; border-right: 1px solid rgba(255,255,255,.25); }
    .tr { color: #fff; border-top: 1px solid rgba(255,255,255,.5); animation: fxUp .35s var(--ease-out) both; } .tr span { padding: 12px 8px; text-align: center; border-right: 1px solid rgba(255,255,255,.5); display: grid; place-items: center; align-content: center; font-size: 14px; }
    .p b { font-size: 16px; } .p small { font-size: 10.5px; opacity: .9; } .s { font-weight: 700; text-transform: uppercase; font-size: 13px !important; } .t { text-transform: uppercase; font-size: 13px !important; }
    .tr.now { box-shadow: inset 0 0 0 3px #fff; }
  `,
})
export class ChildTimetablePage {
  private api = inject(ApiService);
  protected family = inject(FamilyService);
  protected days = DAYS;
  protected todayDay = new Date().getDay() || 7;
  protected day = signal(Math.min(6, new Date().getDay() || 1));
  protected items = signal<any[]>([]);
  protected loading = signal(false);
  protected err = signal('');
  protected rows = computed(() => this.items().filter((i) => i.day === this.day()).sort((a, b) => a.period - b.period));
  protected tone = (i: number) => TONES[i % TONES.length];
  protected cap = cap;
  protected isNow(r: any) {
    if (this.day() !== this.todayDay || !r.startTime || !r.endTime) return false;
    const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), t = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
    return m >= t(r.startTime) && m < t(r.endTime);
  }
  ionViewWillEnter() { this.load(); }
  async load() {
    const kids = await this.family.load();
    const child = this.family.selected() || kids[0];
    if (!child?.classId) { this.err.set('No class is set for this student yet.'); return; }
    this.loading.set(true); this.err.set('');
    const path = `/school/timetable/class/${child.classId}`;
    const cached = this.api.peek(path);
    if (cached) this.items.set(cached.data.items || []);
    try { this.items.set((await this.api.get(path)).data.items || []); }
    catch (e: any) { this.err.set(e.message || 'Could not load the timetable.'); }
    finally { this.loading.set(false); }
  }
}
