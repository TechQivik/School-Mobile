import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { facesIn, imageOf, matchFaces, oneFace, openCamera, scanFeedback, scanLoop } from '../../core/smart-scan';

type Mode = 'class' | 'gate' | 'face' | 'enrol';
interface P { personId: string; name: string; idNo?: string; rollNo?: string; photoUrl?: string; present: boolean; how?: 'QR' | 'FACE' | 'HAND'; descriptor?: number[] | null }
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const clsName = (c: any) => `${c.name}${c.section ? ' - ' + c.section : ''}`;

/**
 * Smart attendance:
 *  - Class QR: scan each student's ID card → present; save marks the rest absent (teacher can change).
 *  - Gate: scan cards at the gate → present for today + parent gets "reached school".
 *  - Face: take one class photo → faces matched with saved faces → check and save.
 *  - Face setup: save each student's face once (from the profile photo or a new photo).
 */
@Component({
  selector: 'app-smart-attendance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, FormsModule],
  template: `
    <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
      <ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons><ion-title>Smart attendance</ion-title>
    </ion-toolbar></ion-header>
    <ion-content>
      <div class="tq-page">
        <div class="modes">
          <button [class.on]="mode() === 'class'" (click)="setMode('class')"><ion-icon name="qr-code-outline" /><span>Class QR</span></button>
          @if (isAdmin()) { <button [class.on]="mode() === 'gate'" (click)="setMode('gate')"><ion-icon name="scan-outline" /><span>Gate scan</span></button> }
          <button [class.on]="mode() === 'face'" (click)="setMode('face')"><ion-icon name="happy-outline" /><span>Face</span></button>
          <button [class.on]="mode() === 'enrol'" (click)="setMode('enrol')"><ion-icon name="camera-outline" /><span>Face setup</span></button>
        </div>

        @if (mode() !== 'gate') {
          <div class="row">
            <select class="tq-select" [ngModel]="classId()" (ngModelChange)="pickClass($event)" data-testid="sa-class">
              <option value="">Choose class</option>
              @for (c of classes(); track c._id) { <option [value]="c._id">{{ clsName(c) }}</option> }
            </select>
            @if (mode() !== 'enrol') { <input class="tq-select" type="date" [ngModel]="date()" (ngModelChange)="date.set($event); pickClass(classId())" [max]="maxDate" /> }
          </div>
        }
        @if (err()) { <div class="err">{{ err() }}</div> }

        @if (mode() === 'class' || mode() === 'gate') {
          <div class="cam" [class.live]="camOn()">
            <video #video playsinline muted></video>
            @if (!camOn()) { <button class="start" (click)="startCam()" [disabled]="mode() === 'class' && !people().length" data-testid="sa-start"><ion-icon name="qr-code-outline" /> {{ mode() === 'gate' ? 'Start gate scanning' : 'Start scanning ID cards' }}</button> }
            @else { <div class="frame"></div><button class="stop" (click)="stopCam()">Stop camera</button> }
            @if (flash(); as f) { <div class="flash" [class.bad]="!f.ok">{{ f.text }}</div> }
          </div>
          <div class="manual"><input class="tq-select" placeholder="No camera? Type / paste the card code" [(ngModel)]="manual" data-testid="sa-manual" /><button class="tq-btn" (click)="onCode(manual); manual = ''">Add</button></div>
        }

        @if (mode() === 'gate') {
          <div class="tq-section-title">Scanned today ({{ gateLog().length }})</div>
          @for (g of gateLog(); track $index) {
            <div class="log tq-card" [class.dim]="g.status === 'ALREADY'"><b>{{ g.name }}</b><small>{{ g.sub }}</small><span>{{ g.status === 'ALREADY' ? 'Already present' : 'Present ✓' }}</span></div>
          } @empty { <p class="muted">Scan a student or staff ID card. The parent gets “reached school” at once.</p> }
        }

        @if (mode() === 'face') {
          <div class="tq-card note">
            <b>{{ withFace() }} of {{ people().length }}</b> students have a saved face.
            @if (people().length && withFace() < people().length) { <a (click)="setMode('enrol')">Set up faces</a> }
            <p>Take one clear photo of the class (good light, faces towards the camera). Photos stay on this phone.</p>
          </div>
          <label class="tq-btn wide" [class.dis]="!withFace() || busy()">
            <ion-icon name="camera-outline" /> {{ busy() ? busyText() : 'Take / choose class photo' }}
            <input type="file" accept="image/*" capture="environment" hidden (change)="classPhoto($event)" [disabled]="!withFace() || busy()" data-testid="sa-photo" />
          </label>
          @if (faceNote()) { <div class="ok">{{ faceNote() }}</div> }
        }

        @if (mode() === 'enrol') {
          <p class="muted">Save each student's face once. Use a clear, front-facing photo with only that student. Only face numbers are saved, not the photo.</p>
          @if (people().length) {
            <button class="tq-btn wide" (click)="enrolFromProfiles()" [disabled]="busy()" data-testid="sa-enrol-all"><ion-icon name="sparkles-outline" /> {{ busy() ? busyText() : 'Use profile photos for all (' + photoNoFace() + ')' }}</button>
          }
          @for (p of people(); track p.personId) {
            <div class="pr tq-card">
              <div class="av">@if (p.photoUrl) { <img [src]="p.photoUrl" alt="" /> } @else { {{ p.name[0] }} }</div>
              <div class="nm"><b>{{ p.name }}</b><small>{{ p.descriptor ? 'Face saved ✓' : 'No face yet' }}</small></div>
              <label class="mini">{{ p.descriptor ? 'Change' : 'Add face' }}<input type="file" accept="image/*" capture="user" hidden (change)="enrolOne(p, $event)" /></label>
              @if (p.descriptor) { <button class="mini red" (click)="removeFace(p)">Remove</button> }
            </div>
          }
        }

        @if ((mode() === 'class' || mode() === 'face') && people().length) {
          <div class="tq-section-title">{{ presentCount() }} present · {{ people().length - presentCount() }} absent</div>
          <div class="tools"><button (click)="all(true)">All present</button><button (click)="all(false)">All absent</button></div>
          @for (p of people(); track p.personId) {
            <button class="pr tq-card" [class.on]="p.present" (click)="toggle(p)">
              <div class="av">@if (p.photoUrl) { <img [src]="p.photoUrl" alt="" /> } @else { {{ p.name[0] }} }</div>
              <div class="nm"><b>{{ p.name }}</b><small>{{ p.rollNo ? 'Roll ' + p.rollNo + ' · ' : '' }}{{ p.present ? (p.how === 'QR' ? 'Card scanned' : p.how === 'FACE' ? 'Face matched' : 'Present') : 'Absent' }}</small></div>
              <span class="st">{{ p.present ? 'P' : 'A' }}</span>
            </button>
          }
          <button class="tq-btn wide save" (click)="save()" [disabled]="saving()" data-testid="sa-save">{{ saving() ? 'Saving…' : 'Save attendance for ' + date() }}</button>
        }
        @if (loading()) { <div class="center"><ion-spinner /></div> }
      </div>
    </ion-content>
  `,
  styles: [`
    .modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(70px, 1fr)); gap: 8px; margin-bottom: 12px; }
    .modes button { border: 1px solid var(--tq-border, #dbe3f0); background: #fff; border-radius: 14px; padding: 10px 4px; display: grid; justify-items: center; gap: 4px; font-size: 12px; font-weight: 600; color: var(--tq-text); }
    .modes button ion-icon { font-size: 22px; color: var(--tq-primary, #1447e6); }
    .modes button.on { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; } .modes button.on ion-icon { color: #fff; }
    .row { display: flex; gap: 8px; margin-bottom: 10px; } .row > * { flex: 1; }
    .tq-select { width: 100%; height: 44px; border: 1px solid #d5ddeb; border-radius: 12px; padding: 0 12px; background: #fff; font: inherit; }
    .cam { position: relative; background: #0f172a; border-radius: 18px; overflow: hidden; aspect-ratio: 4 / 3; display: grid; place-items: center; }
    .cam video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; } .cam.live video { opacity: 1; }
    .start { position: relative; z-index: 1; background: #fff; border: 0; border-radius: 999px; padding: 12px 18px; font-weight: 700; display: flex; gap: 8px; align-items: center; }
    .start:disabled { opacity: .5; }
    .frame { position: absolute; width: 58%; aspect-ratio: 1; border: 3px solid rgba(255,255,255,.9); border-radius: 18px; box-shadow: 0 0 0 999px rgba(0,0,0,.25); }
    .stop { position: absolute; bottom: 10px; right: 10px; background: rgba(0,0,0,.6); color: #fff; border: 0; border-radius: 999px; padding: 7px 12px; font-size: 12px; }
    .flash { position: absolute; top: 10px; left: 10px; right: 10px; background: #16a34a; color: #fff; padding: 9px 12px; border-radius: 12px; font-weight: 700; font-size: 14px; text-align: center; }
    .flash.bad { background: #dc2626; }
    .manual { display: flex; gap: 8px; margin: 10px 0; } .manual .tq-btn { flex: none; padding: 0 16px; }
    .tq-btn { height: 44px; border: 0; border-radius: 12px; background: var(--tq-primary, #1447e6); color: #fff; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
    .tq-btn.wide { width: 100%; margin: 8px 0; } .tq-btn.dis, .tq-btn:disabled { opacity: .5; }
    .save { position: sticky; bottom: 10px; box-shadow: 0 8px 24px rgba(20,71,230,.3); }
    .tools { display: flex; gap: 8px; margin-bottom: 8px; } .tools button { flex: 1; height: 36px; border-radius: 10px; border: 1px solid #d5ddeb; background: #fff; font-weight: 600; }
    .pr { width: 100%; display: flex; gap: 10px; align-items: center; padding: 9px 12px; margin-bottom: 8px; border: 1px solid transparent; text-align: left; background: #fff; }
    .pr.on { border-color: #86efac; background: #f0fdf4; }
    .av { width: 40px; height: 40px; border-radius: 50%; background: #e0e7ff; color: #3730a3; display: grid; place-items: center; font-weight: 800; overflow: hidden; flex: none; }
    .av img { width: 100%; height: 100%; object-fit: cover; }
    .nm { flex: 1; min-width: 0; } .nm b { display: block; font-size: 14px; } .nm small { color: var(--tq-muted, #64748b); font-size: 12px; }
    .st { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; background: #fee2e2; color: #b91c1c; }
    .pr.on .st { background: #16a34a; color: #fff; }
    .mini { border: 1px solid #c7d2fe; background: #eef2ff; color: #3730a3; border-radius: 999px; padding: 6px 10px; font-size: 12px; font-weight: 700; }
    .mini.red { border-color: #fecaca; background: #fef2f2; color: #b91c1c; }
    .log { display: grid; grid-template-columns: 1fr auto; padding: 10px 12px; margin-bottom: 6px; } .log small { grid-column: 1; color: #64748b; font-size: 12px; }
    .log span { grid-row: 1 / span 2; grid-column: 2; align-self: center; color: #16a34a; font-weight: 700; font-size: 12px; } .log.dim span { color: #64748b; }
    .note { padding: 12px; font-size: 13px; margin-bottom: 6px; } .note a { color: var(--tq-primary, #1447e6); font-weight: 700; margin-left: 6px; } .note p { margin: 6px 0 0; color: #64748b; font-size: 12.5px; }
    .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin: 8px 0; font-size: 13px; }
    .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin: 8px 0; font-size: 13px; }
    .muted { color: #64748b; font-size: 13px; } .center { display: grid; place-items: center; padding: 20px; }
  `],
})
export class SmartAttendancePage implements OnDestroy {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  protected video = viewChild<ElementRef<HTMLVideoElement>>('video');
  protected clsName = clsName;
  protected maxDate = today();
  protected isAdmin = computed(() => this.auth.user()?.role === 'SCHOOL_ADMIN');
  protected mode = signal<Mode>('class');
  protected classes = signal<any[]>([]);
  protected classId = signal('');
  protected date = signal(today());
  protected people = signal<P[]>([]);
  protected branchId = '';
  protected loading = signal(false);
  protected saving = signal(false);
  protected busy = signal(false);
  protected busyText = signal('');
  protected err = signal('');
  protected faceNote = signal('');
  protected camOn = signal(false);
  protected flash = signal<{ ok: boolean; text: string } | null>(null);
  protected gateLog = signal<{ name: string; sub: string; status: string }[]>([]);
  protected manual = '';
  protected presentCount = computed(() => this.people().filter((p) => p.present).length);
  protected withFace = computed(() => this.people().filter((p) => p.descriptor).length);
  protected photoNoFace = computed(() => this.people().filter((p) => p.photoUrl && !p.descriptor).length);
  private stopStream: (() => void) | null = null;
  private stopScan: (() => void) | null = null;
  private flashTimer: any;

  ionViewWillEnter() {
    this.api.get('/school/classes', { limit: 200 }).then((r) => {
      this.classes.set(r.data.items || []);
      const last = (() => { try { return localStorage.getItem('tq-att-class') || ''; } catch { return ''; } })();
      if (!this.classId() && last && this.classes().some((c) => c._id === last)) this.pickClass(last);
    }).catch((e) => this.err.set(e?.message || 'Could not load classes.'));
  }
  ionViewWillLeave() { this.stopCam(); }
  ngOnDestroy() { this.stopCam(); }

  setMode(m: Mode) { this.stopCam(); this.mode.set(m); this.err.set(''); this.faceNote.set(''); if (m !== 'gate' && this.classId()) this.pickClass(this.classId()); }

  async pickClass(id: string) {
    this.classId.set(id); this.people.set([]); this.err.set('');
    if (!id) return;
    this.loading.set(true);
    try {
      const needFaces = this.mode() === 'face' || this.mode() === 'enrol';
      const [sheet, faces] = await Promise.all([
        this.api.get('/school/attendance', { type: 'STUDENT', date: this.date(), classId: id }).then((r) => r.data),
        needFaces ? this.api.get(`/school/face/class/${id}`).then((r) => r.data.items || []).catch(() => []) : Promise.resolve([]),
      ]);
      this.branchId = sheet.branchId || '';
      const f = new Map<string, any>((faces as any[]).map((x) => [String(x._id), x]));
      this.people.set((sheet.people || []).map((p: any) => ({ personId: p.personId, name: p.name, idNo: p.idNo, rollNo: p.rollNo || f.get(p.personId)?.rollNo, photoUrl: p.photoUrl || f.get(p.personId)?.photoUrl || '',
        present: sheet.marked ? p.status !== 'ABSENT' : false, how: sheet.marked && p.status !== 'ABSENT' ? 'HAND' : undefined, descriptor: f.get(p.personId)?.descriptor || null }))
        .sort((a: P, b: P) => (Number(a.rollNo) || 999) - (Number(b.rollNo) || 999) || a.name.localeCompare(b.name)));
      try { localStorage.setItem('tq-att-class', id); } catch { /* */ }
    } catch (e: any) { this.err.set(e?.status === 403 ? 'This class is not assigned to you.' : e?.message || 'Could not load the class.'); }
    finally { this.loading.set(false); }
  }

  // ------------------------------------------------ QR
  async startCam() {
    const v = this.video()?.nativeElement; if (!v) return;
    this.err.set('');
    try {
      this.stopStream = await openCamera(v, 'environment');
      this.camOn.set(true);
      this.stopScan = scanLoop(v, (code) => this.onCode(code));
    } catch (e: any) { this.err.set(e?.message || 'Could not open the camera.'); }
  }
  stopCam() { this.stopScan?.(); this.stopScan = null; this.stopStream?.(); this.stopStream = null; this.camOn.set(false); }
  private show(ok: boolean, text: string) { this.flash.set({ ok, text }); clearTimeout(this.flashTimer); this.flashTimer = setTimeout(() => this.flash.set(null), 1800); scanFeedback(ok); }

  async onCode(raw: string) {
    const code = String(raw || '').trim(); if (!code) return;
    if (this.mode() === 'gate') {
      try {
        const r = await this.api.post('/school/attendance/gate-scan', { code });
        const p = r.data.person;
        this.gateLog.update((l) => [{ name: p.name, sub: [p.className || 'Staff', p.idNo].filter(Boolean).join(' · ') + ' · ' + new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), status: r.data.status }, ...l].slice(0, 200));
        this.show(r.data.status === 'MARKED', r.data.status === 'MARKED' ? `✓ ${p.name} – present` : `${p.name} – already present`);
      } catch (e: any) { this.show(false, e?.message || 'Not a valid card'); }
      return;
    }
    try {
      const r = await this.api.post('/school/attendance/resolve', { code });
      const p = r.data.person;
      if (r.data.kind !== 'STUDENT' || String(p.classId) !== this.classId()) { this.show(false, `${p.name} is not in this class`); return; }
      let already = false;
      this.people.update((list) => list.map((x) => { if (x.personId !== String(p._id)) return x; already = x.present && x.how === 'QR'; return { ...x, present: true, how: 'QR' }; }));
      this.show(true, already ? `${p.name} – already scanned` : `✓ ${p.name}`);
    } catch (e: any) { this.show(false, e?.message || 'Not a valid card'); }
  }

  // ------------------------------------------------ face
  async classPhoto(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!file) return;
    this.busy.set(true); this.busyText.set('Starting face recognition…'); this.err.set(''); this.faceNote.set('');
    try {
      const img = await imageOf(file);
      this.busyText.set('Finding faces…');
      const found = await facesIn(img);
      if (!found.length) throw new Error('No faces found. Take the photo closer, in good light.');
      const known = this.people().filter((p) => p.descriptor).map((p) => ({ personId: p.personId, descriptor: p.descriptor! }));
      const { matched, unknownFaces } = matchFaces(found, known);
      const ids = new Set(matched.map((m) => m.personId));
      this.people.update((list) => list.map((p) => (ids.has(p.personId) ? { ...p, present: true, how: 'FACE' } : p)));
      this.faceNote.set(`${found.length} face(s) found · ${matched.length} matched${unknownFaces ? ` · ${unknownFaces} not recognised` : ''}. Check the list, then save.`);
    } catch (e: any) { this.err.set(e?.message || 'Could not read the photo.'); }
    finally { this.busy.set(false); }
  }
  async enrolOne(p: P, ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!file) return;
    this.busy.set(true); this.busyText.set('Reading face…'); this.err.set('');
    try { await this.saveFace(p, await oneFace(await imageOf(file))); this.ui.toast(`Face saved for ${p.name}`, 'success'); }
    catch (e: any) { this.err.set(`${p.name}: ${e?.message || 'Could not save.'}`); }
    finally { this.busy.set(false); }
  }
  async enrolFromProfiles() {
    const todo = this.people().filter((p) => p.photoUrl && !p.descriptor);
    if (!todo.length) { this.err.set('No profile photos to use. Add a face for each student with “Add face”.'); return; }
    this.busy.set(true); this.err.set(''); let ok = 0; const bad: string[] = [];
    for (const [i, p] of todo.entries()) {
      this.busyText.set(`Saving faces ${i + 1} / ${todo.length}…`);
      try { await this.saveFace(p, await oneFace(await imageOf(p.photoUrl!))); ok++; } catch { bad.push(p.name); }
    }
    this.busy.set(false);
    this.faceNote.set(`${ok} face(s) saved.`);
    if (bad.length) this.err.set(`Could not use the photo of: ${bad.join(', ')}. Add their face with a clear photo.`);
  }
  private async saveFace(p: P, descriptor: number[]) {
    await this.api.put(`/school/face/student/${p.personId}`, { descriptor });
    this.people.update((l) => l.map((x) => (x.personId === p.personId ? { ...x, descriptor } : x)));
  }
  async removeFace(p: P) {
    if (!(await this.ui.confirm('Remove face', `Remove the saved face of ${p.name}?`, 'Remove'))) return;
    try { await this.api.put(`/school/face/student/${p.personId}`, { remove: true }); this.people.update((l) => l.map((x) => (x.personId === p.personId ? { ...x, descriptor: null } : x))); }
    catch (e) { this.ui.error(e); }
  }

  // ------------------------------------------------ list + save
  toggle(p: P) { this.people.update((l) => l.map((x) => (x.personId === p.personId ? { ...x, present: !x.present, how: !x.present ? 'HAND' : undefined } : x))); }
  all(v: boolean) { this.people.update((l) => l.map((x) => ({ ...x, present: v, how: v ? x.how || 'HAND' : undefined }))); }
  async save() {
    if (!this.people().length) return;
    const absent = this.people().length - this.presentCount();
    if (absent && !(await this.ui.confirm('Save attendance', `${this.presentCount()} present and ${absent} absent. Save?`, 'Save'))) return;
    this.saving.set(true); this.err.set('');
    try {
      await this.api.post('/school/attendance/mark', { type: 'STUDENT', date: this.date(), classId: this.classId(), branchId: this.branchId || undefined,
        records: this.people().map((p) => ({ personId: p.personId, forenoon: p.present ? 'PRESENT' : 'ABSENT', afternoon: p.present ? 'PRESENT' : 'ABSENT', remark: p.how === 'QR' ? 'ID card scan' : p.how === 'FACE' ? 'Face match' : '' })) });
      this.stopCam();
      await this.ui.toast(`Attendance saved for ${this.date()}`, 'success');
    } catch (e: any) { this.err.set(e?.message || 'Could not save.'); }
    finally { this.saving.set(false); }
  }
}
