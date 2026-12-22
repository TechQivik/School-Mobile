import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { OnlinePayService } from '../../core/online-pay.service';
import { copyText } from '../shared/link-text.component';

/** School settings → Online payments: the school's own Razorpay account (fee money goes straight to it). */
@Component({
  selector: 'app-payment-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonSpinner],
  template: `
    <div class="tq-section-title">Online payments (Razorpay)</div>
    <section class="tq-card box fx-up">
      @if (!s()) { <div class="tq-empty"><ion-spinner /></div> }
      @else {
        <div class="top">
          <span class="ic"><ion-icon name="card-outline" /></span>
          <div class="grow"><b>Parents pay fees in the app</b><small>UPI, card or net banking. The money goes straight to your school's Razorpay account.</small></div>
          <span [class]="'tq-chip ' + (s()!.enabled ? 'on' : 'off')">{{ s()!.enabled ? (s()!.mode === 'LIVE' ? 'On · Live' : 'On · Test') : 'Off' }}</span>
        </div>
        <label class="f"><span>Key ID</span><input placeholder="rzp_test_… or rzp_live_…" autocomplete="off" [value]="keyId()" (input)="keyId.set($any($event.target).value.trim())" /></label>
        @if (mode()) { <small class="mode" [class.live]="mode() === 'LIVE'">{{ mode() === 'LIVE' ? 'Live key – real money' : 'Test key – no real money' }}</small> }
        <label class="f"><span>Key secret</span><input type="password" autocomplete="new-password" [placeholder]="s()!.hasKeySecret ? 'Saved – type a new one only to change it' : 'Paste the Key secret'" [value]="secret()" (input)="secret.set($any($event.target).value)" /></label>
        <label class="f"><span>Webhook secret (optional)</span><input type="password" autocomplete="new-password" [placeholder]="s()!.hasWebhookSecret ? 'Saved – type a new one only to change it' : 'Secret set on the Razorpay webhook'" [value]="hook()" (input)="hook.set($any($event.target).value)" /></label>
        <div class="f"><span>Webhook URL (optional, paste in Razorpay → Webhooks)</span>
          <div class="url"><code>{{ s()!.webhookUrl }}</code><button type="button" (click)="copy()" aria-label="Copy webhook URL"><ion-icon name="copy-outline" /></button></div></div>
        <button type="button" class="sw" [class.on]="on()" (click)="on.set(!on())" [attr.aria-pressed]="on()"><i></i> Let parents pay fees online</button>
        <p class="help">Razorpay Dashboard → Account &amp; Settings → API keys → Generate key. Start with Test keys, try one payment, then switch to Live keys. The Key secret is saved encrypted and never shown again.</p>
        <button class="btn" [disabled]="busy()" (click)="save()">@if (busy()) { <ion-spinner name="crescent" /> Checking keys… } @else { Save online payment settings }</button>
      }
    </section>
  `,
  styles: `
    .box { padding: 14px; display: grid; gap: 10px; }
    .top { display: flex; gap: 10px; align-items: flex-start; } .grow { flex: 1; display: grid; } .grow small { color: #64748b; font-size: 12.5px; line-height: 1.4; }
    .ic { flex: none; width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; font-size: 21px; color: #fff; background: linear-gradient(135deg, #2563eb, #06b6d4); }
    .f { display: grid; gap: 4px; } .f > span { font-size: 12.5px; color: #475569; font-weight: 600; }
    input { height: 46px; border: 1px solid #e2e8f0; border-radius: 12px; background: #f8fafc; padding: 0 12px; font: inherit; font-size: 15px; }
    .mode { color: #1d4ed8; font-size: 12px; margin-top: -6px; } .mode.live { color: #15803d; }
    .url { display: flex; gap: 6px; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 6px 6px 6px 10px; }
    .url code { flex: 1; font-size: 11.5px; word-break: break-all; color: #334155; } .url button { border: 0; background: #eef3ff; color: var(--tq-blue); width: 36px; height: 36px; border-radius: 10px; font-size: 17px; }
    .sw { display: flex; align-items: center; gap: 10px; border: 0; background: none; font: inherit; font-weight: 700; font-size: 14.5px; padding: 4px 0; color: #0f172a; }
    .sw i { width: 44px; height: 26px; border-radius: 99px; background: #cbd5e1; position: relative; transition: background .2s; flex: none; }
    .sw i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.2); transition: transform .2s cubic-bezier(.34,1.56,.64,1); }
    .sw.on i { background: var(--tq-blue); } .sw.on i::after { transform: translateX(18px); }
    .help { color: #64748b; font-size: 12.5px; line-height: 1.5; margin: 0; }
    .btn { height: 48px; border: 0; border-radius: 14px; color: #fff; background: var(--tq-gradient); font: inherit; font-weight: 800; font-size: 15px; display: flex; align-items: center; justify-content: center; gap: 8px; }
    .btn:disabled { opacity: .6; } ion-spinner { width: 18px; height: 18px; }
  `,
})
export class PaymentSettingsComponent {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private pay = inject(OnlinePayService);
  protected s = signal<any>(null);
  protected keyId = signal(''); protected secret = signal(''); protected hook = signal(''); protected on = signal(false);
  protected busy = signal(false);
  protected mode = () => (/^rzp_live_/.test(this.keyId()) ? 'LIVE' : /^rzp_test_/.test(this.keyId()) ? 'TEST' : '');
  constructor() { this.api.get('/school/payment-settings').then((r) => this.apply(r.data.settings)).catch((e) => this.ui.error(e)); }
  private apply(x: any) { this.s.set(x); this.keyId.set(x.keyId || ''); this.secret.set(''); this.hook.set(''); this.on.set(!!x.enabled); }
  async copy() { (await copyText(this.s()?.webhookUrl || '')) ? this.ui.toast('Webhook URL copied', 'success') : this.ui.toast('Could not copy.', 'danger'); }
  async save() {
    const body: any = { enabled: this.on(), keyId: this.keyId() };
    if (this.secret().trim()) body.keySecret = this.secret().trim();
    if (this.hook().trim()) body.webhookSecret = this.hook().trim();
    this.busy.set(true);
    try {
      const r = await this.api.put('/school/payment-settings', body);
      this.apply(r.data.settings); this.pay.forgetAvailability();
      this.ui.toast(r.message || 'Saved', 'success');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
