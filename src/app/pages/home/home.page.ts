import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { AuthService } from '../../core/auth.service';
import { visibleModules } from '../../core/modules';

@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonText, IonRefresher, IonRefresherContent],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Home</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>

      <div class="hello">
        <h2>{{ greeting() }}, {{ firstName() }} 👋</h2>
        <p>What would you like to do today?</p>
      </div>

      @if (tiles().length) {
        <div class="grid">
          @for (t of tiles(); track t.url) {
            <a class="tile" [routerLink]="t.url">
              <div class="icon" [style.background]="t.bg"><ion-icon [name]="t.icon" /></div>
              <span>{{ t.title }}</span>
            </a>
          }
        </div>
      } @else {
        <ion-text color="medium">
          <p class="empty">No modules are available for your account yet. Ask your school admin to check the subscription plan.</p>
        </ion-text>
      }
    </ion-content>
  `,
  styles: `
    .hello h2 { margin: 4px 0 4px; font-size: 22px; font-weight: 700; }
    .hello p { margin: 0 0 20px; color: var(--ion-color-medium); }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 12px; }
    .tile { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 16px 8px; background: var(--ion-card-background, #fff);
      border-radius: 16px; text-decoration: none; color: var(--ion-text-color); box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08); text-align: center; }
    .tile span { font-size: 13px; font-weight: 500; }
    .icon { width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; color: #fff; font-size: 24px; }
    .empty { text-align: center; margin-top: 40px; }
  `,
})
export class HomePage {
  private auth = inject(AuthService);
  private colors = ['#2563eb', '#16a34a', '#8b5cf6', '#f59e0b', '#0ea5e9', '#ec4899', '#14b8a6', '#ef4444'];

  protected firstName = computed(() => (this.auth.user()?.name || '').split(' ')[0]);
  protected greeting = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  });

  protected tiles = computed(() => {
    const u = this.auth.user();
    const ents = this.auth.modules();
    const list: { title: string; url: string; icon: string }[] = [];
    if (u && (u.role === 'SCHOOL_ADMIN' || u.role === 'TEACHER') && ents.has('STUDENT_ATTENDANCE')) {
      list.push({ title: 'Attendance', url: '/attendance', icon: 'checkmark-done-outline' });
    }
    for (const m of visibleModules(u?.role, ents)) list.push({ title: m.title, url: `/m/${m.key}`, icon: m.icon });
    return list.map((t, i) => ({ ...t, bg: this.colors[i % this.colors.length] }));
  });

  async refresh(ev: CustomEvent) {
    await this.auth.loadModules();
    (ev.target as HTMLIonRefresherElement).complete();
  }
}
