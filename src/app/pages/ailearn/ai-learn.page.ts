import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonIcon, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { CountUpDirective } from '../shared/count-up.directive';
import { FamilyService } from '../../core/family.service';
import { UiService } from '../../core/ui.service';
import { LANG_CHIPS, LETTERS, STYLES, saveLang, savedLang, styleOf } from './ai-learn-shared';

type Tab = 'learn' | 'ask' | 'quiz' | 'progress';

/**
 * AI Learning for students and parents: one short AI lesson a day, written for the child's age (LKG–12) and language.
 * Learn → (didn't understand? up to 10 other explanations) → Ask Qivi (10 questions) → Quiz (points) → Progress.
 */
@Component({
  selector: 'app-ai-learn',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUpDirective, IonContent, IonIcon, IonRefresher, IonRefresherContent, IonButtons, IonBackButton],
  template: `
    <ion-content [fullscreen]="true" #content>
      <ion-refresher slot="fixed" (ionRefresh)="reload($event)"><ion-refresher-content /></ion-refresher>
      <header class="fx-head aihead ai-surface">
        <span class="blob b1"></span><span class="blob b2"></span>
        <span class="ai-sparkles"><i></i><i></i><i></i><i></i><i></i></span>
        <div class="top">
          <ion-buttons><ion-back-button defaultHref="/home" text="" color="light" /></ion-buttons>
          <div class="kicker">🤖 AI Learning{{ lesson() ? ' · Day ' + lesson().dayNo : '' }}</div>
        </div>
        <h1>{{ lesson()?.content.title || 'Learn AI every day' }}</h1>
        @if (lesson()) { <p class="hook">{{ lesson().content.hook }}</p> }
        <div class="pills">
          <span class="fx-pill">⭐ <span [appCountUp]="(sum()?.totalPoints ?? 0) + ' points'"></span></span>
          <span class="fx-pill">🔥 {{ sum()?.streak ?? 0 }} day streak</span>
          @if (child()) { <span class="fx-pill">{{ child().className || lesson()?.gradeLabel }}</span> }
        </div>
      </header>

      <div class="fx-page lift">
        @if (family.children().length > 1) {
          <div class="fx-scroll kids">
            @for (c of family.children(); track c._id) { <button class="fx-chip" [class.on]="c._id === family.selected()?._id" (click)="family.select(c._id)">{{ c.name.split(' ')[0] }}</button> }
          </div>
        }
        <div class="fx-scroll langs" role="radiogroup" aria-label="Language">
          @for (l of langs; track l[0]) { <button class="fx-chip" [class.on]="lang() === l[0]" (click)="setLang(l[0])">{{ l[1] }}</button> }
        </div>

        <nav class="tabs fx-card" role="tablist">
          <button [class.on]="tab() === 'learn'" (click)="tab.set('learn')"><span>📖</span>Learn</button>
          <button [class.on]="tab() === 'ask'" (click)="openAsk()"><span>💬</span>Ask{{ prog() ? ' ' + prog().askLeft : '' }}</button>
          <button [class.on]="tab() === 'quiz'" (click)="tab.set('quiz')"><span>{{ prog()?.completed ? '✅' : '📝' }}</span>Quiz</button>
          <button [class.on]="tab() === 'progress'" (click)="tab.set('progress')"><span>🏆</span>Progress</button>
        </nav>

        @if (err()) { <div class="fx-card errbox">{{ err() }} <button class="lnk" (click)="load()">Try again</button></div> }
        @if (loading() && !lesson()) {
          <div class="fx-card wait ai-glow"><span class="ai-orb big"></span><b class="ai-shine">Qivi is preparing today’s lesson…</b><small>Written just for {{ child()?.name?.split(' ')?.[0] || 'you' }}’s class. This takes a few seconds the first time.</small></div>
        }

        @if (lesson(); as L) {
          @switch (tab()) {
            @case ('learn') {
              <section class="fx-card card fx-up">
                <div class="lbl">Today’s topic</div>
                @for (p of L.content.explanation; track $index) { <p class="para">{{ p }}</p> }
              </section>
              @if (L.content.scenario?.story) {
                <section class="fx-card card scene fx-up d1">
                  <div class="lbl">🏙️ Real-life story</div>
                  <h3>{{ L.content.scenario.title }}</h3>
                  <p class="para">{{ L.content.scenario.story }}</p>
                </section>
              }
              <section class="fx-card card fx-up d2">
                <div class="lbl">⭐ Remember</div>
                <ul class="pts">@for (k of L.content.keyPoints; track $index) { <li>{{ k }}</li> }</ul>
                @if (L.content.vocabulary?.length) {
                  <div class="vocab">@for (v of L.content.vocabulary; track v.word) { <div><b>{{ v.word }}</b> – {{ v.meaning }}</div> }</div>
                }
              </section>
              <div class="duo fx-up d3">
                @if (L.content.tryThis) { <section class="fx-card card mini try"><div class="lbl">🧪 Try this today</div><p>{{ L.content.tryThis }}</p></section> }
                @if (L.content.funFact) { <section class="fx-card card mini fact"><div class="lbl">💡 Fun fact</div><p>{{ L.content.funFact }}</p></section> }
              </div>

              <div class="fx-title">Didn’t understand? <small>{{ prog()?.explainLeft ?? 10 }} of 10 left today</small></div>
              <div class="styles">
                @for (s of styles; track s.key) {
                  <button class="sty" [disabled]="busy() || !prog()?.explainLeft" (click)="explain(s.key)"><span>{{ s.icon }}</span>{{ s.label }}</button>
                }
              </div>
              @if (busy() === 'explain') { <div class="fx-card card thinking ai-glow"><span class="ai-orb"></span> <span class="ai-shine">Qivi is explaining another way…</span></div> }
              @for (x of explanationsNewest(); track x.at) {
                <section class="fx-card card expl ai-reveal">
                  <div class="lbl">{{ styleIcon(x.style) }} {{ styleLabel(x.style) }}</div>
                  <p class="para pre">{{ x.text }}</p>
                </section>
              }
              <button class="cta" (click)="tab.set('quiz')">{{ prog()?.completed ? 'See my quiz result' : 'I’m ready – take today’s quiz' }} →</button>
            }

            @case ('ask') {
              <section class="fx-card chat">
                @if (!prog()?.chat?.length) {
                  <div class="empty"><div class="big">🤖</div><b>Ask Qivi anything about AI</b><small>About today’s lesson or any AI idea. {{ prog()?.askLeft ?? 10 }} questions left today.</small>
                    <div class="sugs">@for (s of suggestions(); track s) { <button class="fx-chip" (click)="draft.set(s); ask()">{{ s }}</button> }</div>
                  </div>
                }
                @for (c of prog()?.chat || []; track c.at) {
                  <div class="row me"><div class="bub">{{ c.q }}</div></div>
                  <div class="row"><span class="ava">🤖</span><div class="bub ai pre ai-reveal">{{ c.a }}</div></div>
                }
                @if (busy() === 'ask') { <div class="row"><span class="ava">🤖</span><div class="bub ai"><span class="ai-orb"></span> <span class="ai-shine">Thinking…</span></div></div> }
              </section>
              <div class="composer fx-card">
                <input [value]="draft()" (input)="draft.set($any($event.target).value)" (keyup.enter)="ask()" maxlength="500"
                  [placeholder]="prog()?.askLeft ? 'Type your question…' : 'No questions left today – come back tomorrow!'" [disabled]="!prog()?.askLeft" aria-label="Your question" />
                <button (click)="ask()" [disabled]="!draft().trim() || busy() || !prog()?.askLeft" aria-label="Send"><ion-icon name="send" /></button>
              </div>
              <div class="meter">{{ prog()?.askLeft ?? 10 }} of 10 questions left today</div>
            }

            @case ('quiz') {
              @if (prog()?.completed) {
                <section class="fx-card card result fx-pop" [class.tq-burst]="prog().score === prog().total">
                  <div class="score" [appCountUp]="prog().score + '/' + prog().total"></div>
                  <div class="earned">+{{ prog().points }} points</div>
                  <p>{{ resultText() }}</p>
                </section>
              } @else {
                <p class="qhint">Answer all {{ L.questions.length }} questions. 10 points for each correct answer, +10 bonus if all are correct. You can answer once a day.</p>
              }
              @for (q of L.questions; track $index; let qi = $index) {
                <section class="fx-card card q fx-up">
                  <div class="qn">Question {{ qi + 1 }}</div>
                  <h3>{{ q.question }}</h3>
                  <div class="opts">
                    @for (o of q.options; track $index; let oi = $index) {
                      <button class="opt" [class.pick]="picks()[qi] === oi" [class.right]="done() && q.answerIndex === oi" [class.wrong]="done() && myChoice(qi) === oi && q.answerIndex !== oi"
                        [disabled]="done()" (click)="pick(qi, oi)"><span class="let">{{ letters[oi] }}</span>{{ o }}</button>
                    }
                  </div>
                  @if (done() && q.explanation) { <div class="why" [class.ok]="myChoice(qi) === q.answerIndex">{{ myChoice(qi) === q.answerIndex ? '✅ Correct!' : '💡' }} {{ q.explanation }}</div> }
                </section>
              }
              @if (!done()) {
                <button class="cta" [disabled]="busy() || answeredCount() < L.questions.length" (click)="submit()">{{ busy() === 'submit' ? 'Checking…' : answeredCount() < L.questions.length ? 'Answer all questions (' + answeredCount() + '/' + L.questions.length + ')' : 'Submit answers' }}</button>
              }
            }

            @case ('progress') {
              <div class="kpis">
                <div class="fx-card k"><b [appCountUp]="sum()?.totalPoints ?? 0"></b><small>Total points</small></div>
                <div class="fx-card k"><b>{{ sum()?.streak ?? 0 }} 🔥</b><small>Day streak</small></div>
                <div class="fx-card k"><b [appCountUp]="sum()?.lessonsDone ?? 0"></b><small>Lessons done</small></div>
                <div class="fx-card k"><b>{{ sum()?.rank ? '#' + sum().rank : '—' }}</b><small>{{ sum()?.classSize ? 'in class of ' + sum().classSize : 'Class rank' }}</small></div>
              </div>
              @if (sum()?.badges?.length) {
                <div class="fx-title">Badges</div>
                <div class="badges">@for (b of sum().badges; track b.key) { <div class="fx-card badge fx-pop"><span>{{ b.icon }}</span>{{ b.label }}</div> }</div>
              }
              <div class="fx-title">Last 14 days</div>
              <section class="fx-card list">
                @for (h of sum()?.history || []; track h.day) {
                  <div class="hrow"><div class="grow"><b>Day {{ h.dayNo }} · {{ h.topic }}</b><small>{{ dateText(h.day) }}</small></div>
                    <span class="hs" [class.ok]="h.completed">{{ h.completed ? h.score + '/' + h.total + ' · +' + h.points : 'Not finished' }}</span></div>
                } @empty { <div class="none">Finish today’s quiz to start your streak!</div> }
              </section>
            }
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .ai-orb.big { width: 34px; height: 34px; margin-bottom: 6px; } .aihead { position: relative; }
    .aihead { padding-bottom: 70px; background: radial-gradient(120% 120% at 100% 0%, #a855f7 0%, rgba(168,85,247,0) 55%), linear-gradient(150deg, #0b1740 0%, #4f46e5 70%); }
    .top { display: flex; align-items: center; gap: 4px; margin-left: -10px; }
    .kicker { font-size: 13px; font-weight: 700; opacity: .9; letter-spacing: .2px; }
    h1 { margin: 6px 0 4px; font-size: 24px; line-height: 1.2; letter-spacing: -0.5px; } .hook { margin: 0 0 12px; opacity: .9; font-size: 14.5px; }
    .pills { display: flex; flex-wrap: wrap; gap: 8px; }
    .lift { margin-top: -48px; position: relative; z-index: 2; }
    .kids, .langs { margin-bottom: 8px; } .langs .fx-chip { background: #fff; }
    .tabs { display: grid; grid-template-columns: repeat(4, 1fr); padding: 6px; gap: 4px; margin: 4px 0 14px; position: sticky; top: 6px; z-index: 5; }
    .tabs button { border: 0; background: none; border-radius: 14px; padding: 8px 2px; font: inherit; font-size: 12.5px; font-weight: 650; color: #64748b; display: grid; gap: 2px; justify-items: center; }
    .tabs button span { font-size: 19px; } .tabs button.on { background: #eef2ff; color: #4338ca; }
    .card { padding: 16px; margin-bottom: 12px; } .lbl { font-size: 12px; font-weight: 750; text-transform: uppercase; letter-spacing: .5px; color: #6366f1; margin-bottom: 6px; }
    .para { margin: 0 0 10px; font-size: 15.5px; line-height: 1.6; color: #1e293b; } .para:last-child { margin-bottom: 0; } .pre { white-space: pre-wrap; }
    .scene { background: linear-gradient(160deg, #fff7ed, #fff); } .scene h3 { margin: 0 0 6px; font-size: 16.5px; }
    .pts { margin: 0; padding-left: 20px; display: grid; gap: 6px; font-size: 15px; line-height: 1.5; }
    .vocab { margin-top: 12px; padding-top: 10px; border-top: 1px dashed #e2e8f0; display: grid; gap: 4px; font-size: 14px; color: #334155; }
    .duo { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .mini p { margin: 0; font-size: 14px; line-height: 1.5; }
    .try { background: linear-gradient(160deg, #ecfdf5, #fff); } .fact { background: linear-gradient(160deg, #eff6ff, #fff); }
    @media (max-width: 380px) { .duo { grid-template-columns: 1fr; } }
    .styles { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-bottom: 12px; }
    .sty { display: flex; align-items: center; gap: 8px; border: 1.5px solid #e0e7ff; background: #fff; border-radius: 14px; padding: 11px 12px; font: inherit; font-size: 14px; font-weight: 650; color: #312e81; text-align: left; }
    .sty span { font-size: 18px; } .sty:disabled { opacity: .45; }
    .thinking { display: flex; align-items: center; gap: 10px; color: #4338ca; font-weight: 600; }
    .expl { border-left: 4px solid #818cf8; }
    .cta { width: 100%; border: 0; border-radius: 16px; padding: 15px; font: inherit; font-size: 16px; font-weight: 750; color: #fff; background: linear-gradient(135deg, #6366f1, #a855f7); box-shadow: 0 10px 24px rgba(99,102,241,.3); margin: 6px 0 20px; }
    .cta:disabled { opacity: .55; box-shadow: none; }
    .chat { padding: 14px; min-height: 240px; display: grid; gap: 10px; align-content: start; }
    .empty { text-align: center; display: grid; gap: 6px; padding: 18px 6px; } .empty .big { font-size: 42px; } .empty small { color: var(--tq-muted); }
    .sugs { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 8px; } .sugs .fx-chip { white-space: normal; text-align: left; }
    .row { display: flex; gap: 8px; align-items: flex-end; } .row.me { justify-content: flex-end; }
    .ava { width: 30px; height: 30px; border-radius: 10px; background: #eef2ff; display: grid; place-items: center; flex: none; }
    .bub { max-width: 82%; padding: 10px 13px; border-radius: 18px 18px 4px 18px; background: linear-gradient(135deg, #6366f1, #4f46e5); color: #fff; font-size: 15px; line-height: 1.5; }
    .bub.ai { background: #f1f5f9; color: #0f172a; border-radius: 18px 18px 18px 4px; }
    .dots i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #94a3b8; margin: 0 2px; animation: b 1s infinite; } .dots i:nth-child(2) { animation-delay: .15s; } .dots i:nth-child(3) { animation-delay: .3s; }
    @keyframes b { 50% { transform: translateY(-4px); opacity: .5; } }
    .composer { display: flex; gap: 8px; padding: 8px; margin-top: 10px; border-radius: 18px; }
    .composer input { flex: 1; border: 0; outline: 0; font: inherit; font-size: 15.5px; padding: 8px 10px; background: transparent; }
    .composer button { width: 44px; height: 44px; border: 0; border-radius: 14px; background: linear-gradient(135deg, #6366f1, #a855f7); color: #fff; font-size: 19px; display: grid; place-items: center; }
    .composer button:disabled { opacity: .4; }
    .meter { text-align: center; font-size: 12.5px; color: var(--tq-muted); margin: 8px 0 20px; }
    .qhint { font-size: 13.5px; color: #475569; margin: 0 4px 12px; line-height: 1.5; }
    .q h3 { margin: 2px 0 12px; font-size: 16.5px; line-height: 1.4; } .qn { font-size: 12px; font-weight: 700; color: #6366f1; }
    .opts { display: grid; gap: 8px; }
    .opt { display: flex; align-items: center; gap: 10px; text-align: left; border: 1.5px solid #e2e8f0; background: #fff; border-radius: 14px; padding: 12px; font: inherit; font-size: 15px; color: #0f172a; }
    .opt .let { width: 28px; height: 28px; flex: none; border-radius: 9px; background: #f1f5f9; display: grid; place-items: center; font-weight: 750; font-size: 13px; color: #475569; }
    .opt.pick { border-color: #6366f1; background: #eef2ff; } .opt.pick .let { background: #6366f1; color: #fff; }
    .opt.right { border-color: #16a34a; background: #f0fdf4; } .opt.right .let { background: #16a34a; color: #fff; }
    .opt.wrong { border-color: #dc2626; background: #fef2f2; } .opt.wrong .let { background: #dc2626; color: #fff; }
    .opt:disabled { opacity: 1; }
    .why { margin-top: 10px; padding: 10px 12px; border-radius: 12px; background: #fffbeb; font-size: 14px; line-height: 1.5; color: #78350f; } .why.ok { background: #f0fdf4; color: #14532d; }
    .result { text-align: center; background: linear-gradient(160deg, #eef2ff, #fff); } .score { font-size: 44px; font-weight: 850; color: #4338ca; letter-spacing: -1px; }
    .earned { display: inline-block; margin: 4px 0 6px; padding: 5px 12px; border-radius: 99px; background: #fef3c7; color: #92400e; font-weight: 750; } .result p { margin: 4px 0 0; color: #334155; }
    .kpis { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .k { padding: 14px; display: grid; gap: 2px; } .k b { font-size: 24px; letter-spacing: -.5px; } .k small { color: var(--tq-muted); font-size: 12.5px; }
    .badges { display: flex; flex-wrap: wrap; gap: 8px; } .badge { padding: 10px 14px; display: flex; gap: 8px; align-items: center; font-weight: 650; font-size: 14px; } .badge span { font-size: 20px; }
    .list { padding: 4px 14px; } .hrow { display: flex; gap: 10px; align-items: center; padding: 11px 0; } .hrow + .hrow { border-top: 1px solid #f1f5f9; }
    .hrow .grow { flex: 1; min-width: 0; display: grid; } .hrow b { font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .hrow small { color: var(--tq-muted); font-size: 12px; }
    .hs { font-size: 12.5px; font-weight: 700; color: #b45309; white-space: nowrap; } .hs.ok { color: #15803d; } .none { padding: 16px 0; color: var(--tq-muted); text-align: center; font-size: 14px; }
    .wait { padding: 26px 18px; display: grid; gap: 6px; justify-items: center; text-align: center; } .wait small { color: var(--tq-muted); }
    .errbox { padding: 14px; color: #b45309; margin-bottom: 12px; } .lnk { border: 0; background: none; color: var(--tq-blue); font: inherit; font-weight: 700; }
  `,
})
export class AiLearnPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected family = inject(FamilyService);
  private content = viewChild<ElementRef>('content');
  protected langs = LANG_CHIPS;
  protected styles = STYLES;
  protected letters = LETTERS;
  protected tab = signal<Tab>('learn');
  protected lang = signal(savedLang());
  protected data = signal<any>(null);
  protected sum = signal<any>(null);
  protected loading = signal(false);
  protected busy = signal<'' | 'explain' | 'ask' | 'submit'>('');
  protected err = signal('');
  protected draft = signal('');
  protected picks = signal<number[]>([]);

  protected lesson = computed(() => this.data()?.lesson || null);
  protected prog = computed(() => this.data()?.progress || null);
  protected child = computed(() => this.data()?.child || null);
  protected done = computed(() => !!this.prog()?.completed);
  protected answeredCount = computed(() => this.picks().filter((x) => x !== undefined && x !== null).length);
  protected explanationsNewest = computed(() => [...(this.prog()?.explanations || [])].reverse());
  protected styleIcon = (k: string) => styleOf(k).icon;
  protected styleLabel = (k: string) => styleOf(k).label;
  protected myChoice = (i: number) => this.prog()?.answers?.find((a: any) => a.index === i)?.choice;
  protected dateText = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  protected resultText = computed(() => {
    const p = this.prog(); if (!p) return '';
    return p.score === p.total ? 'Superstar! Every answer is correct 🌟 See you tomorrow for a new lesson.' : p.score * 2 >= p.total ? 'Well done! Check the explanations below to learn even more 👏' : 'Good try! Read the explanations, then use “Explain another way” on the Learn tab 💡';
  });
  protected suggestions = computed(() => {
    const t = this.lesson()?.topic || 'AI';
    return [`Can you give me another example of ${t.replace(/\?$/, '').toLowerCase()}?`, 'Is AI alive?', 'How can I use AI safely?'];
  });

  constructor() {
    effect(() => {
      const c = this.family.selected(); const l = this.lang();
      if (c) untracked(() => this.load());
      void l;
    });
  }
  ionViewWillEnter() { this.family.load().then(() => { if (!this.data()) this.load(); }); }

  private q() { return { childId: this.family.selected()?._id, language: this.lang() }; }

  async load() {
    if (!this.family.selected()) return;
    this.loading.set(true); this.err.set('');
    try {
      const r = await this.api.get('/school/ai-learn/today', this.q());
      this.data.set(r.data);
      this.picks.set(new Array(r.data.lesson?.questions?.length || 0).fill(null));
      this.api.get('/school/ai-learn/summary', { childId: this.q().childId }).then((s) => this.sum.set(s.data)).catch(() => {});
    } catch (e: any) { this.err.set(e?.message || 'Could not load today’s lesson.'); } finally { this.loading.set(false); }
  }
  async reload(ev: any) { await this.load(); ev?.target?.complete?.(); }
  setLang(l: string) { if (l === this.lang()) return; this.lang.set(l); saveLang(l); }
  openAsk() { this.tab.set('ask'); }

  private patchProgress(p: any) { if (p) this.data.update((d) => ({ ...d, progress: p })); }

  async explain(style: string) {
    if (this.busy()) return;
    this.busy.set('explain');
    try {
      const r = await this.api.post('/school/ai-learn/explain', { ...this.q(), style });
      this.patchProgress(r.data.progress);
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async ask() {
    const question = this.draft().trim();
    if (!question || this.busy()) return;
    this.busy.set('ask');
    try {
      const r = await this.api.post('/school/ai-learn/ask', { ...this.q(), question });
      this.draft.set('');
      this.patchProgress(r.data.progress);
      setTimeout(() => (this.content()?.nativeElement as any)?.scrollToBottom?.(300), 50);
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  pick(qi: number, oi: number) { if (!this.done()) this.picks.update((p) => { const n = [...p]; n[qi] = oi; return n; }); }
  async submit() {
    if (this.busy() || this.answeredCount() < (this.lesson()?.questions.length || 0)) return;
    this.busy.set('submit');
    try {
      const r = await this.api.post('/school/ai-learn/answers', { ...this.q(), answers: this.picks() });
      this.data.update((d) => ({ ...d, lesson: r.data.lesson, progress: r.data.progress }));
      this.ui.toast(r.message || `You scored ${r.data.score}/${r.data.total}`, 'success');
      this.api.get('/school/ai-learn/summary', { childId: this.q().childId }).then((s) => this.sum.set(s.data)).catch(() => {});
      (this.content()?.nativeElement as any)?.scrollToTop?.(300);
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
}
