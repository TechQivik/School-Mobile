import { Injector, Injectable, inject, signal } from '@angular/core';
import { AlertController, NavController, ToastController } from '@ionic/angular';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { PushNotifications } from '@capacitor/push-notifications';
import { ChatBadgeService } from './chat-badge.service';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { UiService } from './ui.service';

export type PushState = 'unavailable' | 'off' | 'denied' | 'on';
const KEY = 'tq_push_token';

/**
 * Phone notifications (Firebase Cloud Messaging).
 * After sign-in: ask "Allow notifications?", get this phone's token and save it on the server (POST /school/devices).
 * At sign-out: remove the token, so the next person using this phone does not get someone else's notices.
 * Tapping a notification opens the screen the server sent (data.url).
 *
 * Only works in an APK built with the GOOGLE_SERVICES_JSON secret: the build then adds /push.json.
 * Without it Firebase is not set up, and asking for a token would crash the app, so nothing is done.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private injector = inject(Injector);
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private nav = inject(NavController);
  private toasts = inject(ToastController);
  private alerts = inject(AlertController);
  private busAlertOpen = false;

  readonly state = signal<PushState>('off');
  readonly token = signal<string | null>(null);
  private listening = false;
  private startedFor: string | null = null;

  constructor() {
    // remove this phone from the account before the sign-in token is thrown away
    this.auth.beforeSignOut.push(() => this.stop());
  }

  /** True only in the Android / iOS app built with Firebase settings. */
  async available(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      const r = await fetch('/push.json', { cache: 'no-store' });
      return r.ok && !!(await r.json().catch(() => null))?.push;
    } catch {
      return false;
    }
  }

  /** Call after sign-in (safe to call many times). */
  async start(ask = true): Promise<PushState> {
    const user = this.auth.user();
    if (!user) return this.state();
    if (this.startedFor === user.id && this.state() === 'on') return 'on';
    if (!(await this.available())) { this.state.set('unavailable'); return 'unavailable'; }
    try {
      await this.listen();
      let p = await PushNotifications.checkPermissions();
      if (p.receive === 'prompt' || p.receive === 'prompt-with-rationale') {
        if (!ask) { this.state.set('off'); return 'off'; }
        p = await PushNotifications.requestPermissions();
      }
      if (p.receive !== 'granted') { this.state.set('denied'); return 'denied'; }
      // Android 8+: a channel with sound and pop-up for school notices
      if (Capacitor.getPlatform() === 'android') {
        await PushNotifications.createChannel({ id: 'school', name: 'School notices', description: 'Notices, homework, fees, leave and results', importance: 5, visibility: 1, sound: 'default', vibration: true }).catch(() => {});
      }
      this.startedFor = user.id;
      await PushNotifications.register(); // the token arrives in the 'registration' listener
      this.state.set('on');
    } catch (e) {
      console.warn('[push] could not start', e);
      this.state.set('unavailable');
    }
    return this.state();
  }

  /** Sign-out: forget this phone on the server. */
  async stop() {
    const t = this.token() || (await Preferences.get({ key: KEY }).catch(() => ({ value: null }))).value;
    this.startedFor = null;
    if (!t) return;
    await this.api.delete('/school/devices', { token: t }).catch(() => {});
    if (this.state() === 'on') this.state.set('off');
  }

  /** "Send test notification" on the Profile page. */
  async test() {
    const r = await this.api.post('/school/devices/test');
    return r?.message || 'Test notification sent.';
  }

  private async save(token: string) {
    this.token.set(token);
    await Preferences.set({ key: KEY, value: token }).catch(() => {});
    if (!this.auth.user()) return;
    try {
      await this.api.post('/school/devices', { token, platform: Capacitor.getPlatform() });
    } catch (e) {
      console.warn('[push] could not save the phone on the server', e);
    }
  }

  private async listen() {
    if (this.listening) return;
    this.listening = true;
    await PushNotifications.addListener('registration', (t) => this.save(t.value));
    await PushNotifications.addListener('registrationError', (e) => { console.warn('[push] registration error', e); this.state.set('unavailable'); });
    // App open: Android does not show the banner, so show it inside the app
    await PushNotifications.addListener('pushNotificationReceived', (n) => {
      if (n.data?.source === 'CHAT') this.injector.get(ChatBadgeService).refresh(); // new chat message: update the badge
      if (PushService.isBusArrival(n.title, n.data)) { this.busArrival(n.title || '', n.body || ''); return; }
      this.banner(n.title || 'New notification', n.body || '', n.data || {});
    });
    // Tapped in the notification bar: open the right screen
    await PushNotifications.addListener('pushNotificationActionPerformed', (a) => this.open(a.notification?.data || {}));
  }

  /**
   * App open: a professional notification card at the top — category icon in its colour, "SCHOOL · CATEGORY · now",
   * bold title (no emoji), the message, View / Dismiss. Tap opens the screen; swipe up or X closes; closes by itself after 7 s.
   */
  private banner(title: string, body: string, data: Record<string, any>) {
    const CAT: Record<string, [string, string, string]> = {
      HOMEWORK: ['book-outline', 'Homework', '#2563eb'], FEE_DUE: ['card-outline', 'Fees', '#d97706'], FEE_INVOICE: ['card-outline', 'Fees', '#d97706'], FEE_PAYMENT: ['card-outline', 'Fees', '#16a34a'],
      RESULTS: ['trophy-outline', 'Results', '#7c3aed'], MARKS: ['trophy-outline', 'Results', '#7c3aed'], CHAT: ['chatbubbles-outline', 'Chat', '#16a34a'], LEAVE_DECISION: ['calendar-outline', 'Leave', '#0891b2'],
      LEAVE_REQUEST: ['calendar-outline', 'Leave', '#0891b2'], MEETING: ['videocam-outline', 'Meeting', '#db2777'], TRANSPORT: ['bus-outline', 'Transport', '#ea580c'], TRANSPORT_DRIVER: ['bus-outline', 'Transport', '#ea580c'],
      TRANSPORT_ALERT: ['bus-outline', 'Transport', '#dc2626'], FEEDBACK: ['star-outline', 'Feedback', '#f59e0b'], GATE_PASS_DECISION: ['exit-outline', 'Gate pass', '#0ea5e9'],
      TIMETABLE_REMINDER: ['time-outline', 'Timetable', '#2563eb'], EXTRA_SESSION_REMINDER: ['time-outline', 'Reminder', '#2563eb'],
    };
    const [icon, label, color] = CAT[data['source']] || ['notifications-outline', 'Notice', '#1447e6'];
    const school = this.injector.get(AuthService).schoolName?.() || '';
    const esc = (x: string) => String(x || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
    const clean = String(title || 'New notification').replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '');
    document.querySelectorAll('.tq-notice').forEach((n) => n.remove());
    const el = document.createElement('div');
    el.className = 'tq-notice'; el.setAttribute('role', 'alert'); el.style.setProperty('--c', color);
    const canOpen = !(data['source'] === 'CHAT' && !data['url']);
    el.innerHTML = `<div class="tq-notice-ico"><ion-icon name="${icon}"></ion-icon></div>
      <div class="tq-notice-main"><div class="tq-notice-meta">${esc(school ? school + ' · ' : '')}${esc(label)} · now</div>
        <div class="tq-notice-title">${esc(clean)}</div><div class="tq-notice-body">${esc(body)}</div>
        <div class="tq-notice-acts">${canOpen ? '<button class="go">View</button>' : ''}<button class="no">Dismiss</button></div></div>
      <button class="tq-notice-x" aria-label="Close"><ion-icon name="close"></ion-icon></button>`;
    let timer: any;
    const close = () => { clearTimeout(timer); el.classList.add('out'); setTimeout(() => el.remove(), 250); };
    el.querySelector('.tq-notice-x')!.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    el.querySelector('.no')!.addEventListener('click', (e) => { e.stopPropagation(); close(); });
    if (canOpen) { el.querySelector('.go')!.addEventListener('click', (e) => { e.stopPropagation(); close(); this.open(data); }); el.addEventListener('click', () => { close(); this.open(data); }); }
    let y0 = 0;
    el.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', (e) => { if (y0 - e.changedTouches[0].clientY > 30) close(); }, { passive: true });
    document.body.appendChild(el);
    timer = setTimeout(close, 7000);
  }

  /** "School Bus Arriving Soon" (and its repeats) while the app is open: a card with an OK button (stops the repeats). */
  static isBusArrival(title?: string, data?: any) { return (!data?.source || data.source === 'TRANSPORT') && /Arriving Soon|Reminder \d+: School bus/i.test(String(title || '')); }
  async busArrival(title: string, body: string) {
    if (this.busAlertOpen) return;
    this.busAlertOpen = true;
    const a = await this.alerts.create({
      header: '🚌 School Bus Arriving Soon!', subHeader: /Reminder/i.test(title) ? title.replace(/^\p{Extended_Pictographic}\s*/u, '') : undefined, message: body.replace(/ Open the app and tap OK\.| Please be ready and tap OK in the app\./, ''),
      cssClass: 'tq-bus-alert', backdropDismiss: false,
      buttons: [{ text: 'OK', handler: () => { this.api.post('/school/transport/ack', {}).catch(() => {}); } }],
    });
    a.onDidDismiss().then(() => { this.busAlertOpen = false; });
    await a.present();
  }

  /** Open the screen of a notification (and mark it read). */
  private open(data: any) {
    {
      // screen by type (the server also sends a url); period reminders open the teacher's week
      const bySource: Record<string, string> = { TIMETABLE_REMINDER: '/m/timetable', RESULTS: '/exams/results', MARKS: '/exams/results', LEAVE_DECISION: '/m/leaves', FEEDBACK: '/m/feedback', FEE_DUE: '/m/fee-invoices', FEE_PAYMENT: '/m/fee-invoices', FEE_INVOICE: '/m/fee-invoices', HOMEWORK: '/m/homework', MEETING: '/m/meetings', CHAT: '', LEAVE_REQUEST: '/m/leaves', EXTRA_SESSION_REMINDER: '/m/notifications', GATE_PASS_DECISION: '/m/notifications' };
      const url = String(bySource[data.source] || data.url || '/m/notifications');
      if (data.notificationId) this.api.patch(`/school/notifications/${data.notificationId}/read`, {}).catch(() => {});
      if (!url.startsWith('/')) return;
      setTimeout(() => this.nav.navigateForward(url), 300);
    }
  }
}
