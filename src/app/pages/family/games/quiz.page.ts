import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonHeader, IonIcon } from '@ionic/angular';
import { AiService, QuizQuestion, RewardsService } from '../../../core/ai.service';
import { FamilyService } from '../../../core/family.service';
import { GameBarComponent } from './game-bar.component';

const SUBJECTS = ['Maths', 'Science', 'English', 'Social Science', 'General Knowledge', 'Computer', 'Tamil'];

/** AI Quiz: pick a subject, answer 5 fresh questions made for the child's class, earn points. */
@Component({
  selector: 'app-quiz',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonContent, IonIcon, GameBarComponent],
  template: `
    <ion-header class="ion-no-border">
      <app-game-bar title="AI Quiz" [sub]="stage() === 'play' ? 'Question ' + (i() + 1) + ' of ' + qs().length : 'Made for your class by Qivi'"
        grad="linear-gradient(135deg,#7c3aed,#1447e6)" [score]="stage() === 'play' ? correct() * 10 : null" />
    </ion-header>
    <ion-content>
      <div class="gm-body">
        @switch (stage()) {
          @case ('setup') {
            <div class="gm-h">Choose a subject</div>
            <div class="subs">
              @for (s of subjects; track s) {
                <button class="fx-chip" [class.on]="subject() === s" (click)="subject.set(s)">{{ s }}</button>
              }
            </div>
            <div class="gm-h" style="margin-top: 20px">Topic <small>(optional)</small></div>
            <input class="gm-input" [(ngModel)]="topic" placeholder="e.g. Fractions, Plants, Tenses" maxlength="80" />
            <button class="gm-cta" (click)="start()"><ion-icon name="rocket" /> Start quiz</button>
            @if (err()) { <div class="gm-err">{{ err() }}</div> }
          }
          @case ('loading') {
            <div class="gm-loading"><div class="orb"><ion-icon name="sparkles" /></div>Qivi is writing your {{ subject() }} questions…</div>
          }
          @case ('play') {
            @let q = qs()[i()];
            <div class="gm-progress"><span [style.width.%]="((i() + (picked() !== null ? 1 : 0)) / qs().length) * 100"></span></div>
            <div class="qcard fx-card fx-pop">
              <div class="qn">Q{{ i() + 1 }}</div>
              <div class="qt">{{ q.question }}</div>
            </div>
            <div class="opts">
              @for (o of q.options; track $index) {
                <button class="opt fx-up" [class]="'opt fx-up d' + ($index + 1) + ' ' + optState($index)" (click)="choose($index)" [disabled]="picked() !== null">
                  <span class="key">{{ 'ABCD'[$index] }}</span><span class="ot">{{ o }}</span>
                  @if (picked() !== null && $index === q.answerIndex) { <ion-icon name="checkmark" /> }
                  @if (picked() === $index && $index !== q.answerIndex) { <ion-icon name="close" /> }
                </button>
              }
            </div>
            @if (picked() !== null) {
              <div class="explain fx-pop" [class.good]="picked() === q.answerIndex">
                <b>{{ picked() === q.answerIndex ? 'Correct! 🎉' : 'Not quite 🤔' }}</b>
                <div>{{ q.explanation }}</div>
              </div>
              <button class="gm-cta" (click)="next()">{{ i() + 1 < qs().length ? 'Next question' : 'See my score' }} <ion-icon name="arrow-forward-outline" /></button>
            }
          }
          @case ('done') {
            <div class="gm-result fx-card">
              <div class="medal">{{ medal() }}</div>
              <h2>{{ correct() }} / {{ qs().length }} correct</h2>
              <p>{{ cheer() }}</p>
              <div class="pts"><ion-icon name="star" /> +{{ correct() * 10 }} points</div>
            </div>
            <button class="gm-cta" (click)="start()"><ion-icon name="refresh-outline" /> New {{ subject() }} quiz</button>
            <button class="gm-cta alt" (click)="stage.set('setup')">Change subject</button>
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .gm-h small { font-weight: 500; color: var(--tq-muted); }
    .subs { display: flex; flex-wrap: wrap; gap: 8px; }
    .qcard { padding: 18px; }
    .qn { display: inline-block; font-size: 12px; font-weight: 800; color: #7c3aed; background: #f3efff; padding: 4px 9px; border-radius: 8px; }
    .qt { margin-top: 10px; font-size: 18px; font-weight: 700; line-height: 1.4; letter-spacing: -0.2px; }
    .opts { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }
    .opt { display: flex; align-items: center; gap: 12px; text-align: left; padding: 13px 14px; border-radius: 16px; border: 1.5px solid var(--tq-border); background: #fff; font: inherit;
      font-size: 15px; color: var(--tq-text); transition: transform 0.12s, background 0.2s, border-color 0.2s; }
    .opt:active { transform: scale(0.98); }
    .opt:disabled { opacity: 1; }
    .key { width: 30px; height: 30px; flex: 0 0 30px; border-radius: 10px; display: grid; place-items: center; font-weight: 800; font-size: 13px; background: #f1f5f9; color: #475569; }
    .ot { flex: 1; }
    .opt ion-icon { font-size: 22px; }
    .opt.right { background: #ecfdf3; border-color: #22c55e; }
    .opt.right .key { background: #22c55e; color: #fff; }
    .opt.right ion-icon { color: #16a34a; }
    .opt.wrong { background: #fff1f2; border-color: #f43f5e; animation: fxShake 0.35s; }
    .opt.wrong .key { background: #f43f5e; color: #fff; }
    .opt.wrong ion-icon { color: #e11d48; }
    .opt.dim { opacity: 0.55; }
    .explain { margin-top: 14px; padding: 14px; border-radius: 16px; background: #fff7ed; color: #9a3412; font-size: 14px; line-height: 1.5; }
    .explain.good { background: #ecfdf3; color: #166534; }
    .explain b { display: block; margin-bottom: 4px; font-size: 15px; }
  `,
})
export class QuizPage {
  private ai = inject(AiService);
  private rewards = inject(RewardsService);
  private family = inject(FamilyService);
  protected subjects = SUBJECTS;
  protected subject = signal('Maths');
  protected topic = '';
  protected stage = signal<'setup' | 'loading' | 'play' | 'done'>('setup');
  protected qs = signal<QuizQuestion[]>([]);
  protected i = signal(0);
  protected picked = signal<number | null>(null);
  protected correct = signal(0);
  protected err = signal('');

  protected medal = computed(() => {
    const r = this.correct() / Math.max(1, this.qs().length);
    return r === 1 ? '🏆' : r >= 0.7 ? '🥇' : r >= 0.4 ? '🥈' : '💪';
  });
  protected cheer = computed(() => {
    const r = this.correct() / Math.max(1, this.qs().length);
    return r === 1 ? 'Perfect score! You are a star.' : r >= 0.7 ? 'Great job! Keep it up.' : r >= 0.4 ? 'Good try – practice makes perfect.' : 'Every mistake is a lesson. Try again!';
  });

  ionViewWillEnter() {
    this.family.load();
  }

  async start() {
    this.err.set('');
    this.stage.set('loading');
    try {
      const r = await this.ai.quiz(this.subject(), this.topic.trim(), 5, this.family.selected()?._id);
      this.qs.set(r.questions);
      this.i.set(0);
      this.correct.set(0);
      this.picked.set(null);
      this.stage.set('play');
    } catch (e: any) {
      this.err.set(e?.message || 'Could not create the quiz. Please try again.');
      this.stage.set('setup');
    }
  }

  optState(idx: number): string {
    const p = this.picked();
    if (p === null) return '';
    const ans = this.qs()[this.i()].answerIndex;
    if (idx === ans) return 'right';
    if (idx === p) return 'wrong';
    return 'dim';
  }

  choose(idx: number) {
    if (this.picked() !== null) return;
    this.picked.set(idx);
    if (idx === this.qs()[this.i()].answerIndex) this.correct.update((c) => c + 1);
  }

  async next() {
    if (this.i() + 1 < this.qs().length) {
      this.i.update((v) => v + 1);
      this.picked.set(null);
      return;
    }
    this.stage.set('done');
    await this.rewards.award('quiz', this.correct() * 10);
  }
}
