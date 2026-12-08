import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonIcon } from '@ionic/angular';
import { AiService, RewardsService } from '../../core/ai.service';
import { FamilyTabsComponent } from './family-tabs.component';

interface Game { key: string; title: string; text: string; icon: string; url: string; grad: string; tag: string; ai: boolean; }

/** Play & Learn hub: points, streak and the learning games. */
@Component({
  selector: 'app-learn',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonContent, IonFooter, IonIcon, FamilyTabsComponent],
  template: `
    <ion-content [fullscreen]="true">
      <header class="fx-head learnhead">
        <span class="blob b1"></span><span class="blob b2"></span>
        <div class="kicker">Play &amp; Learn</div>
        <h1>Level up every day 🚀</h1>
        <div class="stats">
          <div class="st"><span class="n">{{ rewards.points() }}</span><span class="l"><ion-icon name="star" /> Points</span></div>
          <div class="st"><span class="n">{{ rewards.streak() }}</span><span class="l"><ion-icon name="flame" /> Day streak</span></div>
          <div class="st"><span class="n">{{ level() }}</span><span class="l"><ion-icon name="trophy" /> Level</span></div>
        </div>
        <div class="bar"><span [style.width.%]="progress()"></span></div>
        <div class="next">{{ 100 - (rewards.points() % 100) }} points to level {{ level() + 1 }}</div>
      </header>

      <div class="fx-page">
        <div class="fx-title">Games</div>
        <div class="games">
          @for (g of games(); track g.key; let i = $index) {
            <a [class]="'game fx-up d' + ((i % 4) + 1)" [routerLink]="g.url" [style.background]="g.grad">
              <span class="gi"><ion-icon [name]="g.icon" /></span>
              <span class="gt">{{ g.title }}</span>
              <span class="gx">{{ g.text }}</span>
              <span class="tags">
                <span class="tag">{{ g.tag }}</span>
                @if (rewards.best()[g.key]) { <span class="tag">Best {{ rewards.best()[g.key] }}</span> }
              </span>
            </a>
          }
        </div>
        @if (!ai.enabled()) {
          <div class="fx-card note">More AI games (quizzes, word puzzles and a homework helper) appear when your school turns on the AI Assistant.</div>
        }
        <div class="fx-card tip fx-up d4">
          <span>💡</span>
          <div><b>Tip of the day</b><br />Play a little every day to keep your streak alive. Ten minutes a day beats one hour once a week!</div>
        </div>
      </div>
    </ion-content>
    <ion-footer class="ion-no-border fx-foot"><app-family-tabs /></ion-footer>
  `,
  styles: `
    .learnhead { background: linear-gradient(135deg, #f97316 0%, #ec4899 55%, #7c3aed 100%); }
    .kicker { font-size: 13px; opacity: 0.85; font-weight: 600; }
    h1 { margin: 4px 0 16px; font-size: 25px; font-weight: 800; letter-spacing: -0.6px; }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .st { background: rgba(255, 255, 255, 0.16); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 16px; padding: 10px; display: flex; flex-direction: column; gap: 2px; }
    .st .n { font-size: 22px; font-weight: 800; }
    .st .l { font-size: 11.5px; opacity: 0.9; display: flex; align-items: center; gap: 4px; }
    .bar { margin-top: 14px; height: 8px; border-radius: 99px; background: rgba(255, 255, 255, 0.25); overflow: hidden; }
    .bar span { display: block; height: 100%; border-radius: 99px; background: #fff; transition: width 0.6s ease; }
    .next { font-size: 12px; margin-top: 6px; opacity: 0.9; }
    .games { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .game { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 4px; min-height: 168px; padding: 14px; border-radius: 22px; color: #fff; text-decoration: none;
      box-shadow: 0 12px 24px rgba(15, 23, 42, 0.14); }
    .game::after { content: ''; position: absolute; right: -30px; bottom: -30px; width: 100px; height: 100px; border-radius: 50%; background: rgba(255, 255, 255, 0.12); }
    .game:active { transform: scale(0.97); }
    .gi { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; font-size: 23px; background: rgba(255, 255, 255, 0.2); margin-bottom: 6px; }
    .gt { font-weight: 800; font-size: 16px; }
    .gx { font-size: 12.5px; opacity: 0.92; line-height: 1.35; flex: 1; }
    .tags { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 6px; }
    .tag { font-size: 10.5px; font-weight: 700; padding: 3px 7px; border-radius: 8px; background: rgba(255, 255, 255, 0.22); }
    .note { margin-top: 14px; padding: 14px; font-size: 13px; color: var(--tq-muted); }
    .tip { margin-top: 14px; padding: 14px; display: flex; gap: 12px; font-size: 13.5px; line-height: 1.45; }
    .tip > span { font-size: 26px; }
  `,
})
export class LearnPage {
  protected ai = inject(AiService);
  protected rewards = inject(RewardsService);
  protected level = computed(() => Math.floor(this.rewards.points() / 100) + 1);
  protected progress = computed(() => this.rewards.points() % 100);

  private all: Game[] = [
    { key: 'quiz', title: 'AI Quiz', text: 'Fresh questions on any subject, made for your class.', icon: 'bulb', url: '/learn/quiz', grad: 'linear-gradient(140deg,#7c3aed,#1447e6)', tag: 'AI', ai: true },
    { key: 'words', title: 'Word Scramble', text: 'Unscramble the letters using the clue.', icon: 'extension-puzzle', url: '/learn/words', grad: 'linear-gradient(140deg,#ec4899,#f97316)', tag: 'AI', ai: true },
    { key: 'math', title: 'Maths Sprint', text: '60 seconds. How many sums can you solve?', icon: 'calculator', url: '/learn/math', grad: 'linear-gradient(140deg,#14b8a6,#0ea5e9)', tag: 'Offline', ai: false },
    { key: 'helper', title: 'Homework Helper', text: 'Stuck? Qivi explains step by step.', icon: 'school', url: '/learn/helper', grad: 'linear-gradient(140deg,#f59e0b,#ef4444)', tag: 'AI', ai: true },
  ];
  protected games = computed(() => this.all.filter((g) => !g.ai || this.ai.enabled()));

  ionViewWillEnter() {
    this.rewards.load();
  }
}
