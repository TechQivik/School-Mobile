import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { Share } from '@capacitor/share';
import { AiService, Lang } from '../../core/ai.service';
import { FamilyService } from '../../core/family.service';
import { UiService } from '../../core/ui.service';
import { GameBarComponent } from './games/game-bar.component';

/** Parent / student: AI weekly progress note (attendance, homework, marks, games), English or Tamil, shareable. */
@Component({
  selector: 'app-weekly-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonContent, IonIcon, GameBarComponent, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="ion-no-border">
      <app-game-bar title="Weekly report" [sub]="child() ? first(child()!.name) + '’s week' : 'by Qivi AI'" grad="linear-gradient(135deg,#0ea5e9,#7c3aed)" backTo="/home" />
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="pullRefresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="gm-body">
        @if (family.children().length > 1) {
          <div class="kids fx-scroll">
            @for (c of family.children(); track c._id) { <button class="fx-chip" [class.on]="child()?._id === c._id" (click)="family.select(c._id); load()">{{ first(c.name) }}</button> }
          </div>
        }
        <div class="langs">
          <button class="fx-chip" [class.on]="lang() === 'en'" (click)="setLang('en')">English</button>
          <button class="fx-chip" [class.on]="lang() === 'ta'" (click)="setLang('ta')">தமிழ்</button>
        </div>
        @if (busy()) {
          <div class="gm-loading"><div class="orb" style="background:linear-gradient(135deg,#0ea5e9,#7c3aed)"><ion-icon name="sparkles" /></div>Qivi is looking at this week…</div>
        } @else if (err()) {
          <div class="gm-err">{{ err() }}</div>
          <button class="gm-cta" style="background:linear-gradient(135deg,#0ea5e9,#7c3aed)" (click)="load()">Try again</button>
        } @else if (report()) {
          <div class="rep fx-card fx-pop">
            <div class="rh"><span class="ri"><ion-icon name="stats-chart" /></span><div><b>{{ title() }}</b><small>Made on {{ made() }} from school records</small></div></div>
            <div class="rt">{{ report() }}</div>
          </div>
          <button class="gm-cta" style="background:linear-gradient(135deg,#0ea5e9,#7c3aed)" (click)="share()"><ion-icon name="share-social-outline" /> Share with family</button>
          <button class="gm-cta alt" (click)="load(true)"><ion-icon name="refresh-outline" /> Refresh</button>
          <p class="note">Written by AI from attendance, homework, marks and games in the app. For questions, please contact the class teacher.</p>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .kids, .langs { display: flex; gap: 8px; margin-bottom: 12px; }
    .rep { padding: 18px; }
    .rh { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; }
    .ri { width: 42px; height: 42px; border-radius: 14px; display: grid; place-items: center; font-size: 21px; color: #fff; background: linear-gradient(135deg,#0ea5e9,#7c3aed); }
    .rh b { display: block; font-size: 16px; } .rh small { color: var(--tq-muted); font-size: 12px; }
    .rt { white-space: pre-wrap; font-size: 15px; line-height: 1.6; color: var(--tq-text); }
    .note { margin: 14px 4px 0; font-size: 12.5px; color: var(--tq-muted); line-height: 1.45; }
  `,
})
export class WeeklyReportPage {
  /** Pull down to refresh (uses the saved report; the refresh button makes a new one). */
  async pullRefresh(ev: any) { try { await this.load(false); } finally { ev?.target?.complete?.(); } }
  private ai = inject(AiService);
  private ui = inject(UiService);
  protected family = inject(FamilyService);
  protected child = this.family.selected;
  protected lang = signal<Lang>(this.ai.lang());
  protected report = signal('');
  protected title = signal('');
  protected made = signal('');
  protected busy = signal(false);
  protected err = signal('');
  protected first = (n: string) => String(n || '').split(' ')[0];

  async ionViewWillEnter() {
    await this.family.load();
    if (!this.report()) this.load();
  }
  setLang(l: Lang) { if (this.lang() !== l) { this.lang.set(l); this.load(); } }

  async load(refresh = false) {
    this.busy.set(true); this.err.set('');
    try {
      const r = await this.ai.weeklyReport(this.child()?._id, this.lang(), refresh);
      this.report.set(r.report);
      this.title.set(`${r.student}${r.className ? ' · ' + r.className : ''}`);
      this.made.set(new Date(r.generatedOn).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }));
    } catch (e: any) { this.err.set(e?.message || 'Could not prepare the report. Please try again.'); }
    finally { this.busy.set(false); }
  }

  async share() {
    const text = `${this.title()} – weekly report\n\n${this.report()}`;
    try { await Share.share({ title: 'Weekly report', text, dialogTitle: 'Share weekly report' }); }
    catch { try { await navigator.clipboard.writeText(text); this.ui.toast('Report copied – paste it in WhatsApp.'); } catch { /* ignore */ } }
  }
}
