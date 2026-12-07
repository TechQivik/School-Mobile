import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  ActionSheetController, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonMenuButton, IonRefresher, IonRefresherContent, IonSearchbar,
  IonSegment, IonSegmentButton, IonTitle, IonToolbar,
} from '@ionic/angular';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { chipClass, initials, tint } from '../../core/format';

@Component({
  selector: 'app-schools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonFab, IonFabButton, IonHeader, IonToolbar, IonButtons, IonMenuButton, IonTitle, IonContent, IonSearchbar, IonSegment, IonSegmentButton, IonIcon,
    IonRefresher, IonRefresherContent],
  template: `
    <ion-header class="tq-header ion-no-border">
      <ion-toolbar class="tq-toolbar">
        <ion-buttons slot="start"><ion-menu-button /></ion-buttons>
        <ion-title>Schools</ion-title>
      </ion-toolbar>
      <ion-toolbar class="tq-sub">
        <ion-searchbar class="tq-search" placeholder="Search schools" [debounce]="400" (ionInput)="q = $any($event.target).value || ''; load()" />
        <div class="seg">
          <ion-segment class="tq-segment" [value]="status()" (ionChange)="status.set($any($event.detail.value)); load()" [scrollable]="true">
            <ion-segment-button value="">All</ion-segment-button>
            <ion-segment-button value="ACTIVE">Active</ion-segment-button>
            <ion-segment-button value="PENDING">Pending</ion-segment-button>
            <ion-segment-button value="SUSPENDED">Suspended</ion-segment-button>
          </ion-segment>
        </div>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)"><ion-refresher-content /></ion-refresher>
      <div class="tq-page">
        @for (s of items(); track s._id) {
          <button class="row tq-card" type="button" (click)="actions(s)">
            <div class="tq-avatar" [style.background]="tone(s.name).bg" [style.color]="tone(s.name).fg">{{ ini(s.name) }}</div>
            <div class="grow">
              <div class="t">{{ s.name }}</div>
              <div class="st">{{ s.code }}{{ s.city ? ' · ' + s.city : '' }}{{ s.email ? ' · ' + s.email : '' }}</div>
            </div>
            <span [class]="'tq-chip ' + chip(s.status)">{{ s.status }}</span>
          </button>
        } @empty {
          <div class="tq-card tq-empty"><div class="ico"><ion-icon name="business-outline" /></div><h3>No schools found</h3><p>Try another search or filter.</p></div>
        }
        @if (items().length) { <p class="hint">Tap a school to change its status.</p> }
      </div>
      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button routerLink="/admin/schools/new" aria-label="Add school"><ion-icon name="add-outline" /></ion-fab-button>
      </ion-fab>
    </ion-content>
  `,
  styles: `
    .seg { padding: 0 12px 10px; }
    .row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 10px; text-align: left; font: inherit; color: var(--tq-text); }
    .grow { flex: 1; min-width: 0; }
    .t { font-weight: 650; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .st { font-size: 13px; color: var(--tq-muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hint { text-align: center; font-size: 12px; color: #94a3b8; padding-bottom: 70px; }
  `,
})
export class SchoolsPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private sheet = inject(ActionSheetController);
  protected items = signal<any[]>([]);
  protected status = signal('');
  protected q = '';
  protected chip = chipClass;
  protected ini = initials;
  protected tone = tint;

  ionViewWillEnter() {
    this.load();
  }

  async load() {
    const query = { search: this.q, status: this.status(), limit: 100 };
    const cached = this.api.peek('/schools', query);
    if (cached) this.items.set(cached.data.items);
    try {
      const r = await this.api.get('/schools', query);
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
        await this.ui.toast(`${s.name} is now ${status.toLowerCase()}`, 'success');
        this.load();
      } catch (e) {
        this.ui.error(e);
      }
    };
    const a = await this.sheet.create({
      header: s.name,
      subHeader: `Current status: ${s.status}`,
      buttons: [
        ...(s.status !== 'ACTIVE' ? [{ text: 'Activate', icon: 'checkmark-circle', handler: set('ACTIVE') }] : []),
        ...(s.status !== 'PENDING' ? [{ text: 'Mark as pending', icon: 'time-outline', handler: set('PENDING') }] : []),
        ...(s.status !== 'SUSPENDED' ? [{ text: 'Suspend', icon: 'close-circle', role: 'destructive', handler: set('SUSPENDED') }] : []),
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await a.present();
  }
}
