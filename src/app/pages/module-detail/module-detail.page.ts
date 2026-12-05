import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonSpinner, IonText,
  IonTitle, IonToolbar, NavController,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { findModule, formatValue, labelFor } from '../../core/modules';

const HIDDEN = new Set(['_id', '__v', 'schoolId', 'branchId', 'createdBy', 'updatedAt', 'decidedBy']);

@Component({
  selector: 'app-module-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonList, IonItem, IonLabel, IonButton, IonIcon, IonSpinner, IonText],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button [defaultHref]="'/m/' + mod?.key" /></ion-buttons>
        <ion-title>{{ mod?.title }}</ion-title>
        @if (canDelete()) {
          <ion-buttons slot="end"><ion-button (click)="remove()" aria-label="Delete"><ion-icon slot="icon-only" name="trash-outline" /></ion-button></ion-buttons>
        }
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (!item() && !error()) {
        <div class="state"><ion-spinner /></div>
      } @else if (error()) {
        <div class="state"><ion-text color="danger"><p>{{ error() }}</p></ion-text></div>
      } @else {
        <h2 class="title">{{ fmt(item()[mod!.titleField]) }}</h2>
        <ion-list lines="full">
          @for (k of keys(); track k) {
            <ion-item>
              <ion-label>
                <p>{{ label(k) }}</p>
                <h3 class="value">{{ fmt(item()[k]) }}</h3>
              </ion-label>
            </ion-item>
          }
          <ion-item>
            <ion-label><p>Record ID (tap and hold to copy)</p><h3 class="value mono">{{ item()._id }}</h3></ion-label>
          </ion-item>
        </ion-list>

        <div class="actions">
          @if (canDecideLeave()) {
            <ion-button expand="block" color="success" (click)="decide('APPROVED')">Approve leave</ion-button>
            <ion-button expand="block" color="danger" fill="outline" (click)="decide('REJECTED')">Reject leave</ion-button>
          }
          @if (canSignHomework()) {
            <ion-button expand="block" (click)="sign()">Sign homework (parent acknowledgement)</ion-button>
          }
        </div>
      }
    </ion-content>
  `,
  styles: `
    .state { text-align: center; padding: 64px 24px; }
    .title { padding: 16px 16px 4px; margin: 0; font-size: 20px; font-weight: 700; }
    .value { white-space: normal; font-weight: 500; }
    .mono { font-family: monospace; font-size: 13px; user-select: all; }
    .actions { padding: 16px; display: grid; gap: 8px; }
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

  private role = computed(() => this.auth.user()?.role);
  protected canDelete = computed(() => this.role() === 'SCHOOL_ADMIN' && !!this.item());
  protected canDecideLeave = computed(() => this.mod?.key === 'leaves' && this.item()?.status === 'PENDING' && (this.role() === 'SCHOOL_ADMIN' || this.role() === 'TEACHER'));
  protected canSignHomework = computed(() => this.mod?.key === 'homework' && (this.role() === 'PARENT' || this.role() === 'SCHOOL_ADMIN'));

  protected keys = computed(() => {
    const it = this.item();
    if (!it || !this.mod) return [];
    const ordered = [...this.mod.fields.map((f) => f.key), ...Object.keys(it)];
    return [...new Set(ordered)].filter((k) => !HIDDEN.has(k) && k !== this.mod!.titleField && k in it);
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
    if (!(await this.ui.confirm('Delete?', 'This cannot be undone.', 'Delete'))) return;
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
      this.item.set(r.data.leave);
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
