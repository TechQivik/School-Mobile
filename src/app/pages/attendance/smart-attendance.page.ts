import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonModal, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { UiService } from '../../core/ui.service';
import { KnownFace, drawBoxes, drawPhotoResult, faceScanLoop, facesIn, facesInVideo, imageOf, loadFaceApi, mainFace, matchFaces, oneFace, openCamera, scanFeedback, scanLoop } from '../../core/smart-scan';

type Mode = 'class' | 'gate' | 'face' | 'gateface' | 'enrol';
interface P { personId: string; name: string; idNo?: string; rollNo?: string; photoUrl?: string; present: boolean; how?: 'QR' | 'FACE' | 'HAND'; descriptors: number[][] }
interface Everyone extends KnownFace { kind: 'STUDENT' | 'STAFF'; name: string; idNo: string; className: string }
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const clsName = (c: any) => `${c.name}${c.section ? ' - ' + c.section : ''}`;
const time = () => new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const STAFF = 'STAFF';   // "class" value for staff face set-up

/**
 * Smart attendance:
 *  - Class QR: scan each student's ID card → present; save marks the rest absent (teacher can change).
 *  - Gate QR (admin): scan cards at the gate → present for today + parent gets "reached school".
 *  - Face (class): live camera – students look at the phone one by one or in small groups – or one class photo.
 *  - Face check-in (admin): a phone at the gate / office recognises any student or staff member and marks them present.
 *  - Face set-up: save each person's face once (3 samples from the camera, a photo, or the profile photo).
 */
@Component({
  selector: 'app-smart-attendance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner, IonModal, FormsModule],
  template: `
    <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
      <ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons><ion-title>Smart attendance</ion-title>
    </ion-toolbar></ion-header>
    <ion-content>
      <div class="tq-page">
        <div class="modes">
          <button [class.on]="mode() === 'class'" (click)="setMode('class')"><ion-icon name="qr-code-outline" /><span>Class QR</span></button>
          @if (isAdmin()) { <button [class.on]="mode() === 'gate'" (click)="setMode('gate')"><ion-icon name="scan-outline" /><span>Gate QR</span></button> }
          <button [class.on]="mode() === 'face'" (click)="setMode('face')" data-testid="sa-mode-face"><ion-icon name="happy-outline" /><span>Face</span></button>
          @if (isAdmin()) { <button [class.on]="mode() === 'gateface'" (click)="setMode('gateface')" data-testid="sa-mode-gateface"><ion-icon name="log-in-outline" /><span>Face check-in</span></button> }
          <button [class.on]="mode() === 'enrol'" (click)="setMode('enrol')" data-testid="sa-mode-enrol"><ion-icon name="camera-outline" /><span>Face setup</span></button>
        </div>

        @if (mode() !== 'gate' && mode() !== 'gateface') {
          <div class="row">
            <select class="tq-select" [ngModel]="classId()" (ngModelChange)="pickClass($event)" data-testid="sa-class">
              <option value="">Choose class</option>
              @if (mode() === 'enrol' && isAdmin()) { <option [value]="STAFF">Staff (teachers & office)</option> }
              @for (c of classes(); track c._id) { <option [value]="c._id">{{ clsName(c) }}</option> }
            </select>
            @if (mode() === 'class' || mode() === 'face') { <input class="tq-select" type="date" [ngModel]="date()" (ngModelChange)="date.set($event); pickClass(classId())" [max]="maxDate" /> }
          </div>
        }
        @if (err()) { <div class="err" data-testid="sa-err">{{ err() }}</div> }

        @if (mode() === 'face' && classId()) {
          <div class="tq-card note">
            <b>{{ withFace() }} of {{ people().length }}</b> students have a saved face.
            @if (people().length && withFace() < people().length) { <a (click)="setMode('enrol')">Set up faces</a> }
          </div>
          <div class="seg">
            <button [class.on]="faceTab() === 'live'" (click)="faceTab.set('live'); stopCam()" data-testid="sa-tab-live">Live camera</button>
            <button [class.on]="faceTab() === 'photo'" (click)="faceTab.set('photo'); stopCam()" data-testid="sa-tab-photo">Class photo</button>
          </div>
        }

        <!-- camera: QR modes, live face, gate face check-in -->
        @if (mode() === 'class' || mode() === 'gate' || mode() === 'gateface' || (mode() === 'face' && faceTab() === 'live' && classId())) {
          @if (mode() === 'face') { <p class="hint">Point the camera at the students – one by one or 3–4 at a time, about 1 metre away, faces in good light. Each recognised student is marked present.</p> }
          @if (mode() === 'gateface') { <p class="hint">Keep this phone at the gate or office. Students and staff look at the camera for a second – they are marked present and parents get “reached school”. {{ everyone().length }} people have a saved face.</p> }
          <div class="cam" [class.live]="camOn()" [class.face]="isFaceCam()">
            <video #video playsinline muted [class.mirror]="mirrored()"></video>
            @if (isFaceCam()) { <canvas #overlay class="overlay"></canvas> }
            @if (!camOn()) {
              <button class="start" (click)="startCam()" [disabled]="!canStart()" data-testid="sa-start">
                <ion-icon [name]="isFaceCam() ? 'happy-outline' : 'qr-code-outline'" />
                {{ starting() ? 'Starting face recognition…' : mode() === 'gate' ? 'Start gate scanning' : mode() === 'class' ? 'Start scanning ID cards' : mode() === 'gateface' ? 'Start face check-in' : 'Start face scanning' }}
              </button>
            } @else {
              @if (!isFaceCam()) { <div class="frame"></div> }
              <button class="stop" (click)="stopCam()">Stop camera</button>
              @if (isFaceCam()) { <button class="flip" (click)="flip()" data-testid="sa-flip"><ion-icon name="camera-reverse-outline" /></button> }
            }
            @if (flash(); as f) { <div class="flash" [class.bad]="!f.ok" data-testid="sa-flash">{{ f.text }}</div> }
          </div>
          @if (!isFaceCam()) {
            <div class="manual"><input class="tq-select" placeholder="No camera? Type / paste the card code" [(ngModel)]="manual" data-testid="sa-manual" /><button class="tq-btn" (click)="onCode(manual); manual = ''">Add</button></div>
          }
        }

        @if (mode() === 'face' && faceTab() === 'photo' && classId()) {
          <p class="hint">Take one photo of the whole class: everyone facing the camera, good light, no faces hidden. Large class? Take 2 photos (left half, right half) – each adds to the list.</p>
          <label class="tq-btn wide" [class.dis]="!withFace() || busy()">
            <ion-icon name="camera-outline" /> {{ busy() ? busyText() : 'Take / choose class photo' }}
            <input type="file" accept="image/*" capture="environment" hidden (change)="classPhoto($event)" [disabled]="!withFace() || busy()" data-testid="sa-photo" />
          </label>
          <canvas #result class="result" [hidden]="!photoShown()"></canvas>
        }
        @if (faceNote()) { <div class="ok" data-testid="sa-note">{{ faceNote() }}</div> }

        @if (mode() === 'gate' || mode() === 'gateface') {
          <div class="tq-section-title">Checked in today ({{ gateLog().length }})</div>
          @for (g of gateLog(); track $index) {
            <div class="log tq-card" [class.dim]="g.status === 'ALREADY'" data-testid="sa-log"><b>{{ g.name }}</b><small>{{ g.sub }}</small><span>{{ g.status === 'ALREADY' ? 'Already present' : 'Present ✓' }}</span></div>
          } @empty { <p class="muted">{{ mode() === 'gate' ? 'Scan a student or staff ID card.' : 'Recognised people appear here.' }} The parent gets “reached school” at once.</p> }
        }

        @if (mode() === 'enrol' && classId()) {
          <div class="tq-card note">
            <b>{{ withFace() }} of {{ people().length }}</b> {{ classId() === STAFF ? 'staff' : 'students' }} set up.
            <p>Best: <b>Camera</b> – the person looks at the phone and 3 face samples are taken automatically. Or use a clear photo with only that person. Only face numbers are saved, never the photo.</p>
          </div>
          @if (photoNoFace()) {
            <button class="tq-btn wide ghost" (click)="enrolFromProfiles()" [disabled]="busy()" data-testid="sa-enrol-all"><ion-icon name="sparkles-outline" /> {{ busy() ? busyText() : 'Use profile photos for all without a face (' + photoNoFace() + ')' }}</button>
          }
          @for (p of people(); track p.personId) {
            <div class="pr tq-card" data-testid="sa-enrol-row">
              <div class="av">@if (p.photoUrl) { <img [src]="p.photoUrl" alt="" /> } @else { {{ p.name[0] }} }</div>
              <div class="nm"><b>{{ p.name }}</b><small [class.good]="p.descriptors.length">{{ p.descriptors.length ? 'Face saved ✓ (' + p.descriptors.length + ' sample' + (p.descriptors.length > 1 ? 's' : '') + ')' : 'No face yet' }}</small></div>
              <button class="mini" (click)="openCapture(p)" data-testid="sa-capture"><ion-icon name="camera-outline" /> Camera</button>
              <label class="mini">Photo<input type="file" accept="image/*" hidden (change)="enrolOne(p, $event)" data-testid="sa-enrol-file" /></label>
              @if (p.descriptors.length) { <button class="mini red" (click)="removeFace(p)" aria-label="Remove face"><ion-icon name="trash-outline" /></button> }
            </div>
          }
        }

        @if ((mode() === 'class' || mode() === 'face') && people().length) {
          <div class="tq-section-title">{{ presentCount() }} present · {{ people().length - presentCount() }} absent</div>
          <div class="tools"><button (click)="all(true)">All present</button><button (click)="all(false)">All absent</button></div>
          @for (p of people(); track p.personId) {
            <button class="pr tq-card" [class.on]="p.present" (click)="toggle(p)" data-testid="sa-person">
              <div class="av">@if (p.photoUrl) { <img [src]="p.photoUrl" alt="" /> } @else { {{ p.name[0] }} }</div>
              <div class="nm"><b>{{ p.name }}</b><small>{{ p.rollNo ? 'Roll ' + p.rollNo + ' · ' : '' }}{{ p.present ? (p.how === 'QR' ? 'Card scanned' : p.how === 'FACE' ? 'Face matched' : 'Present') : 'Absent' }}{{ mode() === 'face' && !p.descriptors.length ? ' · no face saved' : '' }}</small></div>
              <span class="st">{{ p.present ? 'P' : 'A' }}</span>
            </button>
          }
          <button class="tq-btn wide save" (click)="save()" [disabled]="saving()" data-testid="sa-save">{{ saving() ? 'Saving…' : 'Save attendance for ' + date() }}</button>
        }
        @if (loading()) { <div class="center"><ion-spinner /></div> }
      </div>
    </ion-content>

    <!-- face set-up from the camera: 3 samples taken automatically -->
    <ion-modal [isOpen]="!!capturing()" (didDismiss)="closeCapture()">
      <ng-template>
        <div class="sheet" data-testid="sa-capture-sheet">
          <div class="sheet-head"><button class="icon-btn" (click)="closeCapture()"><ion-icon name="close-outline" /></button><b class="grow">Face set-up · {{ capturing()?.name }}</b>
            <button class="icon-btn" (click)="flipCapture()"><ion-icon name="camera-reverse-outline" /></button></div>
          <div class="capbox">
            <video #capvideo playsinline muted [class.mirror]="capFacing() === 'user'"></video>
            <div class="oval" [class.good]="capState() === 'good'"></div>
            <div class="caphint" data-testid="sa-cap-msg">{{ capMsg() }}</div>
            <div class="dots">@for (i of [0, 1, 2]; track i) { <i [class.on]="capSamples().length > i"></i> }</div>
          </div>
          <div class="sheet-foot row2">
            <button class="tq-btn ghost grow" (click)="captureNow()" [disabled]="capBusy()">Take sample now</button>
            <button class="tq-btn grow" (click)="saveCapture()" [disabled]="!capSamples().length || capBusy()" data-testid="sa-capture-save">Save ({{ capSamples().length }}/3)</button>
          </div>
        </div>
      </ng-template>
    </ion-modal>
  `,
  styles: [`
    .modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(64px, 1fr)); gap: 8px; margin-bottom: 12px; }
    .modes button { border: 1px solid var(--tq-border, #dbe3f0); background: #fff; border-radius: 14px; padding: 10px 4px; display: grid; justify-items: center; gap: 4px; font-size: 11.5px; font-weight: 600; color: var(--tq-text); }
    .modes button ion-icon { font-size: 22px; color: var(--tq-primary, #1447e6); }
    .modes button.on { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; } .modes button.on ion-icon { color: #fff; }
    .row { display: flex; gap: 8px; margin-bottom: 10px; } .row > * { flex: 1; }
    .tq-select { width: 100%; height: 44px; border: 1px solid #d5ddeb; border-radius: 12px; padding: 0 12px; background: #fff; font: inherit; }
    .seg { display: grid; grid-template-columns: 1fr 1fr; background: #eef2f7; border-radius: 12px; padding: 4px; margin: 4px 0 10px; }
    .seg button { border: 0; background: none; height: 36px; border-radius: 9px; font-weight: 700; color: #475569; } .seg button.on { background: #fff; color: var(--tq-primary, #1447e6); box-shadow: 0 1px 4px rgba(0,0,0,.08); }
    .hint { color: #475569; font-size: 12.5px; margin: 2px 0 8px; line-height: 1.45; }
    .cam { position: relative; background: #0f172a; border-radius: 18px; overflow: hidden; aspect-ratio: 4 / 3; display: grid; place-items: center; }
    .cam.face { aspect-ratio: 3 / 4; max-height: 62vh; }
    .cam video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; } .cam.live video { opacity: 1; }
    video.mirror { transform: scaleX(-1); }
    .overlay { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    .start { position: relative; z-index: 1; background: #fff; border: 0; border-radius: 999px; padding: 12px 18px; font-weight: 700; display: flex; gap: 8px; align-items: center; }
    .start:disabled { opacity: .5; }
    .frame { position: absolute; width: 58%; aspect-ratio: 1; border: 3px solid rgba(255,255,255,.9); border-radius: 18px; box-shadow: 0 0 0 999px rgba(0,0,0,.25); }
    .stop { position: absolute; bottom: 10px; right: 10px; background: rgba(0,0,0,.6); color: #fff; border: 0; border-radius: 999px; padding: 7px 12px; font-size: 12px; z-index: 2; }
    .flip { position: absolute; bottom: 10px; left: 10px; background: rgba(0,0,0,.6); color: #fff; border: 0; border-radius: 50%; width: 38px; height: 38px; font-size: 20px; display: grid; place-items: center; z-index: 2; }
    .flash { position: absolute; top: 10px; left: 10px; right: 10px; background: #16a34a; color: #fff; padding: 9px 12px; border-radius: 12px; font-weight: 700; font-size: 14px; text-align: center; z-index: 2; }
    .flash.bad { background: #dc2626; }
    .result { width: 100%; border-radius: 14px; margin: 4px 0 8px; }
    .manual { display: flex; gap: 8px; margin: 10px 0; } .manual .tq-btn { flex: none; padding: 0 16px; }
    .tq-btn { height: 44px; border: 0; border-radius: 12px; background: var(--tq-primary, #1447e6); color: #fff; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 0 14px; }
    .tq-btn.ghost { background: #eef2ff; color: #3730a3; }
    .tq-btn.wide { width: 100%; margin: 8px 0; } .tq-btn.dis, .tq-btn:disabled { opacity: .5; }
    .save { position: sticky; bottom: 10px; box-shadow: 0 8px 24px rgba(20,71,230,.3); }
    .tools { display: flex; gap: 8px; margin-bottom: 8px; } .tools button { flex: 1; height: 36px; border-radius: 10px; border: 1px solid #d5ddeb; background: #fff; font-weight: 600; }
    .pr { width: 100%; display: flex; gap: 8px; align-items: center; padding: 9px 10px; margin-bottom: 8px; border: 1px solid transparent; text-align: left; background: #fff; }
    .pr.on { border-color: #86efac; background: #f0fdf4; }
    .av { width: 40px; height: 40px; border-radius: 50%; background: #e0e7ff; color: #3730a3; display: grid; place-items: center; font-weight: 800; overflow: hidden; flex: none; }
    .av img { width: 100%; height: 100%; object-fit: cover; }
    .nm { flex: 1; min-width: 0; } .nm b { display: block; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .nm small { color: var(--tq-muted, #64748b); font-size: 12px; } .nm small.good { color: #15803d; font-weight: 600; }
    .st { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; background: #fee2e2; color: #b91c1c; flex: none; }
    .pr.on .st { background: #16a34a; color: #fff; }
    .mini { border: 1px solid #c7d2fe; background: #eef2ff; color: #3730a3; border-radius: 999px; padding: 6px 9px; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; flex: none; }
    .mini.red { border-color: #fecaca; background: #fef2f2; color: #b91c1c; }
    .log { display: grid; grid-template-columns: 1fr auto; padding: 10px 12px; margin-bottom: 6px; } .log small { grid-column: 1; color: #64748b; font-size: 12px; }
    .log span { grid-row: 1 / span 2; grid-column: 2; align-self: center; color: #16a34a; font-weight: 700; font-size: 12px; } .log.dim span { color: #64748b; }
    .note { padding: 12px; font-size: 13px; margin-bottom: 8px; } .note a { color: var(--tq-primary, #1447e6); font-weight: 700; margin-left: 6px; } .note p { margin: 6px 0 0; color: #64748b; font-size: 12.5px; }
    .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin: 8px 0; font-size: 13px; }
    .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin: 8px 0; font-size: 13px; }
    .muted { color: #64748b; font-size: 13px; } .center { display: grid; place-items: center; padding: 20px; }
    .sheet { height: 100%; display: flex; flex-direction: column; background: #0f172a; color: #fff; }
    .sheet-head { display: flex; align-items: center; gap: 6px; padding: calc(10px + env(safe-area-inset-top)) 10px 10px; }
    .icon-btn { border: 0; background: none; color: #fff; font-size: 24px; padding: 6px; } .grow { flex: 1; }
    .capbox { position: relative; flex: 1; overflow: hidden; }
    .capbox video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .oval { position: absolute; left: 50%; top: 46%; width: 62%; aspect-ratio: 3 / 4; transform: translate(-50%, -50%); border: 4px dashed rgba(255,255,255,.8); border-radius: 50%; box-shadow: 0 0 0 999px rgba(0,0,0,.35); transition: border-color .2s; }
    .oval.good { border: 4px solid #22c55e; }
    .caphint { position: absolute; left: 12px; right: 12px; bottom: 54px; text-align: center; font-weight: 700; font-size: 15px; text-shadow: 0 1px 4px rgba(0,0,0,.7); }
    .dots { position: absolute; left: 0; right: 0; bottom: 22px; display: flex; justify-content: center; gap: 10px; } .dots i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid #fff; } .dots i.on { background: #22c55e; border-color: #22c55e; }
    .sheet-foot { padding: 12px 14px calc(12px + env(safe-area-inset-bottom)); } .row2 { display: flex; gap: 8px; }
  `],
})
export class SmartAttendancePage implements OnDestroy {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private ui = inject(UiService);
  protected video = viewChild<ElementRef<HTMLVideoElement>>('video');
  protected overlay = viewChild<ElementRef<HTMLCanvasElement>>('overlay');
  protected result = viewChild<ElementRef<HTMLCanvasElement>>('result');
  protected capvideo = viewChild<ElementRef<HTMLVideoElement>>('capvideo');
  protected clsName = clsName;
  protected STAFF = STAFF;
  protected maxDate = today();
  protected isAdmin = computed(() => this.auth.user()?.role === 'SCHOOL_ADMIN');
  protected mode = signal<Mode>('class');
  protected faceTab = signal<'live' | 'photo'>('live');
  protected classes = signal<any[]>([]);
  protected classId = signal('');
  protected date = signal(today());
  protected people = signal<P[]>([]);
  protected everyone = signal<Everyone[]>([]);
  protected branchId = '';
  protected loading = signal(false);
  protected saving = signal(false);
  protected busy = signal(false);
  protected busyText = signal('');
  protected err = signal('');
  protected faceNote = signal('');
  protected camOn = signal(false);
  protected starting = signal(false);
  protected facing = signal<'environment' | 'user'>('environment');
  protected photoShown = signal(false);
  protected flash = signal<{ ok: boolean; text: string } | null>(null);
  protected gateLog = signal<{ name: string; sub: string; status: string }[]>([]);
  protected manual = '';
  protected presentCount = computed(() => this.people().filter((p) => p.present).length);
  protected withFace = computed(() => this.people().filter((p) => p.descriptors.length).length);
  protected photoNoFace = computed(() => this.people().filter((p) => p.photoUrl && !p.descriptors.length).length);
  protected isFaceCam = computed(() => this.mode() === 'face' || this.mode() === 'gateface');
  protected mirrored = computed(() => this.isFaceCam() && this.facing() === 'user');
  protected canStart = computed(() => !this.starting() && (this.mode() === 'gate' || (this.mode() === 'gateface' ? this.everyone().length > 0 : this.people().length > 0 && (this.mode() !== 'face' || this.withFace() > 0))));
  // face set-up from the camera
  protected capturing = signal<P | null>(null);
  protected capSamples = signal<number[][]>([]);
  protected capMsg = signal('Starting camera…');
  protected capState = signal<'wait' | 'good'>('wait');
  protected capBusy = signal(false);
  protected capFacing = signal<'user' | 'environment'>('user');
  private capStop: (() => void) | null = null;
  private capLive = false;
  private lastSample = 0;
  private stopStream: (() => void) | null = null;
  private stopScan: (() => void) | null = null;
  private flashTimer: any;
  private seenAt = new Map<string, number>();

  ionViewWillEnter() {
    this.api.get('/school/classes', { limit: 200 }).then((r) => {
      this.classes.set(r.data.items || []);
      const last = (() => { try { return localStorage.getItem('tq-att-class') || ''; } catch { return ''; } })();
      if (!this.classId() && last && this.classes().some((c) => c._id === last)) this.pickClass(last);
    }).catch((e) => this.err.set(e?.message || 'Could not load classes.'));
  }
  ionViewWillLeave() { this.stopCam(); this.closeCapture(); }
  ngOnDestroy() { this.stopCam(); this.closeCapture(); }

  setMode(m: Mode) {
    this.stopCam(); this.mode.set(m); this.err.set(''); this.faceNote.set(''); this.photoShown.set(false);
    this.facing.set(m === 'gateface' ? 'user' : 'environment');
    if (m === 'gateface') { this.loadEveryone(); return; }
    if (m === 'gate') return;
    if (this.classId() === STAFF && m !== 'enrol') this.classId.set('');
    if (this.classId()) this.pickClass(this.classId());
  }

  async pickClass(id: string) {
    this.classId.set(id); this.people.set([]); this.err.set(''); this.faceNote.set(''); this.photoShown.set(false); this.stopCam();
    if (!id) return;
    this.loading.set(true);
    try {
      if (id === STAFF) {
        const items = (await this.api.get('/school/face/staff')).data.items || [];
        this.people.set(items.map((x: any) => ({ personId: String(x._id), name: x.name, idNo: x.idNo, photoUrl: x.photoUrl || '', present: false, descriptors: x.descriptors || (x.descriptor ? [x.descriptor] : []) })));
        return;
      }
      const needFaces = this.mode() === 'face' || this.mode() === 'enrol';
      const [sheet, faces] = await Promise.all([
        this.api.get('/school/attendance', { type: 'STUDENT', date: this.date(), classId: id }).then((r) => r.data),
        needFaces ? this.api.get(`/school/face/class/${id}`).then((r) => r.data.items || []) : Promise.resolve([]),
      ]);
      this.branchId = sheet.branchId || '';
      const f = new Map<string, any>((faces as any[]).map((x) => [String(x._id), x]));
      this.people.set((sheet.people || []).map((p: any) => {
        const fx = f.get(p.personId);
        return { personId: p.personId, name: p.name, idNo: p.idNo, rollNo: p.rollNo || fx?.rollNo, photoUrl: p.photoUrl || fx?.photoUrl || '',
          present: sheet.marked ? p.status !== 'ABSENT' : false, how: sheet.marked && p.status !== 'ABSENT' ? 'HAND' : undefined,
          descriptors: fx?.descriptors || (fx?.descriptor ? [fx.descriptor] : []) } as P;
      }).sort((a: P, b: P) => (Number(a.rollNo) || 999) - (Number(b.rollNo) || 999) || a.name.localeCompare(b.name)));
      try { localStorage.setItem('tq-att-class', id); } catch { /* */ }
    } catch (e: any) { this.err.set(e?.status === 403 ? 'This class is not assigned to you.' : e?.message || 'Could not load the class.'); }
    finally { this.loading.set(false); }
  }

  private async loadEveryone() {
    this.loading.set(true);
    try {
      const items = (await this.api.get('/school/face/all')).data.items || [];
      this.everyone.set(items.map((x: any) => ({ ...x, id: `${x.kind}:${x._id}` })));
      if (!items.length) this.err.set('Nobody has a saved face yet. Use “Face setup” first (students by class, staff under “Staff”).');
    } catch (e: any) { this.err.set(e?.message || 'Could not load faces.'); }
    finally { this.loading.set(false); }
  }

  // ------------------------------------------------ camera (QR + face)
  async startCam() {
    const v = this.video()?.nativeElement; if (!v) return;
    this.err.set('');
    try {
      if (this.isFaceCam()) { this.starting.set(true); await loadFaceApi(); }
      this.stopStream = await openCamera(v, this.facing());
      this.camOn.set(true);
      if (!this.isFaceCam()) { this.stopScan = scanLoop(v, (code) => this.onCode(code)); return; }
      const known = this.mode() === 'gateface' ? () => this.everyone() : () => this.people().filter((p) => p.descriptors.length).map((p) => ({ ...p, id: p.personId }));
      this.stopScan = faceScanLoop(v, known as () => KnownFace[], (p: any) => this.onFace(p), (faces) => {
        const c = this.overlay()?.nativeElement; if (c) drawBoxes(c, v, faces as any, this.mirrored());
      });
    } catch (e: any) { this.err.set(e?.message || 'Could not open the camera.'); this.stopCam(); }
    finally { this.starting.set(false); }
  }
  stopCam() {
    this.stopScan?.(); this.stopScan = null; this.stopStream?.(); this.stopStream = null; this.camOn.set(false);
    const c = this.overlay()?.nativeElement; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  }
  async flip() { this.facing.set(this.facing() === 'user' ? 'environment' : 'user'); this.stopCam(); await this.startCam(); }
  private show(ok: boolean, text: string) { this.flash.set({ ok, text }); clearTimeout(this.flashTimer); this.flashTimer = setTimeout(() => this.flash.set(null), 1800); scanFeedback(ok); }

  /** A face was recognised in 2 frames. */
  private async onFace(p: any) {
    const now = Date.now();
    if (now - (this.seenAt.get(p.id) || 0) < 20000) return;   // same person again within 20 s: ignore
    this.seenAt.set(p.id, now);
    if (this.mode() === 'face') {
      let already = false;
      this.people.update((list) => list.map((x) => { if (x.personId !== p.personId) return x; already = x.present && x.how === 'FACE'; return { ...x, present: true, how: 'FACE' }; }));
      this.show(true, already ? `${p.name} – already marked` : `✓ ${p.name} – present`);
      return;
    }
    try {
      const r = await this.api.post('/school/attendance/face-checkin', { kind: p.kind, id: p._id });
      this.gateLog.update((l) => [{ name: p.name, sub: [p.className, p.idNo, time()].filter(Boolean).join(' · '), status: r.data.status }, ...l].slice(0, 300));
      this.show(true, r.data.status === 'MARKED' ? `✓ ${p.name} – present` : `${p.name} – already present`);
    } catch (e: any) { this.seenAt.delete(p.id); this.show(false, e?.message || 'Could not save.'); }
  }

  async onCode(raw: string) {
    const code = String(raw || '').trim(); if (!code) return;
    if (this.mode() === 'gate') {
      try {
        const r = await this.api.post('/school/attendance/gate-scan', { code });
        const p = r.data.person;
        this.gateLog.update((l) => [{ name: p.name, sub: [p.className || 'Staff', p.idNo, time()].filter(Boolean).join(' · '), status: r.data.status }, ...l].slice(0, 300));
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

  // ------------------------------------------------ class photo
  async classPhoto(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!file) return;
    this.busy.set(true); this.busyText.set('Starting face recognition…'); this.err.set(''); this.faceNote.set('');
    try {
      const img = await imageOf(file);
      this.busyText.set('Finding faces…');
      const found = await facesIn(img, (d, t) => this.busyText.set(`Checking the photo… part ${d} of ${t}`));
      if (!found.length) throw new Error('No faces found. Take the photo closer, in good light, with faces towards the camera.');
      const known = this.people().filter((p) => p.descriptors.length && !(p.present && p.how === 'FACE')).map((p) => ({ id: p.personId, descriptors: p.descriptors }));
      const { matched, byFace, unknownFaces } = matchFaces(found, known);
      const ids = new Set(matched.map((m) => m.personId));
      const names = new Map(this.people().map((p) => [p.personId, p.name]));
      this.people.update((list) => list.map((p) => (ids.has(p.personId) ? { ...p, present: true, how: 'FACE' } : p)));
      const c = this.result()?.nativeElement;
      if (c) { drawPhotoResult(c, img, found.map((f, i) => ({ box: f.box, name: byFace[i] ? names.get(byFace[i]!) || '' : null }))); this.photoShown.set(true); }
      this.faceNote.set(`${found.length} face(s) found · ${matched.length} recognised${unknownFaces ? ` · ${unknownFaces} not recognised (red box)` : ''}. Check the list below, tap to correct, then save.`);
    } catch (e: any) { this.err.set(e?.message || 'Could not read the photo.'); }
    finally { this.busy.set(false); }
  }

  // ------------------------------------------------ face set-up
  async enrolOne(p: P, ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!file) return;
    this.busy.set(true); this.busyText.set('Reading face…'); this.err.set('');
    try { await this.saveFace(p, [await oneFace(await imageOf(file))]); this.ui.toast(`Face saved for ${p.name}`, 'success'); }
    catch (e: any) { this.err.set(`${p.name}: ${e?.message || 'Could not save.'}`); }
    finally { this.busy.set(false); }
  }
  async enrolFromProfiles() {
    const todo = this.people().filter((p) => p.photoUrl && !p.descriptors.length);
    if (!todo.length) return;
    this.busy.set(true); this.err.set(''); let ok = 0; const bad: string[] = [];
    try { this.busyText.set('Starting face recognition…'); await loadFaceApi(); } catch (e: any) { this.err.set(e.message); this.busy.set(false); return; }
    for (const [i, p] of todo.entries()) {
      this.busyText.set(`Saving faces ${i + 1} / ${todo.length}…`);
      try { await this.saveFace(p, [await oneFace(await imageOf(p.photoUrl!))]); ok++; } catch { bad.push(p.name); }
    }
    this.busy.set(false);
    this.faceNote.set(`${ok} face(s) saved from profile photos.`);
    if (bad.length) this.err.set(`Could not use the photo of: ${bad.join(', ')}. Use “Camera” for them.`);
  }
  private async saveFace(p: P, descriptors: number[][]) {
    const kind = this.classId() === STAFF ? 'staff' : 'student';
    await this.api.put(`/school/face/${kind}/${p.personId}`, { descriptors });
    this.people.update((l) => l.map((x) => (x.personId === p.personId ? { ...x, descriptors } : x)));
  }
  async removeFace(p: P) {
    if (!(await this.ui.confirm('Remove face', `Remove the saved face of ${p.name}?`, 'Remove'))) return;
    try { await this.api.put(`/school/face/${this.classId() === STAFF ? 'staff' : 'student'}/${p.personId}`, { remove: true }); this.people.update((l) => l.map((x) => (x.personId === p.personId ? { ...x, descriptors: [] } : x))); }
    catch (e) { this.ui.error(e); }
  }

  // camera set-up: the person looks at the phone; a sample is taken every ~0.7 s while exactly one big, clear face is seen
  async openCapture(p: P) {
    this.stopCam(); this.capSamples.set([]); this.capState.set('wait'); this.capMsg.set('Starting camera…'); this.capturing.set(p);
    setTimeout(() => this.startCapture(), 350);   // after the sheet opens
  }
  private async startCapture() {
    const v = this.capvideo()?.nativeElement; if (!v || !this.capturing()) return;
    try {
      this.capMsg.set('Starting face recognition…'); await loadFaceApi();
      this.capStop = await openCamera(v, this.capFacing());
      this.capLive = true; this.capMsg.set('Look straight at the camera');
      while (this.capLive && this.capSamples().length < 3) {
        await this.captureNow(true);
        await new Promise((r) => setTimeout(r, 200));
      }
      if (this.capSamples().length >= 3) this.capMsg.set('Done ✓ – tap Save');
    } catch (e: any) { this.capMsg.set(e?.message || 'Could not open the camera.'); }
  }
  async captureNow(auto = false) {
    const v = this.capvideo()?.nativeElement; if (!v?.videoWidth || this.capBusy()) return;
    this.capBusy.set(true);
    try {
      const faces = await facesInVideo(v);
      if (!faces.length) { this.capState.set('wait'); this.capMsg.set('No face – look at the camera, good light'); return; }
      let f;
      try { f = mainFace(faces); } catch { this.capState.set('wait'); this.capMsg.set('Only one person in front of the camera'); return; }
      const big = f.box.width / v.videoWidth;
      if (big < 0.15 && auto) { this.capState.set('wait'); this.capMsg.set('Come a little closer'); return; }
      if (f.score < 0.75 && auto) { this.capState.set('wait'); this.capMsg.set('Hold still, face the camera'); return; }
      if (auto && Date.now() - this.lastSample < 700) return;
      this.lastSample = Date.now();
      this.capState.set('good');
      this.capSamples.update((s) => [...s, f.descriptor].slice(-3));
      scanFeedback(true);
      this.capMsg.set(this.capSamples().length < 3 ? `Sample ${this.capSamples().length} of 3 – turn your head slightly` : 'Done ✓ – tap Save');
    } catch { /* next try */ }
    finally { this.capBusy.set(false); }
  }
  async flipCapture() { this.capLive = false; this.capStop?.(); this.capStop = null; this.capFacing.set(this.capFacing() === 'user' ? 'environment' : 'user'); setTimeout(() => this.startCapture(), 200); }
  async saveCapture() {
    const p = this.capturing(); if (!p || !this.capSamples().length) return;
    try { await this.saveFace(p, this.capSamples()); this.ui.toast(`Face saved for ${p.name} (${this.capSamples().length} samples)`, 'success'); this.closeCapture(); }
    catch (e) { this.ui.error(e); }
  }
  closeCapture() { this.capLive = false; this.capStop?.(); this.capStop = null; this.capturing.set(null); }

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
