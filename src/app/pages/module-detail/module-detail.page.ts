import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar, NavController,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { findModule, formatValue, labelFor } from '../../core/modules';
import { chipClass, initials, tint } from '../../core/format';

const HIDDEN = new Set(['_id', '__v', 'schoolId', 'branchId', 'createdBy', 'updatedAt', 'decidedBy']);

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
                <div class="v">{{ fmt(item()[k]) }}</div>
              </div>
            }
            <div class="field">
              <div class="k">Record ID</div>
              <div class="v mono">{{ item()._id }}</div>
            </div>
          </section>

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
  `,
})
export class ModuleDetailPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private nav = inject(NavController);
  private route = inject(ActivatedRoute);
  protected mod = findModule(this.route.snapshot.paramMap.get('key'));
  private id = this.route.snapshot.paramMap.get('id');

  protected item = signal<any>(null);
  protected error = signal('');
  protected fmt = formatValue;
  protected chip = chipClass;

  private role = computed(() => this.auth.user()?.role);
  protected canDelete = computed(() => this.role() === 'SCHOOL_ADMIN' && !!this.item());
  protected canDecideLeave = computed(() => this.mod?.key === 'leaves' && this.item()?.status === 'PENDING' && (this.role() === 'SCHOOL_ADMIN' || this.role() === 'TEACHER'));
  protected canSignHomework = computed(() => this.mod?.key === 'homework' && (this.role() === 'PARENT' || this.role() === 'SCHOOL_ADMIN'));
  protected ini = computed(() => initials(String(this.item()?.[this.mod!.titleField] ?? '')));
  protected tone = computed(() => tint(String(this.item()?.[this.mod!.titleField] ?? '')));

  protected keys = computed(() => {
    const it = this.item();
    if (!it || !this.mod) return [];
    const ordered = [...this.mod.fields.map((f) => f.key), ...Object.keys(it)];
    return [...new Set(ordered)].filter((k) => !HIDDEN.has(k) && k !== this.mod!.titleField && k !== this.mod!.badgeField && k !== 'createdAt' && k in it);
  });

  protected label(k: string) {
    return this.mod ? labelFor(this.mod, k) : k;
  }

  ionViewWillEnter() {
    this.load();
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
    const studentId = await this.ui.prompt('Student ID', 'Paste your child’s student ID');
    if (!studentId) return;
    try {
      await this.api.post(`/school/homework/${this.id}/sign`, { studentId, parentId: this.auth.user()?.id });
      await this.ui.toast('Homework signed', 'success');
      this.load();
    } catch (e) {
      this.ui.error(e);
    }
  }
}
