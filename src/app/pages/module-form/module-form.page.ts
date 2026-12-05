import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonInput, IonItem, IonList, IonSelect,
  IonSelectOption, IonSpinner, IonTextarea, IonTitle, IonToolbar, NavController,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { findModule } from '../../core/modules';

@Component({
  selector: 'app-module-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonList, IonItem, IonInput, IonTextarea,
    IonSelect, IonSelectOption, IonCheckbox, IonButton, IonSpinner],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button [defaultHref]="'/m/' + mod?.key" /></ion-buttons>
        <ion-title>New {{ mod?.title?.toLowerCase() }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (mod) {
        <form (ngSubmit)="save()">
          @if (isAdmin && branches().length > 1) {
            <ion-select class="field" fill="outline" label="Branch" labelPlacement="floating" interface="action-sheet" [(ngModel)]="branchId" name="branchId">
              @for (b of branches(); track b._id) { <ion-select-option [value]="b._id">{{ b.name }}</ion-select-option> }
            </ion-select>
          }
          @for (f of mod.fields; track f.key) {
            @switch (f.type) {
              @case ('select') {
                <ion-select class="field" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" interface="action-sheet"
                  [(ngModel)]="model[f.key]" [name]="f.key">
                  @for (o of f.options; track o) { <ion-select-option [value]="o">{{ o }}</ion-select-option> }
                </ion-select>
              }
              @case ('textarea') {
                <ion-textarea class="field" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" [autoGrow]="true" rows="3"
                  [(ngModel)]="model[f.key]" [name]="f.key" />
              }
              @case ('checkbox') {
                <ion-list><ion-item lines="none"><ion-checkbox [(ngModel)]="model[f.key]" [name]="f.key">{{ f.label }}</ion-checkbox></ion-item></ion-list>
              }
              @default {
                <ion-input class="field" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="stacked"
                  [type]="f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'"
                  [inputmode]="f.type === 'number' ? 'decimal' : 'text'" [(ngModel)]="model[f.key]" [name]="f.key" />
              }
            }
          }
          <ion-button expand="block" type="submit" [disabled]="busy()" class="submit">
            @if (busy()) { <ion-spinner name="crescent" /> } @else { Save }
          </ion-button>
        </form>
      }
    </ion-content>
  `,
  styles: `
    .field { margin-bottom: 14px; }
    .submit { margin-top: 12px; height: 48px; --border-radius: 12px; }
  `,
})
export class ModuleFormPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  private nav = inject(NavController);
  protected mod = findModule(inject(ActivatedRoute).snapshot.paramMap.get('key'));
  protected isAdmin = this.auth.user()?.role === 'SCHOOL_ADMIN';
  protected model: Record<string, any> = {};
  protected branches = signal<any[]>([]);
  protected branchId = this.auth.user()?.branchId || '';
  protected busy = signal(false);

  constructor() {
    if (this.isAdmin) {
      this.api.get('/branches').then((r) => {
        this.branches.set(r.data.items || []);
        if (!this.branchId && r.data.items?.length) this.branchId = r.data.items[0]._id;
      }).catch(() => {});
    }
    for (const f of this.mod?.fields || []) if (f.type === 'checkbox') this.model[f.key] = false;
  }

  async save() {
    if (!this.mod) return;
    const missing = this.mod.fields.find((f) => f.required && (this.model[f.key] === undefined || this.model[f.key] === ''));
    if (missing) return this.ui.toast(`${missing.label} is required`, 'danger');

    const body: Record<string, any> = {};
    for (const f of this.mod.fields) {
      const v = this.model[f.key];
      if (v === undefined || v === '') continue;
      body[f.key] = f.type === 'number' ? Number(v) : v;
    }
    if (this.isAdmin) body['branchId'] = this.branchId;

    this.busy.set(true);
    try {
      await this.api.post(`/school/${this.mod.path}`, body);
      await this.ui.toast('Saved', 'success');
      this.nav.back();
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.busy.set(false);
    }
  }
}
