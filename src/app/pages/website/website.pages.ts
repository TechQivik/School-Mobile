// School Website management in the app (School Admin): home, pages, page editor, menus, media, enquiries, design.
// Same API as the website portal, so changes on the phone and on the web stay in step.
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Share } from '@capacitor/share';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonModal, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService } from '../../core/api.service';
import { UiService } from '../../core/ui.service';
import { WEB_URL } from '../../core/config';
import { FieldComponent, MediaPickerComponent, WebsiteStore, mediaSrc, openWeb, uploadFile } from './website-shared';

const ION = [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonIcon, IonSpinner];
const head = (title: string, back = '/website') => `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="${back}" /></ion-buttons><ion-title>${title}</ion-title>
  </ion-toolbar></ion-header>`;
const STYLES = `
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }`;
const chip = (s: string) => ({ DRAFT: 'Draft', PUBLISHED: 'Published', UNPUBLISHED: 'Hidden', LIVE: 'Live', OFFLINE: 'Offline', NEW: 'New', CONTACTED: 'Contacted', CLOSED: 'Closed' } as any)[s] || s;

// ------------------------------------------------------------------ home
@Component({
  selector: 'app-website-home', changeDetection: ChangeDetectionStrategy.OnPush, imports: [...ION, RouterLink],
  template: `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="/home" /></ion-buttons><ion-title>Website</ion-title>
  </ion-toolbar></ion-header>
    <ion-content><div class="tq-page">
      @if (store.error()) { <div class="err">{{ store.error() }}</div> }
      @if (msg()) { <div class="ok">{{ msg() }}</div> }
      @if (d(); as d) {
        <div class="card hero" data-testid="wsm-home">
          <div class="row"><span class="chip" [class]="'chip ' + d.site.status">{{ chip(d.site.status) }}</span><span class="muted">{{ d.access.type === 'DYNAMIC' ? 'Dynamic website' : 'Static website' }} · {{ tplName() }}</span></div>
          <h2>{{ d.schoolName }}</h2>
          <div class="link">{{ url() }}</div>
          <div class="row" style="margin-top:10px"><button class="btn ghost grow" (click)="open()"><ion-icon name="open-outline" /> Open</button><button class="btn ghost grow" (click)="share()"><ion-icon name="share-social-outline" /> Share</button></div>
          <button class="btn wide" style="margin-top:8px" (click)="publish()" [disabled]="busy()" data-testid="wsm-publish"><ion-icon name="globe-outline" /> {{ d.site.status === 'LIVE' ? 'Publish all changes' : 'Publish website' }}</button>
          @if (d.site.status === 'LIVE') { <button class="btn red wide" style="margin-top:8px" (click)="offline()" [disabled]="busy()">Take offline</button> }
          @if (changes()) { <p class="muted">{{ changes() }} page(s) have unpublished changes.</p> }
        </div>
        <div class="grid">
          <a class="tile" routerLink="/website/pages"><ion-icon name="document-text-outline" /><b>Pages</b><small>{{ d.access.used }}{{ d.access.type === 'DYNAMIC' ? ' / ' + d.access.maxPages : '' }}</small></a>
          <a class="tile" routerLink="/website/media"><ion-icon name="images-outline" /><b>Photos & files</b><small>{{ d.access.mediaUsedMb }} MB</small></a>
          <a class="tile" routerLink="/website/menus"><ion-icon name="menu-outline" /><b>Menus</b><small>{{ (d.site.menus?.header || []).length }} items</small></a>
          <a class="tile" routerLink="/website/enquiries"><ion-icon name="mail-outline" /><b>Enquiries</b><small>{{ d.newEnquiries }} new</small></a>
          <a class="tile" routerLink="/website/design"><ion-icon name="color-palette-outline" /><b>Design</b><small>logo, colours, contact</small></a>
          <a class="tile" routerLink="/website/templates"><ion-icon name="grid-outline" /><b>Templates</b><small>{{ d.catalog.templates.length }} designs</small></a>
        </div>
        <p class="muted">Tip: building a big new page is easier on the website portal on a computer. Both edit the same website.</p>
      } @else if (!store.error()) { <div class="center"><ion-spinner /></div> }
    </div></ion-content>`,
  styles: [`
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }.hero h2 { margin: 8px 0 4px; font-size: 20px; } .link { font-size: 12.5px; color: var(--tq-primary, #1447e6); word-break: break-all; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; } .tile { background: #fff; border-radius: 16px; padding: 14px; display: grid; gap: 2px; text-decoration: none; color: inherit; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
    .tile ion-icon { font-size: 24px; color: var(--tq-primary, #1447e6); } .tile small { color: #64748b; font-size: 12px; }`],
})
export class WebsiteHomePage {
  protected store = inject(WebsiteStore);
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected chip = chip;
  protected d = this.store.data;
  protected busy = signal(false);
  protected msg = signal('');
  protected url = computed(() => WEB_URL + (this.d()?.publicPath || ''));
  protected changes = computed(() => (this.d()?.pages || []).filter((p: any) => p.hasChanges && p.status !== 'UNPUBLISHED').length);
  protected tplName = computed(() => this.d()?.catalog?.templates?.find((t: any) => t.code === this.d()?.site?.templateCode)?.name || '');
  ionViewWillEnter() { this.store.load(); }
  open() { openWeb(this.d().publicPath); }
  async share() { try { await Share.share({ title: this.d().schoolName, text: `Visit our school website`, url: this.url() }); } catch { navigator.clipboard?.writeText(this.url()); this.ui.toast('Link copied', 'success'); } }
  async publish() {
    if (this.d().site.status !== 'LIVE' && !(await this.ui.confirm('Publish website', 'The website will be visible to everyone with the link.', 'Publish'))) return;
    this.busy.set(true); try { const r = await this.api.post('/school/website/publish', {}); this.msg.set(r.message); await this.store.load(); } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async offline() {
    if (!(await this.ui.confirm('Take offline', 'Visitors will see a "coming soon" page.', 'Take offline'))) return;
    this.busy.set(true); try { const r = await this.api.post('/school/website/offline', {}); this.msg.set(r.message); await this.store.load(); } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
}

// ------------------------------------------------------------------ pages
@Component({
  selector: 'app-website-pages', changeDetection: ChangeDetectionStrategy.OnPush, imports: [...ION, FormsModule],
  template: `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="/website" /></ion-buttons><ion-title>Pages</ion-title>
  </ion-toolbar></ion-header>
    <ion-content><div class="tq-page">
      @if (d(); as d) {
        <p class="muted">{{ d.access.type === 'DYNAMIC' ? 'Using ' + d.pages.length + ' of ' + d.access.maxPages + ' pages.' : 'Static website: fixed pages – edit their text and photos.' }}</p>
        @for (p of d.pages; track p._id; let i = $index) {
          <div class="card" data-testid="wsm-page">
            <div class="row"><div class="grow" (click)="edit(p)"><b>{{ p.title }}</b> @if (p.isHome) { <span class="chip LIVE">Home</span> }<div class="muted">/{{ p.isHome ? '' : p.slug }} · <span [class]="'chip ' + p.status">{{ chip(p.status) }}</span>{{ p.hasChanges && p.status === 'PUBLISHED' ? ' · changes not published' : '' }}</div></div>
              @if (d.access.type === 'DYNAMIC') { <button class="icon-btn" [disabled]="!i" (click)="move(i, -1)"><ion-icon name="arrow-up-outline" /></button><button class="icon-btn" [disabled]="i === d.pages.length - 1" (click)="move(i, 1)"><ion-icon name="arrow-down-outline" /></button> }</div>
            <div class="row" style="margin-top:8px; flex-wrap:wrap">
              <button class="btn sm" (click)="edit(p)"><ion-icon name="create-outline" /> Edit</button>
              <button class="btn sm ghost" (click)="act(p, 'publish')">Publish</button>
              @if (!p.isHome && p.status !== 'UNPUBLISHED') { <button class="btn sm ghost" (click)="act(p, 'unpublish')">Hide</button> }
              @if (!p.isHome) { <button class="btn sm ghost" (click)="act(p, 'home')">Make home</button> }
              @if (d.access.type === 'DYNAMIC' && !p.isHome) { <button class="btn sm red" (click)="del(p)"><ion-icon name="trash-outline" /></button> }
            </div>
          </div>
        }
        @if (d.access.type === 'DYNAMIC') { <button class="btn wide" [disabled]="d.pages.length >= d.access.maxPages" (click)="add()" data-testid="wsm-add-page"><ion-icon name="add-outline" /> Add page</button> }
      } @else { <div class="center"><ion-spinner /></div> }
    </div></ion-content>`,
  styles: [`
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }`],
})
export class WebsitePagesPage {
  private store = inject(WebsiteStore);
  private api = inject(ApiService);
  private ui = inject(UiService);
  private router = inject(Router);
  protected chip = chip;
  protected d = this.store.data;
  ionViewWillEnter() { this.store.load(); }
  edit(p: any) { this.router.navigate(['/website/pages', p._id]); }
  async act(p: any, what: string) { try { const r = await this.api.post(`/school/website/pages/${p._id}/${what}`, {}); this.ui.toast(r.message, 'success'); this.store.load(); } catch (e) { this.ui.error(e); } }
  async del(p: any) { if (!(await this.ui.confirm('Delete page', `Delete "${p.title}"? This cannot be undone.`, 'Delete'))) return; try { await this.api.delete(`/school/website/pages/${p._id}`); this.store.load(); } catch (e) { this.ui.error(e); } }
  async move(i: number, dir: number) { const ids = this.d().pages.map((p: any) => p._id); const [x] = ids.splice(i, 1); ids.splice(i + dir, 0, x); try { await this.api.put('/school/website/pages-order', { ids }); this.store.load(); } catch (e) { this.ui.error(e); } }
  async add() { const title = await this.ui.prompt('New page', 'Page title, e.g. Hostel'); if (!title?.trim()) return; try { const r = await this.api.post('/school/website/pages', { title: title.trim() }); this.router.navigate(['/website/pages', r.data.page._id]); } catch (e) { this.ui.error(e); } }
}

// ------------------------------------------------------------------ page editor
const BGS = [['', 'None'], ['soft', 'Soft tint'], ['primary', 'Main colour'], ['secondary', 'Dark colour'], ['accent', 'Accent'], ['dark', 'Near black']];
@Component({
  selector: 'app-website-editor', changeDetection: ChangeDetectionStrategy.Default, imports: [...ION, FormsModule, FieldComponent, IonModal],
  template: `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="/website/pages" /></ion-buttons><ion-title>Edit page</ion-title>
  </ion-toolbar></ion-header>
    <ion-content><div class="tq-page">
      @if (err()) { <div class="err">{{ err() }}</div> }
      @if (page() && cat()) {
        <div class="card"><div class="row"><div class="grow"><b>{{ page().title }}</b><div class="muted">/{{ page().isHome ? '' : page().slug }} · {{ saving() || (dirty ? 'Not saved' : 'Saved') }}</div></div></div>
          <div class="row" style="margin-top:10px"><button class="btn ghost grow" (click)="preview()"><ion-icon name="eye-outline" /> Preview</button><button class="btn ghost grow" (click)="save()" [disabled]="!dirty">Save</button><button class="btn grow" (click)="publish()" data-testid="wsm-publish-page">Publish</button></div>
          @if (isStatic()) { <p class="muted">Static website: you can change text, photos and links only.</p> }
        </div>
        @for (s of secs; track s.id; let i = $index) {
          <div class="card sec" data-testid="wsm-sec" (click)="openSec(i)">
            <div class="row"><div class="sec-ic">{{ icon(s.component) }}</div><div class="grow"><b>{{ cat().components[s.component]?.name || s.component }}</b><div class="muted">{{ styleName(s) }} · {{ summary(s) }}</div></div>
              @if (!isStatic()) { <button class="icon-btn" [disabled]="!i" (click)="$event.stopPropagation(); move(i, -1)"><ion-icon name="arrow-up-outline" /></button><button class="icon-btn" [disabled]="i === secs.length - 1" (click)="$event.stopPropagation(); move(i, 1)"><ion-icon name="arrow-down-outline" /></button> }
              <ion-icon name="chevron-forward-outline" /></div>
          </div>
        }
        @if (!isStatic()) { <button class="btn wide" (click)="adding = true" data-testid="wsm-add-sec"><ion-icon name="add-outline" /> Add section</button>
          <button class="ai-btn" style="margin-top:10px" (click)="aiPageOpen = true; aiRes = null" data-testid="wsm-ai-page">✨ Build this page with AI</button> }
      } @else if (!err()) { <div class="center"><ion-spinner /></div> }
    </div>
    </ion-content>
    <ion-modal [isOpen]="cur !== null" (didDismiss)="closeSec()" class="wsm-modal">
     <ng-template>
     @if (cur !== null && secs[cur]; as s) {
      <div class="sheet" data-testid="wsm-sheet">
        <div class="sheet-head"><button class="icon-btn" (click)="closeSec()"><ion-icon name="arrow-back-outline" /></button><b class="grow">{{ cat().components[s.component]?.name }}</b>
          @if (!isStatic()) { <button class="icon-btn" (click)="dup(cur)"><ion-icon name="copy-outline" /></button><button class="icon-btn" (click)="remove(cur)"><ion-icon name="trash-outline" /></button> }</div>
        <div class="tabs">@for (t of tabs; track t[0]) { <button [class.on]="tab === t[0]" (click)="tab = t[0]">{{ t[1] }}</button> }</div>
        <div class="sheet-body">
          @if (tab === 'content') {
            @if (!aiOpen) { <button class="ai-btn" (click)="aiOpen = true; aiRes = null" data-testid="wsm-ai-section">✨ Write with AI</button> }
            @else { <div class="ai-box" data-testid="wsm-ai-box">
              <label class="lbl">What should it say? (optional)<textarea class="in" rows="2" [(ngModel)]="aiIns" placeholder="e.g. Our new hostel with separate blocks"></textarea></label>
              <div class="ai-chips">@for (c of chips; track c) { <button (click)="aiIns = c">{{ c }}</button> }</div>
              <label class="lbl">Language<select class="in" [(ngModel)]="aiLang"><option value="en">English</option><option value="ta">Tamil</option><option value="both">English + Tamil</option></select></label>
              <button class="btn wide" [disabled]="aiBusy" (click)="aiSection()" data-testid="wsm-ai-run">{{ aiBusy ? 'Writing…' : aiRes ? 'Try again' : 'Write it' }}</button>
              @if (aiRes) { <div class="ai-res" data-testid="wsm-ai-res">@if (!aiRes.ai) { <p class="muted">AI is busy – simple suggestion shown.</p> }<b>{{ aiRes.content.title || aiRes.content.slides?.[0]?.title }}</b>{{ aiRes.content.subtitle || aiRes.content.text }}
                @if (aiItems(aiRes.content).length) { <ol>@for (it of aiItems(aiRes.content); track $index) { <li>{{ it }}</li> }</ol> }</div>
                <div class="row"><button class="btn grow" (click)="useAiSection()" data-testid="wsm-ai-apply">Use this</button><button class="btn ghost grow" (click)="aiOpen = false">Cancel</button></div> }
            </div> }
            @for (f of cat().components[s.component]?.fields || []; track f[0]) { <ws-field [f]="f" [value]="s.content?.[f[0]]" [pages]="store.data()?.pages || []" (changed)="setC('content', f[0], $event)" /> } }
          @if (tab === 'layout') {
            <div class="styles">@for (st of cat().components[s.component]?.styles || []; track st.code) { <button [class.on]="s.style === st.code" [disabled]="isStatic() || st.locked" (click)="s.style = st.code; touch()">{{ st.name }}@if (st.locked) { <small>Premium</small> }</button> }</div>
            @for (f of cat().components[s.component]?.settings || []; track f[0]) { <ws-field [f]="f" [value]="s.settings?.[f[0]]" [pages]="[]" (changed)="setC('settings', f[0], $event)" /> }
          }
          @if (tab === 'design') {
            <fieldset [disabled]="isStatic()" style="border:0;padding:0;margin:0">
              <label class="lbl">Background<select class="in" [ngModel]="s.design?.background || ''" (ngModelChange)="setC('design', 'background', $event)">@for (b of bgs; track b[0]) { <option [value]="b[0]">{{ b[1] }}</option> }</select></label>
              <label class="lbl">Space above and below<select class="in" [ngModel]="s.design?.paddingY || 'md'" (ngModelChange)="setC('design', 'paddingY', $event)"><option value="none">None</option><option value="sm">Small</option><option value="md">Medium</option><option value="lg">Large</option></select></label>
              <label class="lbl">Animation<select class="in" [ngModel]="s.design?.animation || 'none'" (ngModelChange)="setC('design', 'animation', $event)">@for (a of cat().animations; track a[0]) { <option [value]="a[0]" [disabled]="a[2]">{{ a[1] }}</option> }</select></label>
              <label class="chk"><input type="checkbox" [ngModel]="!!s.design?.hideMobile" (ngModelChange)="setC('design', 'hideMobile', $event)" /> Hide on phones</label>
              <label class="chk"><input type="checkbox" [ngModel]="!!s.design?.fullWidth" (ngModelChange)="setC('design', 'fullWidth', $event)" /> Full width</label>
            </fieldset>
          }
        </div>
        <div class="sheet-foot"><button class="btn wide" (click)="closeSec()">Done</button></div>
      </div>
     }
     </ng-template>
    </ion-modal>
    <ion-modal [isOpen]="aiPageOpen" (didDismiss)="aiPageOpen = false">
     <ng-template>
      <div class="sheet" data-testid="wsm-ai-page-sheet">
        <div class="sheet-head"><button class="icon-btn" (click)="aiPageOpen = false"><ion-icon name="arrow-back-outline" /></button><b class="grow">✨ Build page with AI</b></div>
        <div class="sheet-body">
          <p class="muted" style="margin-top:0">The AI plans the sections and writes the words. Check it, then replace your page or add it below.</p>
          <label class="lbl">What is this page for?<input class="in" [(ngModel)]="aiPurpose" placeholder="e.g. Hostel facilities" /></label>
          <label class="lbl">Anything special? (optional)<textarea class="in" rows="2" [(ngModel)]="aiIns"></textarea></label>
          <label class="lbl">About your school (the AI uses this)<textarea class="in" rows="3" [(ngModel)]="aiAbout" placeholder="e.g. CBSE school in Tambaram since 1998, LKG to 12, big playground"></textarea></label>
          <label class="lbl">Language<select class="in" [(ngModel)]="aiLang"><option value="en">English</option><option value="ta">Tamil</option><option value="both">English + Tamil</option></select></label>
          <button class="btn wide" [disabled]="aiBusy || !aiPurpose.trim()" (click)="aiPage()" data-testid="wsm-ai-run">{{ aiBusy ? 'Planning…' : aiRes ? 'Try again' : 'Build page' }}</button>
          @if (aiRes?.sections) { <div class="ai-res" data-testid="wsm-ai-plan">@if (!aiRes.ai) { <p class="muted">AI is busy – simple starter page shown.</p> }<ol>@for (x of aiRes.sections; track x.id) { <li><b style="display:inline;font-size:13.5px">{{ cat().components[x.component]?.name }}</b> – {{ x.content?.title || styleName(x) }}</li> }</ol></div>
            <p class="muted">Sample photos are used – replace them with your school photos.</p> }
        </div>
        @if (aiRes?.sections) { <div class="sheet-foot row"><button class="btn grow" (click)="useAiPage('replace')" data-testid="wsm-ai-replace">Replace page</button><button class="btn ghost grow" (click)="useAiPage('append')">Add below</button></div> }
      </div>
     </ng-template>
    </ion-modal>
    <ion-modal [isOpen]="adding" (didDismiss)="adding = false; pick = ''">
     <ng-template>
      <div class="sheet">
        <div class="sheet-head"><button class="icon-btn" (click)="pick ? pick = '' : adding = false"><ion-icon name="arrow-back-outline" /></button><b class="grow">{{ pick ? 'Choose a style' : 'Add a section' }}</b></div>
        <div class="sheet-body">
          @if (!pick) { <div class="addgrid">@for (k of compKeys(); track k) { <button (click)="pick = k" [attr.data-testid]="'wsm-add-' + k"><span>{{ icon(k) }}</span><b>{{ cat().components[k].name }}</b><small>{{ cat().components[k].styles.length }} styles</small></button> }</div> }
          @else { <div class="styles">@for (st of cat().components[pick].styles; track st.code) { <button [disabled]="st.locked" (click)="addSec(pick, st.code)">{{ st.name }}@if (st.locked) { <small>Premium</small> }</button> }</div> }
        </div>
      </div>
     </ng-template>
    </ion-modal>`,
  styles: [`
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }
    .sec { cursor: pointer; } .sec-ic { width: 38px; height: 38px; border-radius: 10px; background: #eef2ff; display: grid; place-items: center; font-size: 20px; flex: none; }
    .sheet { height: 100%; background: #f8fafc; display: flex; flex-direction: column; }
    .sheet-head { display: flex; align-items: center; gap: 6px; padding: calc(10px + env(safe-area-inset-top)) 10px 10px; background: #fff; border-bottom: 1px solid #e2e8f0; }
    .sheet-body { flex: 1; overflow-y: auto; padding: 14px; } .sheet-foot { padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); background: #fff; border-top: 1px solid #e2e8f0; }
    .tabs { display: flex; gap: 6px; padding: 10px 14px 0; } .tabs button { flex: 1; border: 1px solid #dbe3f0; background: #fff; border-radius: 999px; height: 34px; font-weight: 700; color: #475569; } .tabs button.on { background: var(--tq-primary, #1447e6); color: #fff; border-color: transparent; }
    .styles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 14px; } .styles button { border: 1px solid #e2e8f0; background: #fff; border-radius: 12px; padding: 12px 8px; font-weight: 600; font-size: 13px; display: grid; gap: 2px; }
    .styles button.on { border-color: var(--tq-primary, #1447e6); background: #eff6ff; } .styles button:disabled { opacity: .5; } .styles small { color: #b45309; font-size: 11px; }
    .addgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .addgrid button { border: 1px solid #e2e8f0; background: #fff; border-radius: 14px; padding: 14px 10px; display: grid; gap: 2px; justify-items: start; text-align: left; } .addgrid span { font-size: 24px; } .addgrid small { color: #64748b; font-size: 11.5px; }
    .lbl { display: grid; gap: 5px; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 12px; } .chk { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; font-size: 14px; } .chk input { width: 20px; height: 20px; }
    .ai-btn { width: 100%; border: 1px solid #c4b5fd; background: linear-gradient(90deg,#f5f3ff,#eef2ff); color: #5b21b6; font-weight: 800; border-radius: 12px; height: 42px; margin-bottom: 12px; font-size: 14px; }
    .ai-box { background: #faf5ff; border: 1px solid #ddd6fe; border-radius: 14px; padding: 12px; margin-bottom: 14px; } .ai-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; } .ai-chips button { border: 1px solid #ddd6fe; background: #fff; color: #6d28d9; border-radius: 999px; padding: 5px 10px; font-size: 12px; }
    .ai-res { background: #fff; border-radius: 12px; padding: 10px 12px; margin: 10px 0; font-size: 13.5px; line-height: 1.45; } .ai-res b { display: block; font-size: 15px; } .ai-res ol { margin: 6px 0 0; padding-left: 18px; }`],
})
export class WebsiteEditorPage {
  protected store = inject(WebsiteStore);
  private api = inject(ApiService);
  private ui = inject(UiService);
  private route = inject(ActivatedRoute);
  protected page = signal<any>(null);
  protected err = signal('');
  protected saving = signal('');
  protected cat = computed(() => this.store.data()?.catalog);
  protected isStatic = computed(() => this.store.data()?.access?.type === 'STATIC');
  protected secs: any[] = [];
  protected side: any[] = [];
  protected cur: number | null = null;
  protected tab = 'content';
  protected tabs = [['content', 'Content'], ['layout', 'Layout'], ['design', 'Design']];
  protected bgs = BGS;
  protected adding = false;
  protected pick = '';
  protected dirty = false;
  protected aiOpen = false; protected aiPageOpen = false; protected aiBusy = false; protected aiRes: any = null;
  protected aiIns = ''; protected aiLang = 'en'; protected aiPurpose = ''; protected aiAbout = '';
  protected chips = ['Make it shorter', 'More formal', 'Warmer, for parents', 'Highlight sports and activities'];
  private timer: any;
  private id = '';
  private cdr = inject(ChangeDetectorRef);

  async ionViewWillEnter() {
    this.id = this.route.snapshot.paramMap.get('id') || '';
    if (!this.store.data()) await this.store.load();
    try { const p = (await this.api.get(`/school/website/pages/${this.id}`)).data.page; this.page.set(p); this.aiPurpose = p.isHome ? 'Home page of our school' : p.title; this.aiAbout = this.store.data()?.site?.aiProfile?.about || ''; this.secs = JSON.parse(JSON.stringify(p.draft?.sections || [])); this.side = JSON.parse(JSON.stringify(p.draft?.sidebar || [])); }
    catch (e: any) { this.err.set(e?.message || 'Could not open the page.'); }
    this.cdr.markForCheck();
  }
  ionViewWillLeave() { if (this.dirty) this.save(); }
  compKeys() { return Object.keys(this.cat()?.components || {}); }
  icon(k: string) { return ({ BANNER: '🖼️', SLIDER: '🎞️', TEXT: '📝', FEATURES: '⭐', PORTFOLIO: '🏆', CAROUSEL: '🎠', GALLERY: '📷', VIDEO: '▶️', COUNTERS: '🔢', TESTIMONIALS: '💬', NEWS_EVENTS: '📰', FACULTY: '👩‍🏫', ADMISSION: '🎓', CONTACT: '📞', MAP: '📍', FAQ: '❓', DOCUMENTS: '📄', LINKS: '🔗' } as any)[k] || '▫️'; }
  styleName(s: any) { return this.cat()?.components?.[s.component]?.styles?.find((x: any) => x.code === s.style)?.name || s.style; }
  summary(s: any) { const c = s.content || {}; return c.title || c.slides?.[0]?.title || (c.items ? `${c.items.length} items` : c.images ? `${c.images.length} photos` : ''); }
  touch() { this.dirty = true; this.saving.set(''); clearTimeout(this.timer); this.timer = setTimeout(() => this.save(), 2000); }
  setC(group: string, key: string, v: any) { const s = this.secs[this.cur!]; s[group] = { ...(s[group] || {}), [key]: v }; this.touch(); }
  openSec(i: number) { this.cur = i; this.tab = 'content'; this.aiOpen = false; this.aiRes = null; }
  aiItems(c: any) { const l = c.items || c.slides || []; return l.slice(0, 6).map((x: any) => x.title || x.q || x.name || x.label).filter(Boolean); }
  private async aiCall(path: string, body: any) {
    this.aiBusy = true; this.cdr.markForCheck();
    try { this.aiRes = (await this.api.post(path, body)).data; } catch (e) { this.ui.error(e); } finally { this.aiBusy = false; this.cdr.markForCheck(); }
  }
  aiSection() { const s = this.secs[this.cur!]; return this.aiCall('/school/website/ai/section', { component: s.component, style: s.style, current: s.content, instruction: this.aiIns, language: this.aiLang, pageTitle: this.page()?.title }); }
  useAiSection() { this.secs[this.cur!].content = this.aiRes.content; this.aiOpen = false; this.aiRes = null; this.touch(); this.ui.toast('AI text added. Check it, then publish.', 'success'); }
  aiPage() { return this.aiCall('/school/website/ai/page', { purpose: this.aiPurpose, instruction: this.aiIns, language: this.aiLang, about: this.aiAbout }); }
  async useAiPage(mode: string) {
    if (mode === 'replace' && this.secs.length && !(await this.ui.confirm('Replace page', 'Replace all sections of this page with the AI page?', 'Replace'))) return;
    this.secs = mode === 'replace' ? this.aiRes.sections : [...this.secs, ...this.aiRes.sections];
    this.aiPageOpen = false; this.aiRes = null; this.touch(); this.cdr.markForCheck(); this.ui.toast('AI page added. Replace the sample photos, then publish.', 'success');
  }
  closeSec() { if (this.cur === null) return; this.cur = null; this.cdr.markForCheck(); if (this.dirty) this.save(); }
  move(i: number, d: number) { const [x] = this.secs.splice(i, 1); this.secs.splice(i + d, 0, x); this.touch(); }
  dup(i: number) { this.secs.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(this.secs[i])), id: 's_' + Math.random().toString(36).slice(2, 10) }); this.cur = i + 1; this.touch(); }
  async remove(i: number) { if (!(await this.ui.confirm('Delete section', 'Remove this section from the page?', 'Delete'))) return; this.secs.splice(i, 1); this.cur = null; this.touch(); }
  addSec(code: string, style: string) {
    const c = this.cat().components[code];
    this.secs.push({ id: 's_' + Math.random().toString(36).slice(2, 10), component: code, style, content: JSON.parse(JSON.stringify(c.defaults || {})), settings: { ...(c.defaultSettings || {}) }, design: { animation: 'fade-up', paddingY: 'md' } });
    this.adding = false; this.pick = ''; this.touch(); setTimeout(() => { this.cur = this.secs.length - 1; this.tab = 'content'; this.cdr.markForCheck(); }, 350);
  }
  async save() {
    clearTimeout(this.timer); this.saving.set('Saving…');
    try { const r = await this.api.put(`/school/website/pages/${this.id}`, { sections: this.secs, sidebar: this.side }); this.page.set(r.data.page); this.dirty = false; this.saving.set('Draft saved'); this.cdr.markForCheck(); return true; }
    catch (e: any) { this.saving.set('Not saved'); this.ui.error(e); return false; }
  }
  async publish() { if (this.dirty && !(await this.save())) return; try { const r = await this.api.post(`/school/website/pages/${this.id}/publish`, {}); this.ui.toast(r.message, 'success'); } catch (e) { this.ui.error(e); } }
  async preview() { if (this.dirty) await this.save(); try { const r = await this.api.get(`/school/website/pages/${this.id}/preview`); openWeb(r.data.path); } catch (e) { this.ui.error(e); } }
}

// ------------------------------------------------------------------ menus
@Component({
  selector: 'app-website-menus', changeDetection: ChangeDetectionStrategy.Default, imports: [...ION, FormsModule],
  template: `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="/website" /></ion-buttons><ion-title>Menus</ion-title>
  </ion-toolbar></ion-header>
    <ion-content><div class="tq-page">
      @if (items) {
        <div class="tabs">@for (w of [['header','Top menu'],['footer','Footer links']]; track w[0]) { <button [class.on]="which === w[0]" (click)="which = w[0]">{{ w[1] }}</button> }</div>
        @for (it of list(); track $index; let i = $index) {
          <div class="card" data-testid="wsm-menu">
            <div class="row"><input class="in grow" [(ngModel)]="it.label" placeholder="Label" />
              <button class="icon-btn" [disabled]="!i" (click)="mv(list(), i, -1)"><ion-icon name="arrow-up-outline" /></button><button class="icon-btn" [disabled]="i === list().length - 1" (click)="mv(list(), i, 1)"><ion-icon name="arrow-down-outline" /></button>
              <button class="icon-btn" (click)="list().splice(i, 1)"><ion-icon name="trash-outline" /></button></div>
            <select class="in" style="margin-top:6px" [ngModel]="it.type === 'URL' ? '__url' : it.slug" (ngModelChange)="link(it, $event)">@for (p of pages(); track p.slug) { <option [value]="p.slug">{{ p.title }}</option> }<option value="__url">Web link…</option></select>
            @if (it.type === 'URL') { <input class="in" style="margin-top:6px" [(ngModel)]="it.url" placeholder="https://…" /> }
            @for (c of it.children || []; track $index; let j = $index) {
              <div class="row child"><span>↳</span><input class="in grow" [(ngModel)]="c.label" /><select class="in" style="width:40%" [ngModel]="c.type === 'URL' ? '__url' : c.slug" (ngModelChange)="link(c, $event)">@for (p of pages(); track p.slug) { <option [value]="p.slug">{{ p.title }}</option> }<option value="__url">Web link…</option></select><button class="icon-btn" (click)="it.children.splice(j, 1)"><ion-icon name="close-outline" /></button></div>
              @if (c.type === 'URL') { <input class="in" style="margin:4px 0 0 22px; width: calc(100% - 22px)" [(ngModel)]="c.url" placeholder="https://…" /> }
            }
            @if (which === 'header') { <button class="btn sm ghost" style="margin-top:6px" (click)="addChild(it)">+ Dropdown item</button> }
          </div>
        }
        <div class="row"><button class="btn ghost grow" (click)="list().push({ label: 'New item', type: 'PAGE', slug: pages()[0]?.slug, children: [] })"><ion-icon name="add-outline" /> Add item</button><button class="btn grow" (click)="save()" data-testid="wsm-save-menu">Save menus</button></div>
      } @else { <div class="center"><ion-spinner /></div> }
    </div></ion-content>`,
  styles: [`
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }.tabs { display: flex; gap: 6px; margin-bottom: 12px; } .tabs button { flex: 1; border: 1px solid #dbe3f0; background: #fff; border-radius: 999px; height: 36px; font-weight: 700; color: #475569; } .tabs button.on { background: var(--tq-primary, #1447e6); color: #fff; }
    .child { margin-top: 6px; padding-left: 4px; } .child span { color: #94a3b8; }`],
})
export class WebsiteMenusPage {
  private store = inject(WebsiteStore);
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected items: any = null;
  protected which = 'header';
  protected pages = computed(() => this.store.data()?.pages || []);
  private cdr = inject(ChangeDetectorRef);
  async ionViewWillEnter() { const d = await this.store.load(); if (d) this.items = JSON.parse(JSON.stringify({ header: d.site.menus?.header || [], footer: d.site.menus?.footer || [] })); this.cdr.markForCheck(); }
  list() { return this.items[this.which]; }
  mv(a: any[], i: number, d: number) { const [x] = a.splice(i, 1); a.splice(i + d, 0, x); }
  link(it: any, v: string) { if (v === '__url') { it.type = 'URL'; it.slug = ''; it.url = it.url || 'https://'; } else { it.type = 'PAGE'; it.slug = v; it.url = ''; } }
  addChild(it: any) { it.children = [...(it.children || []), { label: 'New', type: 'PAGE', slug: this.pages()[0]?.slug, children: [] }]; }
  async save() { try { const r = await this.api.put('/school/website/menus', this.items); this.ui.toast(r.message, 'success'); this.store.load(); } catch (e) { this.ui.error(e); } }
}

// ------------------------------------------------------------------ media
@Component({
  selector: 'app-website-media', changeDetection: ChangeDetectionStrategy.OnPush, imports: [...ION],
  template: `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="/website" /></ion-buttons><ion-title>Photos & files</ion-title>
  </ion-toolbar></ion-header>
    <ion-content><div class="tq-page">
      <label class="btn wide" style="margin-bottom:12px">@if (busy()) { <ion-spinner name="dots" /> } @else { <ion-icon name="camera-outline" /> Upload photos }<input type="file" hidden multiple accept="image/*,application/pdf" (change)="up($event)" data-testid="wsm-media-upload" /></label>
      @if (info()) { <p class="muted">{{ info() }}</p> }
      <div class="mgrid">
        @for (m of items(); track m._id) {
          <div class="m">@if (m.kind === 'IMAGE') { <img [src]="src(m.url)" alt="" loading="lazy" /> } @else { <span>📄</span> }<small>{{ m.name }}</small><button class="icon-btn" (click)="del(m)"><ion-icon name="trash-outline" /></button></div>
        } @empty { <p class="muted">No files yet. Upload your school photos.</p> }
      </div>
    </div></ion-content>`,
  styles: [`
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }.mgrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .m { background: #fff; border-radius: 10px; padding: 4px; position: relative; display: grid; gap: 2px; }
    .m img, .m span { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 7px; display: grid; place-items: center; font-size: 26px; background: #f8fafc; } .m small { font-size: 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .m .icon-btn { position: absolute; top: 6px; right: 6px; background: rgba(255,255,255,.9); border-radius: 50%; font-size: 15px; padding: 5px; }`],
})
export class WebsiteMediaPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected items = signal<any[]>([]);
  protected busy = signal(false);
  protected info = signal('');
  protected src = mediaSrc;
  ionViewWillEnter() { this.load(); }
  async load() { try { const r = await this.api.get('/school/website/media'); this.items.set(r.data.items || []); this.info.set(`${r.data.usedMb} MB of ${r.data.limitMb} MB used`); } catch (e) { this.ui.error(e); } }
  async up(ev: Event) {
    const fs = [...((ev.target as HTMLInputElement).files || [])]; (ev.target as HTMLInputElement).value = '';
    if (!fs.length) return; this.busy.set(true);
    try { for (const f of fs) await uploadFile(this.api, f); this.ui.toast(`${fs.length} file(s) uploaded`, 'success'); await this.load(); } catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async del(m: any) { if (!(await this.ui.confirm('Delete file', `Delete ${m.name}?`, 'Delete'))) return; try { await this.api.delete(`/school/website/media/${m._id}`); this.load(); } catch (e) { this.ui.error(e); } }
}

// ------------------------------------------------------------------ enquiries
@Component({
  selector: 'app-website-enquiries', changeDetection: ChangeDetectionStrategy.OnPush, imports: [...ION, FormsModule],
  template: `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="/website" /></ion-buttons><ion-title>Enquiries</ion-title>
  </ion-toolbar></ion-header>
    <ion-content><div class="tq-page">
      @for (x of items(); track x._id) {
        <div class="card" data-testid="wsm-enq">
          <div class="row"><b class="grow">{{ x.name }}</b><span [class]="'chip ' + x.status">{{ chip(x.status) }}</span></div>
          <div class="muted">{{ x.type === 'ADMISSION' ? 'Admission' + (x.className ? ' · ' + x.className : '') + (x.childName ? ' · ' + x.childName : '') : 'Message' }} · {{ when(x.createdAt) }}</div>
          @if (x.message) { <p style="margin:6px 0">{{ x.message }}</p> }
          <div class="row" style="flex-wrap:wrap; margin-top:6px">
            <a class="btn sm" [href]="'tel:' + x.phone"><ion-icon name="call-outline" /> Call</a>
            <a class="btn sm ghost" [href]="wa(x.phone)" target="_blank">WhatsApp</a>
            <select class="in" style="width:auto;height:32px;padding:0 8px" [ngModel]="x.status" (ngModelChange)="status(x, $event)"><option value="NEW">New</option><option value="CONTACTED">Contacted</option><option value="CLOSED">Closed</option></select>
            @if (!x.admissionId) { <button class="btn sm ghost" (click)="convert(x)">Add to admissions</button> }
          </div>
        </div>
      } @empty { <p class="muted">No enquiries yet. They arrive here from your website's contact and admission forms.</p> }
    </div></ion-content>`,
  styles: [`
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }`],
})
export class WebsiteEnquiriesPage {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected items = signal<any[]>([]);
  protected chip = chip;
  protected when = (d: string) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  protected wa = (p: string) => `https://wa.me/${String(p).replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`;
  ionViewWillEnter() { this.load(); }
  async load() { try { this.items.set((await this.api.get('/school/website/enquiries')).data.items || []); } catch (e) { this.ui.error(e); } }
  async status(x: any, s: string) { try { await this.api.put(`/school/website/enquiries/${x._id}`, { status: s }); this.load(); } catch (e) { this.ui.error(e); } }
  async convert(x: any) { try { const r = await this.api.post(`/school/website/enquiries/${x._id}/convert`, {}); this.ui.toast(r.message, 'success'); this.load(); } catch (e) { this.ui.error(e); } }
}

// ------------------------------------------------------------------ design + templates
@Component({
  selector: 'app-website-design', changeDetection: ChangeDetectionStrategy.Default, imports: [...ION, FormsModule, MediaPickerComponent],
  template: `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="/website" /></ion-buttons><ion-title>Design</ion-title>
  </ion-toolbar></ion-header>
    <ion-content><div class="tq-page">
      @if (v) {
        <div class="card"><b>Logo</b>
          <div class="row" style="margin-top:8px">@if (src(v.theme.logoUrl)) { <img class="logo" [src]="src(v.theme.logoUrl)" alt="" /> }<button class="btn sm ghost" (click)="picking = true">{{ v.theme.logoUrl ? 'Change logo' : 'Choose logo' }}</button></div></div>
        <div class="card"><b>Colours & fonts</b>
          <div class="colors">@for (c of colors; track c[0]) { <label><input type="color" [(ngModel)]="v.theme[c[0]]" /><span>{{ c[1] }}</span></label> }</div>
          <label class="lbl">Heading font<select class="in" [(ngModel)]="v.theme.headingFont">@for (f of cat().fonts; track f) { <option>{{ f }}</option> }</select></label>
          <label class="lbl">Text font<select class="in" [(ngModel)]="v.theme.font">@for (f of cat().fonts; track f) { <option>{{ f }}</option> }</select></label>
          <label class="lbl">Header style<select class="in" [(ngModel)]="v.header.style">@for (h of cat().headerStyles; track h[0]) { <option [value]="h[0]">{{ h[1] }}</option> }</select></label>
          <label class="lbl">Footer style<select class="in" [(ngModel)]="v.footer.style">@for (h of cat().footerStyles; track h[0]) { <option [value]="h[0]">{{ h[1] }}</option> }</select></label></div>
        <div class="card"><b>Contact</b>
          <label class="lbl">Address<input class="in" [(ngModel)]="v.contact.address" /></label>
          <label class="lbl">Phone<input class="in" [(ngModel)]="v.contact.phone" /></label>
          <label class="lbl">E-mail<input class="in" [(ngModel)]="v.contact.email" /></label>
          <label class="lbl">Map location<input class="in" [(ngModel)]="v.contact.mapQuery" placeholder="School name, city" /></label>
          <label class="lbl">WhatsApp number<input class="in" [(ngModel)]="v.social.whatsapp" /></label>
          <label class="lbl">Facebook link<input class="in" [(ngModel)]="v.social.facebook" placeholder="https://" /></label>
          <label class="lbl">Instagram link<input class="in" [(ngModel)]="v.social.instagram" placeholder="https://" /></label>
          <label class="lbl">YouTube link<input class="in" [(ngModel)]="v.social.youtube" placeholder="https://" /></label></div>
        <div class="card"><b>Google</b>
          <label class="lbl">Website title<input class="in" maxlength="70" [(ngModel)]="v.seo.title" /></label>
          <label class="lbl">Description<textarea class="in" rows="3" maxlength="170" [(ngModel)]="v.seo.description"></textarea></label></div>
        <button class="btn wide" (click)="save()" data-testid="wsm-save-design">Save design</button>
      } @else { <div class="center"><ion-spinner /></div> }
      @if (picking) { <ws-media-picker (close)="picking = false" (pick)="v.theme.logoUrl = $event; picking = false" /> }
    </div></ion-content>`,
  styles: [`
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }.logo { height: 48px; max-width: 120px; object-fit: contain; } .colors { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 10px 0; } .colors label { display: flex; gap: 8px; align-items: center; font-size: 12.5px; font-weight: 600; }
    .colors input { width: 44px; height: 36px; border: 1px solid #d5ddeb; border-radius: 8px; padding: 2px; } .lbl { display: grid; gap: 4px; font-size: 12.5px; font-weight: 700; color: #334155; margin-top: 10px; }`],
})
export class WebsiteDesignPage {
  private store = inject(WebsiteStore);
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected v: any = null;
  protected picking = false;
  protected src = mediaSrc;
  protected cat = computed(() => this.store.data()?.catalog);
  protected colors = [['primary', 'Main'], ['secondary', 'Dark'], ['accent', 'Accent'], ['bg', 'Background']];
  private cdr = inject(ChangeDetectorRef);
  async ionViewWillEnter() { const d = await this.store.load(); if (d) { const s = d.site; this.v = JSON.parse(JSON.stringify({ theme: s.theme || {}, header: s.header || {}, footer: s.footer || {}, contact: s.contact || {}, social: s.social || {}, seo: s.seo || {} })); } this.cdr.markForCheck(); }
  async save() { try { const r = await this.api.put('/school/website/settings', this.v); this.ui.toast(r.message, 'success'); this.store.load(); } catch (e) { this.ui.error(e); } }
}

@Component({
  selector: 'app-website-templates', changeDetection: ChangeDetectionStrategy.OnPush, imports: [...ION, FormsModule],
  template: `
  <ion-header class="tq-header ion-no-border"><ion-toolbar class="tq-toolbar">
    <ion-buttons slot="start"><ion-back-button defaultHref="/website" /></ion-buttons><ion-title>Templates</ion-title>
  </ion-toolbar></ion-header>
    <ion-content><div class="tq-page">
      @if (store.data(); as d) {
        <div class="ai-box" data-testid="wsm-ai-template"><b style="color:#5b21b6">✨ Not sure? Ask AI</b>
          <label class="lbl" style="margin-top:8px">Describe your school<textarea class="in" rows="3" [ngModel]="about() ?? d.site.aiProfile?.about ?? ''" (ngModelChange)="about.set($event)" placeholder="e.g. Play school and primary, colourful, young parents"></textarea></label>
          <label class="lbl">The look you want (optional)<input class="in" [ngModel]="look()" (ngModelChange)="look.set($event)" placeholder="e.g. traditional, maroon and gold" /></label>
          <button class="btn wide" [disabled]="busy()" (click)="suggest(d)" data-testid="wsm-ai-run">{{ busy() ? 'Thinking…' : 'Suggest templates' }}</button>
          @for (t of sug(); track t.code; let i = $index) {
            <div class="ai-res" data-testid="wsm-ai-sug"><div class="sw" style="height:30px">@for (c of [t.primary || t.theme.primary, t.theme.secondary, t.accent || t.theme.accent]; track $index) { <i [style.background]="c"></i> }</div>
              <b>{{ i + 1 }}. {{ t.name }}</b>{{ t.why }}
              @if (t.locked) { <p class="muted">🔒 {{ t.locked }}</p> } @else { <button class="btn sm wide" style="margin-top:8px" (click)="apply(t, 'theme')" data-testid="wsm-ai-use">Use this look</button> }</div>
          }
        </div>
        @for (t of d.catalog.templates; track t.code) {
          <div class="card tpl" [class.cur]="d.site.templateCode === t.code" data-testid="wsm-tpl">
            <div class="sw">@for (k of ['primary', 'secondary', 'accent']; track k) { <i [style.background]="t.theme[k]"></i> }</div>
            <div class="row"><b class="grow">{{ t.name }}</b>@if (t.tier === 'PREMIUM') { <span class="chip">Premium</span> }@if (d.site.templateCode === t.code) { <span class="chip LIVE">In use</span> }</div>
            <p class="muted" style="margin:4px 0 8px">{{ t.about }} · {{ t.theme.headingFont }}</p>
            @if (t.locked) { <p class="muted">🔒 {{ t.locked }}</p> }
            @else if (d.site.templateCode !== t.code) { <div class="row"><button class="btn sm grow" (click)="apply(t, 'theme')">Use this look</button><button class="btn sm ghost grow" (click)="apply(t, 'fresh')">Start fresh</button></div> }
          </div>
        }
        <p class="muted">Preview templates in detail on the website portal: Website → Templates.</p>
      } @else { <div class="center"><ion-spinner /></div> }
    </div></ion-content>`,
  styles: [`
  .card { background: #fff; border-radius: 16px; padding: 14px; margin-bottom: 12px; box-shadow: 0 2px 10px rgba(15,23,42,.06); }
  .row { display: flex; gap: 8px; align-items: center; } .grow { flex: 1; min-width: 0; }
  .btn { border: 0; border-radius: 12px; height: 42px; padding: 0 14px; font-weight: 700; background: var(--tq-primary, #1447e6); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
  .btn.ghost { background: #eef2ff; color: #3730a3; } .btn.red { background: #fef2f2; color: #b91c1c; } .btn.sm { height: 32px; padding: 0 10px; font-size: 12.5px; border-radius: 9px; } .btn:disabled { opacity: .5; }
  .wide { width: 100%; } .chip { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; background: #fef3c7; color: #b45309; }
  .chip.PUBLISHED, .chip.LIVE { background: #dcfce7; color: #15803d; } .chip.UNPUBLISHED, .chip.OFFLINE { background: #f1f5f9; color: #475569; }
  .muted { color: #64748b; font-size: 12.5px; } .err { background: #fef2f2; color: #b91c1c; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .ok { background: #f0fdf4; color: #15803d; border-radius: 12px; padding: 10px 12px; margin-bottom: 10px; font-size: 13px; }
  .center { display: grid; place-items: center; padding: 30px; } input.in, select.in, textarea.in { width: 100%; border: 1px solid #d5ddeb; border-radius: 10px; padding: 10px; font: inherit; background: #fff; }
  .icon-btn { border: 0; background: none; font-size: 18px; color: #475569; padding: 6px; } .icon-btn:disabled { opacity: .3; }.tpl.cur { box-shadow: 0 0 0 2px var(--tq-primary, #1447e6); } .sw { display: flex; height: 46px; border-radius: 10px; overflow: hidden; margin-bottom: 10px; } .sw i { flex: 1; }
  .lbl { display: grid; gap: 5px; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 12px; }
   .ai-btn { width: 100%; border: 1px solid #c4b5fd; background: linear-gradient(90deg,#f5f3ff,#eef2ff); color: #5b21b6; font-weight: 800; border-radius: 12px; height: 42px; margin-bottom: 12px; font-size: 14px; }
    .ai-box { background: #faf5ff; border: 1px solid #ddd6fe; border-radius: 14px; padding: 12px; margin-bottom: 14px; } .ai-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; } .ai-chips button { border: 1px solid #ddd6fe; background: #fff; color: #6d28d9; border-radius: 999px; padding: 5px 10px; font-size: 12px; }
    .ai-res { background: #fff; border-radius: 12px; padding: 10px 12px; margin: 10px 0; font-size: 13.5px; line-height: 1.45; } .ai-res b { display: block; font-size: 15px; } .ai-res ol { margin: 6px 0 0; padding-left: 18px; }`],
})
export class WebsiteTemplatesPage {
  protected store = inject(WebsiteStore);
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected about = signal<string | null>(null); protected look = signal(''); protected busy = signal(false); protected sug = signal<any[]>([]);
  ionViewWillEnter() { this.store.load(); }
  async suggest(d: any) {
    this.busy.set(true);
    try { const r = await this.api.post('/school/website/ai/template', { about: this.about() ?? d.site.aiProfile?.about ?? '', instruction: this.look() }); this.sug.set(r.data.suggestions); if (!r.data.ai) this.ui.toast('AI is busy – simple suggestions shown.'); }
    catch (e) { this.ui.error(e); } finally { this.busy.set(false); }
  }
  async apply(t: any, mode: string) {
    if (mode === 'fresh' && !(await this.ui.confirm('Start fresh', `Replace all pages with the ${t.name} starter pages? Photos and files are kept.`, 'Replace'))) return;
    try {
      const r = await this.api.post('/school/website/template', { code: t.code, mode });
      const theme: any = {}; if (t.primary) theme.primary = t.primary; if (t.accent) theme.accent = t.accent;
      if (Object.keys(theme).length) await this.api.put('/school/website/settings', { theme });
      this.ui.toast(r.message, 'success'); this.sug.set([]); this.store.load();
    } catch (e) { this.ui.error(e); }
  }
}
