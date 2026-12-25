import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { FilesService } from '../../core/files.service';
import { UiService } from '../../core/ui.service';

const STATUS: Record<string, string> = { OPEN: 'Sent', IN_PROGRESS: 'In progress', DONE: 'Done', REJECTED: 'Not possible' };

/**
 * DPDP Act 2023.
 *  /consent  – parent accepts the school's privacy notice (shown once, and again when the notice changes).
 *  /privacy  – read the notice, download a copy of my data, ask to correct / delete, withdraw consent.
 */
@Component({
  selector: 'app-privacy',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonSpinner, FormsModule],
  template: `
    <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
      @if (!gate()) { <ion-buttons slot="start"><ion-back-button defaultHref="/profile" /></ion-buttons> }
      <ion-title>{{ gate() ? 'Privacy & consent' : 'Privacy & my data' }}</ion-title>
    </ion-toolbar></ion-header>
    <ion-content>
      <div class="tq-page">
        @if (loading()) { <div class="center"><ion-spinner /></div> }
        @else {
          @if (gate()) {
            <div class="hero"><div class="ic">🔒</div><h2>Your child's data is safe</h2><p>Please read how the school uses your family's data and give your consent to continue (Digital Personal Data Protection Act, 2023).</p></div>
          }
          <div class="policy tq-card" data-testid="policy">{{ text() }}</div>
          @if (gate()) {
            <label class="agree"><input type="checkbox" [(ngModel)]="agree" data-testid="consent-agree" /> I am the parent / guardian and I agree to the use of my and my child's data for the purposes above.</label>
            @if (err()) { <div class="err">{{ err() }}</div> }
            <button class="btn" [disabled]="!agree || busy()" (click)="accept()" data-testid="consent-accept">{{ busy() ? 'Saving…' : 'I agree – continue' }}</button>
            <button class="link" (click)="logout()">Not now – log out</button>
          } @else {
            @if (acceptedAt()) { <p class="muted">You accepted version {{ version() }} on {{ fmt(acceptedAt()) }}.</p> }
            @if (family()) {
              <div class="tq-section-title">Your rights</div>
              <button class="act tq-card" (click)="download()" data-testid="my-data"><b>⬇ Download a copy of my data</b><small>Children's details, attendance, fees and marks (file)</small></button>
              <button class="act tq-card" (click)="request('CORRECTION')"><b>✏️ Ask to correct data</b><small>Wrong name, date of birth, phone…</small></button>
              <button class="act tq-card" (click)="request('DELETION')"><b>🗑 Ask to delete data</b><small>The school keeps only what the law requires</small></button>
              <button class="act tq-card red" (click)="withdraw()"><b>Withdraw consent</b><small>The school will contact you</small></button>
              @if (requests().length) {
                <div class="tq-section-title">My requests</div>
                @for (r of requests(); track r._id) {
                  <div class="req tq-card"><b>{{ r.type === 'EXPORT' ? 'Copy downloaded' : r.type === 'DELETION' ? 'Deletion' : 'Correction' }}</b><span [class]="'s ' + r.status">{{ status[r.status] }}</span>
                    <small>{{ fmt(r.createdAt) }}{{ r.details && r.type !== 'EXPORT' ? ' · ' + r.details : '' }}</small>@if (r.response) { <small class="resp">School: {{ r.response }}</small> }</div>
                }
              }
            }
          }
        }
      </div>
    </ion-content>
  `,
  styles: [`
    .hero { text-align: center; padding: 6px 10px 12px; } .hero .ic { font-size: 40px; } .hero h2 { margin: 6px 0; font-size: 20px; } .hero p { color: #64748b; font-size: 13.5px; margin: 0; }
    .policy { white-space: pre-wrap; font-size: 13px; line-height: 1.55; padding: 14px; max-height: 46vh; overflow: auto; }
    .agree { display: flex; gap: 10px; align-items: flex-start; font-size: 13.5px; margin: 14px 2px; line-height: 1.45; } .agree input { width: 22px; height: 22px; flex: none; margin-top: 1px; }
    .btn { width: 100%; height: 48px; border: 0; border-radius: 14px; background: var(--tq-primary, #1447e6); color: #fff; font-weight: 800; font-size: 15px; } .btn:disabled { opacity: .5; }
    .link { width: 100%; background: none; border: 0; color: #64748b; padding: 14px; font-weight: 600; }
    .act { width: 100%; text-align: left; padding: 13px 14px; margin-bottom: 8px; display: grid; gap: 2px; border: 0; background: #fff; } .act b { font-size: 14px; } .act small { color: #64748b; font-size: 12px; }
    .act.red b { color: #b91c1c; }
    .req { padding: 11px 13px; margin-bottom: 7px; display: grid; grid-template-columns: 1fr auto; gap: 2px; } .req small { grid-column: 1 / -1; color: #64748b; font-size: 12px; } .resp { color: #0f172a !important; }
    .s { font-size: 11.5px; font-weight: 700; border-radius: 999px; padding: 2px 9px; background: #e0e7ff; color: #3730a3; } .s.DONE { background: #dcfce7; color: #15803d; } .s.REJECTED { background: #fee2e2; color: #b91c1c; }
    .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
    .muted { color: #64748b; font-size: 12.5px; } .center { display: grid; place-items: center; padding: 30px; }
  `],
})
export class PrivacyPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private files = inject(FilesService);
  private ui = inject(UiService);
  private router = inject(Router);
  protected status = STATUS;
  protected gate = signal(this.router.url.startsWith('/consent'));
  protected family = computed(() => ['PARENT', 'STUDENT'].includes(this.auth.user()?.role || ''));
  protected loading = signal(true);
  protected busy = signal(false);
  protected err = signal('');
  protected text = signal('');
  protected version = signal('');
  protected acceptedAt = signal<string | null>(null);
  protected requests = signal<any[]>([]);
  protected agree = false;
  protected fmt = (d: any) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  async ionViewWillEnter() {
    this.gate.set(this.router.url.startsWith('/consent'));
    try {
      const c = (await this.api.get('/school/privacy/consent')).data;
      this.text.set(c.text); this.version.set(c.version); this.acceptedAt.set(c.acceptedAt);
      if (this.gate() && !c.required) { this.router.navigateByUrl('/home', { replaceUrl: true }); return; }
      if (!this.gate() && this.family()) this.loadRequests();
    } catch (e: any) { this.err.set(e?.message || 'Could not load the privacy notice.'); }
    finally { this.loading.set(false); }
  }
  private loadRequests() { this.api.get('/school/privacy/requests').then((r) => this.requests.set(r.data.items || [])).catch(() => {}); }
  async accept() {
    this.busy.set(true); this.err.set('');
    try {
      await this.api.post('/school/privacy/consent', { accepted: true, channel: 'APP' });
      try { sessionStorage.setItem('tq-consent-ok', this.version()); } catch { /* */ }
      this.router.navigateByUrl('/home', { replaceUrl: true });
    } catch (e: any) { this.err.set(e?.message || 'Could not save. Try again.'); }
    finally { this.busy.set(false); }
  }
  async logout() { await this.auth.logout(); this.router.navigateByUrl('/login', { replaceUrl: true }); }
  async download() {
    try { const name = await this.files.downloadAndOpen('/school/privacy/my-data', 'my-school-data.json', 'My school data'); this.ui.toast(`Saved ${name}`, 'success'); this.loadRequests(); }
    catch (e) { this.ui.error(e); }
  }
  async request(type: 'CORRECTION' | 'DELETION') {
    const r = await this.ui.prompt(type === 'CORRECTION' ? 'Correct my data' : 'Delete my data', type === 'CORRECTION' ? 'What is wrong and what is correct?' : 'What should be deleted?', 'The school will reply in the app.');
    if (!r?.trim()) return;
    try { const res = await this.api.post('/school/privacy/requests', { type, details: r.trim() }); this.ui.toast(res.message, 'success'); this.loadRequests(); }
    catch (e) { this.ui.error(e); }
  }
  async withdraw() {
    if (!(await this.ui.confirm('Withdraw consent', 'The school will contact you about your data. Some records must be kept by law. You will be asked to accept again to use the app.', 'Withdraw'))) return;
    try { const r = await this.api.post('/school/privacy/withdraw', {}); await this.ui.alert('Consent withdrawn', r.message); try { sessionStorage.removeItem('tq-consent-ok'); } catch { /* */ } this.router.navigateByUrl('/consent', { replaceUrl: true }); }
    catch (e) { this.ui.error(e); }
  }
}
