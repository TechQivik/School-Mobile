import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButtons, IonContent, IonHeader, IonMenuButton, IonSpinner, IonTitle, IonToggle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { FilesService } from '../../core/files.service';
import { UiService } from '../../core/ui.service';
import { logoColors, logoToJpeg } from '../../core/logo-tools';
import { examStyles } from './exam-common';

const LAYOUTS = [['modern', 'Modern', 'Coloured band'], ['classic', 'Classic', 'Centred logo'], ['minimal', 'Minimal', 'Clean']];

/** School Admin: report card design. Logo → AI suggests the design → change → preview PDF → save. */
@Component({
  selector: 'app-report-design',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSpinner, IonToggle],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Report card design</ion-title></ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        @if (!d()) { <div class="tq-empty"><ion-spinner /></div> } @else {
          @let x = d();
          <div class="tq-card tq-pad logo">
            <div class="lb">@if (x.logo) { <img [src]="x.logo" alt="School logo" /> } @else { <span>No logo</span> }</div>
            <div class="lr">
              <label class="btn alt up">{{ busy() === 'logo' ? 'Reading…' : x.logo ? 'Change logo' : 'Upload school logo' }}<input type="file" accept="image/*" hidden (change)="pickLogo($event)" /></label>
              @if (colors().length) { <div class="sw">@for (c of colors(); track c) { <button [style.background]="c" (click)="set({ primaryColor: c })" [attr.aria-label]="'Use colour ' + c"></button> }</div> }
            </div>
          </div>
          <button class="btn" [disabled]="!!busy()" (click)="suggest()">{{ busy() === 'ai' ? 'Qivi is designing…' : '✨ Suggest design with AI' }}</button>
          @if (x.aiReason) { <div class="ok">✨ {{ x.aiReason }}</div> }
          <div class="tq-section-title">Layout</div>
          <div class="lay">@for (l of layouts; track l[0]) { <button [class.on]="x.layout === l[0]" (click)="set({ layout: l[0] })"><b>{{ l[1] }}</b><small>{{ l[2] }}</small></button> }</div>
          <div class="tq-section-title">Colours & text</div>
          <div class="tq-card tq-pad fields">
            <label>Main colour<span class="cf"><input type="color" [ngModel]="x.primaryColor" (ngModelChange)="set({ primaryColor: $event })" /><input [ngModel]="x.primaryColor" (ngModelChange)="set({ primaryColor: $event })" /></span></label>
            <label>Accent colour<span class="cf"><input type="color" [ngModel]="x.accentColor" (ngModelChange)="set({ accentColor: $event })" /><input [ngModel]="x.accentColor" (ngModelChange)="set({ accentColor: $event })" /></span></label>
            <label>Title<input maxlength="40" [ngModel]="x.title" (ngModelChange)="set({ title: $event })" /></label>
            <label>Line under school name<input maxlength="90" [ngModel]="x.subtitle" (ngModelChange)="set({ subtitle: $event })" placeholder="Motto or address" /></label>
            <label>Remarks heading<input maxlength="40" [ngModel]="x.remarksLabel" (ngModelChange)="set({ remarksLabel: $event })" /></label>
            <label>Footer note<input maxlength="110" [ngModel]="x.footerNote" (ngModelChange)="set({ footerNote: $event })" /></label>
            <label>Signatures (comma separated)<input [ngModel]="(x.signatures || []).join(', ')" (ngModelChange)="set({ signatures: splitSig($event) })" /></label>
          </div>
          <div class="tq-section-title">Show</div>
          <div class="tq-card tq-pad">
            @for (t of toggles; track t[0]) { <div class="tg"><span>{{ t[1] }}</span><ion-toggle [checked]="!!$any(x)[t[0]]" (ionChange)="flag(t[0], $any($event).detail.checked)" /></div> }
          </div>
          <button class="btn alt" [disabled]="!!busy()" (click)="preview()">{{ busy() === 'pv' ? 'Preparing…' : 'Preview (sample PDF)' }}</button>
          <button class="btn" [disabled]="!!busy() || !dirty()" (click)="save()">{{ busy() === 'save' ? 'Saving…' : 'Save design' }}</button>
        }
      </div>
    </ion-content>
  `,
  styles: examStyles + `
    .logo { display: flex; gap: 14px; align-items: center; }
    .lb { width: 76px; height: 76px; border-radius: 16px; border: 1px dashed #cbd5e1; display: grid; place-items: center; overflow: hidden; color: var(--tq-muted); font-size: 12px; flex: none; }
    .lb img { width: 100%; height: 100%; object-fit: contain; }
    .lr { flex: 1; } .up { margin-top: 0; }
    .sw { display: flex; gap: 8px; margin-top: 8px; } .sw button { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px #cbd5e1; }
    .lay { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .lay button { border: 1.5px solid var(--tq-border); background: #fff; border-radius: 14px; padding: 10px; text-align: left; font: inherit; }
    .lay button b { display: block; font-size: 14px; } .lay small { font-size: 11.5px; color: var(--tq-muted); }
    .lay button.on { border-color: #1447e6; background: #eef4ff; }
    .fields { display: flex; flex-direction: column; gap: 10px; }
    .fields label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--tq-muted); font-weight: 650; }
    .fields input { height: 42px; border: 1px solid var(--tq-border); border-radius: 12px; padding: 0 12px; font: inherit; font-size: 15px; color: var(--tq-text); }
    .cf { display: flex; gap: 8px; } .cf input[type=color] { width: 52px; padding: 2px; } .cf input:last-child { flex: 1; }
    .tg { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; font-size: 15px; }
  `,
})
export class ReportDesignPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private files = inject(FilesService);
  protected layouts = LAYOUTS;
  protected toggles = [['showRank', 'Rank'], ['showAttendance', 'Attendance'], ['showRemarks', 'Teacher remarks'], ['showGradeScale', 'Grading scale']];
  protected d = signal<any>(null);
  protected saved = signal(false);
  protected dirty = signal(false);
  protected colors = signal<string[]>([]);
  protected busy = signal('');

  async ionViewWillEnter() {
    if (this.d()) return;
    try {
      const r = await this.api.get('/school/report-card/design');
      this.d.set(r.data.design); this.saved.set(r.data.saved);
      if (r.data.design.logo) logoColors(r.data.design.logo).then((c) => this.colors.set(c)).catch(() => undefined);
    } catch (e) { this.ui.error(e); }
  }
  flag(k: string, v: boolean) { this.set({ [k]: v }); }
  set(patch: any) { this.d.update((x) => ({ ...x, ...patch })); this.dirty.set(true); }
  splitSig = (v: string) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);

  async pickLogo(ev: Event) {
    const input = ev.target as HTMLInputElement; const f = input.files?.[0]; input.value = '';
    if (!f) return;
    this.busy.set('logo');
    try {
      const logo = await logoToJpeg(f); const cs = await logoColors(logo);
      this.colors.set(cs); this.set({ logo });
      if (!this.saved()) { this.busy.set(''); await this.suggest(cs); }
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async suggest(cs = this.colors()) {
    this.busy.set('ai');
    try {
      const r = await this.api.post('/school/report-card/design/suggest', { logoColors: cs });
      const logo = this.d().logo;
      this.d.set({ ...this.d(), ...r.data.design, logo }); this.dirty.set(true);
      this.ui.toast(r.data.ai ? 'Qivi suggested a design – check the preview.' : 'Design made from your logo colours.', 'success');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async preview() {
    this.busy.set('pv');
    try { await this.files.downloadAndOpen('/school/report-card/preview', 'Report-card-preview.pdf', 'Report card preview', { design: this.d() }); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
  async save() {
    this.busy.set('save');
    try { const r = await this.api.put('/school/report-card/design', this.d()); this.ui.toast(r.message, 'success'); this.saved.set(true); this.dirty.set(false); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(''); }
  }
}
