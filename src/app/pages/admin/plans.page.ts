import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  IonButtons, IonCard, IonCardContent, IonCardHeader, IonCardSubtitle, IonCardTitle, IonChip, IonContent, IonHeader, IonMenuButton,
  IonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

@Component({
  selector: 'app-plans',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent, IonChip, IonText],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Subscription plans</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @for (p of items(); track p._id) {
        <ion-card>
          <ion-card-header>
            <ion-card-subtitle>{{ p.code }} · {{ p.billingCycle }}</ion-card-subtitle>
            <ion-card-title>{{ p.name }} — ₹{{ p.price?.toLocaleString('en-IN') }}</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            @if (p.description) { <p>{{ p.description }}</p> }
            <p>Up to {{ p.maxStudents }} students{{ p.isActive === false ? ' · inactive' : '' }}</p>
            <div class="chips">
              @for (m of p.modules || []; track m) { <ion-chip outline>{{ m.replaceAll('_', ' ').toLowerCase() }}</ion-chip> }
            </div>
          </ion-card-content>
        </ion-card>
      } @empty {
        <div class="state"><ion-text color="medium"><p>No plans yet. Create plans from the web admin.</p></ion-text></div>
      }
    </ion-content>
  `,
  styles: `.state { text-align: center; padding: 48px; } .chips ion-chip { font-size: 12px; height: 26px; text-transform: capitalize; }`,
})
export class PlansPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected items = signal<any[]>([]);

  async ionViewWillEnter() {
    try {
      this.items.set((await this.api.get('/plans')).data.items);
    } catch (e) {
      this.ui.error(e);
    }
  }
}
