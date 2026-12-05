import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton, IonContent, IonIcon, IonInput, IonInputPasswordToggle, IonSegment, IonSegmentButton, IonLabel, IonSpinner, IonText,
} from '@ionic/angular';
import { AuthService, Portal } from '../../core/auth.service';
import { APP_NAME } from '../../core/config';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonContent, IonSegment, IonSegmentButton, IonLabel, IonInput, IonInputPasswordToggle, IonButton, IonSpinner, IonText, IonIcon],
  template: `
    <ion-content class="ion-padding">
      <div class="wrap">
        <div class="brand">
          <div class="logo"><ion-icon name="school-outline" /></div>
          <h1>{{ appName }}</h1>
          <p>Sign in to continue</p>
        </div>

        <ion-segment [value]="portal()" (ionChange)="portal.set($any($event.detail.value))">
          <ion-segment-button value="school"><ion-label>School</ion-label></ion-segment-button>
          <ion-segment-button value="super-admin"><ion-label>Super Admin</ion-label></ion-segment-button>
        </ion-segment>
        <p class="hint">
          @if (portal() === 'school') { Admins, teachers, parents and students } @else { Platform owner only }
        </p>

        <form (ngSubmit)="submit()">
          <ion-input fill="outline" label="Email" labelPlacement="floating" type="email" inputmode="email" autocomplete="email"
            name="email" [(ngModel)]="email" required class="field">
            <ion-icon slot="start" name="mail-outline" />
          </ion-input>
          <ion-input fill="outline" label="Password" labelPlacement="floating" type="password" autocomplete="current-password"
            name="password" [(ngModel)]="password" required class="field">
            <ion-icon slot="start" name="lock-closed-outline" />
            <ion-input-password-toggle slot="end" />
          </ion-input>

          @if (error()) {
            <ion-text color="danger"><p class="error">{{ error() }}</p></ion-text>
          }

          <ion-button expand="block" type="submit" [disabled]="busy()" class="submit">
            @if (busy()) { <ion-spinner name="crescent" /> } @else { Sign in }
          </ion-button>
        </form>
      </div>
    </ion-content>
  `,
  styles: `
    .wrap { max-width: 420px; margin: 0 auto; padding-top: 8vh; }
    .brand { text-align: center; margin-bottom: 28px; }
    .logo { width: 72px; height: 72px; margin: 0 auto 14px; border-radius: 20px; background: linear-gradient(135deg, #2563eb, #8b5cf6);
      display: grid; place-items: center; color: #fff; font-size: 36px; }
    h1 { margin: 0; font-size: 24px; font-weight: 700; }
    .brand p { margin: 6px 0 0; color: var(--ion-color-medium); }
    .hint { text-align: center; font-size: 13px; color: var(--ion-color-medium); margin: 8px 0 20px; }
    .field { margin-bottom: 14px; }
    .error { margin: 0 0 10px; font-size: 14px; }
    .submit { margin-top: 8px; --border-radius: 12px; height: 48px; }
  `,
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  protected appName = APP_NAME;
  protected portal = signal<Portal>('school');
  protected busy = signal(false);
  protected error = signal('');
  protected email = '';
  protected password = '';

  async submit() {
    if (!this.email || !this.password) return this.error.set('Enter your email and password.');
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.login(this.portal(), this.email, this.password);
      this.password = '';
      await this.router.navigateByUrl(this.auth.homeUrl(), { replaceUrl: true });
    } catch (e: any) {
      this.error.set(e?.message || 'Sign in failed.');
    } finally {
      this.busy.set(false);
    }
  }
}
