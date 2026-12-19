import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { UiService } from '../../core/ui.service';

const URL_RE = /((?:https?:\/\/|www\.)[^\s<>"']+[^\s<>"'.,;:!?)\]])/gi;

/** Copies text to the clipboard (works in the app and in browsers). */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older WebView: fall back */ }
  try {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok;
  } catch { return false; }
}
export const hasLink = (s: unknown) => typeof s === 'string' && new RegExp(URL_RE.source, 'i').test(s);

/**
 * Text that may contain links (meeting links in meetings, notices or chat): the text can be selected,
 * and every link shows as a chip with Open and Copy.
 */
@Component({
  selector: 'app-link-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  template: `
    <span class="lt">@for (p of parts(); track $index) {@if (p.url) {<a [href]="href(p.url)" target="_blank" rel="noopener" (click)="open($event, p.url)">{{ p.text }}</a>} @else {{{ p.text }}}}</span>
    @if (links().length && chips()) {
      <span class="chips">
        @for (u of links(); track u) {
          <span class="chip">
            <ion-icon name="link-outline" /><span class="u">{{ short(u) }}</span>
            <button type="button" (click)="open($event, u)" aria-label="Open link"><ion-icon name="open-outline" /> Open</button>
            <button type="button" (click)="copy(u)" aria-label="Copy link"><ion-icon name="copy-outline" /> Copy</button>
          </span>
        }
      </span>
    }
  `,
  styles: `
    :host { display: block; }
    .lt { white-space: pre-wrap; word-break: break-word; -webkit-user-select: text; user-select: text; }
    a { color: var(--tq-blue); text-decoration: underline; word-break: break-all; }
    .chips { display: grid; gap: 6px; margin-top: 8px; }
    .chip { display: flex; align-items: center; gap: 6px; background: #f1f5ff; border: 1px solid #dbe4ff; border-radius: 12px; padding: 6px 6px 6px 10px; font-size: 13px; color: #334155; min-width: 0; }
    .chip > ion-icon { color: var(--tq-blue); flex: none; } .u { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .chip button { flex: none; display: inline-flex; align-items: center; gap: 4px; border: 0; border-radius: 9px; padding: 6px 9px; font: inherit; font-size: 12.5px; font-weight: 700; background: #fff; color: var(--tq-blue); box-shadow: 0 1px 2px rgba(15,23,42,.08); }
    .chip button:active { transform: scale(.96); }
  `,
})
export class LinkTextComponent {
  private ui = inject(UiService);
  readonly text = input<string>('');
  /** show the Open / Copy chips under the text */
  readonly chips = input(true);
  protected parts = computed(() => {
    const s = String(this.text() ?? ''); const out: { text: string; url?: string }[] = [];
    let last = 0;
    for (const m of s.matchAll(new RegExp(URL_RE.source, 'gi'))) {
      if (m.index! > last) out.push({ text: s.slice(last, m.index) });
      out.push({ text: m[0], url: m[0] }); last = m.index! + m[0].length;
    }
    if (last < s.length) out.push({ text: s.slice(last) });
    return out;
  });
  protected links = computed(() => [...new Set(this.parts().filter((p) => p.url).map((p) => p.url!))]);
  protected href = (u: string) => (/^https?:\/\//i.test(u) ? u : 'https://' + u);
  protected short = (u: string) => u.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
  open(ev: Event, u: string) { ev.preventDefault(); ev.stopPropagation(); window.open(this.href(u), '_blank', 'noopener'); }
  async copy(u: string) { (await copyText(this.href(u))) ? this.ui.toast('Link copied – paste it anywhere', 'success') : this.ui.toast('Could not copy. Press and hold the link to copy it.', 'danger'); }
}
