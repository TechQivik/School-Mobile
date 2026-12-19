import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';

export interface SignatureBody { signatureType: 'TYPED' | 'DRAWN' | 'IMAGE'; signatureName?: string; signatureImage?: string; confirmed: true }

/**
 * Parent's signature at the end of the report card: type your name, draw with your finger, or upload a photo.
 * Drawn and uploaded signatures become a small white JPEG (600 × 200) so they print cleanly on the PDF.
 */
@Component({
  selector: 'app-signature-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sig" aria-label="Parent signature">
      <header>
        <span class="ic">✍️</span>
        <div><b>Parent’s signature</b><small>Sign to confirm you have seen {{ childName() }}’s report card.</small></div>
      </header>
      <div class="modes" role="tablist">
        @for (m of modes; track m[0]) { <button type="button" role="tab" [class.on]="mode() === m[0]" [attr.aria-selected]="mode() === m[0]" (click)="setMode(m[0])"><span>{{ m[2] }}</span>{{ m[1] }}</button> }
      </div>

      @switch (mode()) {
        @case ('type') {
          <label class="lbl">Your full name
            <input class="inp" [value]="name()" (input)="name.set($any($event.target).value)" maxlength="60" autocomplete="name" placeholder="e.g. Anitha Prakash" />
          </label>
          <div class="paper"><span class="script" [class.empty]="name().trim().length < 3">{{ name().trim() || 'Your signature' }}</span></div>
        }
        @case ('draw') {
          <div class="paper pad" [class.inked]="hasInk()">
            <canvas #pad width="600" height="200" aria-label="Draw your signature here" (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up()" (pointerleave)="up()" (pointercancel)="up()"></canvas>
            @if (!hasInk()) { <span class="hint">Sign here with your finger</span> }
            <span class="line"></span>
          </div>
          <div class="row"><button type="button" class="lnk" (click)="clear()" [disabled]="!hasInk()">Clear</button></div>
        }
        @case ('upload') {
          <label class="paper drop">
            <input type="file" accept="image/png,image/jpeg" hidden (change)="pick($event)" />
            @if (image()) { <img [src]="image()" alt="Your signature" /> }
            @else { <span class="hint">📷 Tap to choose a photo of your signature<small>JPG or PNG · sign on white paper for best results</small></span> }
          </label>
          @if (image()) { <div class="row"><button type="button" class="lnk" (click)="image.set('')">Remove</button></div> }
        }
      }

      <label class="agree"><input type="checkbox" [checked]="agree()" (change)="agree.set($any($event.target).checked)" /> I have seen this report card</label>
      <button type="button" class="go" [disabled]="busy() || !ready()" (click)="submit()">{{ busy() ? 'Saving…' : 'Sign & submit' }}</button>
      @if (problem()) { <div class="warn" role="alert">{{ problem() }}</div> }
    </section>
  `,
  styles: `
    .sig { background: #fff; border-radius: 20px; padding: 16px; box-shadow: 0 1px 2px rgba(15,23,42,.04), 0 8px 24px rgba(15,23,42,.07); border: 1px solid #eef2f7; margin: 14px 0 22px; animation: rise .45s cubic-bezier(.2,.8,.2,1) both; }
    header { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; } header b { font-size: 16px; display: block; } header small { color: var(--tq-muted); font-size: 13px; line-height: 1.35; display: block; }
    .ic { width: 40px; height: 40px; flex: none; border-radius: 12px; display: grid; place-items: center; font-size: 20px; background: linear-gradient(135deg, #eef2ff, #fdf4ff); }
    .modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; background: #f1f5f9; padding: 4px; border-radius: 14px; margin-bottom: 12px; }
    .modes button { border: 0; background: none; border-radius: 11px; padding: 9px 4px; font: inherit; font-size: 13.5px; font-weight: 650; color: #475569; display: flex; gap: 6px; align-items: center; justify-content: center; transition: background .2s, color .2s, box-shadow .2s; }
    .modes button.on { background: #fff; color: var(--tq-blue); box-shadow: 0 2px 8px rgba(15,23,42,.08); }
    .lbl { display: grid; gap: 6px; font-size: 13px; font-weight: 650; color: #334155; margin-bottom: 10px; }
    .inp { height: 46px; border: 1px solid var(--tq-border); border-radius: 12px; padding: 0 12px; font: inherit; font-size: 16px; }
    .paper { position: relative; display: grid; place-items: center; min-height: 110px; border-radius: 14px; background: repeating-linear-gradient(180deg, #fff 0 27px, #f8fafc 27px 28px); border: 1.5px dashed #cbd5e1; overflow: hidden; transition: border-color .2s; }
    .paper.inked, .paper:has(img) { border-style: solid; border-color: #c7d2fe; }
    .script { font-family: 'Segoe Script', 'Brush Script MT', 'Snell Roundhand', cursive; font-size: 32px; color: #1e3a8a; padding: 10px; text-align: center; word-break: break-word; }
    .script.empty { color: #cbd5e1; }
    .pad canvas { width: 100%; height: auto; aspect-ratio: 3 / 1; touch-action: none; display: block; cursor: crosshair; }
    .pad .line { position: absolute; left: 8%; right: 8%; bottom: 22%; border-bottom: 1.5px solid #cbd5e1; pointer-events: none; }
    .hint { position: absolute; color: #94a3b8; font-size: 14px; pointer-events: none; display: grid; gap: 4px; text-align: center; } .hint small { font-size: 12px; }
    .drop { cursor: pointer; min-height: 120px; } .drop img { max-width: 100%; max-height: 110px; } .drop .hint { position: static; }
    .row { display: flex; justify-content: flex-end; margin-top: 6px; } .lnk { border: 0; background: none; color: var(--tq-blue); font: inherit; font-weight: 650; font-size: 13.5px; } .lnk:disabled { opacity: .4; }
    .agree { display: flex; gap: 10px; align-items: center; font-size: 14.5px; margin: 12px 0; } .agree input { width: 20px; height: 20px; accent-color: var(--tq-blue); }
    .go { width: 100%; height: 50px; border: 0; border-radius: 14px; font: inherit; font-size: 16px; font-weight: 750; color: #fff; background: var(--tq-gradient); box-shadow: 0 10px 22px rgba(var(--ion-color-primary-rgb), .28); transition: transform .15s, opacity .2s; }
    .go:active:not(:disabled) { transform: scale(.98); } .go:disabled { opacity: .45; box-shadow: none; }
    .warn { margin-top: 10px; color: #b45309; font-size: 13.5px; }
    @keyframes rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .sig { animation: none; } }
  `,
})
export class SignatureCardComponent implements AfterViewInit {
  childName = input('your child');
  defaultName = input('');
  busy = input(false);
  signed = output<SignatureBody>();

  protected modes: ['type' | 'draw' | 'upload', string, string][] = [['type', 'Type', 'Aa'], ['draw', 'Draw', '✍️'], ['upload', 'Upload', '📷']];
  protected mode = signal<'type' | 'draw' | 'upload'>('type');
  protected name = signal('');
  protected image = signal('');
  protected hasInk = signal(false);
  protected agree = signal(false);
  protected problem = signal('');
  private pad = viewChild<ElementRef<HTMLCanvasElement>>('pad');
  private drawing = false;
  private last: { x: number; y: number } | null = null;
  protected ready = computed(() => this.agree() && (this.mode() === 'type' ? this.name().trim().length >= 3 : this.mode() === 'draw' ? this.hasInk() : !!this.image()));

  ngAfterViewInit() { if (!this.name()) this.name.set(this.defaultName()); }
  setMode(m: 'type' | 'draw' | 'upload') { this.mode.set(m); this.problem.set(''); if (m === 'draw') setTimeout(() => this.prepare(), 0); }

  private ctx() {
    const c = this.pad()?.nativeElement; if (!c) return null;
    const g = c.getContext('2d')!; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#1e3a8a'; g.lineWidth = 3.4;
    return { c, g };
  }
  private prepare() { const x = this.ctx(); if (x && !this.hasInk()) { x.g.fillStyle = '#fff'; x.g.fillRect(0, 0, x.c.width, x.c.height); } }
  private point(e: PointerEvent) {
    const c = this.pad()!.nativeElement, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  }
  down(e: PointerEvent) {
    const x = this.ctx(); if (!x) return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    this.drawing = true; this.last = this.point(e);
    x.g.beginPath(); x.g.arc(this.last.x, this.last.y, 1.6, 0, Math.PI * 2); x.g.fillStyle = '#1e3a8a'; x.g.fill();
    this.hasInk.set(true);
  }
  move(e: PointerEvent) {
    if (!this.drawing || !this.last) return;
    const x = this.ctx(); if (!x) return;
    const p = this.point(e), mid = { x: (this.last.x + p.x) / 2, y: (this.last.y + p.y) / 2 };
    x.g.beginPath(); x.g.moveTo(this.last.x, this.last.y); x.g.quadraticCurveTo(this.last.x, this.last.y, mid.x, mid.y); x.g.lineTo(p.x, p.y); x.g.stroke();
    this.last = p;
  }
  up() { this.drawing = false; this.last = null; }
  clear() { const x = this.ctx(); if (!x) return; x.g.fillStyle = '#fff'; x.g.fillRect(0, 0, x.c.width, x.c.height); this.hasInk.set(false); }

  /** Signature photo → white-background JPEG, max 600 × 200. */
  async pick(ev: Event) {
    const inp = ev.target as HTMLInputElement, file = inp.files?.[0]; inp.value = '';
    this.problem.set('');
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) return this.problem.set('Choose a JPG or PNG image.');
    if (file.size > 8 * 1024 * 1024) return this.problem.set('That image is too large (max 8 MB).');
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
      const k = Math.min(1, 600 / img.width, 200 / img.height);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      this.image.set(c.toDataURL('image/jpeg', 0.85));
    } catch { this.problem.set('Could not read that image.'); } finally { URL.revokeObjectURL(url); }
  }

  submit() {
    if (!this.ready()) return;
    if (this.mode() === 'type') return this.signed.emit({ signatureType: 'TYPED', signatureName: this.name().trim(), confirmed: true });
    if (this.mode() === 'draw') {
      const c = this.pad()?.nativeElement; if (!c) return;
      return this.signed.emit({ signatureType: 'DRAWN', signatureImage: c.toDataURL('image/jpeg', 0.85), signatureName: this.name().trim() || undefined, confirmed: true });
    }
    this.signed.emit({ signatureType: 'IMAGE', signatureImage: this.image(), confirmed: true });
  }
}
