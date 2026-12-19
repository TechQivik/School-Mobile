import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonButtons, IonContent, IonHeader, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { CountUpDirective } from '../shared/count-up.directive';
import { UiService } from '../../core/ui.service';
import { LANG_CHIPS, LETTERS, saveLang, savedLang } from './ai-learn-shared';

type Tab = 'lesson' | 'students' | 'insights' | 'notes';
const localToday = () => { const d = new Date(Date.now() + 5.5 * 36e5); return d.toISOString().slice(0, 10); };

/**
 * AI Learning – class view for teachers (and the School Admin): what the class learns today with a teaching guide,
 * how each student answered, AI suggestions for the next class, the teacher's notes and an AI helper (10 a day).
 */
@Component({
  selector: 'app-ai-learn-class',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUpDirective, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>AI Learning</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().then(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <section class="tq-card tq-pad ctl">
          <div class="fx-scroll">@for (c of classes(); track c._id) { <button class="fx-chip" [class.on]="c._id === classId()" (click)="setClass(c._id)">{{ c.label }}</button> } @empty { <span class="muted">No classes assigned to you yet.</span> }</div>
          <div class="two">
            <label class="lbl">Day <input class="sel" type="date" [value]="day()" [max]="today" (change)="setDay($any($event.target).value)" /></label>
            <label class="lbl">Language <select class="sel" (change)="setLang($any($event.target).value)">@for (l of langs; track l[0]) { <option [value]="l[0]" [selected]="l[0] === lang()">{{ l[1] }}</option> }</select></label>
          </div>
        </section>

        <nav class="tabs" role="tablist">
          @for (t of tabList; track t[0]) { <button [class.on]="tab() === t[0]" (click)="tab.set(t[0])">{{ t[1] }}</button> }
        </nav>

        @if (err()) { <div class="tq-card tq-pad err">{{ err() }}</div> }
        @if (loading() && !r()) { <div class="tq-empty"><ion-spinner /><p>Preparing today’s AI lesson for this class…</p></div> }

        @if (r(); as R) {
          <div class="kpis">
            <div class="tq-card k"><b [appCountUp]="R.stats.done + '/' + R.stats.students"></b><small>Finished quiz</small></div>
            <div class="tq-card k"><b [appCountUp]="R.stats.averagePct === null ? '—' : R.stats.averagePct + '%'"></b><small>Average score</small></div>
            <div class="tq-card k"><b>{{ R.stats.explainUsed }}</b><small>Re-explanations</small></div>
            <div class="tq-card k"><b>{{ R.stats.questionsAsked }}</b><small>Questions asked</small></div>
          </div>

          @switch (tab()) {
            @case ('lesson') {
              @if (R.lesson; as L) {
                <section class="tq-card tq-pad guide">
                  <div class="tag">Day {{ L.dayNo }} · {{ R.class.gradeLabel }}</div>
                  <h2>{{ L.content.title }}</h2>
                  <p class="muted">{{ L.topic }}</p>
                  @if (L.content.teacherGuide; as G) {
                    <div class="gbox">
                      <h4>🎯 Today students learn</h4><p>{{ G.objective }}</p>
                      @if (G.howToTeach?.length) { <h4>🧑‍🏫 How to teach it (10 min)</h4><ol>@for (x of G.howToTeach; track $index) { <li>{{ x }}</li> }</ol> }
                      @if (G.discussion?.length) { <h4>💬 Ask the class</h4><ul>@for (x of G.discussion; track $index) { <li>{{ x }}</li> }</ul> }
                      @if (G.misconceptions?.length) { <h4>⚠️ Watch for these wrong ideas</h4><ul>@for (x of G.misconceptions; track $index) { <li>{{ x }}</li> }</ul> }
                    </div>
                  }
                </section>
                <details class="tq-card tq-pad more">
                  <summary>What students see (lesson, story, key points)</summary>
                  @for (p of L.content.explanation; track $index) { <p>{{ p }}</p> }
                  @if (L.content.scenario?.story) { <p><b>{{ L.content.scenario.title }}:</b> {{ L.content.scenario.story }}</p> }
                  <ul>@for (k of L.content.keyPoints; track $index) { <li>{{ k }}</li> }</ul>
                  @if (L.content.tryThis) { <p><b>Try this:</b> {{ L.content.tryThis }}</p> }
                </details>
                <div class="tq-section-title">Today’s questions & answers</div>
                @for (q of L.questions; track $index; let i = $index) {
                  <div class="tq-card tq-pad qq"><b>{{ i + 1 }}. {{ q.question }}</b>
                    @for (o of q.options; track $index; let oi = $index) { <div class="o" [class.ok]="oi === q.answerIndex">{{ letters[oi] }}. {{ o }}{{ oi === q.answerIndex ? ' ✓' : '' }}</div> }
                  </div>
                }
              } @else { <div class="tq-card tq-pad muted">No AI lesson was opened for this class on that day.</div> }
            }

            @case ('students') {
              <div class="filters">@for (f of filters; track f[0]) { <button class="fx-chip" [class.on]="filter() === f[0]" (click)="filter.set(f[0])">{{ f[1] }} ({{ countOf(f[0]) }})</button> }</div>
              @for (s of shown(); track s.studentId) {
                <button class="tq-card srow" (click)="open.set(open() === s.studentId ? '' : s.studentId)">
                  <div class="grow"><b>{{ s.rollNo ? s.rollNo + '. ' : '' }}{{ s.name }}</b>
                    <small>{{ statusText(s.status) }}{{ s.explainCount ? ' · ' + s.explainCount + ' re-explanations' : '' }}{{ s.askCount ? ' · ' + s.askCount + ' questions' : '' }}</small></div>
                  <span class="sc" [class.low]="s.total && s.score / s.total < 0.5" [class.na]="s.status !== 'DONE'">{{ s.status === 'DONE' ? s.score + '/' + s.total : s.status === 'LEARNING' ? '…' : '—' }}</span>
                </button>
                @if (open() === s.studentId) {
                  <div class="tq-card tq-pad det">
                    @if (s.answers.length) {
                      @for (a of s.answers; track a.index) {
                        <div class="ans" [class.ok]="a.correct">{{ a.correct ? '✅' : '❌' }} Q{{ a.index + 1 }}: {{ optionText(a.index, a.choice) }}@if (!a.correct) { <small> (right: {{ optionText(a.index, R.lesson?.questions?.[a.index]?.answerIndex) }})</small> }</div>
                      }
                    } @else { <div class="muted">Has not answered the quiz yet.</div> }
                    @if (s.questionsAsked.length) { <div class="asked"><b>Asked Qivi:</b>@for (q of s.questionsAsked; track $index) { <div>“{{ q }}”</div> }</div> }
                  </div>
                }
              } @empty { <div class="tq-card tq-pad muted">No students here.</div> }
            }

            @case ('insights') {
              <div class="tq-section-title">How the class answered</div>
              <section class="tq-card tq-pad">
                @for (q of R.perQuestion; track q.index) {
                  <div class="pq"><div class="pl"><span>Q{{ q.index + 1 }}. {{ q.question }}</span><b>{{ q.correctPct === null ? '—' : q.correctPct + '%' }}</b></div>
                    <div class="bar"><span class="tq-grow" [style.width.%]="q.correctPct || 0" [class.low]="q.correctPct !== null && q.correctPct < 50"></span></div>
                    @if (q.commonWrong) { <small>Most common wrong answer: “{{ q.options[q.commonWrong.choice] }}” ({{ q.commonWrong.count }})</small> }
                  </div>
                } @empty { <div class="muted">No questions yet.</div> }
              </section>
              <div class="tq-section-title">AI suggestions for you</div>
              @if (R.suggestions; as S) {
                <section class="tq-card tq-pad sug ai-glow ai-reveal">
                  <p class="sum">{{ S.summary }}</p>
                  @if (S.strengths?.length) { <h4>👍 Understood well</h4><ul>@for (x of S.strengths; track $index) { <li>{{ x }}</li> }</ul> }
                  @if (S.gaps?.length) { <h4>🧩 Needs more work</h4><ul>@for (x of S.gaps; track $index) { <li>{{ x }}</li> }</ul> }
                  @if (S.actions?.length) { <h4>✅ Do this in the next class</h4><ol>@for (x of S.actions; track $index) { <li>{{ x }}</li> }</ol> }
                  @if (S.studentsToHelp?.length) { <h4>🤝 Students to help</h4>@for (x of S.studentsToHelp; track $index) { <div class="help"><b>{{ x.name }}</b> – {{ x.reason }}@if (x.tip) { <small>Tip: {{ x.tip }}</small> }</div> } }
                  @if (S.nextLessonTip) { <p class="muted">Next lesson: {{ S.nextLessonTip }}</p> }
                  <small class="muted">Made {{ timeText(R.suggestedAt) }}</small>
                </section>
              }
              <button class="btn" [disabled]="busy() || !R.stats.started" (click)="suggest()">{{ busy() === 'suggest' ? '✨ Qivi is analysing answers…' : R.suggestions ? '✨ Refresh AI suggestions' : '✨ Get AI suggestions' }}</button>
              @if (!R.stats.started) { <p class="muted center">Suggestions are ready after students open the lesson.</p> }
            }

            @case ('notes') {
              <div class="tq-section-title">My notes for {{ R.class.label }} · {{ dayText() }}</div>
              <section class="tq-card tq-pad">
                <textarea class="sel ta" rows="6" maxlength="4000" placeholder="What did the class learn? Who needs help? What to repeat tomorrow?" [value]="note()" (input)="note.set($any($event.target).value)"></textarea>
                <button class="btn" [disabled]="busy() || note() === R.note" (click)="saveNote()">{{ busy() === 'note' ? 'Saving…' : 'Save notes' }}</button>
              </section>
              <div class="tq-section-title">Ask AI for teaching help <small class="muted">{{ askLeft() }} of 10 left today</small></div>
              <section class="tq-card tq-pad tchat">
                @for (m of asks(); track $index) { <div class="tq">{{ m.q }}</div><div class="ta2 ai-reveal">{{ m.a }}</div> }
                @if (busy() === 'ask') { <div class="ta2"><span class="ai-orb"></span> <span class="ai-shine">Thinking…</span></div> }
                <div class="comp"><input class="sel" [value]="draft()" (input)="draft.set($any($event.target).value)" (keyup.enter)="ask()" placeholder="e.g. A fun way to explain training data?" maxlength="600" />
                  <button class="btn sm" [disabled]="!draft().trim() || busy() || !askLeft()" (click)="ask()">Ask</button></div>
              </section>
            }
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .ctl { display: grid; gap: 10px; } .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .lbl { display: grid; gap: 5px; font-size: 12.5px; font-weight: 650; color: var(--tq-muted); }
    .sel { width: 100%; height: 44px; border: 1px solid var(--tq-border); border-radius: 12px; padding: 0 12px; font: inherit; font-size: 15px; background: #fff; color: var(--tq-text); }
    .ta { height: auto; padding: 10px 12px; resize: vertical; margin-bottom: 10px; }
    .tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 12px 0; }
    .tabs button { border: 1px solid var(--tq-border); background: #fff; border-radius: 12px; padding: 10px 2px; font: inherit; font-size: 13px; font-weight: 650; color: #475569; }
    .tabs button.on { background: var(--tq-blue); border-color: transparent; color: #fff; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; } .k { padding: 10px 8px; text-align: center; display: grid; gap: 2px; }
    .k b { font-size: 18px; } .k small { font-size: 11px; color: var(--tq-muted); line-height: 1.2; }
    .guide h2 { margin: 6px 0 2px; font-size: 19px; } .tag { display: inline-block; font-size: 12px; font-weight: 700; color: #4338ca; background: #eef2ff; padding: 4px 10px; border-radius: 99px; }
    .gbox { margin-top: 10px; background: #f8fafc; border-radius: 14px; padding: 4px 14px 10px; } .gbox h4, .sug h4 { margin: 12px 0 4px; font-size: 14px; }
    .gbox p, .gbox li, .sug li { font-size: 14.5px; line-height: 1.5; } .gbox ol, .gbox ul, .sug ul, .sug ol { margin: 0; padding-left: 20px; }
    .more { margin-top: 10px; font-size: 14.5px; line-height: 1.55; } .more summary { font-weight: 700; color: var(--tq-blue); }
    .qq { margin-bottom: 8px; display: grid; gap: 4px; font-size: 14.5px; } .o { color: #475569; padding-left: 6px; } .o.ok { color: #15803d; font-weight: 700; }
    .filters { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
    .srow { width: 100%; display: flex; align-items: center; gap: 10px; padding: 12px 14px; margin-bottom: 8px; border: 0; text-align: left; font: inherit; }
    .srow .grow { flex: 1; min-width: 0; display: grid; gap: 2px; } .srow small { color: var(--tq-muted); font-size: 12.5px; }
    .sc { font-weight: 800; font-size: 15px; color: #15803d; } .sc.low { color: #dc2626; } .sc.na { color: #94a3b8; }
    .det { margin: -4px 0 10px; display: grid; gap: 5px; font-size: 14px; } .ans small { color: var(--tq-muted); } .asked { margin-top: 6px; display: grid; gap: 3px; color: #334155; }
    .pq + .pq { margin-top: 14px; } .pl { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; } .pl span { color: #334155; }
    .bar { height: 9px; border-radius: 99px; background: #eef2f7; margin: 5px 0 3px; overflow: hidden; } .bar span { display: block; height: 100%; background: linear-gradient(90deg,#34d399,#16a34a); border-radius: 99px; }
    .bar span.low { background: linear-gradient(90deg,#fca5a5,#dc2626); } .pq small { color: #b45309; font-size: 12.5px; }
    .sug .sum { font-size: 15px; line-height: 1.55; margin-top: 0; } .help { font-size: 14px; padding: 6px 0; display: grid; } .help small { color: #475569; }
    .btn { width: 100%; height: 48px; border: 0; border-radius: 14px; background: var(--tq-gradient, linear-gradient(135deg,#1447e6,#1ea7ff)); color: #fff; font: inherit; font-weight: 700; font-size: 15.5px; margin-top: 10px; }
    .btn:disabled { opacity: .5; } .btn.sm { width: auto; height: 44px; margin: 0; padding: 0 18px; }
    .tchat { display: grid; gap: 8px; } .tq { justify-self: end; background: #eef3ff; padding: 8px 12px; border-radius: 14px; font-size: 14px; max-width: 85%; }
    .ta2 { background: #f8fafc; padding: 10px 12px; border-radius: 14px; font-size: 14.5px; line-height: 1.5; white-space: pre-wrap; }
    .comp { display: flex; gap: 8px; } .muted { color: var(--tq-muted); font-size: 13.5px; } .center { text-align: center; } .err { color: #b45309; }
  `,
})
export class AiLearnClassPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected langs = LANG_CHIPS;
  protected letters = LETTERS;
  protected today = localToday();
  protected tabList: [Tab, string][] = [['lesson', '📖 Lesson'], ['students', '👩‍🎓 Students'], ['insights', '📊 Insights'], ['notes', '📝 Notes']];
  protected filters: [string, string][] = [['ALL', 'All'], ['DONE', 'Finished'], ['LEARNING', 'Learning'], ['NOT_STARTED', 'Not started']];
  protected tab = signal<Tab>('lesson');
  protected classes = signal<any[]>([]);
  protected classId = signal('');
  protected day = signal(localToday());
  protected lang = signal(savedLang());
  protected r = signal<any>(null);
  protected loading = signal(false);
  protected busy = signal<'' | 'suggest' | 'note' | 'ask'>('');
  protected err = signal('');
  protected filter = signal('ALL');
  protected open = signal('');
  protected note = signal('');
  protected draft = signal('');
  protected asks = signal<{ q: string; a: string }[]>([]);
  protected askLeft = signal(10);

  protected shown = computed(() => (this.r()?.students || []).filter((s: any) => this.filter() === 'ALL' || s.status === this.filter()));
  protected countOf = (f: string) => (this.r()?.students || []).filter((s: any) => f === 'ALL' || s.status === f).length;
  protected statusText = (s: string) => ({ DONE: 'Finished', LEARNING: 'Opened the lesson', NOT_STARTED: 'Not started' } as Record<string, string>)[s] || s;
  protected optionText = (qi: number, oi: number) => { const q = this.r()?.lesson?.questions?.[qi]; return q && oi != null ? `${LETTERS[oi]}. ${q.options[oi]}` : '—'; };
  protected dayText = () => new Date(this.day() + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  protected timeText = (d: any) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

  async ionViewWillEnter() {
    if (this.classes().length) return this.load();
    try {
      const c = (await this.api.get('/school/ai-learn/classes')).data.items || [];
      this.classes.set(c);
      if (c[0] && !this.classId()) this.classId.set(c[0]._id);
      await this.load();
    } catch (e: any) { this.err.set(e?.message || 'Could not load classes.'); }
  }
  setClass(id: string) { this.classId.set(id); this.asks.set([]); this.askLeft.set(10); this.load(); }
  setDay(d: string) { if (d) { this.day.set(d); this.load(); } }
  setLang(l: string) { this.lang.set(l); saveLang(l); this.load(); }

  async load() {
    if (!this.classId()) return;
    this.loading.set(true); this.err.set(''); this.open.set('');
    try {
      const r = (await this.api.get('/school/ai-learn/class', { classId: this.classId(), day: this.day(), language: this.lang() })).data;
      this.r.set(r); this.note.set(r.note || '');
    } catch (e: any) { this.r.set(null); this.err.set(e?.message || 'Could not load this class.'); } finally { this.loading.set(false); }
  }
  async suggest() {
    this.busy.set('suggest');
    try {
      const d = (await this.api.post('/school/ai-learn/class/suggest', { classId: this.classId(), day: this.day(), language: this.lang() })).data;
      this.r.update((x) => ({ ...x, suggestions: d.suggestions, suggestedAt: d.suggestedAt }));
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async saveNote() {
    this.busy.set('note');
    try {
      await this.api.put('/school/ai-learn/class/note', { classId: this.classId(), day: this.day(), note: this.note() });
      this.r.update((x) => ({ ...x, note: this.note() }));
      this.ui.toast('Notes saved', 'success');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async ask() {
    const question = this.draft().trim();
    if (!question || this.busy()) return;
    this.busy.set('ask');
    try {
      const d = (await this.api.post('/school/ai-learn/teacher-ask', { classId: this.classId(), language: this.lang(), question })).data;
      this.asks.update((l) => [...l, { q: question, a: d.answer }]); this.askLeft.set(d.left); this.draft.set('');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
}
