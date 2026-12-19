// Herkes kendi seçtiği seti, istediği yerde, parçaları eline alıp takarak yapar.
// Ayrıca iki kişi bir seti birlikte yapabilir (ortak): torbalar ayrı ayrı yapılır, hepsi bitince set sırayla birleşir.
import type { LegoView, Placement } from './legoView';
import { LDU } from './partData';
import type { BuildStore } from '../net/buildStore';
import {
  finishedEntries, itemBox, itemMatrix, nextItem, openBag, originFor, solidPlacements, targetFor,
  type BuildState, type Origin, type SetData, type ShopSet,
} from './sets';
import { oturum } from '../net/session';
import { bagComplete, bagOrigins, freeBag, nextInBag, ortakViews, targetInBag, arsivle, type Ortak, type OrtakView } from './ortak';

const KEY = 'lego-yapim2-';

/** Torbanın üstündeki etiket (biten torbada yalnızca numarası) */
export interface BagLabel { key: string; text: string; x: number; y: number; z: number; kind: 'bitti' | 'yapiliyor' | 'bos' }
/** Dünyadaki bir set (taşımak için) */
export interface WorldBuild { k: string; id: string; num: string; origin: Origin; mine: boolean; ortak: boolean }

export class BuildManager {
  shop: ShopSet[] = [];
  readonly states = new Map<string, BuildState>();
  private sets = new Map<string, Promise<SetData>>();
  private loaded = new Map<string, SetData>();
  private boxCache = new Map<string, { whole: number[] | null; bags: (number[] | null)[] }>();
  onChange: () => void = () => {};
  /** torba etiketleri değişince */
  onLabels: (l: BagLabel[]) => void = () => {};
  /** birleşme adımı: i torba yerine oturdu (toplam n) */
  onMerge: (name: string, i: number, n: number) => void = () => {};
  /** ortak setin birleşme gösterisi: key → kaç torba yerine oturdu */
  private mergeStep = new Map<string, number>();
  private animated = new Set<string>();

  constructor(
    private lv: LegoView,
    private base: string,
    readonly me: string,
    private send: (s: BuildState) => void,
    private baseList: Placement[],
    private store: BuildStore | null = null,
    private myName = '',
  ) {}

  async init() {
    this.shop = await fetch(this.base + 'lego/sets.json?v=' + __VERI__).then((r) => r.json());
    try {
      const s = JSON.parse(localStorage.getItem(KEY + this.me) ?? 'null') as BuildState | null;
      if (s && Array.isArray(s.takilan) && (s.num === '' || this.shop.some((x) => x.num === s.num))) { this.states.set(this.me, { ...s, id: this.me }); this.send(this.mine()!); }
    } catch { /* bozuk kayıt: yok say */ }
    // bulut kaydı: öteki oyuncunun yapımı çevrimdışıyken de görünür; benimki hangisi daha yeniyse
    for (const r of (await this.store?.loadAll().catch(() => [])) ?? []) {
      if (r.num !== '' && !this.shop.some((x) => x.num === r.num)) continue;
      const cur = this.states.get(r.id);
      if (r.id === this.me && cur && (r.sifir ?? 0) <= (cur.sifir ?? 0) && score(cur) > score(r)) continue;
      this.states.set(r.id, r);
    }
    this.geriYukle();
    // eski birleşmeler yeniden oynatılmasın
    for (const v of this.views()) if (v.merged) this.animated.add(v.key);
    await this.rebuild();
  }

  /** 18 Aralık: yeni ortak sete geçince üzerine yazılıp kaybolan Zencefilli Kurabiye Evi'ni geri koy (bir kez) */
  private geriYukle() {
    const E = '748428a6-313b-4416-8d1c-472afa2691bf', T = '6e173f9a-372e-44e2-8a41-1767fa443dc4';
    if (this.me !== E && this.me !== T) return;
    const key = T + '-mxtjkmgx';
    if ((this.mine()?.ortakBiten ?? []).some((o) => o.key === key)) return;
    const set = this.shop.find((x) => x.num === '10267-1');
    if (!set) return;
    const t = 1797630000000;
    const o: Ortak = { key, num: '10267-1', origin: { r: 0, x: -128.25, y: 0.1, z: -163.4010863125 }, kur: T, takilan: [...Array(set.parts).keys()], torba: -1, at: t, birlesti: t };
    this.edit((s) => ({ ...s, ortakBiten: [...(s.ortakBiten ?? []), o] }));
  }

  /** şu an oyunda olanlar (kanal varlığından). Oyunda olmayanın tuttuğu torba boşta sayılır. */
  private online = new Set<string>();
  private kanalVar = false;
  setOnline(id: string, on: boolean) {
    this.kanalVar = true;
    if (on) this.online.add(id); else this.online.delete(id);
    void this.rebuild();
  }
  kanalAcik(ids: Iterable<string>) {
    this.kanalVar = true;
    for (const id of ids) this.online.add(id);
    void this.rebuild();
  }
  /** ortak görünümler; oyundan çıkmış oyuncunun aldığı torba başkası alabilsin diye boşa düşer */
  private views() {
    const vs = ortakViews([...this.states.values()]);
    if (!this.kanalVar) return vs;
    for (const v of vs) for (const [b, who] of v.claims) if (who !== this.me && !this.online.has(who)) v.claims.delete(b);
    return vs;
  }

  mine(): BuildState | undefined { return this.states.get(this.me); }
  nameOf(id: string): string { return id === this.me ? (this.myName || 'Sen') : (this.states.get(id)?.ad || 'Öteki'); }

  // ---------- etkin yapım: tek başına ya da ortak ----------
  /** şu an parça takılan iş ortak mı */
  isOrtak(): boolean { return this.mine()?.aktif === 'ortak' && !!this.myOrtak(); }
  myOrtak(): OrtakView | undefined {
    const k = this.mine()?.ortak?.key;
    const v = k ? this.views().find((x) => x.key === k) : undefined;
    return v && !v.deleted ? v : undefined;
  }
  /** başkalarının başlattığı, benim katılmadığım ortak setler */
  invites(): OrtakView[] {
    const k = this.mine()?.ortak?.key;
    return this.views().filter((v) => v.key !== k && !v.deleted && !v.merged && !v.members.includes(this.me));
  }

  mySet(): SetData | undefined {
    if (this.isOrtak()) return this.loaded.get(this.myOrtak()!.num);
    const s = this.mine();
    return s && this.loaded.get(s.num);
  }
  ortakSet(): SetData | undefined { const v = this.myOrtak(); return v && this.loaded.get(v.num); }
  done(): Set<number> {
    if (this.isOrtak()) return this.myOrtak()!.done;
    return new Set(this.mine()?.takilan ?? []);
  }
  /** açık torba (ortakta: benim aldığım torba) */
  bag(): number {
    const set = this.mySet();
    if (!set) return -1;
    if (this.isOrtak()) { const b = this.mine()!.ortak!.torba; return b >= 0 && !bagComplete(set, b, this.done()) ? b : -1; }
    return openBag(set, this.done());
  }
  next(): number {
    const set = this.mySet();
    if (!set) return -1;
    if (this.isOrtak()) return nextInBag(set, this.bag(), this.done());
    return nextItem(set, this.done());
  }
  target(part: string, color: number): number {
    const set = this.mySet();
    if (!set) return -1;
    if (this.isOrtak()) return this.bag() < 0 ? -1 : targetInBag(set, this.bag(), this.done(), part, color);
    return targetFor(set, this.done(), part, color);
  }
  /** etkin yapım bitti mi (ortakta: birleşti mi) */
  activeFinished(): boolean {
    if (this.isOrtak()) return !!this.myOrtak()!.merged;
    return !!this.mine()?.doneAt;
  }
  /** ilk parçayla yer seçilecek mi (yalnızca tek başına yapımda) */
  needsOrigin(): boolean { return !this.isOrtak() && !this.mine()?.origin; }
  /** "Setime git" için */
  activeOrigin(): Origin | null {
    if (this.isOrtak()) { const set = this.mySet(), b = this.bag(), v = this.myOrtak()!; return set && b >= 0 ? this.bagOrigin(v, set, b) : this.movedOrigin('ortak:' + v.key, v.origin); }
    return this.mine()?.origin ?? null;
  }

  private load(num: string): Promise<SetData> {
    let p = this.sets.get(num);
    if (!p) {
      p = fetch(`${this.base}lego/sets/${num}.json?v=${__VERI__}`).then((r) => r.json()).then((d: SetData) => { this.loaded.set(num, d); return d; });
      this.sets.set(num, p);
    }
    return p;
  }

  private edit(f: (s: BuildState) => BuildState) {
    const cur = this.mine() ?? { id: this.me, num: '', takilan: [], origin: null, doneAt: 0 };
    const next = f(cur);
    if (this.myName) next.ad = this.myName;
    this.states.set(this.me, next);
    this.save(next);
    return next;
  }

  /** Mağazadan set seç: yarım kalan yapım silinir, bitenler yerinde kalır */
  async choose(num: string) {
    await this.load(num);
    this.edit((old) => {
      const bitenler = [...(old.bitenler ?? []), ...(old.doneAt && old.origin ? [{ num: old.num, at: old.doneAt, origin: old.origin }] : [])];
      return { ...old, num, takilan: [], origin: null, doneAt: 0, bitenler, aktif: 'tek' };
    });
    await this.rebuild();
  }

  /** i. parçanın dünyadaki matrisi ve kutusu (yer seçildiyse) */
  where(i: number, o: Origin | null = this.originOf(i)) {
    const set = this.mySet();
    if (!set || !o) return null;
    const box = this.lv.parts[set.items[i][0]]?.box;
    if (!box) return null;
    return { m: itemMatrix(set, i, o.r), o, box: itemBox(box, set, i, o, LDU) };
  }

  private originOf(i: number): Origin | null {
    if (!this.isOrtak()) return this.mine()?.origin ?? null;
    const set = this.mySet()!, v = this.myOrtak()!;
    const b = set.bags.findIndex((x) => i >= x.from && i < x.to);
    return b >= 0 ? this.bagOrigin(v, set, b) : null;
  }

  /** İlk parça: baktığın noktaya göre setin kökü (r: setin dönüşü) */
  originAt(i: number, at: { x: number; y: number; z: number }, r: number): Origin | null {
    const set = this.mySet();
    const box = set && this.lv.parts[set.items[i][0]]?.box;
    return box ? originFor(box, set, i, r, at, LDU) : null;
  }

  /** i. parçayı tak; ilk parçaysa setin yeri de seçilir */
  place(i: number, origin?: Origin): boolean {
    const set = this.mySet();
    if (!set) return false;
    if (this.isOrtak()) {
      const v = this.myOrtak()!;
      if (v.merged || v.done.has(i)) return false;
      this.edit((s) => ({ ...s, ortak: { ...s.ortak!, takilan: [...s.ortak!.takilan, i] } }));
      void this.rebuild();
      return true;
    }
    const s = this.mine();
    if (!s || s.doneAt || s.takilan.includes(i)) return false;
    if (!s.origin && !origin) return false;
    this.edit((c) => {
      const takilan = [...c.takilan, i];
      return { ...c, origin: c.origin ?? origin!, takilan, doneAt: takilan.length >= set.parts ? Date.now() : 0 };
    });
    void this.rebuild();
    return true;
  }

  // ---------- ortak yapım ----------
  /** Ortak set başlat (o: setin birleşmiş hâlinin yeri; torbalar önünde yapılır) */
  async startOrtak(num: string, o: Origin) {
    await this.load(num);
    const key = `${this.me}-${Date.now().toString(36)}`;
    const views = this.views();
    this.edit((s) => ({ ...arsivle(s, views), aktif: 'ortak', ortak: { key, num, origin: o, kur: this.me, takilan: [], torba: 0, at: Date.now() } }));
    await this.rebuild();
  }

  /** Başkasının başlattığı ortak sete katıl: boştaki ilk torbayı al */
  async join(v: OrtakView) {
    const set = await this.load(v.num);
    const torba = freeBag(set, v, this.me);
    const views = this.views();
    this.edit((s) => ({ ...arsivle(s, views), aktif: 'ortak', ortak: { key: v.key, num: v.num, origin: v.origin, kur: v.kur, takilan: [], torba, at: Date.now() } }));
    await this.rebuild();
  }

  /** Ortakta torba seç (başkasının üzerinde çalıştığı torba alınamaz) */
  chooseBag(b: number): boolean {
    const v = this.myOrtak(), set = this.ortakSet();
    if (!v || !set || bagComplete(set, b, v.done)) return false;
    const who = v.claims.get(b);
    if (who && who !== this.me) return false;
    this.edit((s) => ({ ...s, aktif: 'ortak', ortak: { ...s.ortak!, torba: b } }));
    void this.rebuild();
    return true;
  }

  /** Benim torbam bittiyse boştaki sıradaki torbaya geç; yeni torbayı döndürür */
  autoNextBag(): number {
    const v = this.myOrtak(), set = this.ortakSet();
    if (!v || !set || v.merged) return -1;
    const cur = this.mine()!.ortak!.torba;
    if (cur >= 0 && !bagComplete(set, cur, v.done)) return cur;
    const claims = new Map([...v.claims].filter(([k]) => k !== cur));
    const b = freeBag(set, { ...v, claims }, this.me);
    if (b !== cur) this.edit((s) => ({ ...s, ortak: { ...s.ortak!, torba: b } }));
    return b;
  }

  /** tek başına ↔ ortak arasında geç */
  setActive(a: 'tek' | 'ortak') {
    this.edit((s) => ({ ...s, aktif: a }));
    void this.rebuild();
  }

  /** ortak setten ayrıl (benim taktıklarım da kalkar) ya da herkesten sil */
  async leaveOrtak(sil: boolean) {
    const views = this.views();
    this.edit((s) => ({ ...(sil ? s : arsivle(s, views)), aktif: 'tek', ortak: sil && s.ortak ? { ...s.ortak, silindi: Date.now(), torba: -1 } : null }));
    await this.rebuild();
  }

  private boxes(set: SetData, r: number) {
    const k = set.num + '|' + r;
    let c = this.boxCache.get(k);
    if (c) return c;
    const box = (from: number, to: number) => {
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = from; i < to; i++) {
        const pb = this.lv.parts[set.items[i][0]]?.box;
        if (!pb) continue;
        const q = itemBox(pb, set, i, { x: 0, y: 0, z: 0, r }, LDU);
        for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], q[a]); b[a + 3] = Math.max(b[a + 3], q[a + 3]); }
      }
      return b[0] === Infinity ? null : b;
    };
    c = { whole: box(0, set.items.length), bags: set.bags.map((b) => box(b.from, b.to)) };
    this.boxCache.set(k, c);
    return c;
  }

  /** Ortakta b. torbanın yapıldığı yer */
  private bagOrigin(v: OrtakView, set: SetData, b: number): Origin {
    const o = this.movedOrigin('ortak:' + v.key, v.origin);
    const { whole, bags } = this.boxes(set, o.r);
    return whole ? bagOrigins(o, whole, bags)[b] : o;
  }

  /** Setin kökü (0,0,0) iken bütün parçalarının kapladığı kutu, r dönüşüyle */
  async bounds(num: string, r: number): Promise<number[] | null> {
    const set = await this.load(num);
    return this.boxes(set, r).whole;
  }

  // ---------- benim setlerim ve dünyadaki setler ----------
  /** Benim kurduklarım: önce yarım kalan (varsa), sonra bitenler. key: 'now' ya da bitenler sırası */
  myBuilds(): { key: 'now' | number; num: string; origin: Origin | null; done: boolean; parts: number; placed: number }[] {
    const s = this.mine();
    if (!s) return [];
    const out: { key: 'now' | number; num: string; origin: Origin | null; done: boolean; parts: number; placed: number }[] = [];
    const total = (n: string) => this.shop.find((x) => x.num === n)?.parts ?? 0;
    if (s.num) out.push({ key: 'now', num: s.num, origin: s.doneAt ? this.movedOrigin(`${this.me}@${s.doneAt}`, s.origin!) : s.origin, done: !!s.doneAt, parts: total(s.num), placed: s.takilan.length });
    (s.bitenler ?? []).forEach((b, i) => out.push({ key: i, num: b.num, origin: this.movedOrigin(`${this.me}@${b.at}`, b.origin), done: true, parts: total(b.num), placed: total(b.num) }));
    return out;
  }

  /** Dünyadaki bitmiş setler (herkesin, ortaklar dahil): taşınabilir */
  worldBuilds(): WorldBuild[] {
    const out: WorldBuild[] = [];
    for (const s of this.states.values()) {
      for (const b of s.bitenler ?? []) out.push({ k: `${s.id}@${b.at}`, id: s.id, num: b.num, origin: this.movedOrigin(`${s.id}@${b.at}`, b.origin), mine: s.id === this.me, ortak: false });
      if (s.doneAt && s.origin && s.num) out.push({ k: `${s.id}@${s.doneAt}`, id: s.id, num: s.num, origin: this.movedOrigin(`${s.id}@${s.doneAt}`, s.origin), mine: s.id === this.me, ortak: false });
    }
    for (const v of this.views()) {
      if (!v.deleted && v.merged) out.push({ k: 'ortak:' + v.key, id: v.kur, num: v.num, origin: this.movedOrigin('ortak:' + v.key, v.origin), mine: v.members.includes(this.me), ortak: true });
    }
    return out;
  }

  /** Yarım kalan seti iptal et ya da bir seti sil (parçalar kaldırılır) */
  async remove(key: 'now' | number) {
    this.edit((s) => key === 'now'
      ? { ...s, num: '', takilan: [], origin: null, doneAt: 0, aktif: s.ortak ? 'ortak' : 'tek' }
      : { ...s, bitenler: (s.bitenler ?? []).filter((_, i) => i !== key) });
    await this.rebuild();
  }

  /** Kendi setimi taşı: yarım kalan doğrudan, biten taşıma kaydıyla */
  async moveTo(key: 'now' | number, o: Origin) {
    const s = this.mine();
    if (!s) return;
    if (key === 'now' && !s.doneAt) {
      this.edit((c) => ({ ...c, origin: o }));
      await this.rebuild();
      return;
    }
    const at = key === 'now' ? s.doneAt : s.bitenler?.[key]?.at;
    if (at) await this.moveWorld(`${this.me}@${at}`, o);
  }

  /** Dünyadaki herhangi bir bitmiş seti (ya da ortak seti) taşı: kendi kaydıma yazarım, en yenisi geçerli */
  async moveWorld(k: string, o: Origin) {
    this.edit((s) => ({ ...s, tasima: [...(s.tasima ?? []).filter((m) => m.k !== k), { k, o, t: Date.now() }].slice(-60) }));
    await this.rebuild();
  }

  /** ortak setin (yapılırken de) şu anki yeri */
  ortakOrigin(): Origin | null { const v = this.myOrtak(); return v ? this.movedOrigin('ortak:' + v.key, v.origin) : null; }

  private movedOrigin(k: string, o: Origin): Origin {
    let best: { o: Origin; t: number } | null = null;
    for (const s of this.states.values()) for (const m of s.tasima ?? []) if (m.k === k && (!best || m.t > best.t)) best = m;
    return best?.o ?? o;
  }

  /** Öteki oyuncudan gelen durum */
  receive(s: BuildState) {
    if (!Array.isArray(s.takilan)) return; // eski sürüm
    const old = this.states.get(s.id);
    if (old && JSON.stringify(old) === JSON.stringify(s)) return;
    this.states.set(s.id, s);
    void this.rebuild();
  }

  private save(s: BuildState) {
    if (oturum.bitti) return;
    localStorage.setItem(KEY + this.me, JSON.stringify(s));
    this.send(s);
    void this.store?.save(s);
  }

  private async rebuild() {
    const all = [...this.states.values()];
    const views = this.views();
    const nums = new Set<string>();
    for (const s of all) { nums.add(s.num); for (const b of s.bitenler ?? []) nums.add(b.num); }
    for (const v of views) nums.add(v.num);
    await Promise.all([...nums].filter((n) => n && this.shop.some((x) => x.num === n)).map((n) => this.load(n)));

    // bütün torbalar bittiyse birleşme zamanını yaz (ilk gören yazar)
    for (const v of views) {
      const set = this.loaded.get(v.num);
      if (set && !v.merged && !v.deleted && v.done.size >= set.parts && v.members.includes(this.me) && this.mine()?.ortak?.key === v.key) {
        const t = Date.now();
        this.edit((s) => ({ ...s, ortak: { ...s.ortak!, birlesti: t, torba: -1 } }));
        v.merged = t;
      }
      if (set && v.merged && !v.deleted && !this.animated.has(v.key)) { this.animated.add(v.key); void this.playMerge(v, set); }
    }

    const list = [...this.baseList];
    const labels: BagLabel[] = [];
    for (const s of all) {
      for (const b of s.bitenler ?? []) { const set = this.loaded.get(b.num); if (set) list.push(...solidPlacements(set, set.items.keys(), this.movedOrigin(`${s.id}@${b.at}`, b.origin))); }
      const cur = this.loaded.get(s.num);
      if (s.origin && cur) list.push(...solidPlacements(cur, s.takilan, s.doneAt ? this.movedOrigin(`${s.id}@${s.doneAt}`, s.origin) : s.origin));
    }
    for (const v of views) {
      const set = this.loaded.get(v.num);
      if (!set || v.deleted) continue;
      const step = v.merged ? (this.mergeStep.get(v.key) ?? set.bags.length) : 0;
      const fin = this.movedOrigin('ortak:' + v.key, v.origin);
      set.bags.forEach((bag, b) => {
        const items: number[] = [];
        for (let i = bag.from; i < bag.to; i++) if (v.done.has(i)) items.push(i);
        const o = b < step ? fin : this.bagOrigin(v, set, b);
        list.push(...solidPlacements(set, items, o));
        if (b < step) return;
        const bb = this.boxes(set, o.r).bags[b];
        if (!bb) return;
        const complete = bagComplete(set, b, v.done), who = v.claims.get(b);
        labels.push({
          key: `${v.key}#${b}`, x: o.x + (bb[0] + bb[3]) / 2, y: o.y + bb[4] + 0.6, z: o.z + (bb[2] + bb[5]) / 2,
          text: complete ? String(b + 1) : who ? `${b + 1} · ${this.nameOf(who)}` : String(b + 1),
          kind: complete ? 'bitti' : who ? 'yapiliyor' : 'bos',
        });
      });
    }
    this.onLabels(labels);
    this.onChange();
    await this.lv.build(list);
    this.onChange();
  }

  /** Birleşme: torbalar sırayla setin son yerine oturur */
  private async playMerge(v: OrtakView, set: SetData) {
    const n = set.bags.length;
    const wait = Math.max(250, Math.min(900, 9000 / n));
    for (let i = 0; i <= n; i++) {
      this.mergeStep.set(v.key, i);
      this.onMerge(set.name, i, n);
      await this.rebuild();
      await new Promise((r) => setTimeout(r, wait));
    }
    this.mergeStep.delete(v.key);
    await this.rebuild();
  }

  finished() {
    const out = finishedEntries([...this.states.values()]);
    for (const v of this.views()) if (v.merged && !v.deleted) out.push({ key: 'ortak:' + v.key, id: v.kur, num: v.num, at: v.merged });
    return out.sort((a, b) => a.at - b.at);
  }
}

/** kayıtların hangisi daha ileri (yerel mi bulut mu) */
function score(s: BuildState): number {
  return s.takilan.length + ((s.bitenler?.length ?? 0) + (s.ortakBiten?.length ?? 0)) * 1e4 + (s.ortak?.takilan.length ?? 0) + (s.tasima?.length ?? 0) + (s.ortak ? 1 : 0);
}
