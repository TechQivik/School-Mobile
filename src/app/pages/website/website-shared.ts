// School Website (mobile): shared loader, image upload with resizing, media picker and the field editor.
import { ChangeDetectionStrategy, Component, EventEmitter, Injectable, Input, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonIcon, IonModal, IonSpinner } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { API_URL, WEB_URL } from '../../core/config';

export const mediaSrc = (v: string) => {
  const s = String(v || '');
  if (!s) return '';
  if (s.startsWith('media:')) return `${API_URL}/public/site-media/${s.slice(6)}`;
  if (s.startsWith('/public/')) return API_URL + s;
  return /^https:\/\//.test(s) ? s : '';
};
export const openWeb = (path: string) => window.open(/^https?:/.test(path) ? path : WEB_URL + path, '_blank', 'noopener');

@Injectable({ providedIn: 'root' })
export class WebsiteStore {
  private api = inject(ApiService);
  readonly data = signal<any>(null);
  readonly error = signal('');
  async load() {
    try { const r = await this.api.get('/school/website'); this.data.set(r.data); this.error.set(''); return r.data; }
    catch (e: any) { this.error.set(e?.message || 'Could not load the website.'); return null; }
  }
}

/** Resize a picked photo on the phone (max 1600 px) before upload. */
export function readFile(file: File): Promise<{ dataUrl: string; width?: number; height?: number }> {
  return new Promise((ok, bad) => {
    if (file.type === 'application/pdf') { const r = new FileReader(); r.onload = () => ok({ dataUrl: String(r.result) }); r.onerror = () => bad(new Error('Could not read the file.')); r.readAsDataURL(file); return; }
    if (!/^image\//.test(file.type)) return bad(new Error('Choose a photo or a PDF.'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let q = 0.8, out = c.toDataURL('image/jpeg', q);
      while (out.length > 1.9e6 && q > 0.4) { q -= 0.12; out = c.toDataURL('image/jpeg', q); }
      ok({ dataUrl: out, width: c.width, height: c.height });
    };
    img.onerror = () => bad(new Error('Could not open the photo.'));
    img.src = url;
  });
}
export async function uploadFile(api: ApiService, file: File) {
  const r = await readFile(file);
  return (await api.post('/school/website/media', { ...r, name: file.name || 'photo.jpg' })).data.item;
}

@Component({
  selector: 'ws-media-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonSpinner, IonModal],
  template: `
    <ion-modal [isOpen]="true" (didDismiss)="close.emit()" [initialBreakpoint]="0.85" [breakpoints]="[0, 0.85, 1]"><ng-template>
      <div class="wsm-sheet">
        <div class="wsm-head"><b>{{ kind === 'DOCUMENT' ? 'Choose a file' : 'Choose a photo' }}</b><button (click)="close.emit()"><ion-icon name="close-outline" /></button></div>
        <label class="wsm-upload">@if (busy()) { <ion-spinner name="dots" /> } @else { <ion-icon name="cloud-upload-outline" /> Upload from phone }
          <input type="file" hidden [accept]="kind === 'DOCUMENT' ? 'application/pdf' : 'image/*'" (change)="up($event)" data-testid="wsm-upload" /></label>
        @if (err()) { <p class="wsm-err">{{ err() }}</p> }
        <div class="wsm-grid">
          @for (m of items(); track m._id) {
            @if (kind === 'ANY' || m.kind === kind) { <button class="wsm-item" (click)="pick.emit(m.ref)">@if (m.kind === 'IMAGE') { <img [src]="src(m.url)" alt="" loading="lazy" /> } @else { <span>📄</span> }<small>{{ m.name }}</small></button> }
          } @empty { <p class="wsm-empty">No files yet. Upload one.</p> }
        </div>
      </div>
    </ng-template></ion-modal>`,
  styles: [`
    .wsm-overlay { position: fixed; inset: 0; background: rgba(15,23,42,.5); z-index: 2000; display: flex; align-items: flex-end; }
    .wsm-sheet { background: #fff; height: 100%; padding: 14px; overflow-y: auto; }
    .wsm-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; } .wsm-head button { border: 0; background: none; font-size: 22px; }
    .wsm-upload { display: flex; align-items: center; justify-content: center; gap: 8px; height: 46px; border-radius: 12px; background: var(--tq-primary, #1447e6); color: #fff; font-weight: 700; margin-bottom: 12px; }
    .wsm-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .wsm-item { border: 1px solid #e2e8f0; background: #fff; border-radius: 10px; padding: 4px; display: grid; gap: 2px; }
    .wsm-item img, .wsm-item span { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 7px; display: grid; place-items: center; font-size: 28px; background: #f8fafc; }
    .wsm-item small { font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .wsm-err { color: #b91c1c; font-size: 13px; } .wsm-empty { grid-column: 1 / -1; color: #64748b; text-align: center; }
  `],
})
export class MediaPickerComponent {
  private api = inject(ApiService);
  @Input() kind: 'IMAGE' | 'DOCUMENT' | 'ANY' = 'IMAGE';
  @Output() pick = new EventEmitter<string>();
  @Output() close = new EventEmitter<void>();
  protected items = signal<any[]>([]);
  protected busy = signal(false);
  protected err = signal('');
  protected src = mediaSrc;
  constructor() { this.api.get('/school/website/media').then((r) => this.items.set(r.data.items || [])).catch((e) => this.err.set(e?.message || 'Could not load media.')); }
  async up(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!f) return;
    this.busy.set(true); this.err.set('');
    try { const m = await uploadFile(this.api, f); this.pick.emit(m.ref); } catch (e: any) { this.err.set(e?.message || 'Upload failed.'); } finally { this.busy.set(false); }
  }
}

/** Edits one field of a section (type from the component catalogue). Lists open as nested cards. */
@Component({
  selector: 'ws-field',
  changeDetection: ChangeDetectionStrategy.Default,
  imports: [FormsModule, IonIcon, MediaPickerComponent],
  template: `
    @switch (f[2]) {
      @case ('toggle') { <label class="wsf-check"><input type="checkbox" [ngModel]="!!value" (ngModelChange)="set($event)" /> {{ f[1] }}</label> }
      @case ('list') {
        <div class="wsf-label">{{ f[1] }} ({{ (value || []).length }})</div>
        @for (it of (value || []); track $index; let i = $index) {
          <div class="wsf-item" [class.open]="open === i">
            <div class="wsf-item-head" (click)="open = open === i ? -1 : i">
              @if (it?.image) { <img [src]="src(it.image)" alt="" /> }
              <span>{{ i + 1 }}. {{ it?.title || it?.name || it?.label || it?.q || 'Item' }}</span>
              <button (click)="$event.stopPropagation(); move(i, -1)" [disabled]="!i"><ion-icon name="arrow-up-outline" /></button>
              <button (click)="$event.stopPropagation(); move(i, 1)" [disabled]="i === value.length - 1"><ion-icon name="arrow-down-outline" /></button>
              <button (click)="$event.stopPropagation(); remove(i)"><ion-icon name="trash-outline" /></button>
            </div>
            @if (open === i) { <div class="wsf-item-body">@for (sf of f[3]; track sf[0]) { <ws-field [f]="sf" [value]="it?.[sf[0]]" [pages]="pages" (changed)="setItem(i, sf[0], $event)" /> }</div> }
          </div>
        }
        <button class="wsf-add" (click)="addItem()"><ion-icon name="add-outline" /> Add item</button>
      }
      @default {
        <label class="wsf-field"><span class="wsf-label">{{ f[1] }}</span>
          @switch (f[2]) {
            @case ('textarea') { <textarea rows="4" [ngModel]="value || ''" (ngModelChange)="set($event)"></textarea> }
            @case ('number') { <input type="number" [ngModel]="value" (ngModelChange)="set($event === null || $event === '' ? '' : +$event)" /> }
            @case ('select') { <select [ngModel]="value || ''" (ngModelChange)="set($event)">@for (o of f[3]; track o[0]) { <option [value]="o[0]">{{ o[1] }}</option> }</select> }
            @case ('image') {
              <div class="wsf-img">@if (src(value)) { <img [src]="src(value)" alt="" /> } @else { <span>{{ value ? '📄' : 'No file' }}</span> }
                <button type="button" (click)="picking = true">{{ value ? 'Change' : 'Choose' }}</button>@if (value) { <button type="button" (click)="set('')">Remove</button> }</div>
            }
            @case ('link') { <select [ngModel]="pageLink(value)" (ngModelChange)="$event === '__custom' ? null : set($event)"><option value="__custom">{{ pageLink(value) === '__custom' ? (value || 'No link') : 'Type a web link below' }}</option>@for (p of pages; track p.slug) { <option [value]="p.isHome ? '/' : '/' + p.slug">{{ p.title }}</option> }</select>
              <input [ngModel]="value || ''" (ngModelChange)="set($event)" placeholder="/admissions or https://…" /> }
            @default { <input [ngModel]="value || ''" (ngModelChange)="set($event)" /> }
          }
        </label>
      }
    }
    @if (picking) { <ws-media-picker [kind]="f[0] === 'file' ? 'DOCUMENT' : 'IMAGE'" (close)="picking = false" (pick)="set($event); picking = false" /> }`,
  styles: [`
    :host { display: block; margin-bottom: 12px; }
    .wsf-field { display: grid; gap: 5px; } .wsf-label { font-size: 12.5px; font-weight: 700; color: #334155; }
    input, select, textarea { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
    .wsf-check { display: flex; gap: 8px; align-items: center; font-size: 14px; } .wsf-check input { width: 20px; height: 20px; }
    .wsf-img { display: flex; gap: 8px; align-items: center; } .wsf-img img, .wsf-img span { width: 70px; height: 52px; object-fit: cover; border-radius: 8px; background: #f1f5f9; display: grid; place-items: center; font-size: 11px; color: #94a3b8; }
    .wsf-img button, .wsf-add { border: 1px solid #c7d2fe; background: #eef2ff; color: #3730a3; border-radius: 999px; padding: 6px 12px; font-weight: 700; font-size: 12.5px; }
    .wsf-item { border: 1px solid #e2e8f0; border-radius: 10px; margin: 6px 0; } .wsf-item-head { display: flex; align-items: center; gap: 4px; padding: 8px; font-size: 13px; }
    .wsf-item-head span { flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; } .wsf-item-head img { width: 34px; height: 26px; object-fit: cover; border-radius: 4px; }
    .wsf-item-head button { border: 0; background: none; font-size: 16px; color: #475569; padding: 4px; } .wsf-item-head button:disabled { opacity: .3; }
    .wsf-item-body { padding: 4px 10px 6px; border-top: 1px solid #f1f5f9; }
  `],
})
export class FieldComponent {
  @Input() f!: any[];
  @Input() value: any;
  @Input() pages: any[] = [];
  @Output() changed = new EventEmitter<any>();
  protected open = 0;
  protected picking = false;
  protected src = mediaSrc;
  set(v: any) { this.value = v; this.changed.emit(v); }
  pageLink(v: string) { const s = String(v || ''); return this.pages.some((p) => (p.isHome ? '/' : '/' + p.slug) === s) ? s : '__custom'; }
  setItem(i: number, k: string, v: any) { const a = [...(this.value || [])]; a[i] = { ...(a[i] || {}), [k]: v }; this.set(a); }
  move(i: number, d: number) { const a = [...this.value]; const [x] = a.splice(i, 1); a.splice(i + d, 0, x); this.open = i + d; this.set(a); }
  remove(i: number) { this.set(this.value.filter((_: any, j: number) => j !== i)); }
  addItem() { const a = [...(this.value || []), {}]; this.open = a.length - 1; this.set(a); }
}
