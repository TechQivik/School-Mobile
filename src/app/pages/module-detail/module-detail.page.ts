import { OnlinePayService } from '../../core/online-pay.service';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ActionSheetController, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar, NavController, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { FamilyService } from '../../core/family.service';
import { LinkTextComponent, copyText, hasLink } from '../shared/link-text.component';
import { ApiService } from '../../core/api.service';
import { AiService } from '../../core/ai.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { REF_KEYS, REF_SOURCES, RecordAction, can, display, findModule, formatValue, labelFor, recordTitle, refSourcesOf, showField } from '../../core/modules';
import { NamesService } from '../../core/names.service';
import { FilesService } from '../../core/files.service';
import { chipClass, initials, tint } from '../../core/format';

const isId = (v: any) => typeof v === 'string' && /^[a-f\d]{24}$/i.test(v) || (!!v && typeof v === 'object' && typeof v._id === 'string' && Object.keys(v).length === 1);
const HIDDEN = new Set(['stopPoints', 'driverUserId', 'reminderKey', 'pushedAt', 'recipientUserIds', 'dueNotificationId', 'subjectName', 'assignedTeacherName', 'invoiceIds', '_id', '__v', 'schoolId', 'branchId', 'createdBy', 'updatedAt', 'decidedBy', 'signatures', 'readBy', 'notificationId', 'parentIds', 'studentIds', 'userId', 'source', 'classId_', 'reportedBy', 'data', 'teacherId_', 'photoUrl', 'history', 'password']);

@Component({
  selector: 'app-module-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LinkTextComponent, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonButton, IonIcon, IonSpinner, IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button [defaultHref]="'/m/' + mod?.key" text="" /></ion-buttons>
        <ion-title>{{ mod?.title }}</ion-title>
        <ion-buttons slot="end">
          @if (canEdit()) {
            <ion-button (click)="edit()" aria-label="Edit"><ion-icon slot="icon-only" name="create-outline" /></ion-button>
          }
          @if (canDelete()) {
            <ion-button (click)="remove()" aria-label="Delete"><ion-icon slot="icon-only" name="trash-outline" /></ion-button>
          }
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="pullRefresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (!item() && !error()) {
          <div class="tq-empty"><ion-spinner /></div>
        } @else if (error()) {
          <div class="tq-card tq-empty"><div class="ico err"><ion-icon name="alert-circle-outline" /></div><h3>Couldn’t open this record</h3><p>{{ error() }}</p></div>
        } @else {
          <section class="head tq-card">
            @if (item()?.photoUrl) { <img class="tq-avatar big pic" [src]="item().photoUrl" alt="" /> }
            @else { <div class="tq-avatar big" [style.background]="tone().bg" [style.color]="tone().fg">{{ ini() }}</div> }
            <div class="grow">
              <h2>{{ titleText() }}</h2>
              <div class="meta">Added {{ fmt(item().createdAt) }}</div>
            </div>
            @if (mod!.badgeField && item()[mod!.badgeField] !== undefined) {
              <span [class]="'tq-chip ' + chip(item()[mod!.badgeField])">{{ show(mod!.badgeField) }}</span>
            }
          </section>
          @if (meetingLink()) {
            <div class="join"><a [href]="joinHref()" target="_blank" rel="noopener"><ion-icon name="videocam" /> Join meeting</a><button type="button" (click)="copyLink()"><ion-icon name="copy-outline" /> Copy link</button></div>
          }

          @if (lockNote()) { <div class="locknote"><ion-icon name="lock-closed-outline" /> {{ lockNote() }}</div> }
          <div class="tq-section-title">Details</div>
          <section class="tq-card fields">
            @for (k of keys(); track k) {
              <div class="field">
                <div class="k">{{ label(k) }}</div>
                @if (feeTable(k); as ft) {
                  <table class="ftab">
                    <thead><tr><th>#</th><th>Component</th><th>Due date</th><th class="r">Amount</th></tr></thead>
                    <tbody>
                      @for (c of ft.rows; track $index) { <tr><td>{{ $index + 1 }}</td><td>{{ c.title }}</td><td>{{ c.dueDate ? dmy(c.dueDate) : '—' }}</td><td class="r">{{ money(c.amount) }}</td></tr> }
                    </tbody>
                    <tfoot><tr><td colspan="3">Total ({{ ft.rows.length }} component{{ ft.rows.length === 1 ? '' : 's' }})</td><td class="r">{{ money(ft.total) }}</td></tr></tfoot>
                  </table>
                } @else if (rows(k); as list) {
                  @if (list.length) {
                    <div class="rows">
                      @for (r of list; track $index) { <div class="rw">{{ r }}</div> }
                    </div>
                  } @else { <div class="v">—</div> }
                } @else {
                  @if (linky(k)) { <app-link-text class="v" [text]="item()[k]" /> } @else { <div class="v sel">{{ show(k) }}</div> }
                }
              </div>
            }
            @if (signedCount() !== null) {
              <div class="field">
                <div class="k">Parent signatures</div>
                <div class="v">{{ signedCount() }}{{ mySigned() ? ' · signed by you ✓' : '' }}</div>
              </div>
            }
          </section>

          @if (canTranslate()) {
            <section class="tq-card trn">
              <div class="trh">
                <span class="tri"><ion-icon name="language-outline" /></span>
                <div class="grow"><b>Read in Tamil</b><small>Translated by Qivi AI</small></div>
                <ion-button size="small" fill="clear" (click)="translate()" [disabled]="trBusy()">{{ tamil() ? (showTa() ? 'Hide' : 'Show') : trBusy() ? 'Translating…' : 'தமிழில் படிக்க' }}</ion-button>
              </div>
              @if (showTa() && tamil()) { <div class="trt">{{ tamil() }}</div> }
            </section>
          }

          @if (canDecideLeave() || canSignHomework() || extra().length) {
            <div class="tq-section-title">Actions</div>
            <div class="actions">
              @for (a of extra(); track a.key) {
                <ion-button class="tq-btn" [class.tq-btn-gradient]="a.primary" [fill]="a.primary ? 'solid' : 'outline'" expand="block" (click)="runAction(a.key)" [disabled]="acting()">
                  <ion-icon slot="start" [name]="a.icon" /> {{ a.label }}
                </ion-button>
              }
              @if (canDecideLeave()) {
                <ion-button class="tq-btn" expand="block" color="success" (click)="decide('APPROVED')"><ion-icon slot="start" name="checkmark-circle" /> Approve leave</ion-button>
                <ion-button class="tq-btn" expand="block" color="danger" fill="outline" (click)="decide('REJECTED')"><ion-icon slot="start" name="close-circle" /> Reject leave</ion-button>
              }
              @if (canSignHomework()) {
                <ion-button class="tq-btn tq-btn-gradient" expand="block" (click)="sign()"><ion-icon slot="start" name="create-outline" /> Sign homework</ion-button>
              }
            </div>
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .locknote { display: flex; gap: 8px; align-items: center; margin: 10px 0 0; padding: 10px 12px; border-radius: 12px; background: #fff7e6; color: #9a5b00; font-size: 13px; font-weight: 600; }
    .sel { -webkit-user-select: text; user-select: text; }
    .join { display: flex; gap: 10px; margin: 4px 0 14px; } .join a, .join button { flex: 1; height: 48px; border-radius: 14px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; font: inherit; font-weight: 750; font-size: 15px; text-decoration: none; }
    .join a { background: var(--tq-gradient); color: #fff; box-shadow: 0 8px 18px rgba(var(--ion-color-primary-rgb), .25); } .join button { border: 1.5px solid #dbe4ff; background: #fff; color: var(--tq-blue); }
    .ftab { width: 100%; border-collapse: collapse; font-size: 13.5px; margin-top: 6px; }
    .ftab th { text-align: left; font-size: 11.5px; color: var(--tq-muted); font-weight: 700; padding: 6px 4px; border-bottom: 1px solid var(--tq-border); }
    .ftab td { padding: 8px 4px; border-bottom: 1px solid #f1f5f9; } .ftab .r { text-align: right; white-space: nowrap; }
    .ftab tfoot td { font-weight: 800; border-bottom: 0; border-top: 2px solid #0f172a; }
    .head { display: flex; align-items: center; gap: 14px; padding: 16px; }
    .tq-avatar.pic { object-fit: cover; padding: 0; }
    .tq-avatar.big { width: 54px; height: 54px; flex-basis: 54px; border-radius: 16px; font-size: 18px; }
    .grow { flex: 1; min-width: 0; }
    h2 { margin: 0; font-size: 19px; font-weight: 750; letter-spacing: -0.3px; word-break: break-word; }
    .meta { font-size: 13px; color: var(--tq-muted); margin-top: 4px; }
    .fields { padding: 4px 16px; }
    .field { padding: 12px 0; }
    .field + .field { border-top: 1px solid var(--tq-border); }
    .k { font-size: 12px; font-weight: 600; color: var(--tq-muted); text-transform: uppercase; letter-spacing: 0.4px; }
    .v { font-size: 15px; font-weight: 500; margin-top: 4px; white-space: pre-wrap; word-break: break-word; }
    .mono { font-family: ui-monospace, monospace; font-size: 13px; user-select: all; color: #334155; }
    .actions { display: grid; gap: 10px; }
    .rows { display: grid; gap: 6px; margin-top: 6px; }
    .rw { padding: 8px 10px; border-radius: 10px; background: #f8fafc; border: 1px solid var(--tq-border); font-size: 14px; }
    .ico.err { background: #fdecec; color: #dc2626; }
    .trn { margin-top: 14px; padding: 12px 14px; }
    .trh { display: flex; align-items: center; gap: 12px; }
    .trh b { display: block; font-size: 14.5px; }
    .trh small { font-size: 12px; color: var(--tq-muted); }
    .tri { width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; color: #fff; font-size: 19px; background: var(--fx-ai); }
    .trt { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--tq-border); white-space: pre-line; font-size: 15px; line-height: 1.6; }
  `,
})
export class ModuleDetailPage {
  /** Pull down to refresh. */
  async pullRefresh(ev: any) { try { await this.load(); } finally { ev?.target?.complete?.(); } }
  private api = inject(ApiService);
  private router = inject(Router);
  protected ai = inject(AiService);
  protected tamil = signal('');
  protected showTa = signal(false);
  protected trBusy = signal(false);
  /** Notices, homework, activities and events can be read in Tamil when the AI Assistant is on. */
  protected canTranslate = computed(() => this.ai.enabled() && !!this.item() && ['notifications', 'homework', 'daily-activities', 'events'].includes(this.mod?.key || ''));
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private onlinePay = inject(OnlinePayService);
  private nav = inject(NavController);
  private route = inject(ActivatedRoute);
  private sheet = inject(ActionSheetController);
  protected family = inject(FamilyService);
  protected mod = findModule(this.route.snapshot.paramMap.get('key'));
  private id = this.route.snapshot.paramMap.get('id');

  protected item = signal<any>(null);
  protected error = signal('');
  protected fmt = formatValue;
  protected chip = chipClass;

  private role = computed(() => this.auth.user()?.role);
  private perms = computed(() => this.auth.permissions());
  private ownerOk = computed(() => this.role() === 'SCHOOL_ADMIN' || !this.mod?.ownerEdit || this.mod.ownerEdit(this.item(), this.role()!));
  /** Why this record can no longer be changed ('' = it can). */
  protected lockNote = computed(() => (this.item() && this.mod?.lockedWhen ? this.mod.lockedWhen(this.item()) : ''));
  protected canDelete = computed(() => !!this.item() && can(this.role(), this.perms(), this.mod, 'delete') && this.ownerOk() && !this.lockNote());
  protected canEdit = computed(() => !!this.item() && !!(this.mod?.editFields?.length || this.mod?.fields.length) && can(this.role(), this.perms(), this.mod, 'edit') && this.ownerOk()
    && !this.lockNote());
  protected acting = signal(false);
  /** Names for linked records (class, student, subject, teacher, academic year) instead of raw IDs. */
  private namesSvc = inject(NamesService);
  private files = inject(FilesService);
  private names = computed(() => this.namesSvc.names());
  /** Signed-in teacher's staff record id (maintenance jobs assigned to them). */
  protected myTeacherId = signal('');
  private async patchRecord(body: Record<string, any>, done: string) {
    this.acting.set(true);
    try {
      const r = await this.api.patch(`/school/${this.mod!.path}/${this.id}`, body);
      this.item.set({ ...this.item(), ...(r.data.item || body) });
      await this.ui.toast(done, 'success');
    } catch (e) { this.ui.error(e); } finally { this.acting.set(false); }
  }
  /** Extra actions for this record, mirroring the website (School Admin only on the server). */
  protected extra = computed(() => {
    const it = this.item(), m = this.mod, admin = this.role() === 'SCHOOL_ADMIN';
    const out: { key: RecordAction; label: string; icon: string; primary?: boolean }[] = [];
    if (!it || !m) return out;
    const has = (a: RecordAction) => m.actions?.includes(a);
    const perms = this.auth.permissions(), staff = admin || this.role() === 'TEACHER';
    const family = this.role() === 'PARENT' || this.role() === 'STUDENT';
    if (has('pay-online') && family && this.payOn() && it.status !== 'PAID' && this.balance(it) > 0) out.push({ key: 'pay-online', label: 'Pay online (UPI / card)', icon: 'card-outline', primary: true });
    if (has('pdf')) out.push({ key: 'pdf', label: 'Download invoice (PDF)', icon: 'download-outline' });
    if (has('report-payment') && this.role() === 'PARENT' && it.status !== 'PAID') out.push({ key: 'report-payment', label: this.payOn() ? 'Paid at school / bank? Tell the school' : 'I have paid – tell the school', icon: 'checkmark-done-outline', primary: !this.payOn() });
    if (has('cert-view') && staff) out.push({ key: 'cert-view', label: 'View certificate', icon: 'eye-outline', primary: true });
    if (has('cert-pdf') && staff) out.push({ key: 'cert-pdf', label: 'Download certificate (PDF)', icon: 'download-outline' });
    if (has('parent-login') && admin && !it.userId) out.push({ key: 'parent-login', label: 'Create login (username & password)', icon: 'key-outline', primary: true });
    if (has('visitor-in') && admin && it.status === 'EXPECTED') out.push({ key: 'visitor-in', label: 'Check in now', icon: 'log-in-outline', primary: true });
    if (has('visitor-out') && admin && it.status === 'ON_CAMPUS') out.push({ key: 'visitor-out', label: 'Check out now', icon: 'log-out-outline', primary: true });
    if (has('gate-decide') && admin && it.status === 'PENDING') out.push({ key: 'gate-decide', label: 'Approve or reject', icon: 'checkmark-circle-outline', primary: true });
    const assignedToMe = !!this.myTeacherId() && String(it.assignedStaffId || '') === this.myTeacherId();
    if (has('maint-progress') && it.status !== 'COMPLETED' && (admin || assignedToMe)) out.push({ key: 'maint-progress', label: 'Update progress', icon: 'construct-outline', primary: true });
    if (has('maint-history') && staff && it.history?.length) out.push({ key: 'maint-history', label: `History (${it.history.length})`, icon: 'time-outline' });
    if (has('class-students') && staff) out.push({ key: 'class-students', label: 'View students', icon: 'people-outline', primary: true });
    if (has('route-students') && staff) out.push({ key: 'route-students', label: 'Students on this route', icon: 'people-outline' });
    // Publishing results follows the Marks "Edit" setting (teachers can be allowed to publish too).
    const marksEdit = admin ? !perms?.['MARKS'] || perms['MARKS'].includes('edit') : !!perms?.['MARKS']?.includes('edit');
    if (has('publish') && !it.published && staff && marksEdit) out.push({ key: 'publish', label: 'Publish results', icon: 'megaphone-outline', primary: true });
    if (has('marks') && staff && !it.published && (admin ? !perms?.['MARKS'] || perms['MARKS'].includes('view') : !!perms?.['MARKS']?.includes('view'))) out.push({ key: 'marks', label: 'Enter marks', icon: 'create-outline', primary: true });
    if (has('results') && (staff || it.published)) out.push({ key: 'results', label: staff ? 'Results & report cards' : 'Result & report card', icon: 'ribbon-outline' });
    // Same rule as the website: buttons that change data need Edit under User roles (Download needs only View).
    if (!admin || !can(this.role(), perms, m, 'edit')) return out;
    if (has('enroll') && it.status === 'APPROVED') out.push({ key: 'enroll', label: 'Enroll as student', icon: 'person-add-outline', primary: true });
    if (has('generate')) out.push({ key: 'generate', label: 'Generate invoices', icon: 'receipt-outline', primary: true });
    if (has('pay') && it.status !== 'PAID') out.push({ key: 'pay', label: 'Record payment', icon: 'cash-outline', primary: true });
    if (has('review-payments') && (it.payments || []).some((p: any) => p.approvalStatus === 'PENDING')) out.push({ key: 'review-payments', label: 'Payments reported by parent', icon: 'notifications-outline', primary: true });
    if (has('route-invoices')) out.push({ key: 'route-invoices', label: 'Generate transport invoices', icon: 'receipt-outline' });
    return out;
  });
  /** School Admin decides every request; a teacher decides STUDENT leave of their own classes (the server checks the class). */
  protected canDecideLeave = computed(() => {
    const it = this.item();
    if (this.mod?.key !== 'leaves' || it?.status !== 'PENDING') return false;
    if (this.role() === 'SCHOOL_ADMIN') return can(this.role(), this.perms(), this.mod, 'edit');
    const p = this.perms()?.['LEAVE'];
    return this.role() === 'TEACHER' && it.applicantType === 'STUDENT' && (!Array.isArray(p) || p.includes('edit'));
  });
  protected canSignHomework = computed(() => this.mod?.key === 'homework' && (this.role() === 'SCHOOL_ADMIN' || (this.role() === 'PARENT' && this.unsignedKids().length > 0)));
  /** Parent's children in this homework's class who have not signed yet. */
  private unsignedKids = computed(() => {
    const it = this.item();
    if (!it || this.mod?.key !== 'homework') return [];
    const signed = new Set((it.signatures || []).map((x: any) => String(x.studentId)));
    return this.family.children().filter((c) => String(c.classId) === String(it.classId?._id ?? it.classId) && !signed.has(String(c._id)));
  });
  protected signedCount = computed(() => (this.mod?.key === 'homework' && this.item() ? (this.item().signatures || []).length : null));
  protected mySigned = computed(() => {
    const it = this.item();
    if (!it || this.role() !== 'PARENT') return false;
    const signed = new Set((it.signatures || []).map((x: any) => String(x.studentId)));
    return this.family.children().some((c) => signed.has(String(c._id)));
  });
  protected titleText = computed(() => (this.item() && this.mod ? recordTitle(this.mod, this.item(), this.names()) : ''));
  protected ini = computed(() => initials(this.titleText()));
  protected tone = computed(() => tint(this.titleText()));

  protected keys = computed(() => {
    const it = this.item();
    if (!it || !this.mod) return [];
    const ordered = [...this.mod.fields.map((f) => f.key), ...Object.keys(it)];
    const virtual = this.mod.key === 'fee-invoices' ? ['balance'] : [];
    // never show internal record ids: only fields we can turn into names (class, student, teacher…) are kept
    const rawId = (k: string) => !REF_KEYS[k] && (isId(it[k]) || (Array.isArray(it[k]) && it[k].length > 0 && it[k].every(isId)));
    return [...new Set([...ordered, ...virtual])].filter((k) => !HIDDEN.has(k) && k !== this.mod!.titleField && k !== this.mod!.badgeField && k !== 'createdAt' && !k.startsWith('_') && !rawId(k) && (k in it || virtual.includes(k)));
  });

  /** Text fields that contain a web link (meeting links, links in notices) get Open / Copy. */
  protected linky(k: string) { const v = this.item()?.[k]; return typeof v === 'string' && !REF_KEYS[k] && hasLink(v); }
  protected meetingLink = computed(() => (this.mod?.key === 'meetings' && hasLink(this.item()?.link) ? String(this.item().link).trim() : ''));
  protected joinHref = computed(() => { const u = this.meetingLink(); return /^https?:\/\//i.test(u) ? u : 'https://' + u; });
  async copyLink() { (await copyText(this.joinHref())) ? this.ui.toast('Meeting link copied – paste it anywhere', 'success') : this.ui.toast('Could not copy the link.', 'danger'); }

  /** Shows names instead of raw ids (the parent's own child, or the linked class / student / subject …). */
  protected show(k: string) {
    const v = this.item()?.[k];
    if ((k === 'applicantId' || k === 'studentId') && this.family.nameOf(v)) return this.family.nameOf(v);
    if (k === 'classId') {
      const c = this.family.children().find((x) => String(x.classId) === String(v?._id ?? v) && x.className);
      if (c) return c.className!;
    }
    // names the server sends with the record (homework subject / assigned teacher), for logins that cannot read those lists
    const serverName = k === 'subjectId' ? this.item()?.subjectName : k === 'assignedTeacherId' ? this.item()?.assignedTeacherName : '';
    if (serverName && !this.names()[String(v?._id ?? v)]) return serverName;
    if (k === 'payments' && Array.isArray(v)) return v.length ? v.map((p: any) => `₹${p.amount} · ${p.mode || ''} · ${this.fmt(p.paidAt)}${p.receiptNo ? ' · ' + p.receiptNo : ''}${p.approvalStatus === 'PENDING' ? ' · waiting for school' : p.approvalStatus === 'REJECTED' ? ' · rejected' : ''}`).join('\n') : '—';
    return display(this.mod, k, this.item(), this.names());
  }

  /** 2.6 Fee structure: every component in a table with the total. */
  protected feeTable(k: string) {
    if (this.mod?.key !== 'fee-structures' || k !== 'components') return null;
    const rows = (this.item()?.components || []) as any[];
    return { rows, total: rows.reduce((a, c) => a + (Number(c.amount) || 0), 0) };
  }
  protected dmy = (d: any) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  protected money = (n: any) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

  /** Repeating rows (exam subjects, fee components) shown one per line. */
  protected rows(k: string): string[] | null {
    const f = this.mod?.fields.find((x) => x.key === k && x.type === 'lines');
    const v = this.item()?.[k];
    if (!f || !Array.isArray(v)) return null;
    return v.map((row: any) => (f.sub || []).filter((c) => row[c.key] !== undefined && row[c.key] !== null && row[c.key] !== '')
      .map((c) => `${c.label.replace(/ \(₹\)$/, '')}: ${REF_KEYS[c.key] && this.names()[String(row[c.key])] ? this.names()[String(row[c.key])] : this.fmt(row[c.key])}`).join(' · '));
  }

  /** Staff only: look up the names of linked records (lists are cached, so this is quick). */
  private async loadNames() {
    if (this.family.isFamily() || !this.mod) return;
    await this.namesSvc.ensure(refSourcesOf(this.mod));
  }

  protected label(k: string) {
    if (k === 'classId' && this.family.isFamily()) return 'Class';
    return this.mod ? labelFor(this.mod, k) : k;
  }

  ionViewWillEnter() {
    if (this.mod?.key === 'maintenance' && this.role() === 'TEACHER' && !this.myTeacherId()) this.api.get('/school/my-teacher-profile').then((r) => this.myTeacherId.set(String(r.data.profile?._id || ''))).catch(() => {});
    this.load();
    if (this.family.isFamily()) this.family.load();
  }

  /** Online fee payment switched on for this school (parents / students see "Pay online"). */
  protected payOn = signal(false);
  protected balance = (it: any) => Math.max(0, Math.round(((it?.amount || 0) - (it?.discount || 0) - (it?.paid || 0)) * 100) / 100);
  async load() {
    if (!this.mod) return this.error.set('Unknown module.');
    if (this.mod.key === 'fee-invoices' && ['PARENT', 'STUDENT'].includes(this.role() || '')) this.onlinePay.feesAvailable().then((a) => this.payOn.set(a.on));
    try {
      const r = await this.api.get(`/school/${this.mod.path}/${this.id}`);
      this.item.set(r.data.item);
      if (this.mod.key === 'notifications') this.api.patch(`/school/notifications/${this.id}/read`, {}).catch(() => {}); // mark as read
      this.loadNames();
    } catch (e: any) {
      this.error.set(e.message);
    }
  }

  async translate() {
    if (this.tamil()) return this.showTa.update((v) => !v);
    const it = this.item();
    const text = [it.title || it.name, it.body || it.description || it.notes].filter(Boolean).join('\n\n');
    if (!text) return;
    this.trBusy.set(true);
    try {
      this.tamil.set(await this.ai.translate(text, 'ta'));
      this.showTa.set(true);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.trBusy.set(false);
    }
  }

  edit() {
    this.nav.navigateForward(`/m/${this.mod!.key}/${this.id}/edit`);
  }

  async runAction(key: RecordAction) {
    const it = this.item();
    if (key === 'marks' || key === 'results') {
      this.nav.navigateForward(`/exams/${key}`, { queryParams: { exam: this.id } });
      return;
    }
    if (key === 'pdf') {
      this.acting.set(true);
      try {
        const name = await this.files.downloadAndOpen(`/school/fee-invoices/${this.id}/pdf`, 'invoice.pdf', it?.title || 'Invoice');
        await this.ui.toast(`Saved ${name}`, 'success');
      } catch (e) {
        this.ui.error(e);
      } finally {
        this.acting.set(false);
      }
      return;
    }
    if (key === 'cert-view' || key === 'cert-pdf') {
      this.acting.set(true);
      try {
        const name = await this.files.downloadAndOpen(`/school/certificates/${this.id}/pdf${key === 'cert-view' ? '?inline=1' : ''}`, 'certificate.pdf', this.titleText() || 'Certificate');
        if (key === 'cert-pdf') await this.ui.toast(`Saved ${name}`, 'success');
      } catch (e) {
        this.ui.error(e);
      } finally {
        this.acting.set(false);
      }
      return;
    }
    if (key === 'visitor-in' || key === 'visitor-out') {
      const body = key === 'visitor-in' ? { status: 'ON_CAMPUS', entryAt: new Date().toISOString() } : { status: 'CHECKED_OUT', exitAt: new Date().toISOString() };
      await this.patchRecord(body, key === 'visitor-in' ? 'Visitor checked in' : 'Visitor checked out');
      return;
    }
    if (key === 'gate-decide') {
      const status = await this.ui.choose('Gate pass decision', [{ text: 'Approve', value: 'APPROVED' }, { text: 'Reject', value: 'REJECTED', role: 'destructive' }]);
      if (!status) return;
      const v = await this.ui.form(status === 'APPROVED' ? 'Approve gate pass' : 'Reject gate pass', [{ name: 'decisionNote', label: 'Note for the parent (optional)', value: '' }], status === 'APPROVED' ? 'Approve' : 'Reject', 'Parents get a notification.');
      if (!v) return;
      this.acting.set(true);
      try {
        const r = await this.api.patch(`/school/gate-passes/${this.id}/decision`, { status, decisionNote: String(v['decisionNote'] || '') });
        this.item.set({ ...this.item(), ...(r.data.item || { status }) });
        await this.ui.toast(`Gate pass ${status === 'APPROVED' ? 'approved' : 'rejected'}`, 'success');
      } catch (e) { this.ui.error(e); } finally { this.acting.set(false); }
      return;
    }
    if (key === 'maint-progress') {
      const status = await this.ui.choose('Work status', [{ text: 'Pending', value: 'PENDING' }, { text: 'In progress', value: 'IN_PROGRESS' }, { text: 'Completed', value: 'COMPLETED' }]);
      if (!status) return;
      const v = await this.ui.form('Work notes', [{ name: 'resolutionNotes', label: 'What was done? (optional)', value: this.item()?.resolutionNotes || '' }], 'Save', '');
      if (!v) return;
      await this.patchRecord({ status, ...(String(v['resolutionNotes'] || '').trim() ? { resolutionNotes: String(v['resolutionNotes']).trim() } : {}) }, 'Progress updated');
      return;
    }
    if (key === 'maint-history') {
      const h = (this.item()?.history || []) as any[];
      const label = (x: string) => ({ PENDING: 'Pending', IN_PROGRESS: 'In progress', COMPLETED: 'Completed' } as Record<string, string>)[x] || x;
      await this.ui.alert('Maintenance history', h.slice().reverse().map((x) => `• ${new Date(x.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} – ${label(x.status)}${x.note ? ': ' + x.note : ''}`).join('\n'));
      return;
    }
    if (key === 'parent-login') {
      // Uses User accounts (same as the website): a PARENT login linked to this parent's children.
      await this.namesSvc.ensure(['students']).catch(() => {});
      const kids = (it.studentIds || []).map((id: any, i: number) => ({ _id: String(id?._id || id), name: id?.name || it.studentNames?.[i] || this.names()[String(id?._id || id)] || 'Student' }));
      this.router.navigate(['/users/new'], { queryParams: { role: 'PARENT', name: it.name || '', email: it.email || '', phone: it.phone || '', kids: JSON.stringify(kids) } });
      return;
    }
    if (key === 'class-students') {
      try {
        const r = await this.api.get('/school/students', { classId: this.id, status: 'ACTIVE', limit: 100 });
        const list = (r.data.items || []).sort((a: any, b: any) => (Number(a.rollNo) || 999) - (Number(b.rollNo) || 999) || String(a.name).localeCompare(String(b.name)));
        await this.ui.alert(`${list.length} student${list.length === 1 ? '' : 's'} in ${this.titleText()}`,
          list.length ? list.map((x: any) => `${x.rollNo ? x.rollNo + '. ' : ''}${x.name} (${x.admissionNo})${x.parentPhone ? ' · ' + x.parentPhone : ''}`).join('\n') : 'No active students in this class yet.');
      } catch (e) { this.ui.error(e); }
      return;
    }
    if (key === 'route-students') {
      try {
        const r = await this.api.get(`/school/transport-routes/${this.id}/students`);
        const list = r.data.items || [];
        await this.ui.alert(`${list.length} student${list.length === 1 ? '' : 's'} on ${it.name}`,
          list.length ? list.map((x: any) => `${x.name} (${x.admissionNo})${x.className ? ' · ' + x.className : ''}${x.parentPhone ? ' · ' + x.parentPhone : ''}`).join('\n')
            : 'No active students use this route yet. Choose the route on each student’s record.');
      } catch (e) {
        this.ui.error(e);
      }
      return;
    }
    let req: Promise<any> | null = null;
    if (key === 'pay-online') {
      const bal = this.balance(it);
      const v = await this.ui.form('Pay online', [{ name: 'amount', label: 'Amount to pay (₹) *', type: 'number', value: bal }], 'Continue to pay',
        `Balance due: ₹${bal.toLocaleString('en-IN')}. You can pay all of it or a part. Razorpay opens in your browser – UPI, card or net banking.`);
      if (!v) return;
      const amount = Number(v['amount']);
      if (!(amount >= 1) || amount > bal) return this.ui.toast(`Enter an amount from ₹1 to ₹${bal.toLocaleString('en-IN')}.`, 'danger');
      this.acting.set(true);
      try {
        await this.onlinePay.payFee(this.id!, amount, `${it.title || 'Fee invoice'}`, () => this.load());
      } catch (e) { this.ui.error(e); } finally { this.acting.set(false); }
      return;
    }
    if (key === 'route-invoices') {
      const term = it.billingType === 'TERM';
      let body: any = { billingType: it.billingType || 'MONTHLY' };
      if (term) {
        const t = await this.ui.choose('Bill which term?', [['TERM_1', 'Term 1'], ['TERM_2', 'Term 2'], ['TERM_3', 'Term 3']].map(([value, text]) => ({ text, value })));
        if (!t) return;
        body.term = t;
      } else {
        const now = new Date();
        const v = await this.ui.form('Generate transport invoices', [{ name: 'month', label: 'Month to bill *', type: 'month', value: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` }], 'Generate',
          `Creates a ₹${Number(it.monthlyFee || 0).toLocaleString('en-IN')} invoice for every student on this route.`);
        if (!v) return;
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v['month'] || '')) return this.ui.toast('Choose the month to bill.', 'danger');
        body.month = v['month'];
      }
      req = this.api.post(`/school/transport-routes/${this.id}/invoices`, body);
    } else if (key === 'review-payments') {
      const pending = (it.payments || []).filter((p: any) => p.approvalStatus === 'PENDING');
      const pay = pending.length === 1 ? pending[0] : await this.ui.choose('Which payment?', pending.map((p: any) => ({ text: `₹${p.amount} · ${p.mode || ''}${p.ref ? ' · Ref ' + p.ref : ''}`, value: p })));
      if (!pay) return;
      const decision = await this.ui.choose(`₹${Number(pay.amount).toLocaleString('en-IN')} · ${pay.mode || ''}${pay.ref ? ' · Ref ' + pay.ref : ''}`,
        [{ text: 'Confirm received', value: 'APPROVED' }, { text: 'Reject', value: 'REJECTED', role: 'destructive' as const }]);
      if (!decision) return;
      if (!(await this.ui.confirm(decision === 'APPROVED' ? 'Confirm payment received?' : 'Reject this payment report?', decision === 'APPROVED' ? 'A receipt will be added to this invoice.' : 'The parent will see it was rejected.', decision === 'APPROVED' ? 'Confirm' : 'Reject'))) return;
      req = this.api.patch(`/school/fee-invoices/${this.id}/payments/${pay._id}/decision`, { status: decision });
    } else if (key === 'report-payment') {
      const pending = (it.payments || []).filter((p: any) => p.approvalStatus === 'PENDING').reduce((n: number, p: any) => n + Number(p.amount || 0), 0);
      const due = Math.max(0, (it.amount || 0) - (it.discount || 0) - (it.paid || 0) - pending);
      if (!due) return this.ui.toast('A payment for the full balance is already waiting for the school to confirm.', 'medium');
      const v = await this.ui.form('Tell the school you paid', [
        { name: 'amount', label: 'Amount paid (₹) *', type: 'number', value: due },
        { name: 'ref', label: 'UPI / transaction reference (optional)' },
      ], 'Next', `Balance: ₹${due.toLocaleString('en-IN')}. The school will confirm it.`);
      if (!v) return;
      const amount = Number(v['amount']);
      if (!(amount > 0) || amount > due) return this.ui.toast(`Enter an amount up to ₹${due.toLocaleString('en-IN')}.`, 'danger');
      const mode = await this.ui.choose('Paid by', ['UPI', 'ONLINE', 'CARD', 'CASH'].map((m) => ({ text: m, value: m })));
      if (!mode) return;
      req = this.api.post(`/school/fee-invoices/${this.id}/report-payment`, { amount, mode, ...(v['ref'] ? { ref: v['ref'] } : {}) });
    } else if (key === 'enroll') {
      const classes = this.api.peek(REF_SOURCES.classes.path, { limit: 100 }) || (await this.api.get(REF_SOURCES.classes.path, { limit: 100 }).catch(() => null));
      const list = classes?.data?.items || [];
      if (!list.length) return this.ui.toast(REF_SOURCES.classes.empty, 'danger');
      const classId = await this.ui.choose('Enroll into which class?', list.map((c: any) => ({ text: REF_SOURCES.classes.label(c), value: c._id })));
      if (!classId) return;
      const v = await this.ui.form('Enroll student', [{ name: 'admissionNo', label: 'Admission no *', placeholder: 'Admission no (required)' }], 'Enroll', `${it.applicantName} will be added to Students.`);
      if (!v) return;
      if (!v['admissionNo']) return this.ui.toast('Admission no is required', 'danger');
      req = this.api.post(`/school/admissions/${this.id}/enroll`, { admissionNo: v['admissionNo'], classId });
    } else if (key === 'publish') {
      if (!(await this.ui.confirm('Publish results?', 'Parents and students will see the results. Marks will be locked. All marks must be entered first.', 'Publish'))) return;
      req = this.api.post(`/school/exams/${this.id}/publish`, {});
    } else if (key === 'generate') {
      if (!(await this.ui.confirm('Generate invoices?', 'Creates fee invoices for every active student in scope. Safe to repeat – no duplicates.', 'Generate'))) return;
      req = this.api.post(`/school/fee-structures/${this.id}/generate`);
    } else if (key === 'pay') {
      const balance = Math.max(0, (it.amount || 0) - (it.discount || 0) - (it.paid || 0));
      const v = await this.ui.form('Record payment', [
        { name: 'amount', label: 'Amount (₹) *', type: 'number', value: balance || '' },
        { name: 'ref', label: 'Reference no (optional)' },
      ], 'Next', `Balance due: ₹${balance.toLocaleString('en-IN')}`);
      if (!v) return;
      const amount = Number(v['amount']);
      if (!(amount > 0)) return this.ui.toast('Enter an amount', 'danger');
      const mode = await this.ui.choose('Paid by', ['CASH', 'UPI', 'CARD', 'ONLINE'].map((m) => ({ text: m, value: m })));
      if (!mode) return;
      req = this.api.post(`/school/fee-invoices/${this.id}/pay`, { amount, mode, ...(v['ref'] ? { ref: v['ref'] } : {}) });
    }
    if (!req) return;
    this.acting.set(true);
    try {
      const r = await req;
      const msg = key === 'pay' && r?.data?.receiptNo ? `Payment recorded. Receipt ${r.data.receiptNo}` : r?.message || ({ enroll: 'Student enrolled', publish: 'Results published', generate: 'Invoices generated', pay: 'Payment recorded', 'route-invoices': 'Invoices generated', 'review-payments': 'Saved', 'report-payment': 'Sent to the school for confirmation' } as Record<string, string>)[key] || 'Done';
      await this.ui.toast(msg, 'success');
      this.load();
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.acting.set(false);
    }
  }

  async remove() {
    if (!(await this.ui.confirm('Delete this record?', 'This cannot be undone.', 'Delete'))) return;
    try {
      await this.api.delete(`/school/${this.mod!.path}/${this.id}`);
      await this.ui.toast('Deleted', 'success');
      this.nav.back();
    } catch (e) {
      this.ui.error(e);
    }
  }

  async decide(status: 'APPROVED' | 'REJECTED') {
    try {
      const r = await this.api.patch(`/school/leaves/${this.id}/decision`, { status });
      this.item.set({ ...this.item(), ...r.data.leave });
      await this.ui.toast(status === 'APPROVED' ? 'Leave approved' : 'Leave rejected', 'success');
    } catch (e) {
      this.ui.error(e);
    }
  }

  async sign() {
    let studentId: string | null = null;
    if (this.role() === 'PARENT') {
      const kids = this.unsignedKids();
      if (kids.length === 1) studentId = kids[0]._id;
      else {
        studentId = await new Promise<string | null>(async (resolve) => {
          const a = await this.sheet.create({
            header: 'Sign for which child?',
            buttons: [...kids.map((c) => ({ text: c.name, handler: () => resolve(c._id) })), { text: 'Cancel', role: 'cancel', handler: () => resolve(null) }],
          });
          await a.present();
        });
      }
    } else {
      studentId = await this.ui.prompt('Student ID', 'Paste the student ID');
    }
    if (!studentId) return;
    try {
      await this.api.post(`/school/homework/${this.id}/sign`, { studentId });
      await this.ui.toast('Homework signed', 'success');
      this.load();
    } catch (e) {
      this.ui.error(e);
    }
  }
}
