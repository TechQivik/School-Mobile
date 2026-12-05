import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  ActionSheetController, IonBadge, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonList, IonMenuButton, IonRefresher,
  IonRefresherContent, IonSearchbar, IonSegment, IonSegmentButton, IonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';

@Component({
  selector: 'app-schools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSearchbar, IonSegment, IonSegmentButton, IonList, IonItem,
    IonLabel, IonBadge, IonRefresher, IonRefresherContent, IonText],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Schools</ion-title>
      </ion-toolbar>
      <ion-toolbar><ion-searchbar placeholder="Search schools" [debounce]="400" (ionInput)="q = $any($event.target).value || ''; load()" /></ion-toolbar>
      <ion-toolbar>
        <ion-segment [value]="status()" (ionChange)="status.set($any($event.detail.value)); load()">
          <ion-segment-button value="">All</ion-segment-button>
          <ion-segment-button value="ACTIVE">Active</ion-segment-button>
          <ion-segment-button value="PENDING">Pending</ion-segment-button>
          <ion-segment-button value="SUSPENDED">Suspended</ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>
      <ion-list>
        @for (s of items(); track s._id) {
          <ion-item button (click)="actions(s)">
            <ion-label>
              <h3>{{ s.name }}</h3>
              <p>{{ s.code }}{{ s.city ? ' · ' + s.city : '' }}{{ s.email ? ' · ' + s.email : '' }}</p>
            </ion-label>
            <ion-badge slot="end" [color]="color(s.status)">{{ s.status }}</ion-badge>
          </ion-item>
        } @empty {
          <div class="state"><ion-text color="medium"><p>No schools found.</p></ion-text></div>
        }
      </ion-list>
    </ion-content>
  `,
  styles: `.state { text-align: center; padding: 48px; }`,
})
export class SchoolsPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private sheet = inject(ActionSheetController);
  protected items = signal<any[]>([]);
  protected status = signal('');
  protected q = '';

  ionViewWillEnter() {
    this.load();
  }

  protected color(s: string) {
    return s === 'ACTIVE' ? 'success' : s === 'SUSPENDED' ? 'danger' : 'warning';
  }

  async load() {
    try {
      const r = await this.api.get('/schools', { search: this.q, status: this.status(), limit: 100 });
      this.items.set(r.data.items);
    } catch (e) {
      this.ui.error(e);
    }
  }

  async refresh(ev: CustomEvent) {
    await this.load();
    (ev.target as HTMLIonRefresherElement).complete();
  }

  async actions(s: any) {
    const set = (status: string) => async () => {
      try {
        await this.api.patch(`/schools/${s._id}/status`, { status });
        await this.ui.toast(`${s.name} is now ${status}`, 'success');
        this.load();
      } catch (e) {
        this.ui.error(e);
      }
    };
    const a = await this.sheet.create({
      header: s.name,
      subHeader: `Current status: ${s.status}`,
      buttons: [
        ...(s.status !== 'ACTIVE' ? [{ text: 'Activate', handler: set('ACTIVE') }] : []),
        ...(s.status !== 'PENDING' ? [{ text: 'Mark as pending', handler: set('PENDING') }] : []),
        ...(s.status !== 'SUSPENDED' ? [{ text: 'Suspend', role: 'destructive', handler: set('SUSPENDED') }] : []),
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await a.present();
  }
}
