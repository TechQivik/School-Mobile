import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSkeletonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { chipClass, greeting, initials, tint, todayLabel } from '../../core/format';

@Component({
  selector: 'app-admin-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonRefresher, IonRefresherContent, IonIcon, IonSkeletonText],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Dashboard</ion-title>
        <ion-buttons slot="end"><a class="me" routerLink="/profile" aria-label="My profile">{{ userInitials() }}</a></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        <section class="tq-hero">
          <div class="date">{{ today }}</div>
          <h2>{{ hello }}, {{ name }}</h2>
          <span class="role">Super Admin · Platform owner</span>
        </section>

        <div class="stats">
          @for (s of cards(); track s.label) {
            <a class="stat tq-card" [routerLink]="s.url">
              <div class="sico" [style.background]="s.bg" [style.color]="s.fg"><ion-icon [name]="s.icon" /></div>
              <div class="val">@if (loaded()) { {{ s.value }} } @else { <ion-skeleton-text animated style="width: 40px; height: 24px" /> }</div>
              <div class="lbl">{{ s.label }}</div>
            </a>
          }
        </div>

        <div class="tq-section-title">Recent schools <a routerLink="/admin/schools" class="all">View all</a></div>
        <div class="tq-card list">
          @for (s of recent(); track s._id) {
            <div class="item">
              <div class="tq-avatar" [style.background]="tone(s.name).bg" [style.color]="tone(s.name).fg">{{ ini(s.name) }}</div>
              <div class="grow">
                <div class="t">{{ s.name }}</div>
                <div class="st">{{ s.code }}{{ s.city ? ' · ' + s.city : '' }}</div>
              </div>
              <span [class]="'tq-chip ' + chip(s.status)">{{ s.status }}</span>
            </div>
          } @empty {
            <div class="none">{{ loaded() ? 'No schools yet.' : 'Loading…' }}</div>
          }
        </div>
      </div>
    </ion-content>
  `,
  styles: `
    .me { width: 34px; height: 34px; margin-right: 10px; border-radius: 10px; display: grid; place-items: center; font-size: 13px; font-weight: 700;
      color: #fff; text-decoration: none; background: rgba(255, 255, 255, 0.18); border: 1px solid rgba(255, 255, 255, 0.3); }
    .date { font-size: 13px; opacity: 0.85; }
    .tq-hero h2 { margin: 6px 0 12px; font-size: 24px; font-weight: 750; letter-spacing: -0.5px; }
    .role { display: inline-block; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 650; background: rgba(255, 255, 255, 0.18); }
    .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 14px; }
    .stat { padding: 14px; text-decoration: none; color: var(--tq-text); }
    .sico { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; font-size: 20px; margin-bottom: 10px; }
    .val { font-size: 26px; font-weight: 750; letter-spacing: -0.6px; min-height: 32px; }
    .lbl { font-size: 13px; color: var(--tq-muted); font-weight: 500; }
    .all { font-size: 13px; text-transform: none; letter-spacing: 0; color: var(--tq-blue); text-decoration: none; font-weight: 600; }
    .list { overflow: hidden; }
    .item { display: flex; align-items: center; gap: 12px; padding: 12px 14px; }
    .item + .item { border-top: 1px solid var(--tq-border); }
    .grow { flex: 1; min-width: 0; }
    .t { font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .st { font-size: 13px; color: var(--tq-muted); margin-top: 2px; }
    .none { padding: 18px; text-align: center; color: var(--tq-muted); font-size: 14px; }
  `,
})
export class AdminDashboardPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private auth = inject(AuthService);
  protected name = this.auth.user()?.name?.split(' ')[0] || 'Admin';
  protected userInitials = computed(() => initials(this.auth.user()?.name));
  protected hello = greeting();
  protected today = todayLabel();
  protected stats = signal({ schools: 0, active: 0, plans: 0, subs: 0 });
  protected recent = signal<any[]>([]);
  protected loaded = signal(false);
  protected chip = chipClass;
  protected ini = initials;
  protected tone = tint;

  protected cards = computed(() => {
    const s = this.stats();
    return [
      { label: 'Total schools', value: s.schools, icon: 'business-outline', url: '/admin/schools', bg: '#e8efff', fg: '#1447e6' },
      { label: 'Active schools', value: s.active, icon: 'shield-checkmark-outline', url: '/admin/schools', bg: '#e8f8ee', fg: '#15803d' },
      { label: 'Plans', value: s.plans, icon: 'pricetags-outline', url: '/admin/plans', bg: '#f3ecff', fg: '#7c3aed' },
      { label: 'Subscriptions', value: s.subs, icon: 'card-outline', url: '/admin/subscriptions', bg: '#e6f7ff', fg: '#0284c7' },
    ];
  });

  ionViewWillEnter() {
    this.load();
  }

  async load() {
    // Show the last numbers instantly, then refresh.
    const all0 = this.api.peek('/schools', { limit: 5 }), act0 = this.api.peek('/schools', { status: 'ACTIVE', limit: 1 }), pl0 = this.api.peek('/plans'), su0 = this.api.peek('/subscriptions');
    if (all0 && act0 && pl0 && su0) {
      this.recent.set(all0.data.items);
      this.stats.set({ schools: all0.data.pagination.total, active: act0.data.pagination.total, plans: pl0.data.items.length, subs: su0.data.items.length });
      this.loaded.set(true);
    }
    try {
      const [all, active, plans, subs] = await Promise.all([
        this.api.get('/schools', { limit: 5 }),
        this.api.get('/schools', { status: 'ACTIVE', limit: 1 }),
        this.api.get('/plans'),
        this.api.get('/subscriptions'),
      ]);
      this.recent.set(all.data.items);
      this.stats.set({ schools: all.data.pagination.total, active: active.data.pagination.total, plans: plans.data.items.length, subs: subs.data.items.length });
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loaded.set(true);
    }
  }

  async refresh(ev: CustomEvent) {
    await this.load();
    (ev.target as HTMLIonRefresherElement).complete();
  }
}
