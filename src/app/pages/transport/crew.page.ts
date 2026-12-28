import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { IonButtons, IonContent, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { CrewToolsComponent } from './crew-tools.component';

/**
 * Bus attendant screen (Transport Logistics add-on; only screen for an Attendant login).
 * The route, vehicle and crew; when the driver has started the trip: the students with Picked up / Dropped,
 * ID-card scans and SOS.
 */
@Component({
  selector: 'app-crew',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonIcon, IonSpinner, IonRefresher, IonRefresherContent, CrewToolsComponent],
  template: `
    <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar"><ion-buttons slot="start"><ion-menu-button /></ion-buttons><ion-title>Bus duty</ion-title></ion-toolbar></ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @if (loading()) { <div class="center"><ion-spinner /></div> }
        @else if (!home()?.route) { <section class="tq-card tq-pad empty"><ion-icon name="bus-outline" /><h3>No route assigned</h3><p>Ask the transport office to choose you as the attendant of a route.</p></section> }
        @else {
          <section class="tq-card tq-pad head" data-testid="crew-route">
            <b>{{ home().route.name }}</b>
            <small>{{ home().vehicle?.regNo || home().route.vehicleNo || 'Vehicle not set' }}{{ home().vehicle?.capacity ? ' · ' + home().vehicle.capacity + ' seats' : '' }} · {{ home().route.stops.length }} stops</small>
            @for (c of home().crew; track c._id) { <a class="crewline" [href]="'tel:' + c.phone"><ion-icon name="call-outline" /> {{ c.kind === 'DRIVER' ? 'Driver' : 'Attendant' }}: {{ c.name }} · {{ c.phone }}</a> }
            <div class="trip" [class.on]="!!home().activeTrip">{{ home().activeTrip ? (home().activeTrip.direction === 'TO_SCHOOL' ? '🟢 Morning pickup is running' : '🟢 Afternoon drop is running') : 'No trip running. The driver starts the trip from his app.' }}</div>
          </section>
          <app-crew-tools [tripId]="home().activeTrip?._id || null" (boarded)="loadStudents()" />
          @if (students().length) {
            <div class="lbl">Students ({{ doneCount() }}/{{ students().length }} {{ toSchool() ? 'on the bus' : 'dropped' }})</div>
            <section class="tq-card list" data-testid="crew-students">
              @for (x of students(); track x._id) {
                <div class="srow"><div class="grow"><b>{{ x.name }}</b><small>{{ x.stopName || 'No stop' }} · {{ statusText(x.status) }}</small></div>
                  @if (['PICKED_UP', 'DROPPED', 'MISSED'].includes(x.status)) { <button class="mini" (click)="mark(x, 'UNDO')" [disabled]="busy()">Undo</button> }
                  @else { <button class="mini ok" (click)="mark(x, toSchool() ? 'PICKED_UP' : 'DROPPED')" [disabled]="busy()">{{ toSchool() ? 'Boarded' : 'Dropped' }}</button> }
                </div>
              }
            </section>
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .center { display: grid; place-items: center; padding: 60px 0; }
    .empty { text-align: center; } .empty ion-icon { font-size: 44px; color: var(--tq-primary, #1447e6); } .empty p { color: var(--tq-muted); }
    .head { display: grid; gap: 6px; } .head b { font-size: 18px; } .head small { color: var(--tq-muted); }
    .crewline { display: flex; gap: 6px; align-items: center; color: #0f172a; text-decoration: none; font-size: 14px; } .crewline ion-icon { color: #16a34a; }
    .trip { margin-top: 6px; padding: 10px 12px; border-radius: 12px; background: #f1f5f9; color: #475569; font-weight: 650; font-size: 14px; } .trip.on { background: #e7f7ee; color: #166534; }
    .lbl { font-size: 13px; font-weight: 750; color: #475569; margin: 18px 4px 8px; text-transform: uppercase; letter-spacing: .04em; }
    .list { padding: 4px 0; } .srow { display: flex; gap: 10px; align-items: center; padding: 10px 14px; border-bottom: 1px solid #eef2f7; } .srow:last-child { border-bottom: 0; }
    .grow { flex: 1; min-width: 0; } .grow b { display: block; } .grow small { color: var(--tq-muted); }
    .mini { border: 1px solid #d5deea; background: #fff; border-radius: 10px; padding: 7px 12px; font-weight: 700; font-size: 13px; } .mini.ok { background: #16a34a; color: #fff; border-color: transparent; }
  `,
})
export class CrewPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected loading = signal(true);
  protected busy = signal(false);
  protected home = signal<any>(null);
  protected students = signal<any[]>([]);
  protected toSchool = computed(() => this.home()?.activeTrip?.direction !== 'FROM_SCHOOL');
  protected doneCount = computed(() => this.students().filter((s) => ['PICKED_UP', 'DROPPED'].includes(s.status)).length);
  private timer: any;

  ngOnInit() { this.load(); this.timer = setInterval(() => this.load(), 15000); }
  ngOnDestroy() { clearInterval(this.timer); }
  protected statusText = (s: string) => ({ WAITING: 'Waiting', NOTIFIED: 'Parent told', ACKNOWLEDGED: 'Parent ready', ARRIVED: 'Bus at stop', PICKED_UP: 'On the bus', DROPPED: 'Dropped', MISSED: 'Missed' } as any)[s] || s;

  async load(ev?: any) {
    try { const r = await this.api.get('/school/logistics/crew'); this.home.set(r.data); await this.loadStudents(); }
    catch (e) { if (!this.home()) this.ui.error(e); }
    finally { this.loading.set(false); ev?.target?.complete?.(); }
  }
  async loadStudents() {
    const id = this.home()?.activeTrip?._id;
    if (!id) { this.students.set([]); return; }
    try { const r = await this.api.get(`/school/transport/trips/${id}/students`); this.students.set(r.data.items || []); } catch { /* next refresh */ }
  }
  async mark(x: any, action: string) {
    this.busy.set(true);
    try { const r = await this.api.post(`/school/transport/trips/${this.home().activeTrip._id}/students/${x._id}`, { action }); this.ui.toast(r.message || 'Saved.', 'success'); await this.loadStudents(); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
