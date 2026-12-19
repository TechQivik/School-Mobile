import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonTitle, IonToolbar } from '@ionic/angular';
import { AuthService } from '../../core/auth.service';
import { humanize } from '../../core/custom-screens';

/** A screen the Super Admin made in Module master: shows its fields as a form (same as the website – saving is not enabled yet). */
@Component({
  selector: 'app-custom-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>{{ title() }}</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        <p class="sub">{{ screen() ? moduleName() : 'School module' }}</p>
        @if (!allowed()) {
          <div class="tq-card tq-empty"><div class="ico"><ion-icon name="lock-closed-outline" /></div><h3>No access</h3><p>You do not have access to {{ title() }}.</p></div>
        } @else if (screenKey && !screen()) {
          <div class="tq-card tq-empty">This screen is inactive or is no longer available.</div>
        } @else if (!screen()) {
          <div class="tq-card tq-empty"><div class="ico"><ion-icon name="cube-outline" /></div><p>This module does not have a configured screen yet.</p></div>
        } @else if (!fields().length) {
          <div class="tq-card tq-empty">No fields have been configured for this screen yet. Ask your Super Admin to add fields in Module master.</div>
        } @else {
          <section class="tq-card form fx-up">
            @for (f of fields(); track f.key; let i = $index) {
              <div class="fld" [style.animation-delay]="i * 35 + 'ms'">
                @if (f.type === 'checkbox') {
                  <label class="ck"><input type="checkbox" [checked]="!!values()[f.key]" (change)="set(f.key, $any($event.target).checked)" /> {{ f.label }}{{ f.required ? ' *' : '' }}</label>
                } @else {
                  <span class="lb">{{ f.label }}{{ f.required ? ' *' : '' }}</span>
                  @switch (f.type) {
                    @case ('select') {
                      <select [value]="values()[f.key] || ''" (change)="set(f.key, $any($event.target).value)"><option value="">Select {{ f.label }}</option>
                        @for (o of f.options || []; track o.value) { <option [value]="o.value">{{ o.label }}</option> }</select>
                    }
                    @case ('radio') {
                      <div class="radios">@for (o of f.options || []; track o.value) {
                        <button type="button" class="rd" [class.on]="values()[f.key] === o.value" (click)="set(f.key, o.value)">{{ o.label }}</button> }</div>
                    }
                    @case ('textarea') { <textarea [rows]="f.rows || 4" [placeholder]="f.placeholder || ''" [value]="values()[f.key] || ''" (input)="set(f.key, $any($event.target).value)"></textarea> }
                    @default { <input [type]="f.type === 'number' || f.type === 'date' ? f.type : 'text'" [attr.min]="f.type === 'number' ? f.min : null" [attr.max]="f.type === 'number' ? f.max : null" [placeholder]="f.placeholder || ''" [value]="values()[f.key] || ''" (input)="set(f.key, $any($event.target).value)" /> }
                  }
                }
              </div>
            }
          </section>
          <p class="note"><ion-icon name="information-circle-outline" /> This screen shows its configured fields. Saving records is not enabled for custom screens yet.</p>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .sub { color: #64748b; margin: 2px 2px 12px; font-size: 13.5px; }
    .form { padding: 14px; display: grid; gap: 12px; }
    .fld { display: grid; gap: 5px; animation: fxUp .4s var(--ease-out) both; }
    .lb { font-size: 12.5px; font-weight: 600; color: #475569; }
    input, select, textarea { width: 100%; border: 1px solid #e2e8f0; border-radius: 12px; background: #f8fafc; padding: 11px 12px; font: inherit; font-size: 15px; color: #0f172a; }
    input, select { height: 46px; padding: 0 12px; }
    .ck { display: flex; gap: 10px; align-items: center; font-weight: 600; } .ck input { width: 20px; height: 20px; }
    .radios { display: flex; flex-wrap: wrap; gap: 8px; }
    .rd { border: 1px solid #e2e8f0; background: #fff; border-radius: 99px; padding: 8px 14px; font: inherit; font-weight: 600; transition: all .15s; }
    .rd.on { background: var(--tq-blue); border-color: var(--tq-blue); color: #fff; }
    .note { display: flex; gap: 6px; align-items: flex-start; color: #64748b; font-size: 12.5px; margin: 12px 2px; }
  `,
})
export class CustomScreenPage {
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  protected moduleKey = decodeURIComponent(this.route.snapshot.paramMap.get('moduleKey') || '');
  protected screenKey = decodeURIComponent(this.route.snapshot.paramMap.get('screenKey') || '');
  protected moduleName = computed(() => this.auth.moduleLabels()[this.moduleKey] || humanize(this.moduleKey));
  protected screen = computed(() => (this.auth.moduleScreens()[this.moduleKey] || []).find((s) => s.key === this.screenKey && s.isActive));
  protected title = computed(() => this.screen()?.name || this.moduleName());
  protected fields = computed(() => [...(this.screen()?.fields || [])].sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0)));
  protected allowed = computed(() => {
    const role = this.auth.user()?.role, perms = this.auth.permissions();
    return this.auth.modules().has(this.moduleKey) && (perms?.[this.moduleKey] ?? (role === 'SCHOOL_ADMIN' ? ['view'] : [])).includes('view');
  });
  protected values = signal<Record<string, any>>({});
  set(k: string, v: any) { this.values.update((x) => ({ ...x, [k]: v })); }
}
