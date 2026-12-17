// Sağ üstte mağaza (set seçimi), altta parça çubuğu (açık torbanın parçaları, resimleriyle).
import type { BuildManager } from '../lego/buildManager';
import type { LegoView } from '../lego/legoView';
import type { Hand } from '../lego/hand';
import { bagParts, type BagLine } from '../lego/sets';

export interface ShopHooks {
  /** setin başına ışınla */
  goTo: (p: { x: number; y: number; z: number }) => void;
  /** panel açılınca fare serbest kalsın, kapanınca oyun sürsün */
  setOpen: (open: boolean) => void;
  /** oyun fareyi tutuyor mu (tıklama ve tekerlek oyuna) */
  locked: () => boolean;
  canvas: HTMLCanvasElement;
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
  private bar = el('div', 'yapim-cubuk');
  private toast = el('div', 'yapim-bildirim');
  private hintEl = el('div', 'yapim-ipucu');
  private takBtn = el('button', 'yapim-tak', 'Tak');
  private cevirBtn = el('button', 'yapim-cevir', '⟳ Çevir');
  private invPanel = el('div', 'parca-envanter');
  private invOpen = false;
  private open = false;
  private lastBag = -2;
  private lines: BagLine[] = [];
  private slots: HTMLButtonElement[] = [];

  constructor(private bm: BuildManager, private lv: LegoView, private hand: Hand, private hooks: ShopHooks) {
    this.btn.title = 'LEGO mağazası (B)';
    this.btn.setAttribute('aria-label', 'LEGO mağazası');
    this.btn.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); });
    this.panel.hidden = true;
    this.takBtn.hidden = true;
    this.invPanel.hidden = true;
    this.takBtn.addEventListener('click', () => this.place());
    this.cevirBtn.hidden = true;
    this.cevirBtn.addEventListener('click', () => void this.hand.rotateMove());
    document.body.append(this.cevirBtn);
    hand.onMoved = () => this.flash('Set taşındı');
    document.body.append(this.btn, this.panel, this.bar, this.toast, this.hintEl, this.takBtn, this.invPanel);
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.code === 'KeyB' && !e.repeat) { e.preventDefault(); this.toggle(); }
      else if (e.code === 'Escape' && this.open) this.toggle(false);
      else if (e.code === 'KeyE' && !e.repeat && !this.open && !document.body.classList.contains('yapi-modu')) { e.preventDefault(); this.toggleInv(); }
      else if (e.code === 'Escape' && this.invOpen) this.toggleInv(false);
      else if (e.code === 'KeyR' && !e.repeat && !this.open) { if (this.hand.moving) void this.hand.rotateMove(); else this.hand.rot = (this.hand.rot + 1) % 4; }
      else if (e.code === 'Escape' && this.hand.moving) { this.hand.moving = null; this.flash('Taşıma iptal'); }
      else if (/^Digit[1-9]$/.test(e.code) && !this.open && !document.body.classList.contains('yapi-modu')) this.select(+e.code.slice(5) - 1);
    });
    hooks.canvas.addEventListener('click', () => { if (hooks.locked()) this.place(); });
    window.addEventListener('wheel', (e) => {
      if (!hooks.locked() || !this.lines.length || document.body.classList.contains('yapi-modu')) return;
      const cur = this.selIndex();
      const step = e.deltaY > 0 ? 1 : -1;
      for (let k = 1; k <= this.lines.length; k++) {
        const j = (((cur + step * k) % this.lines.length) + this.lines.length) % this.lines.length;
        if (this.lines[j].left > 0) { this.select(j); break; }
      }
    }, { passive: true });
    bm.onChange = () => this.renderBar();
    this.renderBar();
  }

  /** her karede: ipucu ve dokunmatikte Tak düğmesi */
  frame() {
    const h = this.hand;
    this.hintEl.textContent = h.hint;
    this.hintEl.hidden = !h.hint || this.open;
    this.takBtn.hidden = !(this.hooks.touch && h.canPlace);
    this.takBtn.textContent = h.moving ? 'Buraya taşı' : 'Tak';
    this.cevirBtn.hidden = !(this.hooks.touch && h.moving);
  }

  toggleInv(force?: boolean) {
    const set = this.bm.mySet();
    this.invOpen = (force ?? !this.invOpen) && !!set;
    this.invPanel.hidden = !this.invOpen;
    this.hand.hidden = this.invOpen || this.open || document.body.classList.contains('yapi-modu');
    if (this.invOpen) this.renderInv();
    this.hooks.setOpen(this.invOpen);
  }

  /** E: açık torbanın bütün parçaları büyük resimlerle, adları ve kalanlarıyla; tıklayınca ele alınır */
  private renderInv() {
    const p = this.invPanel, set = this.bm.mySet();
    p.replaceChildren();
    if (!set) return;
    const head = el('div', 'magaza-baslik');
    const bag = this.bm.bag();
    head.append(el('b', '', `Torba ${bag + 1}/${set.bags.length}`), el('span', '', 'Bir parçaya tıkla, eline alırsın. Takılacağı yer sarı görünür. (E ile kapat)'));
    const close = el('button', 'kapat', '✕');
    close.onclick = () => this.toggleInv(false);
    head.append(close);
    const grid = el('div', 'envanter-izgara');
    this.lines.forEach((l, k) => {
      const b = el('button', 'env-kutu' + (l.left === 0 ? ' bitti' : '') + (k === this.selIndex() ? ' secili' : ''));
      const name = (this.lv.parts[l.part]?.name ?? l.part).replace(/^\d+-\d+_/, '');
      const img = el('img');
      img.alt = name;
      void this.lv.thumb(l.part, l.color).then((u) => (img.src = u)).catch(() => undefined);
      b.append(img, el('b', '', `${l.left}/${l.total}`), el('span', '', `${name} · ${this.lv.colors[l.color]?.name ?? ''}`));
      b.onclick = () => { this.select(k); this.toggleInv(false); };
      grid.append(b);
    });
    p.append(head, grid);
  }

  toggle(force?: boolean) {
    this.open = force ?? !this.open;
    this.panel.hidden = !this.open;
    if (this.open) { this.renderShop(); if (this.invOpen) { this.invOpen = false; this.invPanel.hidden = true; } }
    this.hand.hidden = this.open || this.invOpen || document.body.classList.contains('yapi-modu');
    this.hooks.setOpen(this.open);
  }

  private selIndex() {
    const s = this.hand.selected;
    return s ? this.lines.findIndex((l) => l.part === s.part && l.color === s.color) : -1;
  }

  private select(j: number) {
    const l = this.lines[j];
    if (!l || l.left === 0) return;
    this.hand.selected = { part: l.part, color: l.color };
    this.slots.forEach((b, k) => b.classList.toggle('secili', k === j));
  }

  private place() {
    if (document.body.classList.contains('yapi-modu')) return;
    if (this.hand.click()) return;
    if (this.hand.moving) return;
    if (this.hand.selected && this.bm.mySet() && !this.bm.mine()?.doneAt && this.hand.hit) this.flash('Sarı yere bak, yeşile dönünce tıkla');
  }

  private renderShop() {
    const p = this.panel;
    p.replaceChildren();
    const head = el('div', 'magaza-baslik');
    head.append(el('b', '', 'LEGO Mağazası'), el('span', '', 'Bir set seç. İlk parçayı nereye koyarsan set orada kurulur; sonra her parçayı eline alıp sarı gösterilen yerine takarsın.'));
    const close = el('button', 'kapat', '✕');
    close.setAttribute('aria-label', 'Kapat');
    close.onclick = () => this.toggle(false);
    head.append(close);
    p.append(head);
    const builds = this.bm.myBuilds();
    if (builds.length) {
      const box = el('div', 'setlerim');
      box.append(el('b', '', 'Setlerim'));
      for (const b of builds) {
        const name = this.bm.shop.find((x) => x.num === b.num)?.name ?? b.num;
        const row = el('div', 'setlerim-satir');
        row.append(el('span', '', b.done ? `${name} · bitti` : `${name} · ${b.placed}/${b.parts} parça`));
        if (b.origin) {
          const mv = el('button', '', 'Taşı');
          mv.onclick = async () => {
            this.hand.moving = { key: b.key, num: b.num, r: b.origin!.r, box: await this.bm.bounds(b.num, b.origin!.r) };
            this.toggle(false);
            this.flash('Yeni yere bak ve tıkla · R çevirir');
          };
          row.append(mv);
        }
        const del = el('button', 'tehlike', b.done ? 'Sil' : 'İptal et');
        del.onclick = async () => {
          if (!confirm(b.done ? `${name} silinsin mi? Parçaları dünyadan kalkar.` : `${name} yarıda bırakılsın mı? Takılan parçalar kalkar.`)) return;
          await this.bm.remove(b.key);
          if (b.key === 'now') { this.hand.selected = null; this.lastBag = -2; this.renderBar(); }
          this.renderShop();
          this.flash(b.done ? 'Set silindi' : 'Set iptal edildi');
        };
        row.append(del);
        box.append(row);
      }
      p.append(box);
    }
    const grid = el('div', 'magaza-liste');
    const mine = this.bm.mine();
    for (const s of this.bm.shop) {
      const active = mine?.num === s.num && !mine.doneAt;
      const card = el('div', 'set-kart' + (active ? ' secili' : ''));
      if (s.image) {
        const img = el('img');
        img.src = `${import.meta.env.BASE_URL}lego/${s.image}`;
        img.alt = s.name;
        img.loading = 'lazy';
        card.append(img);
      }
      card.append(el('b', '', s.name), el('span', '', `${s.num} · ${s.parts} parça · ${s.bags} torba`));
      const b = el('button', '', active ? 'Yapıyorsun' : 'Seç');
      b.onclick = async () => {
        if (active) { this.toggle(false); return; }
        if (mine && !mine.doneAt && mine.takilan.length > 0 && !confirm('Yarım kalan setin silinsin mi?')) return;
        await this.bm.choose(s.num);
        this.hand.selected = null;
        this.hand.rot = 0;
        this.lastBag = -2;
        this.toggle(false);
        this.renderBar();
        this.flash(`${s.name}: 1. torba açıldı`);
      };
      card.append(b);
      grid.append(card);
    }
    p.append(grid);
    const done = this.bm.finished();
    const names = done.map((d) => this.bm.shop.find((x) => x.num === d.num)?.name ?? d.num);
    p.append(el('p', 'magaza-not', done.length ? `Ortak sıra (bitiş sırasıyla): ${names.join(' → ')}` : 'Henüz biten set yok. Bitenler bitiş sırasıyla ortak sıraya girer.'));
    p.append(el('p', 'magaza-not', 'Modeller: LDraw resmi model arşivi (CC BY).'));
  }

  private flash(t: string) {
    this.toast.textContent = t;
    this.toast.classList.add('gorunur');
    clearTimeout((this.toast as unknown as { _t: number })._t);
    (this.toast as unknown as { _t: number })._t = window.setTimeout(() => this.toast.classList.remove('gorunur'), 2500);
  }

  private renderBar() {
    const s = this.bm.mine(), set = this.bm.mySet();
    const bar = this.bar;
    bar.replaceChildren();
    this.slots = [];
    this.lines = [];
    if (!s || !set) { bar.hidden = true; this.hand.selected = null; return; }
    bar.hidden = false;
    if (s.doneAt) {
      bar.append(el('div', 'cubuk-baslik', `${set.name} bitti! 🎉 Mağazadan yeni set seçebilirsin.`));
      if (this.lastBag !== -1) this.flash(`${set.name} tamamlandı`);
      this.lastBag = -1;
      this.hand.selected = null;
      return;
    }
    const done = this.bm.done();
    const bag = this.bm.bag();
    if (this.lastBag >= 0 && bag > this.lastBag) this.flash(`${bag + 1}. torba açıldı`);
    this.lastBag = bag;
    const head = el('div', 'cubuk-baslik');
    head.append(el('b', '', set.name), el('span', '', ` · Torba ${bag + 1}/${set.bags.length} · ${done.size}/${set.parts}`));
    const inv = el('button', 'cubuk-envanter', this.hooks.touch ? 'Parçalar' : 'Parçalar (E)');
    inv.style.marginLeft = 'auto';
    inv.onclick = (e) => { e.stopPropagation(); this.toggleInv(); };
    head.append(inv);
    if (s.origin) {
      const go = el('button', 'cubuk-git', 'Setime git');
      go.style.marginLeft = '6px';
      go.onclick = () => this.hooks.goTo(s.origin!);
      head.append(go);
    }
    const prog = el('div', 'env-cubuk');
    const fill = el('i');
    fill.style.width = `${(100 * done.size) / set.parts}%`;
    prog.append(fill);
    this.lines = bagParts(set, bag, done);
    // seçili parça bittiyse sıradakine geç
    let j = this.selIndex();
    if (j < 0 || this.lines[j].left === 0) {
      const n = this.bm.next();
      j = n >= 0 ? this.lines.findIndex((l) => l.part === set.items[n][0] && l.color === set.items[n][1]) : -1;
    }
    const row = el('div', 'cubuk-slotlar');
    this.lines.forEach((l, k) => {
      const b = el('button', 'slot' + (l.left === 0 ? ' bitti' : ''));
      const name = (this.lv.parts[l.part]?.name ?? l.part).replace(/^\d+-\d+_/, '');
      b.title = `${name} · ${this.lv.colors[l.color]?.name ?? ''}`;
      const img = el('img');
      img.alt = name;
      void this.lv.thumb(l.part, l.color).then((u) => (img.src = u)).catch(() => undefined);
      b.append(img, el('em', '', String(l.left)));
      if (k < 9 && !this.hooks.touch) b.append(el('small', '', String(k + 1)));
      b.onclick = (e) => { e.stopPropagation(); this.select(k); };
      this.slots.push(b);
      row.append(b);
    });
    bar.append(head, prog, row);
    if (j >= 0) this.select(j);
  }
}
