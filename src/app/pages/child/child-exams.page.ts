import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { FamilyService } from '../../core/family.service';
import { CountUpDirective } from '../shared/count-up.directive';
import { ChildSwitchComponent } from './child-common';

const BAR = ['#84b818', '#2563eb', '#fbbf24', '#0ea5e9', '#f97316', '#a3a31b', '#22c55e', '#ec4899', '#8b5cf6'];

/** Parent / student: published exam results – rank, grade, total, percentage and a bar per subject. */
@Component({
  selector: 'app-child-exams',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent, CountUpDirective, ChildSwitchComponent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Exam results<small class="sub">{{ family.selected()?.name }}{{ family.selected()?.className ? ', ' + family.selected()?.className : '' }}</small></ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <app-child-switch (changed)="load()" />
        @if (loading() && !exams().length) { <div class="tq-empty"><ion-spinner /></div> }
        @if (exams().length) {
          <div class="pick">
            @if (terms().length > 1) {
              <label><span>Term</span><select [value]="term()" (change)="setTerm($any($event.target).value)">@for (t of terms(); track t) { <option [value]="t" [selected]="t === term()">{{ t || 'Other' }}</option> }</select></label>
            }
            <label><span>Assessment</span><select [value]="examId()" (change)="examId.set($any($event.target).value)">@for (e of inTerm(); track e.examId) { <option [value]="e.examId" [selected]="e.examId === examId()">{{ e.name }}</option> }</select></label>
          </div>
          @if (ex(); as e) {
            @if (e.summary; as s) {
              <div class="cards">
                <div class="c fx-up"><b [appCountUp]="s.rank ? s.rank : '—'"></b><span>Rank{{ s.rank && s.outOf ? ' of ' + s.outOf : '' }}</span></div>
                <div class="c fx-up d1"><b>{{ s.grade || '—' }}</b><span>Grade</span></div>
                <div class="c tag g fx-up d2"><b [appCountUp]="s.total + '/' + s.max"></b><span>Overall marks</span></div>
                <div class="c tag b fx-up d3"><b [appCountUp]="s.percentage.toFixed(1)"></b><span>Percentage</span></div>
              </div>
              <div class="res" [class.fail]="s.result === 'FAIL'"><ion-icon [name]="s.result === 'FAIL' ? 'alert-circle' : 'ribbon'" />{{ s.result === 'PASS' ? 'Passed' : s.result === 'FAIL' ? 'Needs improvement' : 'Result in progress' }}{{ e.classAverage ? ' · class average ' + e.classAverage + '%' : '' }}</div>
            } @else { <div class="tq-card tq-empty">Marks are not ready for this exam yet.</div> }

            @if (e.subjects?.length) {
              <section class="subs tq-card">
                @for (s of e.subjects; track s.subject; let i = $index) {
                  <div class="sr" [style.animation-delay]="i * 60 + 'ms'">
                    <div class="sl"><span>{{ s.subject }}</span><b>{{ s.absent ? 'Absent' : s.marks === null ? '—' : pct(s) + '%' }}</b></div>
                    <div class="tr">
                      <i class="fill" [style.width.%]="s.absent || s.marks === null ? 0 : pct(s)" [style.background]="color(i)" [style.transition-delay]="i * 60 + 'ms'"></i>
                      @if (s.classAverage !== null && s.maxMarks) { <i class="avg" [style.left.%]="(s.classAverage / s.maxMarks) * 100" title="Class average"></i> }
                    </div>
                    <small>{{ s.absent ? 'Absent' : s.marks === null ? 'Not entered' : s.marks + ' / ' + s.maxMarks }}{{ s.grade && s.grade !== '-' ? ' · ' + s.grade : '' }}{{ s.classAverage !== null ? ' · class avg ' + s.classAverage : '' }}{{ s.highest !== null ? ' · top ' + s.highest : '' }}</small>
                  </div>
                }
                <div class="note"><i class="avgk"></i> line = class average</div>
              </section>
            }
            <a class="rc tq-card" routerLink="/exams/results"><ion-icon name="document-text" /><div><b>Report card</b><small>Download the PDF and sign it for the school</small></div><ion-icon name="chevron-forward" /></a>
          }
        } @else if (!loading()) {
          <div class="tq-card tq-empty"><div class="ico"><ion-icon name="school-outline" /></div><p>No published results yet.</p></div>
        }
        @if (err()) { <div class="tq-card tq-empty">{{ err() }}</div> }
      </div>
    </ion-content>
  `,
  styles: `
    .sub { display: block; font-size: 12px; font-weight: 500; opacity: .85; }
    .pick { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .pick label { position: relative; display: grid; } .pick span { position: absolute; top: -8px; left: 12px; background: var(--ion-background-color, #f4f6fb); padding: 0 6px; font-size: 11.5px; color: #64748b; z-index: 1; }
    select { height: 54px; border: 1.5px solid #94a3b8; border-radius: 12px; background: #fff; padding: 0 12px; font: inherit; font-size: 16px; font-weight: 600; color: #0f172a; }
    .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .c { position: relative; overflow: hidden; display: grid; place-items: center; align-content: center; gap: 4px; height: 112px; border-radius: 16px; background: #fff; box-shadow: 0 2px 10px rgba(15,23,42,.07); }
    .c b { font-size: 26px; font-weight: 700; color: #0f172a; } .c span { color: #475569; font-size: 14px; }
    .c.tag::after { content: ''; position: absolute; top: 0; right: 0; border-style: solid; border-width: 0 22px 22px 0; border-color: transparent #84cc16 transparent transparent; }
    .c.tag.b::after { border-right-color: #0ea5e9; }
    .res { display: flex; align-items: center; gap: 8px; margin: 12px 2px; font-weight: 700; color: #15803d; font-size: 14px; } .res ion-icon { font-size: 20px; } .res.fail { color: #b45309; }
    .subs { padding: 18px 16px 12px; display: grid; gap: 16px; }
    .sr { display: grid; gap: 6px; animation: fxUp .4s var(--ease-out) both; } .sl { display: flex; justify-content: space-between; font-size: 15.5px; } .sl b { color: #64748b; font-weight: 500; }
    .tr { position: relative; height: 10px; border-radius: 3px; background: #f1f5f9; }
    .fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; width: 0; transition: width 1.1s cubic-bezier(.2,.8,.2,1); animation: grow 1.1s cubic-bezier(.2,.8,.2,1) both; }
    @keyframes grow { from { width: 0 !important; } }
    .avg { position: absolute; top: -3px; bottom: -3px; width: 2px; background: #0f172a; opacity: .55; border-radius: 2px; }
    .sr small { color: #64748b; font-size: 12px; }
    .note { font-size: 11.5px; color: #64748b; display: flex; align-items: center; gap: 6px; } .avgk { width: 2px; height: 12px; background: #0f172a; opacity: .55; }
    .rc { display: flex; align-items: center; gap: 12px; padding: 14px; margin-top: 12px; text-decoration: none; color: inherit; } .rc > ion-icon:first-child { font-size: 26px; color: #db2777; }
    .rc div { flex: 1; display: grid; } .rc small { color: #64748b; }
  `,
})
export class ChildExamsPage {
  private api = inject(ApiService);
  protected family = inject(FamilyService);
  protected exams = signal<any[]>([]);
  protected loading = signal(false);
  protected err = signal('');
  protected examId = signal('');
  protected term = signal('');
  protected terms = computed(() => [...new Set(this.exams().map((e) => e.term || ''))]);
  protected inTerm = computed(() => (this.terms().length > 1 ? this.exams().filter((e) => (e.term || '') === this.term()) : this.exams()));
  protected ex = computed(() => this.exams().find((e) => e.examId === this.examId()) || null);
  protected pct = (s: any) => (s.maxMarks ? Math.round((s.marks / s.maxMarks) * 1000) / 10 : 0);
  protected color = (i: number) => BAR[i % BAR.length];

  setTerm(t: string) { this.term.set(t); this.examId.set(this.inTerm()[0]?.examId || ''); }
  ionViewWillEnter() { this.load(); }
  async load() {
    const kids = await this.family.load();
    const child = this.family.selected() || kids[0];
    if (!child) { this.err.set('No student is linked to this account yet.'); return; }
    this.loading.set(true); this.err.set('');
    try {
      const list = (await this.api.get('/school/my-results', { childId: child._id })).data.exams || [];
      this.exams.set(list);
      if (!list.some((e: any) => e.examId === this.examId())) { this.term.set(list[0]?.term || ''); this.examId.set(list[0]?.examId || ''); }
    } catch (e: any) { this.err.set(e.message || 'Could not load results.'); }
    finally { this.loading.set(false); }
  }
}
