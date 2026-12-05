import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonMenuButton, IonTitle, IonToolbar,
} from '@ionic/angular';
import { AuthService } from '../../core/auth.service';
import { API_URL, APP_NAME } from '../../core/config';

@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonList, IonItem, IonLabel, IonIcon, IonButton],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>My profile</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="head">
        <div class="avatar">{{ initials() }}</div>
        <h2>{{ auth.user()?.name }}</h2>
        <p>{{ auth.user()?.email }}</p>
      </div>
      <ion-list inset>
        <ion-item><ion-icon slot="start" name="person-outline" /><ion-label><p>Role</p><h3>{{ auth.user()?.role }}</h3></ion-label></ion-item>
        <ion-item><ion-icon slot="start" name="server-outline" /><ion-label><p>Server</p><h3 class="small">{{ api }}</h3></ion-label></ion-item>
        <ion-item><ion-icon slot="start" name="school-outline" /><ion-label><p>App</p><h3>{{ appName }} · v1.0.0</h3></ion-label></ion-item>
      </ion-list>
      <div class="ion-padding">
        <ion-button expand="block" color="danger" fill="outline" (click)="auth.logout()">
          <ion-icon slot="start" name="log-out-outline" /> Sign out
        </ion-button>
      </div>
    </ion-content>
  `,
  styles: `
    .head { text-align: center; padding: 28px 16px 8px; }
    .avatar { width: 80px; height: 80px; margin: 0 auto 12px; border-radius: 50%; background: linear-gradient(135deg, #2563eb, #8b5cf6);
      color: #fff; display: grid; place-items: center; font-size: 28px; font-weight: 700; }
    h2 { margin: 0; font-weight: 700; }
    .head p { margin: 4px 0 0; color: var(--ion-color-medium); }
    .small { font-size: 12px; white-space: normal; }
  `,
})
export class ProfilePage {
  protected auth = inject(AuthService);
  protected api = API_URL;
  protected appName = APP_NAME;
  protected initials() {
    return (this.auth.user()?.name || '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  }
}
