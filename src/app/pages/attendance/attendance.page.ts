import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonInput, IonItem, IonLabel, IonList, IonNote,
  IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonSpinner, IonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

// Today's date on the device's own clock (toISOString would give the UTC date, which is wrong before 5:30 AM in India).
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type Status = 'PRESENT' | 'ABSENT' | 'LATE' | 'HALF_DAY' | 'LEAVE';
interface Row { id: string; name: string; rollNo?: string; status: Status; }

@Component({
  selector: 'app-attendance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonFooter, IonSelect, IonSelectOption, IonInput,
    IonList, IonItem, IonLabel, IonNote, IonSegment, IonSegmentButton, IonButton, IonSpinner, IonText],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons>
        <ion-title>Mark attendance</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="ion-padding controls">
        <ion-select fill="outline" label="Class" labelPlacement="floating" interface="action-sheet" [value]="classId()" (ionChange)="pickClass($event.detail.value)">
          @for (c of classes(); track c._id) {
            <ion-select-option [value]="c._id">{{ c.name }}{{ c.section ? ' - ' + c.section : '' }}</ion-select-option>
          }
        </ion-select>
        <ion-input fill="outline" label="Date" labelPlacement="stacked" type="date" [value]="date()" (ionChange)="date.set($any($event.detail.value))" />
      </div>

      @if (loading()) {
        <div class="state"><ion-spinner /></div>
      } @else if (!classes().length) {
        <div class="state"><ion-text color="medium"><p>No classes found. Ask your admin to create classes first.</p></ion-text></div>
      } @else if (classId() && !rows().length) {
        <div class="state"><ion-text color="medium"><p>No students in this class.</p></ion-text></div>
      } @else if (rows().length) {
        <div class="bar">
          <ion-note>{{ presentCount() }} / {{ rows().length }} present</ion-note>
          <ion-button size="small" fill="clear" (click)="markAll('PRESENT')">All present</ion-button>
        </div>
        <ion-list>
          @for (r of rows(); track r.id) {
            <ion-item>
              <ion-label>
                <h3>{{ r.name }}</h3>
                @if (r.rollNo) { <p>Roll {{ r.rollNo }}</p> }
              </ion-label>
              <ion-segment slot="end" class="seg" [value]="r.status" (ionChange)="setStatus(r.id, $any($event.detail.value))">
                <ion-segment-button value="PRESENT" class="p">P</ion-segment-button>
                <ion-segment-button value="ABSENT" class="a">A</ion-segment-button>
                <ion-segment-button value="LATE" class="l">L</ion-segment-button>
              </ion-segment>
            </ion-item>
          }
        </ion-list>
      }
    </ion-content>
    @if (rows().length) {
      <ion-footer class="ion-padding">
        <ion-button expand="block" (click)="submit()" [disabled]="saving()">
          @if (saving()) { <ion-spinner name="crescent" /> } @else { Save attendance }
        </ion-button>
      </ion-footer>
    }
  `,
  styles: `
    .controls { display: grid; gap: 12px; }
    .state { text-align: center; padding: 48px 24px; }
    .bar { display: flex; align-items: center; justify-content: space-between; padding: 0 16px; }
    .seg { width: 150px; }
    .seg ion-segment-button { min-width: 0; }
    .seg .p { --indicator-color: var(--ion-color-success); --color-checked: var(--ion-color-success); }
    .seg .a { --indicator-color: var(--ion-color-danger); --color-checked: var(--ion-color-danger); }
    .seg .l { --indicator-color: var(--ion-color-warning); --color-checked: var(--ion-color-warning-shade); }
  `,
})
export class AttendancePage {
  private api = inject(ApiService);
  private ui = inject(UiService);

  protected classes = signal<any[]>([]);
  protected classId = signal<string>('');
  protected date = signal(localToday());
  protected rows = signal<Row[]>([]);
  protected loading = signal(true);
  protected saving = signal(false);
  protected presentCount = computed(() => this.rows().filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length);

  constructor() {
    this.loadClasses();
  }

  async loadClasses() {
    try {
      const r = await this.api.get('/school/classes', { limit: 100 });
      this.classes.set(r.data.items || []);
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.loading.set(false);
    }
  }

  async pickClass(id: string) {
    this.classId.set(id);
    this.loading.set(true);
    try {
      const r = await this.api.get('/school/students', { classId: id, limit: 100 });
      const students = (r.data.items || []).filter((s: any) => (s.status || 'ACTIVE') === 'ACTIVE');
      students.sort((a: any, b: any) => String(a.rollNo || a.name).localeCompare(String(b.rollNo || b.name), undefined, { numeric: true }));
      this.rows.set(students.map((s: any) => ({ id: s._id, name: s.name, rollNo: s.rollNo, status: 'PRESENT' as Status })));
    } catch (e) {
      this.ui.error(e);
      this.rows.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  setStatus(id: string, status: Status) {
    this.rows.update((rows) => rows.map((r) => (r.id === id ? { ...r, status } : r)));
  }

  markAll(status: Status) {
    this.rows.update((rows) => rows.map((r) => ({ ...r, status })));
  }

  async submit() {
    const cls = this.classes().find((c) => c._id === this.classId());
    if (!cls) return;
    this.saving.set(true);
    try {
      await this.api.post('/school/attendance/mark', {
        type: 'STUDENT',
        date: this.date(),
        classId: cls._id,
        branchId: cls.branchId,
        records: this.rows().map((r) => ({ personId: r.id, status: r.status })),
      });
      await this.ui.toast('Attendance saved', 'success');
    } catch (e) {
      this.ui.error(e);
    } finally {
      this.saving.set(false);
    }
  }
}
