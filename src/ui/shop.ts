// Sağ üstte mağaza (set seçimi) ve yapım envanteri (açık torbanın parçaları).
import type { BuildManager } from '../lego/buildManager';
import type { LegoView } from '../lego/legoView';
import { bagParts } from '../lego/sets';

export interface ShopHooks {
  /** oyuncu nerede (arsaya yakın mı diye) */
  where: () => { x: number; z: number };
  /** arsaya ışınla */
  goPlot: (p: { x: number; y: number; z: number }) => void;
  /** panel açılınca fare serbest kalsın, kapanınca oyun sürsün */
  setOpen: (open: boolean) => void;
  touch: boolean;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

export class ShopUI {
  private btn = el('button', 'magaza-dugme', '🛒');
  private panel = el('div', 'magaza-panel');
  private inv = el('div', 'envanter');
  private open = false;
  private toast = el('div', 'yapim-bildirim');
  private lastBag = -2;

  constructor(private bm: BuildManager, private lv: LegoView, private hooks: ShopHooks) {
    this.btn.title = 'LEGO mağazası (B)';
    this.btn.setAttribute('aria-label', 'LEGO mağazası');
    this.btn.addEventListener('click', () => this.toggle());
    this.panel.hidden = true;
    document.body.append(this.btn, this.panel, this.inv, this.toast);
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.code === 'KeyB' && !e.repeat) { e.preventDefault(); this.toggle(); }
      else if (e.code === 'Escape' && this.open) this.toggle(false);
      else if (e.code === 'KeyF' && !e.repeat && !this.open) this.place();
    });
    bm.onChange = () => this.renderInv();
    this.renderInv();
  }

  toggle(force?: boolean) {
    this.open = force ?? !this.open;
    this.panel.hidden = !this.open;
    if (this.open) this.renderShop();
    this.hooks.setOpen(this.open);
  }

  private renderShop() {
    const p = this.panel;
    p.replaceChildren();
    const head = el('div', 'magaza-baslik');
    head.append(el('b', '', 'LEGO Mağazası'), el('span', '', 'Bir set seç, torba torba kendi arsanda yap. Biten setler sırayla ortak sıraya dizilir.'));
    const close = el('button', 'kapat', '✕');
    close.setAttribute('aria-label', 'Kapat');
    close.onclick = () => this.toggle(false);
    head.append(close);
    p.append(head);
    const grid = el('div', 'magaza-liste');
    const mine = this.bm.mine();
    for (const s of this.bm.shop) {
      const card = el('div', 'set-kart' + (mine?.num === s.num && !mine.doneAt ? ' secili' : ''));
      if (s.image) {
        const img = el('img');
        img.src = `${import.meta.env.BASE_URL}lego/${s.image}`;
        img.alt = s.name;
        img.loading = 'lazy';
        card.append(img);
      }
      card.append(el('b', '', s.name), el('span', '', `${s.num} · ${s.parts} parça · ${s.bags} torba`));
      const b = el('button', '', mine?.num === s.num && !mine.doneAt ? 'Yapıyorsun' : 'Seç');
      b.onclick = async () => {
        if (mine && !mine.doneAt && mine.placed > 0 && mine.num !== s.num && !confirm('Yarım kalan setin silinsin mi?')) return;
        await this.bm.choose(s.num);
        this.toggle(false);
        this.hooks.goPlot(this.bm.myPlot());
        this.flash(`${s.name}: 1. torba açıldı`);
      };
      card.append(b);
      grid.append(card);
    }
    p.append(grid);
    const all = [...this.bm.states.values()];
    const done = all.flatMap((s) => [...(s.bitenler ?? []), ...(s.doneAt ? [{ num: s.num, at: s.doneAt }] : [])]);
    p.append(el('p', 'magaza-not', `Ortak sırada ${done.length} bitmiş set var. Modeller: LDraw resmi model arşivi (CC BY).`));
  }

  private place() {
    const pos = this.hooks.where();
    if (!this.bm.mySet() || this.bm.mine()?.doneAt) return;
    if (!this.bm.near(pos.x, pos.z)) { this.flash('Arsana yaklaş (sarı parçanın yanına)'); return; }
    this.bm.placeNext();
  }

  private flash(t: string) {
    this.toast.textContent = t;
    this.toast.classList.add('gorunur');
    clearTimeout((this.toast as unknown as { _t: number })._t);
    (this.toast as unknown as { _t: number })._t = window.setTimeout(() => this.toast.classList.remove('gorunur'), 2500);
  }

  private renderInv() {
    const s = this.bm.mine(), set = this.bm.mySet();
    const inv = this.inv;
    inv.replaceChildren();
    if (!s || !set) { inv.hidden = true; return; }
    inv.hidden = false;
    if (s.doneAt) {
      inv.append(el('b', '', `${set.name} bitti! 🎉`), el('span', 'env-alt', 'Ortak sıraya geçti. Mağazadan yeni set seçebilirsin.'));
      if (this.lastBag !== -1) this.flash(`${set.name} tamamlandı`);
      this.lastBag = -1;
      return;
    }
    const bag = this.bm.bag();
    if (this.lastBag >= 0 && bag > this.lastBag) this.flash(`${bag + 1}. torba açıldı`);
    this.lastBag = bag;
    const head = el('div', 'env-baslik');
    head.append(el('b', '', set.name), el('span', '', `Torba ${bag + 1}/${set.bags.length} · ${s.placed}/${set.parts}`));
    inv.append(head);
    const bar = el('div', 'env-cubuk');
    const fill = el('i');
    fill.style.width = `${(100 * s.placed) / set.parts}%`;
    bar.append(fill);
    inv.append(bar);
    const next = set.items[s.placed];
    const list = el('div', 'env-liste');
    for (const l of bagParts(set, bag, s.placed)) {
      const row = el('div', 'env-satir' + (l.left === 0 ? ' bitti' : '') + (next && next[0] === l.part && next[1] === l.color ? ' sirada' : ''));
      const sw = el('i', 'renk');
      sw.style.background = this.lv.colors[l.color]?.hex ?? '#999';
      const name = this.lv.parts[l.part]?.name ?? l.part;
      row.append(sw, el('span', '', name.replace(/^\d+-\d+_/, '')), el('em', '', `${l.left}/${l.total}`));
      list.append(row);
    }
    inv.append(list);
    const tak = el('button', 'env-tak', this.hooks.touch ? 'Sıradakini tak' : 'Sıradakini tak (F)');
    tak.onclick = () => this.place();
    const git = el('button', 'env-git', 'Arsama git');
    git.onclick = () => this.hooks.goPlot(this.bm.myPlot());
    const row = el('div', 'env-dugmeler');
    row.append(tak, git);
    inv.append(row);
  }
}
