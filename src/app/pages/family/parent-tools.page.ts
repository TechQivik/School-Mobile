import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonHeader, IonIcon, NavController } from '@ionic/angular';
import { Share } from '@capacitor/share';
import { AiService, ParentTool, ToolResult } from '../../core/ai.service';
import { FamilyService } from '../../core/family.service';
import { UiService } from '../../core/ui.service';
import { GameBarComponent } from './games/game-bar.component';

interface Def { key: ParentTool; title: string; text: string; icon: string; grad: string; ph: string; examples: string[]; optional?: boolean; }
const TOOLS: Def[] = [
  { key: 'leave', title: 'Leave letter', text: 'Letter + apply leave in 1 tap', icon: 'calendar-clear-outline', grad: 'linear-gradient(135deg,#0ea5e9,#6366f1)',
    ph: 'e.g. fever, 2 days rest from tomorrow', examples: ['Fever, 2 days rest', 'Family function on Friday', 'Hospital appointment Monday morning'] },
  { key: 'study', title: 'Exam study plan', text: 'Day-by-day plan from the exam dates', icon: 'school-outline', grad: 'linear-gradient(135deg,#f59e0b,#ef4444)', optional: true,
    ph: 'Optional: weak subjects, time available (e.g. weak in maths, 1 hour a day)', examples: ['Weak in maths', 'Only 30 minutes on weekdays', 'Focus on science'] },
  { key: 'teacher', title: 'Message to teacher', text: 'Polite note in English or Tamil', icon: 'chatbubbles', grad: 'linear-gradient(135deg,#10b981,#0d9488)',
    ph: 'e.g. could not finish homework because of a family emergency', examples: ['Homework not finished – was unwell', 'Please help with reading practice', 'Thank you for the extra help'] },
];

/** Parent helpers: AI leave letter (prefills the leave form), exam study plan and message to the class teacher. */
@Component({
  selector: 'app-parent-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonContent, IonIcon, GameBarComponent],
  template: `
    <ion-header class="ion-no-border">
      <app-game-bar title="Qivi helpers" [sub]="tool() ? tool()!.title : 'Save time every week'" grad="linear-gradient(135deg,#0ea5e9,#10b981)" backTo="/home" />
    </ion-header>
    <ion-content>
      <div class="gm-body">
        @if (family.children().length > 1) {
          <div class="kids">@for (c of family.children(); track c._id) { <button class="fx-chip" [class.on]="family.selected()?._id === c._id" (click)="family.select(c._id)">{{ c.name.split(' ')[0] }}</button> }</div>
        }
        @if (!tool()) {
          @for (t of tools; track t.key; let i = $index) {
            <button [class]="'tl fx-up d' + (i + 1)" [style.background]="t.grad" (click)="open(t)">
              <span class="ti"><ion-icon [name]="t.icon" /></span><span class="tx"><b>{{ t.title }}</b><small>{{ t.text }}</small></span><ion-icon name="chevron-forward-outline" />
            </button>
          }
        } @else {
          @let t = tool()!;
          <button class="fx-chip" (click)="tool.set(null); result.set(null)"><ion-icon name="arrow-back-outline" /> All helpers</button>
          <div class="gm-h" style="margin-top:14px">{{ t.optional ? 'Anything to add?' : 'Tell Qivi briefly' }}</div>
          <textarea class="gm-input" rows="3" [(ngModel)]="details" maxlength="500" [placeholder]="t.ph"></textarea>
          <div class="egs">@for (e of t.examples; track e) { <button class="fx-chip" (click)="details = e">{{ e }}</button> }</div>
          <div class="egs">
            <button class="fx-chip" [class.on]="language === 'en'" (click)="language = 'en'">English</button>
            <button class="fx-chip" [class.on]="language === 'ta'" (click)="language = 'ta'">தமிழ்</button>
          </div>
          <button class="gm-cta" [style.background]="t.grad" (click)="run()" [disabled]="busy() || (!t.optional && details.trim().length < 3)">
            @if (busy()) { Qivi is writing… } @else { <ion-icon name="sparkles" /> Create }
          </button>
          @if (err()) { <div class="gm-err">{{ err() }}</div> }
          @if (result(); as r) {
            <div class="res fx-card fx-pop"><div class="rt">{{ r.letter || r.text }}</div></div>
            <div class="acts">
              <button class="gm-cta alt" (click)="copy(r.letter || r.text)"><ion-icon name="copy-outline" /> Copy</button>
              <button class="gm-cta alt" (click)="share(r.letter || r.text)"><ion-icon name="share-social-outline" /> Share</button>
            </div>
            @if (r.tool === 'leave' && r.reason) { <button class="gm-cta" [style.background]="t.grad" (click)="applyLeave(r.reason)"><ion-icon name="calendar-clear-outline" /> Apply leave in the app</button> }
            <p class="note">Please read before sending – AI can make mistakes.</p>
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .kids { display: flex; gap: 8px; margin-bottom: 12px; }
    .tl { width: 100%; display: flex; align-items: center; gap: 12px; margin-bottom: 12px; padding: 16px; border: 0; border-radius: 20px; color: #fff; text-align: left; font: inherit; box-shadow: 0 12px 24px rgba(15,23,42,.14); }
    .ti { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; font-size: 22px; background: rgba(255,255,255,.2); }
    .tx { flex: 1; display: flex; flex-direction: column; } .tx b { font-size: 16px; } .tx small { font-size: 12.5px; opacity: .92; }
    .egs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .res { margin-top: 18px; padding: 16px; } .rt { white-space: pre-wrap; font-size: 14.5px; line-height: 1.6; }
    .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .acts .gm-cta { margin-top: 12px; }
    .note { margin: 12px 4px 0; font-size: 12.5px; color: var(--tq-muted); }
  `,
})
export class ParentToolsPage {
  private ai = inject(AiService);
  private ui = inject(UiService);
  private nav = inject(NavController);
  protected family = inject(FamilyService);
  protected tools = TOOLS;
  protected tool = signal<Def | null>(null);
  protected result = signal<ToolResult | null>(null);
  protected busy = signal(false);
  protected err = signal('');
  protected details = '';
  protected language = this.ai.lang();

  ionViewWillEnter() { this.family.load(); }
  open(t: Def) { this.tool.set(t); this.result.set(null); this.err.set(''); this.details = ''; }

  async run() {
    const t = this.tool(); if (!t) return;
    this.busy.set(true); this.err.set(''); this.result.set(null);
    try { this.result.set(await this.ai.parentTool(t.key, { details: this.details.trim(), childId: this.family.selected()?._id, language: this.language })); }
    catch (e: any) { this.err.set(e?.message || 'Could not create it. Please try again.'); }
    finally { this.busy.set(false); }
  }
  async copy(text: string) { try { await navigator.clipboard.writeText(text); this.ui.toast('Copied'); } catch { this.ui.toast('Long-press the text to copy.', 'medium'); } }
  async share(text: string) { try { await Share.share({ text, dialogTitle: 'Share' }); } catch { this.copy(text); } }
  /** Opens the normal leave form with the reason filled in; the parent picks the dates and saves. */
  applyLeave(reason: string) { this.nav.navigateForward('/m/leaves/new', { queryParams: { reason } }); }
}
