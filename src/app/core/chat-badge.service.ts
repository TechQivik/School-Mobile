import { Injectable, effect, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

/**
 * Unread chat messages for the bottom menu badge. Checked when the app opens, every 30 seconds while it is
 * on screen, when a chat push arrives and when you leave a chat.
 */
@Injectable({ providedIn: 'root' })
export class ChatBadgeService {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  readonly count = signal(0);
  private timer: any = null;
  private busy = false;

  /** Parents, teachers and the School Admin chat when CHAT is in the plan. */
  enabled() {
    const role = this.auth.user()?.role;
    return !!role && ['PARENT', 'TEACHER', 'SCHOOL_ADMIN'].includes(role) && this.auth.modules().has('CHAT') && (this.auth.permissions()?.['CHAT'] ?? ['view']).includes('view');
  }

  constructor() {
    effect(() => {
      const on = this.enabled();
      clearInterval(this.timer); this.timer = null;
      if (!on) { this.count.set(0); return; }
      this.refresh();
      this.timer = setInterval(() => { if (document.visibilityState === 'visible') this.refresh(); }, 30_000);
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && this.enabled()) this.refresh(); });
  }

  async refresh() {
    if (this.busy || !this.enabled()) return;
    this.busy = true;
    try { this.count.set(Number((await this.api.request<any>('/school/chat/unread')).data?.count) || 0); } catch { /* keep the last number */ } finally { this.busy = false; }
  }
}
