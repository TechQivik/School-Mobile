import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonHeader, IonIcon } from '@ionic/angular';
import { NavController } from '@ionic/angular';
import { Share } from '@capacitor/share';
import { AiService, TeacherTool, ToolResult } from '../../core/ai.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { GameBarComponent } from '../family/games/game-bar.component';

interface ToolDef { key: TeacherTool; title: string; text: string; icon: string; grad: string; ph: string; lang?: boolean; subject?: boolean; examples: string[]; }
const TOOLS: ToolDef[] = [
  { key: 'notice', title: 'Write a notice', text: 'Announcement ready to post', icon: 'megaphone', grad: 'linear-gradient(135deg,#7c3aed,#1447e6)', lang: true,
    ph: 'e.g. Sports day on Friday 9 am, students wear white uniform, parents welcome', examples: ['PTA meeting on Saturday 10 am', 'School closed on Monday for Pongal', 'Bring art materials tomorrow'] },
  { key: 'homework', title: 'Homework maker', text: 'Task + questions in seconds', icon: 'book', grad: 'linear-gradient(135deg,#10b981,#0ea5e9)', subject: true,
    ph: 'e.g. Fractions – adding like fractions', examples: ['Parts of a plant', 'Past tense verbs', 'Water cycle'] },
  { key: 'worksheet', title: 'Worksheet + answers', text: 'MCQ, blanks, short answers', icon: 'document-text', grad: 'linear-gradient(135deg,#f59e0b,#ef4444)', subject: true,
    ph: 'e.g. Indian states and capitals', examples: ['Multiplication tables 6-9', 'Nouns and pronouns', 'Our solar system'] },
  { key: 'lesson', title: 'Lesson plan', text: '40-minute plan with activity', icon: 'easel', grad: 'linear-gradient(135deg,#ec4899,#f97316)', subject: true,
    ph: 'e.g. Photosynthesis for Class 6', examples: ['Area of rectangle', 'Good habits', 'Magnets'] },
  { key: 'remarks', title: 'Report card remarks', text: '4 kind, specific remarks', icon: 'ribbon', grad: 'linear-gradient(135deg,#0d9488,#84cc16)', lang: true,
    ph: 'e.g. cheerful, good in maths, needs to improve handwriting', examples: ['Quiet, hard-working, weak in English', 'Very active, talks in class, good at sports'] },
  { key: 'message', title: 'Message to parent', text: 'Polite note, English + Tamil', icon: 'chatbubbles', grad: 'linear-gradient(135deg,#6366f1,#06b6d4)', lang: true,
    ph: 'e.g. child absent 3 days without leave letter', examples: ['Homework not submitted this week', 'Great improvement in reading', 'Fee reminder, gently'] },
];

/** Teacher / admin AI tools: notices, homework, worksheets, lesson plans, remarks and parent messages. */
@Component({
  selector: 'app-teacher-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonContent, IonIcon, GameBarComponent],
  template: `
    <ion-header class="ion-no-border">
      <app-game-bar title="AI teacher tools" [sub]="tool() ? tool()!.title : 'Save hours every week'" grad="linear-gradient(135deg,#7c3aed,#ec4899)" backTo="/home" />
    </ion-header>
    <ion-content>
      <div class="gm-body">
        @if (!tool()) {
          <div class="tools">
            @for (t of tools; track t.key; let i = $index) {
              <button [class]="'tl fx-up d' + ((i % 4) + 1)" [style.background]="t.grad" (click)="open(t)">
                <span class="ti"><ion-icon [name]="t.icon" /></span><b>{{ t.title }}</b><small>{{ t.text }}</small>
              </button>
            }
          </div>
          <a class="champ fx-card" (click)="nav.navigateForward('/learn/leaderboard')"><span>🏆</span><div><b>Class champions</b><small>See who is learning most this week</small></div><ion-icon name="chevron-forward-outline" /></a>
        } @else {
          @let t = tool()!;
          <button class="back fx-chip" (click)="tool.set(null); result.set(null)"><ion-icon name="arrow-back-outline" /> All tools</button>
          <div class="gm-h">What do you need?</div>
          <textarea class="gm-input" rows="3" [(ngModel)]="details" maxlength="600" [placeholder]="t.ph"></textarea>
          <div class="egs">@for (e of t.examples; track e) { <button class="fx-chip" (click)="details = e">{{ e }}</button> }</div>
          @if (t.subject) {
            <div class="two">
              <input class="gm-input" [(ngModel)]="subject" placeholder="Subject (e.g. Science)" maxlength="40" />
              <input class="gm-input" [(ngModel)]="level" placeholder="Class (e.g. Class 5)" maxlength="40" />
            </div>
          }
          @if (t.lang) {
            <div class="langs">
              <button class="fx-chip" [class.on]="language === 'en'" (click)="language = 'en'">English</button>
              <button class="fx-chip" [class.on]="language === 'ta'" (click)="language = 'ta'">தமிழ்</button>
              @if (t.key !== 'remarks') { <button class="fx-chip" [class.on]="language === 'both'" (click)="language = 'both'">Both</button> }
            </div>
          }
          <button class="gm-cta" [style.background]="t.grad" (click)="run()" [disabled]="busy() || details.trim().length < 3">
            @if (busy()) { Qivi is writing… } @else { <ion-icon name="sparkles" /> Create }
          </button>
          @if (err()) { <div class="gm-err">{{ err() }}</div> }
          @if (result(); as r) {
            <div class="res fx-card fx-pop">
              @if (r.remarks?.length) {
                @for (m of r.remarks; track $index) { <div class="rm" (click)="copy(m)">{{ m }}<small>Tap to copy</small></div> }
              } @else {
                @if (r.title) { <b class="rtitle">{{ r.title }}</b> }
                <div class="rt">{{ r.body || r.text }}</div>
              }
            </div>
            <div class="acts">
              <button class="gm-cta alt" (click)="copy(r.text)"><ion-icon name="copy-outline" /> Copy</button>
              <button class="gm-cta alt" (click)="share(r.text)"><ion-icon name="share-social-outline" /> Share</button>
            </div>
            @if (r.tool === 'notice') { <button class="gm-cta" [style.background]="t.grad" (click)="use('notifications', { title: r.title, body: r.body })"><ion-icon name="megaphone" /> Post as notice</button> }
            @if (r.tool === 'homework') { <button class="gm-cta" [style.background]="t.grad" (click)="use('homework', { title: r.title, description: r.body })"><ion-icon name="book" /> Create homework</button> }
            <p class="note">AI can make mistakes – please read and edit before you share.</p>
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .tools { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .tl { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-height: 140px; padding: 14px; border: 0; border-radius: 22px; color: #fff; text-align: left; font: inherit;
      box-shadow: 0 12px 24px rgba(15, 23, 42, 0.14); }
    .ti { width: 42px; height: 42px; border-radius: 14px; display: grid; place-items: center; font-size: 21px; background: rgba(255,255,255,.2); margin-bottom: 6px; }
    .tl b { font-size: 15.5px; } .tl small { font-size: 12.5px; opacity: .92; line-height: 1.35; }
    .champ { display: flex; align-items: center; gap: 12px; margin-top: 14px; padding: 14px; text-decoration: none; color: var(--tq-text); }
    .champ > span { font-size: 30px; } .champ div { flex: 1; display: flex; flex-direction: column; } .champ small { color: var(--tq-muted); }
    .back { margin-bottom: 12px; }
    .egs, .langs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px; }
    .res { margin-top: 18px; padding: 16px; }
    .rtitle { display: block; font-size: 17px; margin-bottom: 8px; }
    .rt { white-space: pre-wrap; font-size: 14.5px; line-height: 1.6; }
    .rm { padding: 12px; border-radius: 12px; background: #f8fafc; margin-bottom: 8px; font-size: 14.5px; line-height: 1.5; }
    .rm small { display: block; margin-top: 4px; color: #7c3aed; font-size: 11.5px; font-weight: 700; }
    .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .acts .gm-cta { margin-top: 12px; }
    .note { margin: 12px 4px 0; font-size: 12.5px; color: var(--tq-muted); }
  `,
})
export class TeacherToolsPage {
  private ai = inject(AiService);
  private ui = inject(UiService);
  private auth = inject(AuthService);
  protected nav = inject(NavController);
  protected tools = TOOLS;
  protected tool = signal<ToolDef | null>(null);
  protected result = signal<ToolResult | null>(null);
  protected busy = signal(false);
  protected err = signal('');
  protected details = '';
  protected subject = '';
  protected level = '';
  protected language = 'en';

  open(t: ToolDef) { this.tool.set(t); this.result.set(null); this.err.set(''); this.details = ''; this.language = t.key === 'message' ? 'both' : 'en'; }

  async run() {
    const t = this.tool(); if (!t) return;
    this.busy.set(true); this.err.set(''); this.result.set(null);
    try {
      this.result.set(await this.ai.teacherTool(t.key, { details: this.details.trim(), subject: this.subject.trim() || undefined, level: this.level.trim() || undefined, language: this.language }));
    } catch (e: any) { this.err.set(e?.message || 'Could not create it. Please try again.'); }
    finally { this.busy.set(false); }
  }

  async copy(text: string) {
    try { await navigator.clipboard.writeText(text); this.ui.toast('Copied'); } catch { this.ui.toast('Could not copy – long-press the text instead.', 'medium'); }
  }
  async share(text: string) {
    try { await Share.share({ text, dialogTitle: 'Share' }); } catch { this.copy(text); }
  }
  /** Opens the normal Add form with the AI text filled in, so the teacher can check and save it. */
  use(module: string, values: Record<string, string | undefined>) {
    this.nav.navigateForward(`/m/${module}/new`, { queryParams: Object.fromEntries(Object.entries(values).filter(([, v]) => v)) });
  }
}
