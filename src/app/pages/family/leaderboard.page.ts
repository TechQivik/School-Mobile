import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonContent, IonHeader, IonRefresher, IonRefresherContent, IonSpinner } from '@ionic/angular';
import { AiService, Leaderboard } from '../../core/ai.service';
import { ApiService } from '../../core/api.service';
import { FamilyService } from '../../core/family.service';
import { classLabel } from '../../core/modules';
import { GameBarComponent } from './games/game-bar.component';

/** Class champions: this week's Play & Learn points in the child's class (first names only). Teachers pick a class. */
@Component({
  selector: 'app-leaderboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonContent, IonSpinner, IonRefresher, IonRefresherContent, GameBarComponent],
  template: `
    <ion-header class="ion-no-border">
      <app-game-bar title="Class champions" [sub]="b()?.className ? b()!.className + ' · this week' : 'This week'" grad="linear-gradient(135deg,#f59e0b,#ec4899)" />
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().then(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="gm-body">
        @if (!family.isFamily() && classes().length) {
          <div class="chips fx-scroll">
            @for (c of classes(); track c._id) { <button class="fx-chip" [class.on]="classId() === c._id" (click)="classId.set(c._id); load()">{{ label(c) }}</button> }
          </div>
        }
        @if (busy() && !b()) { <div class="gm-loading"><ion-spinner name="dots" /></div> }
        @else if (err()) { <div class="gm-err">{{ err() }}</div> }
        @else if (b()) {
          @if (b()!.top.length >= 1) {
            <div class="podium fx-pop">
              @for (p of podium(); track p.rank) {
                <div class="pd" [class]="'pd r' + p.rank" [class.me]="p.me">
                  <div class="av">{{ p.name[0] }}</div>
                  <b>{{ p.name }}{{ p.me ? ' (you)' : '' }}</b>
                  <span>{{ p.points }} pts</span>
                  <div class="step">{{ ['🥇','🥈','🥉'][p.rank - 1] }}</div>
                </div>
              }
            </div>
          }
          <div class="list fx-card">
            @for (r of b()!.top; track r.rank) {
              <div class="row" [class.me]="r.me"><span class="rk">#{{ r.rank }}</span><span class="nm">{{ r.name }}{{ r.me ? ' (you)' : '' }}</span><span class="gp">{{ r.games }} games</span><b>{{ r.points }}</b></div>
            } @empty {
              <div class="empty">No points yet this week. Be the first champion! 🚀</div>
            }
          </div>
          @if (b()!.me && b()!.me!.rank > 10) {
            <div class="mine fx-card">Your place: <b>#{{ b()!.me!.rank }}</b> of {{ b()!.players }} · {{ b()!.me!.points }} points</div>
          }
          <p class="note">Points from every Play &amp; Learn game count. The board starts fresh every Monday. Only first names are shown.</p>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .chips { display: flex; gap: 8px; margin-bottom: 14px; }
    .podium { display: grid; grid-template-columns: repeat(3, 1fr); align-items: end; gap: 8px; margin: 6px 0 16px; }
    .pd { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 3px; }
    .pd.r1 { order: 2; } .pd.r2 { order: 1; } .pd.r3 { order: 3; }
    .av { width: 54px; height: 54px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 22px; color: #fff; background: linear-gradient(135deg,#7c3aed,#ec4899); }
    .pd.r1 .av { width: 66px; height: 66px; font-size: 26px; background: linear-gradient(135deg,#f59e0b,#f97316); }
    .pd b { font-size: 13.5px; } .pd span { font-size: 12px; color: var(--tq-muted); font-weight: 700; }
    .step { width: 100%; margin-top: 6px; border-radius: 14px 14px 4px 4px; background: #fff7e6; font-size: 26px; padding: 10px 0; }
    .pd.r1 .step { padding: 22px 0; background: #fef3c7; } .pd.r3 .step { padding: 4px 0; }
    .pd.me b { color: #7c3aed; }
    .list { padding: 6px 4px; }
    .row { display: flex; align-items: center; gap: 10px; padding: 11px 12px; border-radius: 12px; font-size: 14.5px; }
    .row.me { background: #f3efff; }
    .rk { width: 34px; font-weight: 800; color: #94a3b8; } .nm { flex: 1; font-weight: 700; } .gp { font-size: 12px; color: var(--tq-muted); }
    .row b { color: #b45309; }
    .empty { padding: 26px; text-align: center; color: var(--tq-muted); }
    .mine { margin-top: 12px; padding: 14px; font-size: 14px; }
    .note { margin: 14px 4px 0; font-size: 12.5px; color: var(--tq-muted); line-height: 1.45; }
  `,
})
export class LeaderboardPage {
  private ai = inject(AiService);
  private api = inject(ApiService);
  protected family = inject(FamilyService);
  protected b = signal<Leaderboard | null>(null);
  protected busy = signal(false);
  protected err = signal('');
  protected classes = signal<any[]>([]);
  protected classId = signal('');
  protected podium = computed(() => (this.b()?.top || []).slice(0, 3));
  protected label = classLabel;

  async ionViewWillEnter() {
    await this.family.load();
    if (!this.family.isFamily() && !this.classes().length) {
      const r = await this.api.get('/school/classes', { limit: 100 }).catch(() => null);
      this.classes.set(r?.data?.items || []);
      if (this.classes().length) this.classId.set(this.classes()[0]._id);
    }
    this.load();
  }

  async load() {
    this.busy.set(true); this.err.set('');
    try {
      this.b.set(await this.ai.leaderboard(this.family.isFamily() ? { childId: this.family.selected()?._id } : { classId: this.classId() || undefined }));
    } catch (e: any) { this.err.set(e?.message || 'Could not load the leaderboard.'); }
    finally { this.busy.set(false); }
  }
}
