import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonBadge, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonMenuButton, IonText, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { formatValue } from '../../core/modules';

@Component({
  selector: 'app-subscriptions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonList, IonItem, IonLabel, IonBadge, IonText],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Subscriptions</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list>
        @for (s of items(); track s._id) {
          <ion-item>
            <ion-label>
              <h3>{{ s.schoolId?.name || 'School' }}</h3>
              <p>{{ s.planId?.name || 'Plan' }} · {{ fmt(s.startDate) }} → {{ fmt(s.endDate) }}</p>
            </ion-label>
            <ion-badge slot="end" [color]="s.status === 'ACTIVE' ? 'success' : 'medium'">{{ s.status }}</ion-badge>
          </ion-item>
        } @empty {
          <div class="state"><ion-text color="medium"><p>No subscriptions yet.</p></ion-text></div>
        }
      </ion-list>
    </ion-content>
  `,
  styles: `.state { text-align: center; padding: 48px; }`,
})
export class SubscriptionsPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected items = signal<any[]>([]);
  protected fmt = formatValue;

  async ionViewWillEnter() {
    try {
      this.items.set((await this.api.get('/subscriptions')).data.items);
    } catch (e) {
      this.ui.error(e);
    }
  }
}
