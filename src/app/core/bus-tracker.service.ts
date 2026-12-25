import { Injectable, NgZone, inject, signal } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { BackgroundGeolocationPlugin, Location } from '@capacitor-community/background-geolocation';
import { ApiService } from './api.service';

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');
const STATE_KEY = 'tq_bus_trip';
const QUEUE_MAX = 600, GPS_LOST_MS = 60000;

export interface Fix { lat: number; lng: number; accuracy: number | null; speed: number | null; heading: number | null; at: string }

/**
 * Bus driver's live location (sheet 24 Dec, mobile #11).
 * While a trip runs, the phone's GPS is read by a background service (keeps working with the screen off; Android shows
 * a "Sharing bus location" notification), points are queued on the phone and sent every 5 seconds.
 * No internet for a while? Points wait in the queue (kept across app restarts) and go together when it is back.
 */
@Injectable({ providedIn: 'root' })
export class BusTrackerService {
  private api = inject(ApiService);
  private zone = inject(NgZone);

  readonly tripId = signal<string | null>(null);
  readonly lastFix = signal<Fix | null>(null);
  readonly lastSentAt = signal<Date | null>(null);
  readonly queued = signal(0);
  readonly nextStop = signal<string | null>(null);
  readonly passed = signal<string[]>([]);
  readonly error = signal('');
  readonly ended = signal<'' | 'REACHED_SCHOOL' | 'ENDED'>('');
  readonly phase = signal<string>('ROUTE');      // TO_SCHOOL_FOR_VEHICLE / AT_SCHOOL / VEHICLE_COLLECTED / ROUTE
  readonly gpsLost = signal(false);              // no GPS fix for a minute while a trip runs
  readonly offline = signal(false);              // trip started without internet (not on the server yet)
  private sendEveryMs = 5000;
  private pendingStart: { routeId: string; direction: string; startedAt: string } | null = null;

  private queue: Fix[] = [];
  private watcherId: string | null = null;
  private webWatch: number | null = null;
  private timer: any = null;
  private sending = false;

  /** Start sharing for this trip (also used to resume after the app was closed). */
  async start(tripId: string, intervalSec?: number, phase?: string) {
    if (intervalSec) this.sendEveryMs = Math.max(3, Math.min(60, intervalSec)) * 1000;   // Transport settings → driver location update
    if (phase) this.phase.set(phase);
    if (this.tripId() === tripId && (this.watcherId || this.webWatch !== null)) return;
    await this.stopWatch();
    this.tripId.set(tripId); this.ended.set(''); this.error.set(''); this.gpsLost.set(false);
    const saved = await this.load();
    this.pendingStart = saved?.tripId === tripId ? saved.pendingStart || null : null;
    this.offline.set(!!this.pendingStart);
    this.queue = saved?.tripId === tripId ? saved.queue || [] : [];
    this.queued.set(this.queue.length);
    await this.save();
    if (Capacitor.isNativePlatform()) {
      this.watcherId = await BackgroundGeolocation.addWatcher({
        backgroundTitle: 'Sharing bus location', backgroundMessage: 'Parents can see the bus live. End the trip in the app to stop.',
        requestPermissions: true, stale: false, distanceFilter: 10,
      }, (loc?: Location, err?: any) => this.zone.run(() => {
        if (err) {
          if (err.code === 'NOT_AUTHORIZED') this.error.set('Location permission is off. Allow "Location" for Smart School (Allow all the time / While using the app) in phone Settings.');
          else this.error.set(err.message || 'GPS problem.');
          return;
        }
        if (loc) this.add({ lat: loc.latitude, lng: loc.longitude, accuracy: loc.accuracy ?? null, speed: loc.speed ?? null, heading: loc.bearing ?? null, at: new Date(loc.time || Date.now()).toISOString() });
      }));
    } else if ('geolocation' in navigator) {   // website / testing in a browser
      this.webWatch = navigator.geolocation.watchPosition(
        (p) => this.zone.run(() => this.add({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed, heading: p.coords.heading, at: new Date(p.timestamp).toISOString() })),
        (e) => this.zone.run(() => this.error.set(e.message || 'Location not available.')),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    }
    clearInterval(this.timer);
    this.timer = setInterval(() => { this.checkGps(); this.flush(); }, this.sendEveryMs);
  }

  /** No internet when the driver pressed Start: the trip starts on the phone, GPS is saved, and it is sent when back online. */
  async startOffline(routeId: string, direction: string, intervalSec?: number) {
    const id = `pending:${Date.now()}`;
    this.pendingStart = { routeId, direction, startedAt: new Date().toISOString() };
    this.queue = []; this.tripId.set(id);
    await this.save();
    await this.start(id, intervalSec, 'ROUTE');
    this.offline.set(true);
  }

  private checkGps() {
    const f = this.lastFix();
    const lost = !!this.tripId() && (!f || Date.now() - new Date(f.at).getTime() > GPS_LOST_MS);
    this.gpsLost.set(lost);
  }

  /** Stop the GPS (trip ended here or on the server). */
  async stop() {
    await this.flush().catch(() => {});
    await this.stopWatch();
    this.tripId.set(null); this.queue = []; this.queued.set(0); this.pendingStart = null; this.offline.set(false); this.gpsLost.set(false);
    await Preferences.remove({ key: STATE_KEY });
  }

  /** The best recent position (for "save this stop"). */
  currentFix(): Fix | null {
    const f = this.lastFix();
    return f && Date.now() - new Date(f.at).getTime() < 60000 ? f : null;
  }

  /** One fresh position without a running trip (saving a stop before the first trip). */
  async onePosition(): Promise<Fix> {
    const f = this.currentFix();
    if (f && (f.accuracy ?? 99) <= 30) return f;
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) return reject(new Error('Location not available on this phone.'));
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed, heading: p.coords.heading, at: new Date(p.timestamp).toISOString() }),
        (e) => reject(new Error(e.code === 1 ? 'Allow location for Smart School in phone Settings.' : 'Could not get GPS. Go outside / near a window and try again.')),
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 25000 });
    });
  }

  private add(f: Fix) {
    this.lastFix.set(f);
    if (f.accuracy != null && f.accuracy > 60) return;   // weak fix: shown, not sent
    this.queue.push(f);
    if (this.queue.length > QUEUE_MAX) this.queue = this.queue.filter((_, i) => i % 2 === 0 || i > this.queue.length - 100);   // keep recent detail
    this.queued.set(this.queue.length);
    this.save();
  }

  private async flush() {
    let id = this.tripId();
    if (!id || this.sending) return;
    // a trip started offline: create it on the server first (keeps the real start time)
    if (this.pendingStart) {
      this.sending = true;
      try {
        const r = await this.api.nativePost('/school/transport/trips', this.pendingStart);
        if (r.status === 200 || r.status === 201) {
          const t = r.data?.data?.trip;
          this.pendingStart = null; this.offline.set(false); this.tripId.set(t._id); this.phase.set(t.phase || 'ROUTE'); id = t._id; await this.save();
        } else { this.error.set(r.data?.message || 'Could not start the trip on the server. Trying again…'); return; }
      } catch { this.error.set('No internet. The trip and its locations are saved on the phone and will be sent when back online.'); return; }
      finally { this.sending = false; }
    }
    if (!this.queue.length) return;
    this.sending = true;
    const batch = this.queue.slice(0, 100);
    try {
      const r = await this.api.nativePost(`/school/transport/trips/${id}/locations`, { points: batch });
      if (r.status === 200) {
        this.queue = this.queue.slice(batch.length); this.queued.set(this.queue.length); this.lastSentAt.set(new Date()); this.error.set('');
        const t = r.data?.data?.trip;
        if (t) { this.nextStop.set(t.nextStop || null); this.passed.set(t.passedStops || []); if (t.phase) this.phase.set(t.phase); }
        if (r.data?.data?.reachedSchool || t?.status === 'ENDED') { this.ended.set('REACHED_SCHOOL'); await this.stop(); }
        else await this.save();
      } else if (r.status === 409 && r.data?.data?.ended) { this.ended.set('ENDED'); await this.stop(); }
      else if (r.status === 401) this.error.set('Signed out. Sign in again to keep sharing.');
      else this.error.set(r.data?.message || 'Could not send location. Trying again…');
    } catch {
      this.error.set('No internet. Location is saved on the phone and will be sent when back online.');
    } finally { this.sending = false; }
  }

  private async stopWatch() {
    clearInterval(this.timer); this.timer = null;
    if (this.watcherId) { await BackgroundGeolocation.removeWatcher({ id: this.watcherId }).catch(() => {}); this.watcherId = null; }
    if (this.webWatch !== null) { navigator.geolocation.clearWatch(this.webWatch); this.webWatch = null; }
  }
  private async save() { await Preferences.set({ key: STATE_KEY, value: JSON.stringify({ tripId: this.tripId(), queue: this.queue, pendingStart: this.pendingStart }) }).catch(() => {}); }
  private async load(): Promise<{ tripId: string; queue: Fix[]; pendingStart?: any } | null> {
    try { const v = (await Preferences.get({ key: STATE_KEY })).value; return v ? JSON.parse(v) : null; } catch { return null; }
  }
  /** Trip the phone was sharing before the app closed (to resume automatically). */
  async savedTripId(): Promise<string | null> { return (await this.load())?.tripId || null; }
}
