// Herkes kendi seçtiği seti, istediği yerde, parçaları eline alıp takarak yapar.
import type { LegoView, Placement } from './legoView';
import { LDU } from './partData';
import type { BuildStore } from '../net/buildStore';
import {
  finishedEntries, itemBox, itemMatrix, nextItem, openBag, originFor, solidPlacements, targetFor,
  type BuildState, type Origin, type SetData, type ShopSet,
} from './sets';

const KEY = 'lego-yapim2-';

export class BuildManager {
  shop: ShopSet[] = [];
  readonly states = new Map<string, BuildState>();
  private sets = new Map<string, Promise<SetData>>();
  private loaded = new Map<string, SetData>();
  onChange: () => void = () => {};

  constructor(
    private lv: LegoView,
    private base: string,
    readonly me: string,
    private send: (s: BuildState) => void,
    private baseList: Placement[],
    private store: BuildStore | null = null,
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
      if (r.id === this.me && cur && (cur.takilan.length > r.takilan.length || (cur.bitenler?.length ?? 0) > (r.bitenler?.length ?? 0))) continue;
      this.states.set(r.id, r);
    }
    await this.rebuild();
  }

  mine(): BuildState | undefined { return this.states.get(this.me); }
  mySet(): SetData | undefined { const s = this.mine(); return s && this.loaded.get(s.num); }
  done(): Set<number> { return new Set(this.mine()?.takilan ?? []); }
  bag(): number { const set = this.mySet(); return set ? openBag(set, this.done()) : -1; }
  next(): number { const set = this.mySet(); return set ? nextItem(set, this.done()) : -1; }
  target(part: string, color: number): number { const set = this.mySet(); return set ? targetFor(set, this.done(), part, color) : -1; }

  private load(num: string): Promise<SetData> {
    let p = this.sets.get(num);
    if (!p) {
      p = fetch(`${this.base}lego/sets/${num}.json?v=${__VERI__}`).then((r) => r.json()).then((d: SetData) => { this.loaded.set(num, d); return d; });
      this.sets.set(num, p);
    }
    return p;
  }

  /** Mağazadan set seç: yarım kalan yapım silinir, bitenler yerinde kalır */
  async choose(num: string) {
    const old = this.mine();
    const bitenler = [...(old?.bitenler ?? []), ...(old?.doneAt && old.origin ? [{ num: old.num, at: old.doneAt, origin: old.origin }] : [])];
    const s: BuildState = { id: this.me, num, takilan: [], origin: null, doneAt: 0, bitenler };
    this.states.set(this.me, s);
    await this.load(num);
    this.save(s);
    await this.rebuild();
  }

  /** i. parçanın dünyadaki matrisi ve kutusu (yer seçildiyse) */
  where(i: number, o: Origin | null = this.mine()?.origin ?? null) {
    const set = this.mySet();
    if (!set || !o) return null;
    const box = this.lv.parts[set.items[i][0]]?.box;
    if (!box) return null;
    return { m: itemMatrix(set, i, o.r), o, box: itemBox(box, set, i, o, LDU) };
  }

  /** İlk parça: baktığın noktaya göre setin kökü (r: setin dönüşü) */
  originAt(i: number, at: { x: number; y: number; z: number }, r: number): Origin | null {
    const set = this.mySet();
    const box = set && this.lv.parts[set.items[i][0]]?.box;
    return box ? originFor(box, set, i, r, at, LDU) : null;
  }

  /** i. parçayı tak; ilk parçaysa setin yeri de seçilir */
  place(i: number, origin?: Origin): boolean {
    const s = this.mine(), set = this.mySet();
    if (!s || !set || s.doneAt || s.takilan.includes(i)) return false;
    if (!s.origin) { if (!origin) return false; s.origin = origin; }
    s.takilan = [...s.takilan, i];
    if (s.takilan.length >= set.parts) s.doneAt = Date.now();
    this.save(s);
    void this.rebuild();
    return true;
  }

  /** Benim kurduklarım: önce yarım kalan (varsa), sonra bitenler. key: 'now' ya da bitenler sırası */
  myBuilds(): { key: 'now' | number; num: string; origin: Origin | null; done: boolean; parts: number; placed: number }[] {
    const s = this.mine();
    if (!s) return [];
    const out: { key: 'now' | number; num: string; origin: Origin | null; done: boolean; parts: number; placed: number }[] = [];
    const total = (n: string) => this.shop.find((x) => x.num === n)?.parts ?? 0;
    if (s.num) out.push({ key: 'now', num: s.num, origin: s.origin, done: !!s.doneAt, parts: total(s.num), placed: s.takilan.length });
    (s.bitenler ?? []).forEach((b, i) => out.push({ key: i, num: b.num, origin: b.origin, done: true, parts: total(b.num), placed: total(b.num) }));
    return out;
  }

  /** Yarım kalan seti iptal et ya da bir seti sil (parçalar kaldırılır) */
  async remove(key: 'now' | number) {
    const s = this.mine();
    if (!s) return;
    const next: BuildState = key === 'now'
      ? { id: this.me, num: '', takilan: [], origin: null, doneAt: 0, bitenler: s.bitenler ?? [] }
      : { ...s, bitenler: (s.bitenler ?? []).filter((_, i) => i !== key) };
    this.states.set(this.me, next);
    this.save(next);
    await this.rebuild();
  }

  /** Setin kökü (0,0,0) iken bütün parçalarının kapladığı kutu, r dönüşüyle */
  async bounds(num: string, r: number): Promise<number[] | null> {
    const set = await this.load(num);
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    set.items.forEach((it, i) => {
      const pb = this.lv.parts[it[0]]?.box;
      if (!pb) return;
      const q = itemBox(pb, set, i, { x: 0, y: 0, z: 0, r }, LDU);
      for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], q[k]); b[k + 3] = Math.max(b[k + 3], q[k + 3]); }
    });
    return b[0] === Infinity ? null : b;
  }

  /** Seti yeni yerine taşı */
  async moveTo(key: 'now' | number, o: Origin) {
    const s = this.mine();
    if (!s) return;
    const next: BuildState = key === 'now'
      ? { ...s, origin: o }
      : { ...s, bitenler: (s.bitenler ?? []).map((b, i) => (i === key ? { ...b, origin: o } : b)) };
    this.states.set(this.me, next);
    this.save(next);
    await this.rebuild();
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
    localStorage.setItem(KEY + this.me, JSON.stringify(s));
    this.send(s);
    void this.store?.save(s);
  }

  private async rebuild() {
    const all = [...this.states.values()];
    await Promise.all(all.flatMap((s) => [s.num, ...(s.bitenler ?? []).map((b) => b.num)]).filter((n) => n && this.shop.some((x) => x.num === n)).map((n) => this.load(n)));
    const list = [...this.baseList];
    for (const s of all) {
      for (const b of s.bitenler ?? []) { const set = this.loaded.get(b.num); if (set) list.push(...solidPlacements(set, set.items.keys(), b.origin)); }
      const cur = this.loaded.get(s.num);
      if (s.origin && cur) list.push(...solidPlacements(cur, s.takilan, s.origin));
    }
    this.onChange();
    await this.lv.build(list);
    this.onChange();
  }

  finished() { return finishedEntries([...this.states.values()]); }
}
