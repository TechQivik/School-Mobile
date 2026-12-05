import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBadge, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton,
  IonRefresher, IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';

@Component({
  selector: 'app-admin-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonRefresher, IonRefresherContent, IonIcon,
    IonList, IonListHeader, IonItem, IonLabel, IonBadge],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Dashboard</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>
      <h2 class="hello">Hello, {{ name }} 👋</h2>

      <div class="stats">
        <a class="stat" routerLink="/admin/schools"><ion-icon name="business-outline" class="i1" /><b>{{ stats().schools }}</b><span>Schools</span></a>
        <a class="stat" routerLink="/admin/schools"><ion-icon name="shield-checkmark-outline" class="i2" /><b>{{ stats().active }}</b><span>Active</span></a>
        <a class="stat" routerLink="/admin/plans"><ion-icon name="pricetags-outline" class="i3" /><b>{{ stats().plans }}</b><span>Plans</span></a>
        <a class="stat" routerLink="/admin/subscriptions"><ion-icon name="card-outline" class="i4" /><b>{{ stats().subs }}</b><span>Subscriptions</span></a>
      </div>

      <ion-list>
        <ion-list-header>Recent schools</ion-list-header>
        @for (s of recent(); track s._id) {
          <ion-item>
            <ion-label><h3>{{ s.name }}</h3><p>{{ s.code }}{{ s.city ? ' · ' + s.city : '' }}</p></ion-label>
            <ion-badge slot="end" [color]="s.status === 'ACTIVE' ? 'success' : s.status === 'SUSPENDED' ? 'danger' : 'warning'">{{ s.status }}</ion-badge>
          </ion-item>
        } @empty {
          <ion-item><ion-label color="medium">No schools yet.</ion-label></ion-item>
        }
      </ion-list>
    </ion-content>
  `,
  styles: `
    .hello { margin: 4px 0 16px; font-weight: 700; }
    .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
    .stat { display: flex; flex-direction: column; gap: 4px; padding: 16px; border-radius: 16px; background: var(--ion-card-background, #fff);
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08); text-decoration: none; color: var(--ion-text-color); }
    .stat ion-icon { font-size: 24px; }
    .stat b { font-size: 26px; }
    .stat span { font-size: 13px; color: var(--ion-color-medium); }
    .i1 { color: #2563eb; } .i2 { color: #16a34a; } .i3 { color: #8b5cf6; } .i4 { color: #f59e0b; }
  `,
})
export class AdminDashboardPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected name = inject(AuthService).user()?.name?.split(' ')[0] || 'Admin';
  protected stats = signal({ schools: 0, active: 0, plans: 0, subs: 0 });
  protected recent = signal<any[]>([]);

  ionViewWillEnter() {
    this.load();
  }

  async load() {
    try {
      const [all, active, plans, subs] = await Promise.all([
        this.api.get('/schools', { limit: 5 }),
        this.api.get('/schools', { status: 'ACTIVE', limit: 1 }),
        this.api.get('/plans'),
        this.api.get('/subscriptions'),
      ]);
      this.recent.set(all.data.items);
      this.stats.set({
        schools: all.data.pagination.total,
        active: active.data.pagination.total,
        plans: plans.data.items.length,
        subs: subs.data.items.length,
      });
    } catch (e) {
      this.ui.error(e);
    }
  }

  async refresh(ev: CustomEvent) {
    await this.load();
    (ev.target as HTMLIonRefresherElement).complete();
  }
}
