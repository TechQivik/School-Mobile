import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, inject, input, output, signal, viewChild } from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { openCamera, scanFeedback, scanLoop } from '../../core/smart-scan';

/**
 * Transport Logistics tools on the bus (driver and attendant screens, only when the school has the add-on):
 *  - Scan ID card: students board / get off with the QR on their ID card (or the RFID / NFC card number)
 *  - SOS and Breakdown / Accident / Medical / Delay reports to the school, with the phone's location
 *  - Emergency contacts with a call button
 */
@Component({
  selector: 'app-crew-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, IonSpinner],
  template: `
    @if (on()) {
      <section class="tq-card tq-pad crew" data-testid="crew-tools">
        <button class="sos" (click)="report('SOS')" [disabled]="busy()" data-testid="sos"><ion-icon name="warning-outline" /> SOS – emergency</button>
        <div class="row">
          <button (click)="report('BREAKDOWN')" [disabled]="busy()"><ion-icon name="construct-outline" />Breakdown</button>
          <button (click)="report('ACCIDENT')" [disabled]="busy()"><ion-icon name="car-outline" />Accident</button>
          <button (click)="report('MEDICAL')" [disabled]="busy()"><ion-icon name="medkit-outline" />Medical</button>
          <button (click)="report('DELAY')" [disabled]="busy()"><ion-icon name="time-outline" />Delay</button>
        </div>
        @if (tripId()) {
          <div class="lbl">Boarding</div>
          <div class="row">
            @if (methods().qr) { <button class="scan" (click)="camOn() ? stop() : start()" data-testid="scan-card"><ion-icon name="qr-code-outline" />{{ camOn() ? 'Stop camera' : 'Scan ID card' }}</button> }
            @if (methods().rfid || methods().nfc) { <button (click)="typeCard()" data-testid="card-no"><ion-icon name="keypad-outline" />Card number</button> }
          </div>
          <div class="cam" [class.show]="camOn()"><video #video playsinline muted></video>@if (starting()) { <ion-spinner /> }</div>
          @if (last(); as l) { <div class="last" [class.bad]="!l.ok" data-testid="scan-result">{{ l.text }}</div> }
        }
        @if (contacts().length || desk()) {
          <div class="lbl">Emergency contacts</div>
          @if (desk()) { <a class="call" [href]="'tel:' + desk()"><ion-icon name="call-outline" /> Transport desk · {{ desk() }}</a> }
          @for (c of contacts(); track $index) { <a class="call" [href]="'tel:' + c.phone"><ion-icon name="call-outline" /> {{ c.name }}{{ c.role ? ' (' + c.role + ')' : '' }} · {{ c.phone }}</a> }
        }
      </section>
    }
  `,
  styles: `
    .crew { display: grid; gap: 10px; margin-top: 14px; }
    .sos { width: 100%; border: 0; border-radius: 16px; padding: 16px; font-size: 18px; font-weight: 800; color: #fff; background: linear-gradient(135deg, #dc2626, #b91c1c); display: flex; gap: 8px; justify-content: center; align-items: center; box-shadow: 0 6px 16px rgba(220, 38, 38, .3); }
    .row { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
    .row button { border: 1px solid #d5deea; background: #fff; border-radius: 12px; padding: 10px 6px; font-weight: 700; font-size: 13px; display: grid; justify-items: center; gap: 4px; color: #334155; }
    .row button ion-icon { font-size: 20px; color: var(--tq-primary, #1447e6); }
    .row .scan { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; } .row .scan ion-icon { color: #fff; }
    .lbl { font-size: 12px; font-weight: 750; color: #475569; text-transform: uppercase; letter-spacing: .04em; margin-top: 4px; }
    .cam { display: none; position: relative; border-radius: 14px; overflow: hidden; background: #000; } .cam.show { display: block; }
    .cam video { width: 100%; max-height: 280px; object-fit: cover; display: block; } .cam ion-spinner { position: absolute; inset: 0; margin: auto; color: #fff; }
    .last { padding: 10px 12px; border-radius: 12px; background: #e7f7ee; color: #166534; font-weight: 700; } .last.bad { background: #fdecec; color: #b42318; }
    .call { display: flex; gap: 8px; align-items: center; padding: 10px 12px; border-radius: 12px; background: #f1f5fb; color: #0f172a; text-decoration: none; font-weight: 650; font-size: 14px; }
    .call ion-icon { color: #16a34a; font-size: 18px; }
  `,
})
export class CrewToolsComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private auth = inject(AuthService);
  tripId = input<string | null>(null);
  boarded = output<void>();
  protected on = signal(false);
  protected busy = signal(false);
  protected camOn = signal(false);
  protected starting = signal(false);
  protected methods = signal<{ qr?: boolean; rfid?: boolean; nfc?: boolean }>({ qr: true });
  protected contacts = signal<{ name: string; role?: string; phone: string }[]>([]);
  protected desk = signal('');
  protected last = signal<{ ok: boolean; text: string } | null>(null);
  private video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stopStream: (() => void) | null = null;
  private stopScan: (() => void) | null = null;

  async ngOnInit() {
    if (!this.auth.modules().has('LOGISTICS')) return;
    try {
      const r = await this.api.get('/school/logistics/crew');
      this.methods.set(r.data.boarding || { qr: true });
      this.contacts.set(r.data.emergencyContacts || []);
      this.desk.set(r.data.transportDeskPhone || '');
      this.on.set(true);
    } catch { this.on.set(false); }
  }
  ngOnDestroy() { this.stop(); }

  private where(): Promise<{ lat?: number; lng?: number }> {
    return new Promise((ok) => {
      if (!navigator.geolocation) return ok({});
      navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok({}), { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 });
    });
  }
  async report(type: string) {
    const title = { SOS: 'Send SOS?', BREAKDOWN: 'Report a breakdown', ACCIDENT: 'Report an accident', MEDICAL: 'Medical emergency', DELAY: 'Report a delay' }[type] || 'Report';
    let description = '';
    if (type === 'SOS') { if (!(await this.ui.confirm(title, 'The school transport team gets an alert at once with your location.', 'Send SOS'))) return; }
    else {
      const t = await this.ui.prompt(title, type === 'DELAY' ? 'e.g. Traffic jam near the bridge, 20 min late' : 'What happened? (optional)', type === 'BREAKDOWN' ? 'The school will arrange another bus and tell the parents.' : undefined);
      if (t === null) return; description = t;
      if (type === 'DELAY' && description.trim().length < 5) { this.ui.toast('Write a few words about the delay.', 'danger'); return; }
    }
    this.busy.set(true);
    try {
      const r = await this.api.post('/school/logistics/incidents', { type, description, ...(await this.where()) });
      scanFeedback(true);
      await this.ui.alert(type === 'SOS' ? 'SOS sent' : 'Reported', r.message || 'The school transport team has been alerted.');
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }

  async start() {
    const v = this.video()?.nativeElement; if (!v) return;
    this.starting.set(true); this.camOn.set(true);
    try { this.stopStream = await openCamera(v); this.stopScan = scanLoop(v, (code) => this.board('QR', code)); }
    catch (e: any) { this.ui.toast(e?.message || 'Could not open the camera.', 'danger'); this.stop(); }
    finally { this.starting.set(false); }
  }
  stop() { this.stopScan?.(); this.stopScan = null; this.stopStream?.(); this.stopStream = null; this.camOn.set(false); }
  async typeCard() {
    const code = await this.ui.prompt('Card number', 'e.g. 04A1B2C3', 'Type the number printed on the RFID / NFC card.');
    if (code) await this.board(this.methods().rfid ? 'RFID' : 'NFC', code.trim());
  }
  async board(method: string, code: string) {
    try {
      const r = await this.api.post('/school/logistics/boarding/scan', { method, code, tripId: this.tripId(), ...(await this.where()) });
      this.last.set({ ok: true, text: r.message || 'Marked ✓' }); scanFeedback(true); this.boarded.emit();
    } catch (e: any) { this.last.set({ ok: false, text: e?.message || 'Could not mark.' }); scanFeedback(false); }
  }
}
