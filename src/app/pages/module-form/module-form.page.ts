import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonInput, IonItem, IonList, IonSelect,
  IonSelectOption, IonSpinner, IonTextarea, IonIcon, IonTitle, IonToolbar, NavController,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { Field, findModule, singular } from '../../core/modules';
import { FamilyService } from '../../core/family.service';

@Component({
  selector: 'app-module-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonList, IonItem, IonInput, IonTextarea,
    IonSelect, IonSelectOption, IonCheckbox, IonButton, IonSpinner, IonIcon],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button [defaultHref]="'/m/' + mod?.key" text="" /></ion-buttons>
        <ion-title>New {{ one }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (mod) {
        <form class="tq-page" (ngSubmit)="save()">
          <div class="intro">
            <div class="ico"><ion-icon [name]="mod.icon" /></div>
            <div><h2>Add {{ one }}</h2><p>Fields marked * are required.</p></div>
          </div>
          <div class="tq-card tq-pad">
          @if (isAdmin && branches().length > 1) {
            <ion-select class="tq-input" fill="outline" label="Branch" labelPlacement="floating" interface="action-sheet" [(ngModel)]="branchId" name="branchId">
              @for (b of branches(); track b._id) { <ion-select-option [value]="b._id">{{ b.name }}</ion-select-option> }
            </ion-select>
          }
          @if (parentLeave) {
            @if (family.loaded() && !family.children().length) {
              <div class="warn"><ion-icon name="alert-circle-outline" /> Your account isn’t linked to a child yet. Please ask the school office to link it.</div>
            } @else {
              <ion-select class="tq-input" fill="outline" label="Child *" labelPlacement="floating" interface="action-sheet" placeholder="Choose your child"
                [(ngModel)]="childId" name="childId">
                @for (c of family.children(); track c._id) { <ion-select-option [value]="c._id">{{ c.name }}{{ c.className ? ' · ' + c.className : '' }}</ion-select-option> }
              </ion-select>
            }
          }
          @for (f of fields; track f.key) {
            @switch (f.type) {
              @case ('select') {
                <ion-select class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" interface="action-sheet"
                  [(ngModel)]="model[f.key]" [name]="f.key">
                  @for (o of f.options; track o) { <ion-select-option [value]="o">{{ o }}</ion-select-option> }
                </ion-select>
              }
              @case ('textarea') {
                <ion-textarea class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="floating" [autoGrow]="true" rows="3"
                  [(ngModel)]="model[f.key]" [name]="f.key" />
              }
              @case ('checkbox') {
                <ion-list><ion-item lines="none"><ion-checkbox [(ngModel)]="model[f.key]" [name]="f.key">{{ f.label }}</ion-checkbox></ion-item></ion-list>
              }
              @default {
                <ion-input class="tq-input" fill="outline" [label]="f.label + (f.required ? ' *' : '')" labelPlacement="stacked"
                  [type]="f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'"
                  [inputmode]="f.type === 'number' ? 'decimal' : 'text'" [(ngModel)]="model[f.key]" [name]="f.key" />
              }
            }
          }
          </div>
          <ion-button expand="block" type="submit" [disabled]="busy()" class="submit tq-btn tq-btn-gradient">
            @if (busy()) { <ion-spinner name="crescent" /> } @else { Save }
          </ion-button>
        </form>
      }
    </ion-content>
  `,
  styles: `
    .intro { display: flex; gap: 12px; align-items: center; margin: 4px 2px 14px; }
    .intro .ico { width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center; font-size: 22px; background: #eef3ff; color: var(--tq-blue); }
    .intro h2 { margin: 0; font-size: 18px; font-weight: 750; letter-spacing: -0.3px; }
    .intro p { margin: 2px 0 0; font-size: 13px; color: var(--tq-muted); }
    .tq-card ion-input:last-child, .tq-card ion-textarea:last-child, .tq-card ion-select:last-child { margin-bottom: 0; }
    .submit { margin-top: 16px; }
    .warn { display: flex; gap: 10px; align-items: flex-start; padding: 12px; margin-bottom: 14px; border-radius: 12px; background: #fff8eb; color: #92400e; font-size: 13.5px; }
    .warn ion-icon { font-size: 20px; flex: 0 0 20px; }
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
  protected one = singular(this.mod);
  protected family = inject(FamilyService);
  /** Parents applying for leave pick their child; the applicant fields are filled in for them. */
  protected parentLeave = this.mod?.key === 'leaves' && this.auth.user()?.role === 'PARENT';
  protected fields: Field[] = (this.mod?.fields || []).filter((f) => !(this.parentLeave && (f.key === 'applicantType' || f.key === 'applicantId')));
  protected childId = '';

  constructor() {
    if (this.parentLeave) {
      this.family.load().then((kids) => {
        if (kids.length === 1) this.childId = kids[0]._id;
      });
    }
    if (this.isAdmin) {
      this.api.get('/branches').then((r) => {
        this.branches.set(r.data.items || []);
        if (!this.branchId && r.data.items?.length) this.branchId = r.data.items[0]._id;
      }).catch(() => {});
    }
    for (const f of this.fields) if (f.type === 'checkbox') this.model[f.key] = false;
  }

  async save() {
    if (!this.mod) return;
    if (this.parentLeave && !this.childId) return this.ui.toast('Please choose your child', 'danger');
    const missing = this.fields.find((f) => f.required && (this.model[f.key] === undefined || this.model[f.key] === ''));
    if (missing) return this.ui.toast(`${missing.label} is required`, 'danger');

    const body: Record<string, any> = {};
    if (this.parentLeave) Object.assign(body, { applicantType: 'STUDENT', applicantId: this.childId });
    for (const f of this.fields) {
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
