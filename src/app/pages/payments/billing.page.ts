import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar, NavController } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { OnlinePayService } from '../../core/online-pay.service';

/** School Admin: the school's plan – renew or change it and pay online (Razorpay, to the platform). Opens even when the plan has expired. */
@Component({
  selector: 'app-billing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Plan &amp; billing</ion-title>
        @if (expired()) { <ion-buttons slot="end"><button class="out" (click)="auth.logout()">Sign out</button></ion-buttons> }</ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load().finally(() => $any($event.target).complete())"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (!d()) { <div class="tq-empty"><ion-spinner /></div> }
        @else {
          <section class="hero fx-up" [class.bad]="expired()">
            <span class="hi"><ion-icon [name]="expired() ? 'alert-circle' : 'shield-checkmark'" /></span>
            <div class="grow">
              <small>{{ d().school?.name }}</small>
              <b>{{ sub()?.plan?.name ? sub().plan.name + ' plan' : 'No plan yet' }}</b>
              <span>{{ expired() ? (sub() ? 'Ended on ' + date(sub().endDate) + '. Renew to open the school again.' : 'Choose a plan to start.') : 'Active till ' + date(sub().endDate) + ' · ' + sub().daysLeft + ' day(s) left' }}</span>
            </div>
          </section>
          @if (!d().online) { <div class="note warn">Online plan payment is not available yet. Please contact the TechQivik team to renew.</div> }
          @else if (d().mode === 'TEST') { <div class="note">Test mode: use Razorpay test UPI (success&#64;razorpay) or test cards. No real money is taken.</div> }

          <div class="tq-section-title">Plans</div>
          @for (p of d().plans; track p._id; let i = $index) {
            <section class="plan tq-card" [class.cur]="p._id === sub()?.plan?._id" [style.animation-delay]="i * 60 + 'ms'">
              <div class="ph"><b>{{ p.name }}</b>@if (p._id === sub()?.plan?._id) { <span class="tq-chip on">Current</span> }</div>
              <div class="price">{{ money(p.price) }}<small> / {{ p.billingCycle === 'MONTHLY' ? 'month' : 'year' }}</small></div>
              <div class="feat"><span><ion-icon name="people-outline" /> {{ p.maxStudents }} students</span><span><ion-icon name="git-branch-outline" /> {{ p.maxBranches }} branch{{ p.maxBranches > 1 ? 'es' : '' }}</span><span><ion-icon name="apps-outline" /> {{ p.modules }} modules</span></div>
              <button class="btn" [disabled]="!d().online || !!busy()" (click)="pay(p)">
                @if (busy() === p._id) { <ion-spinner name="crescent" /> } @else { <ion-icon name="card-outline" /> }
                {{ action(p) }}
              </button>
              @if (p._id === sub()?.plan?._id && !expired()) { <small class="sub">Paying early adds one more {{ p.billingCycle === 'MONTHLY' ? 'month' : 'year' }} after {{ date(sub().endDate) }}.</small> }
            </section>
          }

          @if (d().payments.length) {
            <div class="tq-section-title">Payments</div>
            @for (p of d().payments; track p._id) {
              <div class="pay tq-card"><div class="grow"><b>{{ p.plan }} · {{ money(p.amount) }}</b><small>{{ date(p.paidAt || p.createdAt) }}{{ p.receiptNo ? ' · ' + p.receiptNo : '' }}{{ p.validTill ? ' · till ' + date(p.validTill) : '' }}</small></div>
                <span [class]="'st ' + p.status">{{ p.status === 'PAID' ? 'Paid' : p.status === 'FAILED' ? 'Not completed' : 'Waiting' }}</span></div>
            }
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .out { border: 0; background: rgba(255,255,255,.2); color: #fff; font: inherit; font-weight: 700; padding: 8px 12px; border-radius: 10px; margin-right: 8px; }
    .hero { display: flex; gap: 12px; align-items: center; padding: 16px; border-radius: 22px; color: #fff; background: linear-gradient(135deg, #15803d, #22c55e); margin-bottom: 12px; box-shadow: 0 12px 30px rgba(22,163,74,.25); }
    .hero.bad { background: linear-gradient(135deg, #b91c1c, #f97316); box-shadow: 0 12px 30px rgba(220,38,38,.25); }
    .hi { width: 50px; height: 50px; border-radius: 16px; display: grid; place-items: center; font-size: 28px; background: rgba(255,255,255,.2); flex: none; animation: hb 2.4s ease-in-out infinite; }
    .hi ion-icon { font-size: 30px; }
    @keyframes hb { 50% { transform: scale(1.07); } }
    .grow { flex: 1; display: grid; gap: 2px; min-width: 0; } .hero small { opacity: .85; font-size: 12.5px; } .hero b { font-size: 19px; } .hero span { font-size: 13.5px; opacity: .95; }
    .note { padding: 12px 14px; border-radius: 14px; background: #eff6ff; color: #1e40af; font-size: 13px; margin-bottom: 10px; } .note.warn { background: #fffbeb; color: #92400e; }
    .plan { padding: 16px; margin-bottom: 10px; animation: fxUp .4s var(--ease-out) both; } .plan.cur { box-shadow: 0 0 0 2px var(--tq-blue), 0 10px 26px rgba(15,23,42,.08); }
    .ph { display: flex; justify-content: space-between; align-items: center; } .ph b { font-size: 16px; }
    .price { font-size: 28px; font-weight: 800; margin: 6px 0; } .price small { font-size: 13px; font-weight: 600; color: #64748b; }
    .feat { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; } .feat span { display: inline-flex; gap: 4px; align-items: center; font-size: 12.5px; background: #f1f5f9; border-radius: 99px; padding: 5px 10px; color: #334155; }
    .btn { width: 100%; height: 48px; border: 0; border-radius: 14px; color: #fff; background: var(--tq-gradient); font: inherit; font-weight: 800; font-size: 15px; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 10px 24px rgba(var(--ion-color-primary-rgb), .3); }
    .btn:disabled { opacity: .5; box-shadow: none; } ion-spinner { width: 18px; height: 18px; } .sub { display: block; color: #64748b; font-size: 12px; margin-top: 8px; }
    .pay { display: flex; gap: 10px; align-items: center; padding: 12px 14px; margin-bottom: 8px; } .pay small { color: #64748b; font-size: 12.5px; }
    .st { font-size: 11.5px; font-weight: 700; padding: 3px 8px; border-radius: 99px; } .st.PAID { color: #15803d; background: #dcfce7; } .st.CREATED { color: #b45309; background: #fef3c7; } .st.FAILED { color: #64748b; background: #f1f5f9; }
  `,
})
export class BillingPage {
  private api = inject(ApiService);
  protected auth = inject(AuthService);
  private ui = inject(UiService);
  private pay$ = inject(OnlinePayService);
  private nav = inject(NavController);
  protected d = signal<any>(null);
  protected busy = signal('');
  protected sub = computed(() => this.d()?.subscription);
  protected expired = computed(() => !this.sub() || this.sub().status !== 'ACTIVE');
  protected money = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN');
  protected date = (v: string) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  ionViewWillEnter() { this.load(); }
  async load() { try { this.d.set((await this.api.request<any>('/billing')).data); } catch (e) { this.ui.error(e); } }
  protected action(p: any) {
    const cur = this.sub()?.plan?._id, unit = p.billingCycle === 'MONTHLY' ? 'month' : 'year';
    if (p._id === cur) return this.expired() ? 'Renew now' : `Renew – add 1 ${unit}`;
    return cur && !this.expired() ? 'Switch to this plan' : 'Choose & pay';
  }
  async pay(p: any) {
    const switching = this.sub()?.plan?._id && p._id !== this.sub().plan._id && !this.expired();
    if (switching && !(await this.ui.confirm('Switch plan?', `${p.name} starts today and replaces your current plan.`, 'Continue'))) return;
    this.busy.set(p._id);
    try {
      await this.pay$.payPlan(p._id, `${p.name} plan`, async () => {
        await this.load();
        const was = !!this.auth.user()?.subscriptionExpired;
        await this.auth.renewed();
        if (was) this.nav.navigateRoot('/home');
      });
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
}
