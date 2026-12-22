import { ONLINE_PAYMENTS } from './features';
import { Injectable, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { ApiService } from './api.service';

export type PayKind = 'FEE' | 'SUBSCRIPTION';
export interface PayState {
  kind: PayKind; paymentId: string; url: string; amount: number; title: string;
  phase: 'waiting' | 'paid' | 'failed'; receiptNo?: string; validTill?: string; method?: string;
}

/**
 * Online payment from the app (Razorpay, see backend controllers/payments.controller.js).
 * The app asks our API for a Razorpay payment page, opens it in the phone's browser (UPI apps work there),
 * then checks with our API until it is paid: when the parent comes back to the app, every few seconds, or on "Check now".
 */
@Injectable({ providedIn: 'root' })
export class OnlinePayService {
  private api = inject(ApiService);
  readonly state = signal<PayState | null>(null);
  /** Called once when a payment is confirmed (the screen that started it reloads its data). */
  private onPaid: ((s: PayState) => void) | null = null;
  private timer: any = null;
  private until = 0;
  private listening = false;

  /** Is online fee payment switched on for this school? (cached for a few minutes) */
  private availCache: { at: number; on: boolean; mode: string } | null = null;
  async feesAvailable(): Promise<{ on: boolean; mode: string }> {
    if (!ONLINE_PAYMENTS) return { on: false, mode: '' };
    if (this.availCache && Date.now() - this.availCache.at < 5 * 60_000) return this.availCache;
    try {
      const d = (await this.api.get('/school/online-payments/available')).data;
      this.availCache = { at: Date.now(), on: !!d.enabled, mode: d.mode || '' };
    } catch { this.availCache = { at: Date.now(), on: false, mode: '' }; }
    return this.availCache;
  }
  forgetAvailability() { this.availCache = null; }

  async payFee(invoiceId: string, amount: number, title: string, onPaid?: (s: PayState) => void) {
    const r = await this.api.post(`/school/fee-invoices/${invoiceId}/pay-link`, { amount });
    this.begin({ kind: 'FEE', paymentId: r.data.paymentId, url: r.data.url, amount: r.data.amount ?? amount, title, phase: 'waiting' }, onPaid);
  }
  async payPlan(planId: string, title: string, onPaid?: (s: PayState) => void) {
    const r = await this.api.post('/billing/link', { planId });
    this.begin({ kind: 'SUBSCRIPTION', paymentId: r.data.paymentId, url: r.data.url, amount: r.data.amount, title, phase: 'waiting' }, onPaid);
  }

  private begin(s: PayState, onPaid?: (s: PayState) => void) {
    this.state.set(s);
    this.onPaid = onPaid || null;
    this.openPage();
    this.until = Date.now() + 20 * 60_000;
    clearInterval(this.timer);
    this.timer = setInterval(() => { if (document.visibilityState === 'visible') this.check(); }, 4000);
    if (!this.listening) {
      this.listening = true;
      // Back from the browser / UPI app: check at once.
      App.addListener('appStateChange', ({ isActive }) => { if (isActive) this.check(); }).catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.check(); });
    }
  }

  openPage() { const s = this.state(); if (s?.url) window.open(s.url, '_blank', 'noopener'); }

  private checking = false;
  async check(): Promise<void> {
    const s = this.state();
    if (!s || s.phase !== 'waiting' || this.checking) return;
    if (Date.now() > this.until) { clearInterval(this.timer); return; }
    this.checking = true;
    try {
      const path = s.kind === 'FEE' ? `/school/online-payments/${s.paymentId}` : `/billing/payments/${s.paymentId}`;
      const p = (await this.api.request<any>(path)).data.payment;
      if (p.status === 'PAID') {
        clearInterval(this.timer);
        const done: PayState = { ...s, phase: 'paid', receiptNo: p.receiptNo, validTill: p.validTill, method: p.method, amount: p.amount };
        this.state.set(done);
        const cb = this.onPaid; this.onPaid = null; cb?.(done);
      } else if (p.status === 'FAILED') {
        clearInterval(this.timer);
        this.state.set({ ...s, phase: 'failed' });
      }
    } catch { /* offline: next tick */ } finally { this.checking = false; }
  }

  close() { clearInterval(this.timer); this.state.set(null); this.onPaid = null; }
}
