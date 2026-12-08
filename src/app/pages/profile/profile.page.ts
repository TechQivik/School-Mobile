import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonMenuButton, IonTitle, IonToolbar } from '@ionic/angular';
import { FamilyTabsComponent } from '../family/family-tabs.component';
import { AiService, RewardsService } from '../../core/ai.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { APP_NAME, APP_VERSION, COMPANY, TAGLINE } from '../../core/config';
import { initials, roleLabel } from '../../core/format';

@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonButton, IonFooter, FamilyTabsComponent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>My profile</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="cover"></div>
      <div class="tq-page body">
        <section class="tq-card head">
          <div class="avatar">{{ ini() }}</div>
          <h2>{{ auth.user()?.name }}</h2>
          <p>{{ auth.user()?.email }}</p>
          <span class="tq-chip info">{{ role() }}</span>
        </section>

        <div class="tq-section-title">Account</div>
        <section class="tq-card rows">
          <div class="r"><ion-icon name="person-outline" /><div><div class="k">Full name</div><div class="v">{{ auth.user()?.name }}</div></div></div>
          <div class="r"><ion-icon name="mail-outline" /><div><div class="k">Email</div><div class="v">{{ auth.user()?.email }}</div></div></div>
          <div class="r"><ion-icon name="shield-checkmark-outline" /><div><div class="k">Role</div><div class="v">{{ role() }}</div></div></div>
        </section>

        @if (isFamily()) {
          <div class="tq-section-title">Learning</div>
          <section class="tq-card rows">
            <div class="r"><ion-icon name="star-outline" /><div><div class="k">Points</div><div class="v">{{ rewards.points() }} · {{ rewards.streak() }} day streak</div></div></div>
            @if (ai.enabled()) {
              <div class="r"><ion-icon name="language-outline" /><div class="grow"><div class="k">Qivi AI language</div><div class="v">{{ ai.lang() === 'ta' ? 'தமிழ் (Tamil)' : 'English' }}</div></div>
                <ion-button size="small" fill="outline" (click)="ai.setLang(ai.lang() === 'ta' ? 'en' : 'ta')">Change</ion-button></div>
            }
          </section>
        }

        <div class="tq-section-title">About</div>
        <section class="tq-card about">
          <img src="brand/logo-techqivik.png" [alt]="company + ' logo'" />
          <div class="app">{{ appName }} · v{{ version }}</div>
          <div class="tag">{{ tagline }}</div>
        </section>

        <ion-button class="tq-btn signout" expand="block" color="danger" fill="outline" (click)="signOut()">
          <ion-icon slot="start" name="log-out-outline" /> Sign out
        </ion-button>
      </div>
    </ion-content>
    @if (isFamily()) { <ion-footer class="ion-no-border fx-foot"><app-family-tabs /></ion-footer> }
  `,
  styles: `
    .cover { height: 90px; background: var(--tq-gradient); }
    .body { margin-top: -70px; }
    .head { text-align: center; padding: 22px 16px 18px; }
    .avatar { width: 84px; height: 84px; margin: 0 auto 12px; border-radius: 26px; background: var(--tq-gradient); color: #fff; display: grid; place-items: center;
      font-size: 28px; font-weight: 750; box-shadow: 0 10px 24px rgba(20, 71, 230, 0.3); border: 4px solid #fff; }
    h2 { margin: 0; font-size: 20px; font-weight: 750; letter-spacing: -0.3px; }
    .head p { margin: 4px 0 12px; color: var(--tq-muted); font-size: 14px; word-break: break-all; }
    .rows { padding: 4px 16px; }
    .r { display: flex; gap: 14px; align-items: center; padding: 13px 0; }
    .r + .r { border-top: 1px solid var(--tq-border); }
    .grow { flex: 1; }
    .r ion-icon { font-size: 20px; color: var(--tq-blue); background: #eef3ff; padding: 9px; border-radius: 11px; }
    .k { font-size: 12px; color: var(--tq-muted); font-weight: 600; }
    .v { font-size: 15px; font-weight: 550; margin-top: 2px; word-break: break-all; }
    .about { text-align: center; padding: 20px 16px; }
    .about img { width: 60%; max-width: 220px; }
    .app { margin-top: 10px; font-weight: 650; font-size: 14px; }
    .tag { font-size: 12.5px; color: var(--tq-muted); margin-top: 2px; }
    .signout { margin-top: 20px; }
  `,
})
export class ProfilePage {
  protected auth = inject(AuthService);
  protected ai = inject(AiService);
  protected rewards = inject(RewardsService);
  protected isFamily = computed(() => ['PARENT', 'STUDENT'].includes(this.auth.user()?.role || ''));
  ionViewWillEnter() {
    if (this.isFamily()) this.rewards.load();
  }
  private ui = inject(UiService);
  protected appName = APP_NAME;
  protected company = COMPANY;
  protected tagline = TAGLINE;
  protected version = APP_VERSION;
  protected ini = computed(() => initials(this.auth.user()?.name));
  protected role = computed(() => roleLabel(this.auth.user()?.role));

  async signOut() {
    if (await this.ui.confirm('Sign out?', 'You will need your email and password to sign in again.', 'Sign out')) this.auth.logout();
  }
}
