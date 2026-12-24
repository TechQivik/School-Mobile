import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonSpinner } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

// Permission (a few hours) may be asked more than once a day, so the server no longer blocks duplicates for it.
const TYPES: [string, string, string][] = [['LEAVE', 'Leave', 'Same person, overlapping days'], ['OD', 'On duty (OD)', 'Same person, overlapping days']];

/** School settings → Leave rules: which request types may not be applied twice for the same dates (same as the website). */
@Component({
  selector: 'app-leave-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonSpinner],
  template: `
    <div class="tq-section-title">Leave rules</div>
    <section class="tq-card box fx-up">
      <p class="help">Block a second request for the same person on overlapping dates:</p>
      @if (types()) {
        @for (t of all; track t[0]) {
          <button type="button" class="sw" [class.on]="types()!.includes(t[0])" (click)="toggle(t[0])" [attr.aria-pressed]="types()!.includes(t[0])"><i></i><span><b>{{ t[1] }}</b><small>{{ t[2] }}</small></span></button>
        }
        <button class="btn" [disabled]="busy()" (click)="save()">@if (busy()) { <ion-spinner name="crescent" /> } @else { Save leave rules }</button>
      } @else { <div class="tq-empty"><ion-spinner /></div> }
    </section>
  `,
  styles: `
    .box { padding: 14px; display: grid; gap: 8px; } .help { margin: 0 0 4px; color: #475569; font-size: 13.5px; }
    .sw { display: flex; align-items: center; gap: 12px; border: 0; background: none; font: inherit; text-align: left; padding: 6px 0; color: #0f172a; }
    .sw span { display: grid; } .sw small { color: #64748b; font-size: 12.5px; }
    .sw i { width: 44px; height: 26px; border-radius: 99px; background: #cbd5e1; position: relative; transition: background .2s; flex: none; }
    .sw i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.2); transition: transform .2s cubic-bezier(.34,1.56,.64,1); }
    .sw.on i { background: var(--tq-blue); } .sw.on i::after { transform: translateX(18px); }
    .btn { margin-top: 6px; height: 46px; border: 0; border-radius: 14px; color: #fff; background: var(--tq-gradient); font: inherit; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 8px; } .btn:disabled { opacity: .6; }
    ion-spinner { width: 18px; height: 18px; }
  `,
})
export class LeaveSettingsComponent {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected all = TYPES;
  protected types = signal<string[] | null>(null);
  protected busy = signal(false);
  constructor() { this.api.get('/school/leave-settings').then((r) => this.types.set((r.data.duplicateBlockTypes || []).filter((t: string) => t !== 'PERMISSION'))).catch(() => this.types.set(['LEAVE', 'OD'])); }
  toggle(t: string) { const l = this.types() || []; this.types.set(l.includes(t) ? l.filter((x) => x !== t) : [...l, t]); }
  async save() {
    this.busy.set(true);
    try { const r = await this.api.put('/school/leave-settings', { duplicateBlockTypes: this.types() || [] }); this.types.set(r.data.duplicateBlockTypes); this.ui.toast('Leave rules saved', 'success'); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
