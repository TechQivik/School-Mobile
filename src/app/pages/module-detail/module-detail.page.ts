import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  ActionSheetController, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar, NavController,
} from '@ionic/angular';
import { FamilyService } from '../../core/family.service';
import { ApiService } from '../../core/api.service';
import { AiService } from '../../core/ai.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { findModule, formatValue, labelFor } from '../../core/modules';
import { chipClass, initials, tint } from '../../core/format';

const HIDDEN = new Set(['_id', '__v', 'schoolId', 'branchId', 'createdBy', 'updatedAt', 'decidedBy', 'signatures', 'readBy']);

@Component({
  selector: 'app-module-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonButton, IonIcon, IonSpinner],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button [defaultHref]="'/m/' + mod?.key" text="" /></ion-buttons>
        <ion-title>{{ mod?.title }}</ion-title>
        @if (canDelete()) {
          <ion-buttons slot="end"><ion-button (click)="remove()" aria-label="Delete"><ion-icon slot="icon-only" name="trash-outline" /></ion-button></ion-buttons>
        }
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        @if (!item() && !error()) {
          <div class="tq-empty"><ion-spinner /></div>
        } @else if (error()) {
          <div class="tq-card tq-empty"><div class="ico err"><ion-icon name="alert-circle-outline" /></div><h3>Couldn’t open this record</h3><p>{{ error() }}</p></div>
        } @else {
          <section class="head tq-card">
            <div class="tq-avatar big" [style.background]="tone().bg" [style.color]="tone().fg">{{ ini() }}</div>
            <div class="grow">
              <h2>{{ fmt(item()[mod!.titleField]) }}</h2>
              <div class="meta">Added {{ fmt(item().createdAt) }}</div>
            </div>
            @if (mod!.badgeField && item()[mod!.badgeField] !== undefined) {
              <span [class]="'tq-chip ' + chip(item()[mod!.badgeField])">{{ fmt(item()[mod!.badgeField]) }}</span>
            }
          </section>

          <div class="tq-section-title">Details</div>
          <section class="tq-card fields">
            @for (k of keys(); track k) {
              <div class="field">
                <div class="k">{{ label(k) }}</div>
                <div class="v">{{ show(k) }}</div>
              </div>
            }
            @if (signedCount() !== null) {
              <div class="field">
                <div class="k">Parent signatures</div>
                <div class="v">{{ signedCount() }}{{ mySigned() ? ' · signed by you ✓' : '' }}</div>
              </div>
            }
            <div class="field">
              <div class="k">Record ID</div>
              <div class="v mono">{{ item()._id }}</div>
            </div>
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

          @if (canDecideLeave() || canSignHomework()) {
            <div class="tq-section-title">Actions</div>
            <div class="actions">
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
    .head { display: flex; align-items: center; gap: 14px; padding: 16px; }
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
  private api = inject(ApiService);
  protected ai = inject(AiService);
  protected tamil = signal('');
  protected showTa = signal(false);
  protected trBusy = signal(false);
  /** Notices, homework, activities and events can be read in Tamil when the AI Assistant is on. */
  protected canTranslate = computed(() => this.ai.enabled() && !!this.item() && ['notifications', 'homework', 'daily-activities', 'events'].includes(this.mod?.key || ''));
  private auth = inject(AuthService);
  private ui = inject(UiService);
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
  protected canDelete = computed(() => this.role() === 'SCHOOL_ADMIN' && !!this.item());
  protected canDecideLeave = computed(() => this.mod?.key === 'leaves' && this.item()?.status === 'PENDING' && (this.role() === 'SCHOOL_ADMIN' || this.role() === 'TEACHER'));
  protected canSignHomework = computed(() => this.mod?.key === 'homework' && (this.role() === 'SCHOOL_ADMIN' || (this.role() === 'PARENT' && this.unsignedKids().length > 0)));
  /** Parent's children in this homework's class who have not signed yet. */
  private unsignedKids = computed(() => {
    const it = this.item();
    if (!it || this.mod?.key !== 'homework') return [];
    const signed = new Set((it.signatures || []).map((x: any) => String(x.studentId)));
    return this.family.children().filter((c) => String(c.classId) === String(it.classId) && !signed.has(String(c._id)));
  });
  protected signedCount = computed(() => (this.mod?.key === 'homework' && this.item() ? (this.item().signatures || []).length : null));
  protected mySigned = computed(() => {
    const it = this.item();
    if (!it || this.role() !== 'PARENT') return false;
    const signed = new Set((it.signatures || []).map((x: any) => String(x.studentId)));
    return this.family.children().some((c) => signed.has(String(c._id)));
  });
  protected ini = computed(() => initials(String(this.item()?.[this.mod!.titleField] ?? '')));
  protected tone = computed(() => tint(String(this.item()?.[this.mod!.titleField] ?? '')));

  protected keys = computed(() => {
    const it = this.item();
    if (!it || !this.mod) return [];
    const ordered = [...this.mod.fields.map((f) => f.key), ...Object.keys(it)];
    return [...new Set(ordered)].filter((k) => !HIDDEN.has(k) && k !== this.mod!.titleField && k !== this.mod!.badgeField && k !== 'createdAt' && k in it);
  });

  /** Shows the child's name instead of a raw id when the record is about the parent's own child. */
  protected show(k: string) {
    const v = this.item()?.[k];
    if ((k === 'applicantId' || k === 'studentId') && this.family.nameOf(v)) return this.family.nameOf(v);
    if (k === 'classId') {
      const c = this.family.children().find((x) => String(x.classId) === String(v) && x.className);
      if (c) return c.className!;
    }
    return this.fmt(v);
  }

  protected label(k: string) {
    if (k === 'classId' && this.family.isFamily()) return 'Class';
    return this.mod ? labelFor(this.mod, k) : k;
  }

  ionViewWillEnter() {
    this.load();
    if (this.family.isFamily()) this.family.load();
  }

  async load() {
    if (!this.mod) return this.error.set('Unknown module.');
    try {
      const r = await this.api.get(`/school/${this.mod.path}/${this.id}`);
      this.item.set(r.data.item);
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
