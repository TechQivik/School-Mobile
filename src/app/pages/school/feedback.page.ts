import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { capWords } from '../../core/modules';
import { examStyles } from '../exams/exam-common';

const CATEGORIES: [string, string][] = [['ACADEMIC', 'Academic'], ['TEACHING', 'Teaching'], ['FACILITIES', 'Facilities'], ['TRANSPORT', 'Transport'], ['OTHER', 'Other']];
const STATUS: Record<string, string> = { OPEN: 'Open', REVIEWED: 'Reviewed', RESOLVED: 'Resolved' };

/**
 * Feedback (same as the website): parents, students and teachers send feedback with a 1–5 rating;
 * the School Admin reads it, replies and marks it Reviewed / Resolved (the sender gets a notification).
 */
@Component({
  selector: 'app-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonSpinner, IonIcon, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" text="" /></ion-buttons>
        <ion-title>Feedback</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (err()) { <div class="err">{{ err() }}</div> }
        @if (!isAdmin) {
          <section class="tq-card tq-pad form">
            <h3>Send feedback</h3>
            <p class="muted">Only you and the School Admin can see it.</p>
            @if (needsStudent && children().length > 1) {
              <label class="lbl">For student
                <select class="sel" (change)="f.studentId = $any($event.target).value">
                  @for (c of children(); track c._id) { <option [value]="c._id" [selected]="c._id === f.studentId">{{ name(c.name) }}{{ c.className ? ' · ' + c.className : '' }}</option> }
                </select>
              </label>
            }
            <div class="lbl">Category
              <div class="pick">@for (c of cats; track c[0]) { <button class="chip" [class.on]="cat() === c[0]" (click)="cat.set(c[0])">{{ c[1] }}</button> }</div>
            </div>
            <div class="lbl">Rating
              <div class="stars" role="radiogroup" aria-label="Rating">
                @for (n of [1, 2, 3, 4, 5]; track n) { <button [class.on]="n <= rating()" (click)="rating.set(n)" [attr.aria-label]="n + ' of 5'">★</button> }
                <span>{{ ratingText() }}</span>
              </div>
            </div>
            <label class="lbl">Subject <input class="sel" maxlength="120" placeholder="Briefly describe your feedback" [value]="subject()" (input)="subject.set($any($event.target).value)" /></label>
            <label class="lbl">Details <textarea class="sel ta" maxlength="2000" rows="4" placeholder="Tell us what went well or what could be better" [value]="message()" (input)="message.set($any($event.target).value)"></textarea></label>
            <button class="btn" [disabled]="busy() || !valid()" (click)="send()">{{ busy() ? 'Sending…' : 'Send feedback' }}</button>
            @if (!valid() && (subject() || message())) { <small class="muted">Subject at least 3 characters, details at least 10.</small> }
          </section>
        }

        <div class="bar">
          <b>{{ isAdmin ? 'Feedback inbox' : 'Your feedback' }}</b>
          @if (isAdmin) {
            <span class="pick">@for (s of ['', 'OPEN', 'REVIEWED', 'RESOLVED']; track s) { <button class="chip" [class.on]="status() === s" (click)="setStatus(s)">{{ s ? st(s) : 'All' }}</button> }</span>
          }
        </div>
        @if (items() === null) { <div class="tq-empty"><ion-spinner /></div> }
        @for (it of items(); track it._id) {
          <div class="tq-card item">
            <div class="top">
              <span class="tq-chip" [class]="'tq-chip ' + (it.status === 'RESOLVED' ? 'green' : it.status === 'OPEN' ? 'amber' : 'blue')">{{ st(it.status) }}</span>
              <span class="rate">{{ '★'.repeat(it.rating) }}<i>{{ '★'.repeat(5 - it.rating) }}</i></span>
            </div>
            <div class="subj">{{ it.subject }}</div>
            <p class="msg">{{ it.message }}</p>
            <div class="meta">{{ catText(it.category) }}@if (isAdmin) { · {{ it.reporterUserId?.name || 'Unknown' }} ({{ roleText(it.reporterRole) }}) }@if (it.studentId?.name) { · {{ name(it.studentId.name) }} } · {{ date(it.createdAt) }}</div>
            @if (it.adminReply) { <div class="reply"><b>School reply</b>{{ it.adminReply }}</div> }
            @if (isAdmin) { <button class="btn alt sm" (click)="review(it)">{{ it.status === 'OPEN' ? 'Reply' : 'Update reply' }}</button> }
          </div>
        } @empty {
          @if (items() !== null) { <div class="tq-card tq-empty"><div class="ico"><ion-icon name="chatbubbles-outline" /></div><h3>No feedback yet</h3><p>{{ isAdmin ? 'Feedback from families and teachers appears here.' : 'Your feedback and the school’s replies appear here.' }}</p></div> }
        }
      </div>
    </ion-content>
  `,
  styles: examStyles + `
    .form { display: grid; gap: 12px; margin-bottom: 14px; } .form h3 { margin: 0; } .muted { color: var(--tq-muted); font-size: 12.5px; margin: 0; }
    .lbl { display: grid; gap: 6px; font-size: 13px; font-weight: 650; color: #334155; }
    .ta { min-height: 96px; padding-top: 10px; resize: vertical; }
    .stars { display: flex; align-items: center; gap: 2px; } .stars button { background: none; border: 0; font-size: 30px; color: #cbd5e1; padding: 0 2px; line-height: 1; }
    .stars button.on { color: #f59e0b; } .stars span { margin-left: 8px; font-size: 13px; color: var(--tq-muted); font-weight: 500; }
    .bar { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 6px 0 10px; } .bar .pick { padding: 0; }
    .item { padding: 14px; margin-bottom: 10px; display: grid; gap: 6px; }
    .top { display: flex; justify-content: space-between; align-items: center; }
    .rate { color: #f59e0b; letter-spacing: 1px; } .rate i { color: #e2e8f0; font-style: normal; }
    .subj { font-weight: 700; font-size: 15.5px; } .msg { margin: 0; font-size: 14px; color: #334155; white-space: pre-wrap; }
    .meta { font-size: 12px; color: var(--tq-muted); }
    .reply { background: #f0f7ff; border-radius: 12px; padding: 10px; font-size: 13.5px; display: grid; gap: 2px; } .reply b { font-size: 12px; color: var(--tq-primary, #1447e6); }
    .btn.sm { height: 38px; font-size: 14px; }
  `,
})
export class FeedbackPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  protected cats = CATEGORIES;
  protected name = capWords;
  protected isAdmin = this.auth.user()?.role === 'SCHOOL_ADMIN';
  protected needsStudent = ['PARENT', 'STUDENT'].includes(this.auth.user()?.role || '');
  protected items = signal<any[] | null>(null);
  protected children = signal<any[]>([]);
  protected status = signal('');
  protected err = signal('');
  protected busy = signal(false);
  protected cat = signal('ACADEMIC');
  protected rating = signal(5);
  protected subject = signal('');
  protected message = signal('');
  protected f = { studentId: '' };
  protected valid = computed(() => this.subject().trim().length >= 3 && this.message().trim().length >= 10 && (!this.needsStudent || !!this.f.studentId || this.children().length === 1));
  protected ratingText = computed(() => ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'][this.rating()]);
  protected st = (s: string) => STATUS[s] || s;
  protected catText = (c: string) => CATEGORIES.find(([k]) => k === c)?.[1] || c;
  protected roleText = (r: string) => ({ PARENT: 'Parent', STUDENT: 'Student', TEACHER: 'Teacher' } as Record<string, string>)[r] || r;
  protected date = (d: any) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  ionViewWillEnter() {
    this.load();
    if (this.needsStudent) this.api.get('/school/my-children').then((r) => { this.children.set(r.data.items || []); this.f.studentId ||= r.data.items?.[0]?._id || ''; }).catch(() => {});
  }
  async load(ev?: any) {
    try {
      this.items.set((await this.api.get('/school/feedback', { limit: 100, ...(this.status() ? { status: this.status() } : {}) })).data.items || []);
      this.err.set('');
    } catch (e: any) { this.items.set([]); this.err.set(e.message); } finally { ev?.target?.complete?.(); }
  }
  setStatus(s: string) { this.status.set(s); this.items.set(null); this.load(); }
  async send() {
    if (!this.valid()) return;
    this.busy.set(true);
    try {
      const r = await this.api.post('/school/feedback', { category: this.cat(), rating: this.rating(), subject: this.subject().trim(), message: this.message().trim(), studentId: this.f.studentId || undefined });
      this.subject.set(''); this.message.set(''); this.rating.set(5);
      this.ui.toast(r.message || 'Feedback sent', 'success');
      await this.load();
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async review(it: any) {
    const status = await this.ui.choose('Mark this feedback as', [{ text: 'Reviewed', value: 'REVIEWED' }, { text: 'Resolved', value: 'RESOLVED' }]);
    if (!status) return;
    const v = await this.ui.form('Reply to the sender', [{ name: 'adminReply', label: 'Your reply *', value: it.adminReply || '' }], 'Send reply', `${it.subject} · ${it.rating}/5`);
    if (!v) return;
    if (!String(v['adminReply'] || '').trim()) return this.ui.toast('Add a reply before saving.', 'danger');
    try {
      const r = await this.api.patch(`/school/feedback/${it._id}/review`, { status, adminReply: String(v['adminReply']).trim() });
      this.ui.toast(r.message || 'Reply saved', 'success');
      await this.load();
    } catch (e) { this.ui.error(e); }
  }
}
