import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { OnlinePayService } from '../../core/online-pay.service';

/** Sheet shown while a payment is open in the browser, then a success / not-completed screen. */
@Component({
  selector: 'app-pay-overlay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonSpinner],
  template: `
    @if (pay.state(); as s) {
      <div class="scrim" (click)="s.phase !== 'waiting' && pay.close()"></div>
      <section class="sheet" role="dialog" [attr.aria-label]="s.phase === 'paid' ? 'Payment successful' : 'Online payment'">
        <div class="grab"></div>
        @if (s.phase === 'waiting') {
          <div class="ring"><ion-spinner name="crescent" /><ion-icon name="card-outline" /></div>
          <h2>Complete the payment</h2>
          <p class="amt">{{ money(s.amount) }}</p>
          <p class="t">{{ s.title }}</p>
          <p class="hint">Razorpay opened in your browser. Pay with UPI, card or net banking, then come back here – this screen updates by itself.</p>
          <button class="btn go" (click)="pay.check()"><ion-icon name="refresh-outline" /> I have paid – check now</button>
          <button class="btn alt" (click)="pay.openPage()"><ion-icon name="open-outline" /> Open the payment page again</button>
          <button class="link" (click)="pay.close()">Close</button>
        } @else if (s.phase === 'paid') {
          <div class="ok"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg></div>
          <h2>Payment successful</h2>
          <p class="amt">{{ money(s.amount) }}</p>
          <p class="t">{{ s.title }}</p>
          <div class="rows">
            @if (s.receiptNo) { <div><span>Receipt</span><b>{{ s.receiptNo }}</b></div> }
            @if (s.method) { <div><span>Paid by</span><b>{{ s.method.toUpperCase() }}</b></div> }
            @if (s.validTill) { <div><span>Plan active till</span><b>{{ date(s.validTill) }}</b></div> }
          </div>
          <button class="btn go" (click)="pay.close()">Done</button>
        } @else {
          <div class="bad"><ion-icon name="alert-circle" /></div>
          <h2>Payment not completed</h2>
          <p class="hint">No money was taken from this attempt. You can try again.</p>
          <button class="btn go" (click)="pay.close()">OK</button>
        }
      </section>
    }
  `,
  styles: `
    .scrim { position: fixed; inset: 0; z-index: 60; background: rgba(15,23,42,.5); backdrop-filter: blur(3px); animation: f .2s ease; }
    .sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 61; background: #fff; border-radius: 28px 28px 0 0; padding: 10px 22px calc(22px + env(safe-area-inset-bottom));
      text-align: center; box-shadow: 0 -20px 50px rgba(15,23,42,.3); animation: up .35s cubic-bezier(.2,.8,.2,1); }
    @keyframes up { from { transform: translateY(100%); } } @keyframes f { from { opacity: 0; } }
    .grab { width: 42px; height: 5px; border-radius: 99px; background: #e2e8f0; margin: 0 auto 16px; }
    h2 { margin: 6px 0 2px; font-size: 20px; } .amt { font-size: 30px; font-weight: 800; margin: 4px 0; color: #0f172a; } .t { color: #475569; margin: 0 0 10px; font-size: 14px; }
    .hint { color: #64748b; font-size: 13.5px; line-height: 1.5; margin: 0 0 16px; }
    .ring { position: relative; width: 74px; height: 74px; margin: 4px auto 6px; display: grid; place-items: center; }
    .ring ion-spinner { position: absolute; inset: 0; width: 74px; height: 74px; color: var(--tq-blue); } .ring ion-icon { font-size: 30px; color: var(--tq-blue); }
    .btn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 50px; border: 0; border-radius: 16px; font: inherit; font-weight: 800; font-size: 15px; margin-top: 10px; }
    .btn.go { color: #fff; background: var(--tq-gradient); box-shadow: 0 10px 24px rgba(var(--ion-color-primary-rgb), .3); } .btn.alt { background: #eef3ff; color: var(--tq-blue); }
    .link { border: 0; background: none; color: #64748b; font: inherit; font-weight: 600; margin-top: 12px; padding: 8px; }
    .ok svg { width: 84px; height: 84px; margin: 4px auto 6px; display: block; }
    .ok circle { fill: #dcfce7; stroke: #16a34a; stroke-width: 2; stroke-dasharray: 151; stroke-dashoffset: 151; animation: draw .6s ease forwards; }
    .ok path { fill: none; stroke: #16a34a; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 40; stroke-dashoffset: 40; animation: draw .4s .45s ease forwards; }
    @keyframes draw { to { stroke-dashoffset: 0; } }
    .bad ion-icon { font-size: 70px; color: #f59e0b; }
    .rows { background: #f8fafc; border-radius: 16px; padding: 4px 14px; margin: 8px 0 4px; text-align: left; }
    .rows div { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #eef2f7; font-size: 14px; } .rows div:last-child { border: 0; } .rows span { color: #64748b; }
  `,
})
export class PayOverlayComponent {
  protected pay = inject(OnlinePayService);
  protected money = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  protected date = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
