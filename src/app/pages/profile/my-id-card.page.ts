import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';

const LABELS: Record<string, string> = { class: 'Class', rollNo: 'Roll no', dob: 'Date of birth', bloodGroup: 'Blood group', parent: 'Parent', phone: 'Phone', address: 'Address', apaar: 'APAAR ID' };
const d8 = (d: string) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

/** Digital ID card (parent: each child; staff: own) with the QR used for gate / class attendance. */
@Component({
  selector: 'app-my-id-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonSpinner],
  template: `
    <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
      <ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons><ion-title>ID card</ion-title>
    </ion-toolbar></ion-header>
    <ion-content>
      <div class="tq-page">
        @if (loading()) { <div class="center"><ion-spinner /></div> }
        @else if (err()) { <div class="err">{{ err() }}</div> }
        @else {
          @for (c of cards(); track c._id) {
            <div class="idc" [style.--p]="d().primary" [style.--a]="d().accent" [class]="'idc t-' + d().theme" data-testid="my-idc">
              <div class="top">
                @if (school().logoUrl) { <img [src]="school().logoUrl" alt="" /> } @else { <span class="logo">{{ ini(school().name) }}</span> }
                <div><b>{{ school().name }}</b><small>{{ school().address }}</small></div>
              </div>
              <div class="photo">@if (c.photoUrl) { <img [src]="c.photoUrl" alt="" /> } @else { <span>{{ ini(c.name) }}</span> }</div>
              <div class="name">{{ c.name }}</div>
              <div class="id">{{ c.kind === 'STAFF' ? 'Staff ID' : 'Admission no' }}: {{ c.idNo || '—' }}</div>
              <div class="rows">@for (r of rows(c); track r[0]) { <div><span>{{ r[0] }}</span><b>{{ r[1] }}</b></div> }</div>
              <div class="qr" [innerHTML]="safe(c.qr)"></div>
              <small class="hint">Show this QR at the school gate</small>
              <div class="foot"><span>{{ d().tagline || (c.kind === 'STAFF' ? 'STAFF' : 'STUDENT') }}</span>@if (d().validTill) { <span>Valid till {{ d().validTill }}</span> }</div>
            </div>
          } @empty { <div class="err">No ID card yet. Please contact the school office.</div> }
          <p class="muted">Tip: turn the screen brightness up when you show the QR.</p>
        }
      </div>
    </ion-content>
  `,
  styles: [`
    .idc { --p: #1447e6; --a: #f59e0b; max-width: 340px; margin: 6px auto 18px; background: #fff; border-radius: 20px; overflow: hidden; box-shadow: 0 12px 34px rgba(15,23,42,.14); text-align: center; }
    .top { background: var(--p); color: #fff; display: flex; gap: 10px; align-items: center; padding: 12px 14px; border-bottom: 5px solid var(--a); text-align: left; }
    .top img, .logo { width: 40px; height: 40px; border-radius: 50%; background: #fff; object-fit: contain; display: grid; place-items: center; color: var(--p); font-weight: 800; flex: none; }
    .top b { display: block; font-size: 15px; } .top small { display: block; font-size: 11px; opacity: .85; }
    .t-minimal .top { background: #fff; color: var(--p); border-bottom: 3px solid var(--p); } .t-minimal .top img, .t-minimal .logo { background: var(--p); color: #fff; }
    .t-modern .top { border-radius: 0 0 50% 50% / 0 0 18px 18px; border-bottom: 0; }
    .photo { width: 110px; height: 130px; margin: 14px auto 6px; border-radius: 14px; border: 3px solid var(--a); overflow: hidden; background: #f1f5f9; display: grid; place-items: center; }
    .photo img { width: 100%; height: 100%; object-fit: cover; } .photo span { font-size: 34px; font-weight: 800; color: var(--p); }
    .name { font-size: 19px; font-weight: 800; color: var(--p); } .id { font-size: 13px; color: #475569; font-weight: 600; margin-bottom: 8px; }
    .rows { padding: 0 18px; } .rows div { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; }
    .rows span { color: #64748b; } .rows b { text-align: right; }
    .qr { width: 170px; height: 170px; margin: 14px auto 2px; background: #fff; padding: 6px; } .qr ::ng-deep svg { width: 100%; height: 100%; }
    .hint { color: #64748b; font-size: 11px; }
    .foot { background: var(--p); color: #fff; display: flex; justify-content: space-between; padding: 8px 14px; margin-top: 10px; font-size: 12px; font-weight: 700; }
    .t-modern .foot { background: linear-gradient(90deg, var(--p), var(--a)); }
    .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 12px; } .muted { color: #64748b; font-size: 12.5px; text-align: center; } .center { display: grid; place-items: center; padding: 30px; }
  `],
})
export class MyIdCardPage {
  private api = inject(ApiService);
  private san = inject(DomSanitizer);
  protected loading = signal(true);
  protected err = signal('');
  protected cards = signal<any[]>([]);
  protected school = signal<any>({});
  protected d = signal<any>({ primary: '#1447e6', accent: '#f59e0b', theme: 'classic', fields: [] });
  protected ini = (n: string) => String(n || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  protected safe = (svg: string): SafeHtml => this.san.bypassSecurityTrustHtml(/^<svg[\s>]/.test(svg || '') ? svg : '');

  async ionViewWillEnter() {
    try {
      const r = (await this.api.get('/school/my-id-cards')).data;
      this.school.set(r.school); this.d.set(r.school.design); this.cards.set(r.items || []);
    } catch (e: any) { this.err.set(e?.message || 'Could not load the ID card.'); }
    finally { this.loading.set(false); }
  }
  protected rows(c: any): [string, string][] {
    const f: string[] = this.d().fields || [];
    if (c.kind === 'STAFF') return [['Role', c.role], ...(c.bloodGroup ? [['Blood group', c.bloodGroup] as [string, string]] : []), ...(c.phone ? [['Phone', c.phone] as [string, string]] : [])];
    const v: Record<string, string> = { class: c.className, rollNo: c.rollNo, dob: d8(c.dob), bloodGroup: c.bloodGroup, parent: c.parent, phone: c.phone, address: c.address, apaar: c.apaarId };
    return f.filter((k) => v[k]).map((k) => [LABELS[k], v[k]] as [string, string]);
  }
}
