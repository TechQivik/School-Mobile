import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  IonBackButton, IonBadge, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll,
  IonInfiniteScrollContent, IonItem, IonLabel, IonList, IonNote, IonRefresher, IonRefresherContent, IonSearchbar,
  IonSkeletonText, IonText, IonTitle, IonToolbar,
} from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { findModule, formatValue, subtitle } from '../../core/modules';

@Component({
  selector: 'app-module-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonSearchbar, IonList, IonItem, IonLabel,
    IonNote, IonBadge, IonFab, IonFabButton, IonIcon, IonRefresher, IonRefresherContent, IonInfiniteScroll, IonInfiniteScrollContent,
    IonSkeletonText, IonText],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons>
        <ion-title>{{ mod?.title }}</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar placeholder="Search" [debounce]="400" (ionInput)="search($any($event.target).value)" />
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="reload($event)"><ion-refresher-content /></ion-refresher>

      @if (loading() && !items().length) {
        <ion-list>
          @for (i of [1, 2, 3, 4, 5]; track i) {
            <ion-item><ion-label><h3><ion-skeleton-text animated style="width: 60%" /></h3><p><ion-skeleton-text animated style="width: 40%" /></p></ion-label></ion-item>
          }
        </ion-list>
      } @else if (error()) {
        <div class="state"><ion-icon name="alert-circle-outline" color="danger" /><ion-text color="danger"><p>{{ error() }}</p></ion-text></div>
      } @else if (!items().length) {
        <div class="state"><ion-icon name="document-text-outline" color="medium" /><ion-text color="medium"><p>Nothing here yet.</p></ion-text></div>
      } @else {
        <ion-list>
          @for (it of items(); track it._id) {
            <ion-item [routerLink]="['/m', mod!.key, it._id]" detail>
              <ion-label>
                <h3>{{ fmt(it[mod!.titleField]) }}</h3>
                <p>{{ sub(it) }}</p>
              </ion-label>
              @if (mod!.badgeField && it[mod!.badgeField] !== undefined) {
                <ion-badge slot="end" [color]="badgeColor(it[mod!.badgeField])">{{ fmt(it[mod!.badgeField]) }}</ion-badge>
              }
            </ion-item>
          }
        </ion-list>
        <ion-infinite-scroll [disabled]="!hasMore()" (ionInfinite)="more($event)"><ion-infinite-scroll-content /></ion-infinite-scroll>
        <ion-note class="count">{{ total() }} total</ion-note>
      }

      @if (canWrite()) {
        <ion-fab slot="fixed" vertical="bottom" horizontal="end">
          <ion-fab-button [routerLink]="['/m', mod!.key, 'new']"><ion-icon name="add-outline" /></ion-fab-button>
        </ion-fab>
      }
    </ion-content>
  `,
  styles: `
    .state { text-align: center; padding: 64px 24px; }
    .state ion-icon { font-size: 48px; }
    .count { display: block; text-align: center; padding: 12px 0 90px; font-size: 13px; }
    h3 { font-weight: 600; }
  `,
})
export class ModuleListPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  protected mod = findModule(inject(ActivatedRoute).snapshot.paramMap.get('key'));

  protected items = signal<any[]>([]);
  protected loading = signal(false);
  protected error = signal('');
  protected total = signal(0);
  private page = 1;
  private pages = 1;
  private q = '';

  protected hasMore = computed(() => this.items().length < this.total());
  protected canWrite = computed(() => !!this.mod && this.mod.writeRoles.includes(this.auth.user()?.role as any));
  protected fmt = formatValue;

  ionViewWillEnter() {
    this.load(true);
  }

  protected sub(it: any) {
    return this.mod ? subtitle(this.mod, it) : '';
  }

  protected badgeColor(v: any): string {
    const s = String(v).toUpperCase();
    if (['APPROVED', 'PAID', 'ACTIVE', 'TRUE', 'ENROLLED'].includes(s)) return 'success';
    if (['REJECTED', 'UNPAID', 'INACTIVE', 'SUSPENDED'].includes(s)) return 'danger';
    if (['PENDING', 'PARTIAL', 'APPLIED', 'SHORTLISTED'].includes(s)) return 'warning';
    return 'medium';
  }

  async load(reset: boolean) {
    if (!this.mod) return this.error.set('Unknown module.');
    if (reset) this.page = 1;
    this.loading.set(true);
    this.error.set('');
    try {
      const r = await this.api.get(`/school/${this.mod.path}`, { page: this.page, limit: 20, q: this.q });
      const { items, pagination } = r.data;
      this.items.set(reset ? items : [...this.items(), ...items]);
      this.total.set(pagination.total);
      this.pages = pagination.pages;
    } catch (e: any) {
      this.error.set(e.message);
      if (reset) this.items.set([]);
    } finally {
      this.loading.set(false);
    }
  }

  search(v: string) {
    this.q = v || '';
    this.load(true);
  }

  async reload(ev: CustomEvent) {
    await this.load(true);
    (ev.target as HTMLIonRefresherElement).complete();
  }

  async more(ev: CustomEvent) {
    if (this.page < this.pages) {
      this.page++;
      await this.load(false);
    }
    (ev.target as HTMLIonInfiniteScrollElement).complete();
  }
}
