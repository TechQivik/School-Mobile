import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { formatValue } from '../../core/modules';
import { chipClass, initials, tint } from '../../core/format';

@Component({
  selector: 'app-subscriptions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Subscriptions</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @for (s of items(); track s._id) {
          <section class="row tq-card">
            <div class="tq-avatar" [style.background]="tone(s.schoolId?.name || 'S').bg" [style.color]="tone(s.schoolId?.name || 'S').fg">{{ ini(s.schoolId?.name) }}</div>
            <div class="grow">
              <div class="t">{{ s.schoolId?.name || 'School' }}</div>
              <div class="st"><b>{{ s.planId?.name || 'Plan' }}</b> · {{ fmt(s.startDate) }} → {{ fmt(s.endDate) }}</div>
            </div>
            <span [class]="'tq-chip ' + chip(s.status)">{{ s.status }}</span>
          </section>
        } @empty {
          <div class="tq-card tq-empty"><div class="ico"><ion-icon name="card-outline" /></div><h3>No subscriptions yet</h3><p>Assign a plan to a school from the web admin panel.</p></div>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .row { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 10px; }
    .grow { flex: 1; min-width: 0; }
    .t { font-weight: 650; font-size: 15px; }
    .st { font-size: 13px; color: var(--tq-muted); margin-top: 3px; }
    .st b { color: var(--tq-blue); font-weight: 600; }
  `,
})
export class SubscriptionsPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected items = signal<any[]>([]);
  protected fmt = formatValue;
  protected chip = chipClass;
  protected ini = initials;
  protected tone = tint;

  ionViewWillEnter() {
    this.load();
  }

  async load() {
    try {
      this.items.set((await this.api.get('/subscriptions')).data.items);
    } catch (e) {
      this.ui.error(e);
    }
  }

  async refresh(ev: CustomEvent) {
    await this.load();
    (ev.target as HTMLIonRefresherElement).complete();
  }
}
