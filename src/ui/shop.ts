// Sağ üstte mağaza (set seçimi), altta parça çubuğu (açık torbanın parçaları, resimleriyle).
import type { BuildManager } from '../lego/buildManager';
import type { LegoView } from '../lego/legoView';
import type { Hand } from '../lego/hand';
import { bagParts, type BagLine } from '../lego/sets';
import { searchSets, setImage, type KatalogSatir } from '../lego/setSearch';
import { sb } from '../net/supabase';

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
  private invMode: 'parca' | 'torba' = 'parca';
  // set arama: kutu kalıcı (yazarken odak kaybolmasın), sonuçlar ayrı çizilir
  private searchIn = el('input', 'set-ara');
  private searchOut = el('div', 'arama-sonuc');
  private katalog: KatalogSatir[] | null = null;
  private istenen = new Map<string, string>();
  private mergeEl = el('div', 'birlesim');
  private mergeT = 0;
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
    this.searchIn.type = 'search';
    this.searchIn.placeholder = 'Set ara: numara ya da ad (örnek: 10267, noel, porsche)';
    this.searchIn.setAttribute('aria-label', 'Set ara');
    this.searchIn.addEventListener('keydown', (e) => e.stopPropagation());
    this.searchIn.addEventListener('input', () => {
      this.renderSearch();
      const g = this.panel.querySelector<HTMLElement>('.magaza-liste');
      if (g) g.hidden = !!this.searchIn.value.trim();
    });
    this.mergeEl.hidden = true;
    document.body.append(this.btn, this.panel, this.bar, this.toast, this.hintEl, this.takBtn, this.invPanel, this.mergeEl);
    bm.onMerge = (n, i, total) => this.showMerge(n, i, total);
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

  toggleInv(force?: boolean, mode: 'parca' | 'torba' = 'parca') {
    const set = this.bm.mySet();
    const same = this.invOpen && this.invMode === mode;
    this.invOpen = (force ?? !same) && !!set;
    this.invMode = mode;
    this.invPanel.hidden = !this.invOpen;
    this.invPanel.classList.toggle('torbalar', mode === 'torba');
    this.hand.hidden = this.invOpen || this.open || document.body.classList.contains('yapi-modu');
    if (this.invOpen) { if (mode === 'torba') this.renderBags(); else this.renderInv(); }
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
    head.append(el('b', '', 'LEGO Mağazası'), el('span', '', 'Bir set seç: tek başına ya da birlikte. Birlikte yaparken torbaları paylaşırsınız; hepsi bitince set kendiliğinden birleşir.'));
    const close = el('button', 'kapat', '✕');
    close.setAttribute('aria-label', 'Kapat');
    close.onclick = () => this.toggle(false);
    head.append(close);
    p.append(head);
    const nameOfSet = (n: string) => this.bm.shop.find((x) => x.num === n)?.name ?? n;
    p.append(this.searchIn, this.searchOut);
    void this.loadSearch();

    // ortak yapım: davetler ve benimki
    const ov = this.bm.myOrtak(), invites = this.bm.invites();
    if (ov || invites.length) {
      const box = el('div', 'setlerim ortak');
      box.append(el('b', '', 'Birlikte yapım'));
      for (const v of invites) {
        const row = el('div', 'setlerim-satir');
        row.append(el('span', '', `${this.bm.nameOf(v.kur)} birlikte yapmak için başlattı: ${nameOfSet(v.num)} · ${v.done.size} parça takıldı`));
        const j = el('button', '', 'Katıl');
        j.onclick = async () => {
          if (ov && !ov.merged && !confirm('Şu anki ortak setinden ayrılıp buna katılırsın. Olur mu?')) return;
          await this.bm.join(v);
          this.afterSwitch(`${nameOfSet(v.num)}: katıldın, ${this.bm.bag() + 1}. torba senin`);
        };
        row.append(j);
        box.append(row);
      }
      if (ov) {
        const set = this.bm.ortakSet();
        const row = el('div', 'setlerim-satir');
        const who = ov.members.map((m) => this.bm.nameOf(m)).join(' ve ');
        row.append(el('span', '', `${nameOfSet(ov.num)} · ${who} · ${ov.merged ? 'birleşti 🎉' : `${ov.done.size}/${set?.parts ?? '?'} parça`}`));
        if (!ov.merged) {
          if (!this.bm.isOrtak()) {
            const go = el('button', '', 'Devam et');
            go.onclick = () => { this.bm.setActive('ortak'); this.afterSwitch('Ortak sete döndün'); };
            row.append(go);
          }
          const tb = el('button', '', 'Torbalar');
          tb.onclick = () => { this.toggle(false); if (!this.bm.isOrtak()) this.bm.setActive('ortak'); this.toggleInv(true, 'torba'); };
          row.append(tb);
        }
        const leave = el('button', 'tehlike', ov.merged ? 'Sil' : 'Ayrıl');
        leave.onclick = async () => {
          const sil = !!ov.merged || confirm('Ortak set herkesten silinsin mi?\nTamam: herkesten sil · İptal: yalnızca sen ayrıl');
          if (ov.merged && !confirm(`${nameOfSet(ov.num)} herkesten silinsin mi?`)) return;
          await this.bm.leaveOrtak(sil);
          this.hand.selected = null;
          this.renderShop(); this.renderBar();
          this.flash(sil ? 'Ortak set silindi' : 'Ortak setten ayrıldın');
        };
        row.append(leave);
        box.append(row);
      }
      p.append(box);
    }

    const builds = this.bm.myBuilds();
    if (builds.length) {
      const box = el('div', 'setlerim');
      box.append(el('b', '', 'Setlerim'));
      for (const b of builds) {
        const name = nameOfSet(b.num);
        const row = el('div', 'setlerim-satir');
        row.append(el('span', '', b.done ? `${name} · bitti` : `${name} · ${b.placed}/${b.parts} parça`));
        if (b.key === 'now' && !b.done && this.bm.isOrtak()) {
          const go = el('button', '', 'Devam et');
          go.onclick = () => { this.bm.setActive('tek'); this.afterSwitch(`${name}: kaldığın yerden`); };
          row.append(go);
        }
        if (b.origin) {
          const mv = el('button', '', 'Taşı');
          mv.onclick = () => this.startMove(b.num, b.origin!.r, (o) => this.bm.moveTo(b.key, o));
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

    // başkalarının ve ortak bitmiş setler: taşınabilir
    const others = this.bm.worldBuilds().filter((w) => !w.mine || w.ortak);
    if (others.length) {
      const box = el('div', 'setlerim');
      box.append(el('b', '', 'Dünyadaki öteki setler'));
      for (const w of others) {
        const row = el('div', 'setlerim-satir');
        row.append(el('span', '', `${nameOfSet(w.num)} · ${w.ortak ? 'ortak' : this.bm.nameOf(w.id)}`));
        const mv = el('button', '', 'Taşı');
        mv.onclick = () => this.startMove(w.num, w.origin.r, (o) => this.bm.moveWorld(w.k, o));
        row.append(mv);
        box.append(row);
      }
      p.append(box);
    }

    const grid = el('div', 'magaza-liste');
    const mine = this.bm.mine();
    for (const s of this.bm.shop) {
      const active = !this.bm.isOrtak() && mine?.num === s.num && !mine.doneAt;
      const card = el('div', 'set-kart' + (active ? ' secili' : ''));
      card.dataset.set = s.num;
      if (s.image) {
        const img = el('img');
        img.src = `${import.meta.env.BASE_URL}lego/${s.image}`;
        img.alt = s.name;
        img.loading = 'lazy';
        card.append(img);
      }
      card.append(el('b', '', s.name), el('span', '', `${s.num} · ${s.parts} parça · ${s.bags} torba`));
      const btns = el('div', 'kart-dugmeler');
      const b = el('button', '', active ? 'Yapıyorsun' : 'Tek başıma');
      b.onclick = async () => {
        if (active) { this.toggle(false); return; }
        if (mine && mine.num && !mine.doneAt && mine.takilan.length > 0 && !confirm('Yarım kalan setin silinsin mi?')) return;
        await this.bm.choose(s.num);
        this.hand.rot = 0;
        this.afterSwitch(`${s.name}: 1. torba açıldı`);
      };
      const t = el('button', 'birlikte', 'Birlikte');
      t.title = 'Öteki oyuncuyla birlikte yap: torbaları paylaşırsınız';
      t.onclick = async () => {
        if (ov && !ov.merged && !confirm('Şu anki ortak setinden ayrılıp yenisini başlatırsın. Olur mu?')) return;
        this.startMove(s.num, 0, async (o) => {
          await this.bm.startOrtak(s.num, o);
          this.afterSwitch(`${s.name}: birlikte yapım başladı. 1. torba senin; öteki oyuncu mağazadan katılabilir.`);
        }, 'Birlikte yapılacak setin yerini seç: tıkla');
      };
      btns.append(b, t);
      card.append(btns);
      grid.append(card);
    }
    grid.hidden = !!this.searchIn.value.trim();
    p.append(grid);
    const done = this.bm.finished();
    const names = done.map((d) => nameOfSet(d.num));
    p.append(el('p', 'magaza-not', done.length ? `Ortak sıra (bitiş sırasıyla): ${names.join(' → ')}` : 'Henüz biten set yok. Bitenler bitiş sırasıyla ortak sıraya girer.'));
    p.append(el('p', 'magaza-not', 'Modeller: LDraw resmi model arşivi (CC BY).'));
  }

  /** set seçimi ya da ortak/tek geçişinden sonra */
  private afterSwitch(msg: string) {
    this.hand.selected = null;
    this.lastBag = -2;
    this.toggle(false);
    this.renderBar();
    this.flash(msg);
  }

  /** taşıma (ya da ortak setin yerini seçme): yeşil kutuyla yer gösterilir */
  private async startMove(num: string, r: number, done: (o: import('../lego/sets').Origin) => Promise<void>, msg = 'Yeni yere bak ve tıkla · R çevirir · havaya da koyabilirsin') {
    this.hand.moving = { num, r, box: await this.bm.bounds(num, r), done };
    this.toggle(false);
    this.flash(msg);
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
    const ortak = this.bm.isOrtak();
    if (this.bm.activeFinished()) {
      bar.append(el('div', 'cubuk-baslik', `${set.name} ${ortak ? 'birleşti' : 'bitti'}! 🎉 Mağazadan yeni set seçebilirsin.`));
      if (this.lastBag !== -1) this.flash(`${set.name} tamamlandı`);
      this.lastBag = -1;
      this.hand.selected = null;
      return;
    }
    let bag = this.bm.bag();
    if (ortak && bag < 0) {
      // torbam bitti: boştaki sıradakine geç
      const prev = this.bm.mine()?.ortak?.torba ?? -1;
      bag = this.bm.autoNextBag();
      if (bag >= 0 && prev >= 0 && prev !== bag) this.flash(`${prev + 1}. torba bitti → ${bag + 1}. torbaya geçtin`);
    }
    const done = this.bm.done();
    if (!ortak && this.lastBag >= 0 && bag > this.lastBag) this.flash(`${bag + 1}. torba açıldı`);
    this.lastBag = bag;
    const head = el('div', 'cubuk-baslik');
    const bagsDone = set.bags.filter((b) => { for (let i = b.from; i < b.to; i++) if (!done.has(i)) return false; return true; }).length;
    head.append(el('b', '', (ortak ? '👥 ' : '') + set.name), el('span', '', ortak
      ? ` · ${bag >= 0 ? `Torba ${bag + 1}` : 'torba yok'} · ${bagsDone}/${set.bags.length} torba bitti`
      : ` · Torba ${bag + 1}/${set.bags.length} · ${done.size}/${set.parts}`));
    if (ortak) {
      const tb = el('button', 'cubuk-envanter', 'Torbalar');
      tb.style.marginLeft = 'auto';
      tb.onclick = (e) => { e.stopPropagation(); this.toggleInv(true, 'torba'); };
      head.append(tb);
    }
    const inv = el('button', 'cubuk-envanter', this.hooks.touch ? 'Parçalar' : 'Parçalar (E)');
    inv.style.marginLeft = ortak ? '6px' : 'auto';
    inv.onclick = (e) => { e.stopPropagation(); this.toggleInv(); };
    head.append(inv);
    const origin = this.bm.activeOrigin();
    if (origin) {
      const go = el('button', 'cubuk-git', ortak ? 'Torbama git' : 'Setime git');
      go.style.marginLeft = '6px';
      go.onclick = () => this.hooks.goTo(origin);
      head.append(go);
    }
    const prog = el('div', 'env-cubuk');
    const fill = el('i');
    fill.style.width = `${(100 * done.size) / set.parts}%`;
    prog.append(fill);
    if (bag < 0) {
      bar.append(head, prog, el('div', 'cubuk-baslik', 'Boşta torba kalmadı: öteki oyuncu son torbaları yapıyor. Bitince set birleşecek.'));
      this.hand.selected = null;
      return;
    }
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
    if (this.invOpen && this.invMode === 'torba') this.renderBags();
  }

  private async loadSearch() {
    if (!this.katalog) {
      this.katalog = await fetch(`${import.meta.env.BASE_URL}lego/omr-katalog.json?v=${__VERI__}`).then((r) => r.json()).catch(() => []);
    }
    const { data } = await sb.from('set_istekleri').select('num, ad').then((r) => r, () => ({ data: null }));
    this.istenen = new Map((data ?? []).map((x: { num: string; ad: string }) => [x.num, x.ad]));
    this.renderSearch();
  }

  /** arama sonuçları: resmi, adı, numarası; mağazada varsa seç, yoksa iste */
  private renderSearch() {
    const out = this.searchOut;
    out.replaceChildren();
    const q = this.searchIn.value.trim();
    if (!q) return;
    if (!this.katalog) { out.append(el('p', 'magaza-not', 'Liste yükleniyor…')); return; }
    const found = searchSets(this.katalog, q);
    if (!found.length) { out.append(el('p', 'magaza-not', 'Bulunamadı. Yalnızca LDraw arşivinde parça parça modeli olan setler eklenebiliyor.')); return; }
    for (const [num, name, theme, year] of found) {
      const inShop = this.bm.shop.find((x) => x.num === num);
      const row = el('div', 'arama-satir');
      const img = el('img');
      img.src = inShop?.image ? `${import.meta.env.BASE_URL}lego/${inShop.image}` : setImage(num);
      img.alt = '';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => { img.style.visibility = 'hidden'; };
      const info = el('div', 'arama-bilgi');
      info.append(el('b', '', inShop?.name ?? name), el('span', '', `${num} · ${theme} · ${year}${inShop ? ` · ${inShop.parts} parça` : ''}`));
      const b = el('button');
      if (inShop) {
        b.textContent = 'Mağazada';
        b.onclick = () => { this.searchIn.value = ''; this.renderShop(); this.panel.querySelector(`[data-set="${num}"]`)?.scrollIntoView({ block: 'center' }); };
      } else if (this.istenen.has(num)) {
        b.textContent = 'Ekleniyor…';
        b.disabled = true;
        b.title = 'Birkaç dakika içinde mağazaya gelir';
      } else {
        b.textContent = 'Mağazaya ekle';
        b.onclick = async () => {
          const ad = prompt(`Mağazada hangi adla görünsün?`, name);
          if (ad === null) return;
          b.disabled = true;
          const { error } = await sb.from('set_istekleri').insert({ num, ad: ad.trim().slice(0, 60) || name });
          if (error && !/duplicate/i.test(error.message)) { b.disabled = false; this.flash('İstenemedi: ' + (/jwt|auth|permission|policy/i.test(error.message) ? 'giriş yapmış olman gerek' : error.message)); return; }
          this.istenen.set(num, ad);
          this.renderSearch();
          this.flash(`${ad || name} istendi. Birkaç dakika (en çok ~15) içinde mağazaya gelir; sayfayı yenileyince görünür.`);
        };
      }
      row.append(img, info, b);
      out.append(row);
    }
    out.append(el('p', 'magaza-not', 'Setler LDraw Resmi Model Arşivi\'nden (CC BY) gelir. Resimler: Rebrickable.'));
  }

  /** ortak sette torba seçimi: biten, başkasının yaptığı, boşta */
  private renderBags() {
    const p = this.invPanel, set = this.bm.ortakSet(), v = this.bm.myOrtak();
    p.replaceChildren();
    if (!set || !v) return;
    const head = el('div', 'magaza-baslik');
    head.append(el('b', '', `${set.name} · torbalar`), el('span', '', 'Boştaki bir torbayı seç. Biten torbanın üstünde numarası yazar; hepsi bitince set sırayla birleşir.'));
    const close = el('button', 'kapat', '✕');
    close.onclick = () => this.toggleInv(false);
    head.append(close);
    const grid = el('div', 'torba-izgara');
    const myBag = this.bm.mine()?.ortak?.torba ?? -1;
    set.bags.forEach((b, k) => {
      let n = 0;
      for (let i = b.from; i < b.to; i++) if (v.done.has(i)) n++;
      const total = b.to - b.from, complete = n === total, who = v.claims.get(k);
      const cls = complete ? 'bitti' : k === myBag ? 'benim' : who ? 'baskasi' : 'bos';
      const btn = el('button', 'torba ' + cls);
      btn.append(el('b', '', String(k + 1)), el('span', '', complete ? 'bitti' : k === myBag ? `senin · ${n}/${total}` : who ? `${this.bm.nameOf(who)} · ${n}/${total}` : `${n}/${total}`));
      btn.disabled = complete || (!!who && who !== this.bm.me);
      btn.onclick = () => {
        if (this.bm.chooseBag(k)) { this.toggleInv(false); this.flash(`${k + 1}. torbayı aldın`); }
      };
      grid.append(btn);
    });
    p.append(head, grid);
  }

  /** birleşme gösterisi: ekranda torbaların sırası */
  showMerge(name: string, i: number, n: number) {
    const o = this.mergeEl;
    o.hidden = false;
    o.replaceChildren(el('b', '', i >= n ? `${name} birleşti! 🎉` : `${name} birleşiyor…`));
    const row = el('div', 'birlesim-sira');
    for (let k = 0; k < n; k++) row.append(el('i', k < i ? 'tamam' : k === i ? 'simdi' : '', String(k + 1)));
    o.append(row);
    clearTimeout(this.mergeT);
    if (i >= n) this.mergeT = window.setTimeout(() => (o.hidden = true), 4000);
  }
}
