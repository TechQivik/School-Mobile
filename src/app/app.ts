import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import {
  IonApp, IonContent, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonMenu, IonMenuToggle,
  IonNote, IonRouterOutlet, IonSplitPane,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import * as icons from './icons';
import { AuthService } from './core/auth.service';
import { visibleModules } from './core/modules';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonApp, IonSplitPane, IonMenu, IonContent, IonList, IonListHeader, IonNote, IonMenuToggle, IonItem, IonIcon, IonLabel, IonRouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <ion-app>
      <ion-split-pane contentId="main" when="lg">
        <ion-menu contentId="main" type="overlay" [disabled]="!auth.user()">
          <ion-content>
            <div class="menu-head">
              <div class="menu-logo">SS</div>
              <div>
                <div class="menu-name">{{ auth.user()?.name }}</div>
                <ion-note>{{ roleLabel() }}</ion-note>
              </div>
            </div>
            <ion-list lines="none">
              @for (p of links(); track p.url) {
                <ion-menu-toggle [autoHide]="false">
                  <ion-item [routerLink]="p.url" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" detail="false" button>
                    <ion-icon slot="start" [name]="p.icon" />
                    <ion-label>{{ p.title }}</ion-label>
                  </ion-item>
                </ion-menu-toggle>
              }
              <ion-list-header>Account</ion-list-header>
              <ion-menu-toggle [autoHide]="false">
                <ion-item routerLink="/profile" routerLinkActive="active" detail="false" button>
                  <ion-icon slot="start" name="person-circle-outline" />
                  <ion-label>My profile</ion-label>
                </ion-item>
                <ion-item button detail="false" (click)="auth.logout()">
                  <ion-icon slot="start" name="log-out-outline" color="danger" />
                  <ion-label color="danger">Sign out</ion-label>
                </ion-item>
              </ion-menu-toggle>
            </ion-list>
          </ion-content>
        </ion-menu>
        <ion-router-outlet id="main" />
      </ion-split-pane>
    </ion-app>
  `,
  styles: `
    .menu-head { display: flex; gap: 12px; align-items: center; padding: 28px 16px 16px; }
    .menu-logo { width: 44px; height: 44px; border-radius: 12px; background: var(--ion-color-primary); color: #fff; display: grid; place-items: center; font-weight: 700; }
    .menu-name { font-weight: 600; }
    ion-item.active { --background: rgba(37, 99, 235, 0.1); --color: var(--ion-color-primary); }
    ion-item.active ion-icon { color: var(--ion-color-primary); }
    ion-item { --border-radius: 10px; margin: 2px 8px; }
  `,
})
export class App {
  protected auth = inject(AuthService);

  constructor() {
    addIcons(icons);
  }

  protected roleLabel = computed(() => (this.auth.user()?.role || '').replace('_', ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()));

  protected links = computed(() => {
    const u = this.auth.user();
    if (!u) return [];
    if (u.role === 'SUPER_ADMIN') {
      return [
        { title: 'Dashboard', url: '/admin', icon: 'speedometer-outline' },
        { title: 'Schools', url: '/admin/schools', icon: 'business-outline' },
        { title: 'Plans', url: '/admin/plans', icon: 'pricetags-outline' },
        { title: 'Subscriptions', url: '/admin/subscriptions', icon: 'card-outline' },
      ];
    }
    const list = [{ title: 'Home', url: '/home', icon: 'home-outline' }];
    const ents = this.auth.modules();
    if ((u.role === 'SCHOOL_ADMIN' || u.role === 'TEACHER') && ents.has('STUDENT_ATTENDANCE')) list.push({ title: 'Attendance', url: '/attendance', icon: 'checkmark-done-outline' });
    for (const m of visibleModules(u.role, ents)) list.push({ title: m.title, url: `/m/${m.key}`, icon: m.icon });
    return list;
  });
}
