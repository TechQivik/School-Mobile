import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { BusTrackerService } from '../../core/bus-tracker.service';
import { dotIcon, loadMaps, mapTypeOpts, onMapsFailed, osmMaps, schoolIcon } from '../../core/google-maps';
import { UiService } from '../../core/ui.service';

/**
 * Parent: confirm the child's home (pickup) location.
 *  A – "Use my current location" (GPS, asks for permission), then drag the pin to adjust.
 *  B – search the address / area, then tap or drag the pin to the exact house.
 * Shows Confirmed / Pending for each child; can be changed any time; one home can be used for all children.
 */
@Component({
  selector: 'app-home-location',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, FormsModule],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons>
        <ion-title>Home location</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="tq-page">
        @if (loading()) { <div class="center"><ion-spinner /></div> }
        @else if (err()) { <div class="err">{{ err() }}</div> }
        @else {
          <p class="intro">Your home location helps the school plan the bus stop and tell you when the bus is near. Only the school can see it.</p>
          <div class="kids">
            @for (k of kids(); track k.studentId) {
              <button class="kid" [class.on]="sel()?.studentId === k.studentId" (click)="choose(k)">
                <b>{{ k.name }}</b><small>{{ k.className }}{{ k.usesBus ? ' · ' + (k.routeName || 'School bus') : ' · No school bus' }}</small>
                <span class="st" [class.ok]="k.location?.status === 'CONFIRMED'">{{ k.location?.status === 'CONFIRMED' ? 'Confirmed' : 'Pending' }}</span>
              </button>
            }
          </div>
          @if (sel(); as k) {
            <div class="tools">
              <button class="gps" (click)="useGps()" [disabled]="busy()"><ion-icon name="locate-outline" /> Use my current location</button>
              <div class="search"><input [(ngModel)]="query" placeholder="Search your area or address" (keyup.enter)="search()" /><button (click)="search()">Find</button></div>
            </div>
            <div class="mapbox"><div #map class="map"></div>
              @if (mapErr()) { <div class="mapmsg">{{ mapErr() }}</div> } @else if (!mapReady()) { <div class="mapmsg"><ion-spinner /></div> }</div>
            <p class="hint">Tap on the map or drag the purple pin to your exact gate.</p>
            <label class="lbl">Address (house no, street, landmark)</label>
            <textarea [(ngModel)]="address" rows="2" placeholder="e.g. 12, Lake Road, near the temple"></textarea>
            @if (point(); as p) { <p class="coords">Location: {{ p.lat.toFixed(6) }}, {{ p.lng.toFixed(6) }}{{ source() === 'GPS' ? ' (from GPS)' : '' }}</p> }
            @if (kids().length > 1) { <label class="all"><input type="checkbox" [(ngModel)]="allChildren" /> Same home for all my children</label> }
            <button class="save" (click)="save()" [disabled]="busy() || !point()">{{ busy() ? 'Saving…' : 'Confirm location' }}</button>
          }
        }
      </div>
    </ion-content>
  `,
  styles: `
    .center { display: grid; place-items: center; padding: 60px 0; } .err { background: #fdecec; color: #b42318; padding: 12px 14px; border-radius: 14px; font-weight: 600; }
    .intro { color: #475569; font-size: 14px; margin: 2px 4px 12px; }
    .kids { display: grid; gap: 8px; } .kid { position: relative; text-align: left; border: 2px solid #e3e9f3; background: #fff; border-radius: 14px; padding: 10px 12px; }
    .kid.on { border-color: var(--tq-primary, #1447e6); background: #f2f6ff; } .kid b { display: block; } .kid small { color: #64748b; }
    .kid .st { position: absolute; right: 10px; top: 10px; font-size: 12px; font-weight: 750; padding: 3px 9px; border-radius: 999px; background: #fff7e6; color: #9a5b00; } .kid .st.ok { background: #e8f8ee; color: #166534; }
    .tools { margin-top: 14px; display: grid; gap: 8px; }
    .gps { height: 48px; border: 0; border-radius: 14px; background: var(--tq-primary, #1447e6); color: #fff; font-weight: 800; font-size: 15px; display: flex; align-items: center; justify-content: center; gap: 8px; }
    .search { display: flex; gap: 6px; } .search input { flex: 1; border: 1px solid #d5deea; border-radius: 12px; padding: 10px 12px; font-size: 15px; } .search button { border: 1px solid #c7d6f5; background: #f2f6ff; color: #1447e6; border-radius: 12px; padding: 0 14px; font-weight: 700; }
    .mapbox { position: relative; margin-top: 10px; border-radius: 16px; overflow: hidden; height: 300px; background: #e8eef7; } .map { width: 100%; height: 100%; }
    .mapmsg { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; padding: 20px; color: #475569; }
    .hint { color: #64748b; font-size: 12.5px; margin: 6px 4px 10px; } .lbl { font-size: 13px; font-weight: 700; color: #475569; margin-left: 4px; }
    textarea { width: 100%; border: 1px solid #d5deea; border-radius: 12px; padding: 10px 12px; font-size: 15px; margin-top: 4px; }
    .coords { color: #64748b; font-size: 12.5px; margin: 6px 4px; } .all { display: flex; gap: 8px; align-items: center; margin: 8px 4px; font-weight: 600; }
    .save { width: 100%; height: 56px; margin-top: 10px; border: 0; border-radius: 16px; background: linear-gradient(135deg, #16a34a, #059669); color: #fff; font-size: 18px; font-weight: 800; } .save:disabled { opacity: .5; }
  `,
})
export class HomeLocationPage implements AfterViewInit, OnDestroy {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private trk = inject(BusTrackerService);
  private mapEl = viewChild<ElementRef<HTMLDivElement>>('map');

  protected loading = signal(true);
  protected err = signal('');
  protected busy = signal(false);
  protected mapErr = signal('');
  protected mapReady = signal(false);
  protected kids = signal<any[]>([]);
  protected sel = signal<any>(null);
  protected point = signal<{ lat: number; lng: number } | null>(null);
  protected source = signal<'GPS' | 'MANUAL'>('MANUAL');
  protected query = ''; protected address = ''; protected allChildren = false;
  private maps: any; private map: any; private pin: any; private cfg: any;
  protected pending = computed(() => this.kids().filter((k) => k.location?.status !== 'CONFIRMED').length);

  async ngAfterViewInit() {
    try {
      const [d, cfg] = await Promise.all([this.api.get('/school/transport/my-locations'), this.api.get('/school/transport/map-config').catch(() => null)]);
      this.cfg = cfg?.data || {};
      const list = d.data.items || [];
      this.kids.set(list);
      const first = list.find((k: any) => k.usesBus && k.location?.status !== 'CONFIRMED') || list[0];
      this.loading.set(false);
      if (first) setTimeout(() => this.choose(first), 0);
    } catch (e: any) { this.err.set(e?.message || 'Could not load.'); this.loading.set(false); }
  }
  ngOnDestroy() { this.offFail?.(); }

  async choose(k: any) {
    this.sel.set(k);
    this.address = k.location?.address || k.schoolAddress || '';
    this.source.set(k.location?.source === 'GPS' ? 'GPS' : 'MANUAL');
    this.point.set(k.location ? { lat: k.location.lat, lng: k.location.lng } : null);
    await new Promise((r) => setTimeout(r, 0));
    await this.ensureMap();
    if (this.map) { const p = this.point() || this.cfg?.schoolLocation; if (p) { this.map.setCenter(p); this.map.setZoom(this.point() ? 17 : 14); } this.placePin(); }
  }

  private async ensureMap() {
    const el = this.mapEl()?.nativeElement;
    if (!el) return;
    if (this.map && this.map.getDiv?.() === el) return;
    try {
      if (!this.offFail) this.offFail = onMapsFailed(() => { el.innerHTML = ''; this.map = null; this.pin = null; this.osm = true; this.ensureMap(); });
      this.maps = this.osm ? await osmMaps() : await loadMaps(this.cfg?.googleMapsKey || '');
      this.map = new this.maps.Map(el, { center: this.cfg?.schoolLocation || { lat: 22.5, lng: 79 }, zoom: this.cfg?.schoolLocation ? 13 : 5, disableDefaultUI: true, zoomControl: true, ...mapTypeOpts(this.maps), clickableIcons: false, gestureHandling: 'greedy' });
      this.map.addListener('click', (e: any) => { this.point.set({ lat: e.latLng.lat(), lng: e.latLng.lng() }); this.source.set('MANUAL'); this.placePin(); });
      if (this.cfg?.schoolLocation) new this.maps.Marker({ map: this.map, position: this.cfg.schoolLocation, title: 'School', icon: schoolIcon(this.maps) });
      this.pin = null; this.mapReady.set(true);
      this.mapErr.set(''); this.placePin();
    } catch (e: any) { this.mapErr.set(e?.message || 'Map could not load.'); }
  }
  private offFail: (() => void) | null = null;
  private osm = false;

  private placePin() {
    const p = this.point();
    if (!this.map || !this.maps) return;
    if (!p) { this.pin?.setMap(null); this.pin = null; return; }
    if (!this.pin) {
      this.pin = new this.maps.Marker({ map: this.map, position: p, draggable: true, title: 'Home', icon: dotIcon(this.maps, '#7c3aed', 'H', 34), zIndex: 50 });
      this.pin.addListener('dragend', (e: any) => { this.point.set({ lat: e.latLng.lat(), lng: e.latLng.lng() }); this.source.set('MANUAL'); });
    } else this.pin.setPosition(p);
  }

  /** Option A: current GPS position (asks for location permission). */
  async useGps() {
    this.busy.set(true);
    try {
      const f = await this.trk.onePosition();
      this.point.set({ lat: f.lat, lng: f.lng }); this.source.set('GPS');
      await this.ensureMap();
      if (this.map) { this.map.setCenter(this.point()); this.map.setZoom(18); this.placePin(); }
      if ((f.accuracy ?? 0) > 50) this.ui.toast(`GPS is approximate (±${Math.round(f.accuracy!)} m). Drag the pin to your gate.`);
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }

  /** Option B: find the area / address, then place the pin. */
  async search() {
    const q = this.query.trim(); if (!q) return;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
      const j = await r.json();
      if (!j?.[0]) { this.ui.toast(`Could not find "${q}". Try the area or town name.`); return; }
      const p = { lat: +j[0].lat, lng: +j[0].lon };
      await this.ensureMap();
      this.map?.setCenter(p); this.map?.setZoom(17);
      if (!this.point()) { this.point.set(p); this.source.set('MANUAL'); this.placePin(); }
      if (!this.address) this.address = String(j[0].display_name || '').split(',').slice(0, 4).join(',');
      this.ui.toast('Now tap your exact house on the map.');
    } catch { this.ui.toast('Search needs internet. Tap on the map instead.'); }
  }

  async save() {
    const k = this.sel(), p = this.point(); if (!k || !p) return;
    this.busy.set(true);
    try {
      const r = await this.api.put(`/school/transport/my-locations/${k.studentId}`, { lat: p.lat, lng: p.lng, address: this.address, source: this.source(), allChildren: this.allChildren });
      this.ui.toast(r.message || 'Saved.', 'success');
      const ids = this.allChildren ? this.kids().map((x) => x.studentId) : [k.studentId];
      this.kids.update((list) => list.map((x) => ids.includes(x.studentId) ? { ...x, location: { ...p, address: this.address, status: 'CONFIRMED', source: this.source() } } : x));
      this.sel.set(this.kids().find((x) => x.studentId === k.studentId));
    } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}
