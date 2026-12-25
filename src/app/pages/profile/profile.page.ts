import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonTitle, IonToolbar } from '@ionic/angular';
import { AiService, RewardsService } from '../../core/ai.service';
import { AuthService } from '../../core/auth.service';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { PushService } from '../../core/push.service';
import { APP_NAME, APP_VERSION, COMPANY, TAGLINE } from '../../core/config';
import { initials, roleLabel } from '../../core/format';
import { logoToJpeg } from '../../core/logo-tools';

@Component({
  selector: 'app-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonButton, RouterLink],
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
          <button class="r act" (click)="editProfile()"><ion-icon name="create-outline" /><div class="grow"><div class="v">Edit name & email</div></div><ion-icon name="chevron-forward-outline" class="chev" /></button>
          <button class="r act" (click)="changePassword()"><ion-icon name="lock-closed-outline" /><div class="grow"><div class="v">Change password</div></div><ion-icon name="chevron-forward-outline" class="chev" /></button>
          @if (hasIdCard()) { <a class="r act" routerLink="/my-id-card" data-testid="pf-idcard"><ion-icon name="qr-code-outline" /><div class="grow"><div class="v">{{ isFamilyRole() ? 'Digital ID card' : 'My ID card' }}</div></div><ion-icon name="chevron-forward-outline" class="chev" /></a> }
          @if (isStaff() && auth.modules().has('PAYROLL')) { <a class="r act" routerLink="/payslips" data-testid="pf-payslips"><ion-icon name="wallet-outline" /><div class="grow"><div class="v">My payslips</div></div><ion-icon name="chevron-forward-outline" class="chev" /></a> }
          <a class="r act" routerLink="/privacy" data-testid="pf-privacy"><ion-icon name="shield-checkmark-outline" /><div class="grow"><div class="v">Privacy & my data</div></div><ion-icon name="chevron-forward-outline" class="chev" /></a>
        </section>

        @if (isSchoolAdmin()) {
          <div class="tq-section-title">School</div>
          <section class="tq-card rows">
            <div class="r logo"><img [src]="auth.logoUrl() || 'brand/logo-techqivik.png'" alt="School logo" />
              <div class="grow"><div class="k">School profile logo</div><div class="v small">{{ auth.logoUrl() ? 'Shown on the home screen, menu and report cards.' : 'No logo yet — the default logo is shown.' }}</div></div></div>
            <input #logoFile type="file" accept="image/png,image/jpeg,image/webp" hidden (change)="pickLogo($event)" />
            <button class="r act" (click)="logoFile.click()" [disabled]="logoBusy()"><ion-icon name="image-outline" /><div class="grow"><div class="v">{{ logoBusy() ? 'Saving…' : auth.logoUrl() ? 'Edit logo' : 'Upload logo' }}</div></div><ion-icon name="chevron-forward-outline" class="chev" /></button>
            @if (auth.logoUrl()) { <button class="r act del" (click)="removeLogo()" [disabled]="logoBusy()"><ion-icon name="trash-outline" /><div class="grow"><div class="v">Remove logo</div></div></button> }
          </section>
        }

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

        @if (auth.user()?.role !== 'SUPER_ADMIN') {
          <div class="tq-section-title">Notifications</div>
          <section class="tq-card rows">
            <div class="r"><ion-icon name="notifications-outline" /><div class="grow"><div class="k">Phone notifications</div><div class="v">{{ pushText() }}</div></div>
              @if (push.state() === 'off' || push.state() === 'denied') { <ion-button size="small" fill="outline" (click)="enablePush()">Turn on</ion-button> }
            </div>
            @if (push.state() === 'on') {
              <button class="r act" (click)="testPush()" [disabled]="testing()"><ion-icon name="paper-plane-outline" /><div class="grow"><div class="v">{{ testing() ? 'Sending…' : 'Send test notification' }}</div></div><ion-icon name="chevron-forward-outline" class="chev" /></button>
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
    .act { width: 100%; border: 0; background: transparent; font: inherit; color: inherit; text-align: left; cursor: pointer; }
    .act .v { color: var(--tq-blue); font-weight: 650; }
    .chev { color: #94a3b8 !important; }
    .r ion-icon { font-size: 20px; color: var(--tq-blue); background: #eef3ff; padding: 9px; border-radius: 11px; }
    .k { font-size: 12px; color: var(--tq-muted); font-weight: 600; }
    .v { font-size: 15px; font-weight: 550; margin-top: 2px; word-break: break-all; }
    .about { text-align: center; padding: 20px 16px; }
    .about img { width: 60%; max-width: 220px; }
    .app { margin-top: 10px; font-weight: 650; font-size: 14px; }
    .tag { font-size: 12.5px; color: var(--tq-muted); margin-top: 2px; }
    .signout { margin-top: 20px; }
    .logo img { width: 56px; height: 56px; border-radius: 50%; object-fit: contain; background: #fff; border: 1px solid var(--tq-border); flex: none; }
    .v.small { font-size: 13px; font-weight: 500; color: var(--tq-muted); }
    .del .v, .del ion-icon { color: #c53030 !important; } .del ion-icon { background: #fdecec !important; }
  `,
})
export class ProfilePage {
  protected isFamilyRole = computed(() => ['PARENT', 'STUDENT'].includes(this.auth.user()?.role || ''));
  protected isStaff = computed(() => ['TEACHER', 'SCHOOL_ADMIN'].includes(this.auth.user()?.role || ''));
  protected hasIdCard = computed(() => this.isFamilyRole() || this.auth.user()?.role === 'TEACHER');
  protected auth = inject(AuthService);
  private api = inject(ApiService);
  protected ai = inject(AiService);
  protected rewards = inject(RewardsService);
  protected push = inject(PushService);
  protected testing = signal(false);
  protected pushText = computed(() => ({
    on: 'On ✓ – notices, homework, fees, leave and results come to this phone',
    off: 'Off – tap “Turn on” to get school notices on this phone',
    denied: 'Blocked – allow notifications for this app in your phone Settings',
    unavailable: 'Not available in this app version (install the latest APK)',
  } as Record<string, string>)[this.push.state()]);
  /** School admins (also Principal / Correspondent) can change the school logo; teachers and parents cannot. */
  protected isSchoolAdmin = computed(() => this.auth.user()?.role === 'SCHOOL_ADMIN');
  protected logoBusy = signal(false);
  async pickLogo(ev: Event) {
    const input = ev.target as HTMLInputElement, file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try { await this.saveLogo(await logoToJpeg(file)); } catch (e) { this.ui.error(e); }
  }
  async removeLogo() {
    if (!(await this.ui.confirm('Remove logo', 'Remove the school logo? The default logo will be shown instead.', 'Remove'))) return;
    await this.saveLogo('');
  }
  private async saveLogo(logoUrl: string) {
    this.logoBusy.set(true);
    try {
      await this.api.patch('/school/profile', { logoUrl });
      await this.auth.refreshTenant();
      this.ui.toast(logoUrl ? 'School logo updated' : 'School logo removed', 'success');
    } catch (e) { this.ui.error(e); } finally { this.logoBusy.set(false); }
  }
  async enablePush() {
    const st = await this.push.start(true);
    if (st === 'denied') this.ui.toast('Notifications are blocked. Open phone Settings → Apps → Smart School AI → Notifications and allow them.', 'danger');
  }
  async testPush() {
    this.testing.set(true);
    try { this.ui.toast(await this.push.test(), 'success'); } catch (e) { this.ui.error(e); } finally { this.testing.set(false); }
  }
  protected isFamily = computed(() => ['PARENT', 'STUDENT'].includes(this.auth.user()?.role || ''));
  async editProfile() {
    const u = this.auth.user();
    const v = await this.ui.form('Edit profile', [{ name: 'name', label: 'Full name *', value: u?.name }, { name: 'email', label: 'Email *', type: 'email', value: u?.email }]);
    if (!v) return;
    if (!v['name'] || !v['email']) return this.ui.toast('Name and email are required', 'danger');
    try {
      const r = await this.api.patch('/auth/profile', { name: v['name'], email: v['email'] });
      this.auth.patchUser({ name: r.data.user.name, email: r.data.user.email });
      await this.ui.toast('Profile updated', 'success');
    } catch (e) {
      this.ui.error(e);
    }
  }

  async changePassword() {
    const v = await this.ui.form('Change password', [
      { name: 'cur', label: 'Current password', type: 'password' },
      { name: 'p1', label: 'New password (min 10 characters)', type: 'password' },
      { name: 'p2', label: 'Repeat new password', type: 'password' },
    ], 'Change');
    if (!v) return;
    if (!v['cur'] || !v['p1']) return this.ui.toast('Please fill in all fields', 'danger');
    if (v['p1'].length < 10) return this.ui.toast('New password must be at least 10 characters', 'danger');
    if (v['p1'] !== v['p2']) return this.ui.toast('The new passwords do not match', 'danger');
    try {
      await this.api.post('/auth/change-password', { currentPassword: v['cur'], newPassword: v['p1'] });
      await this.ui.toast('Password changed', 'success');
    } catch (e) {
      this.ui.error(e);
    }
  }

  ionViewWillEnter() {
    if (this.isFamily()) this.rewards.load();
  }
  private ui = inject(UiService);
  protected appName = APP_NAME;
  protected company = COMPANY;
  protected tagline = TAGLINE;
  protected version = APP_VERSION;
  protected ini = computed(() => initials(this.auth.user()?.name));
  protected role = computed(() => roleLabel(this.auth.user()?.accountRole || this.auth.user()?.role));

  async signOut() {
    if (await this.ui.confirm('Sign out?', 'You will need your email and password to sign in again.', 'Sign out')) this.auth.logout();
  }
}
