// Herkesin kendi seçtiği seti torba torba yapması; bitenler sırayla ortak sıraya geçer.
import type { LegoView, Placement } from './legoView';
import {
  bagOf, finishedEntries, mergedOrigin, plotOrigin, setPlacements,
  type BuildState, type SetData, type ShopSet,
} from './sets';

const KEY = 'lego-yapim-';
const REACH = 16;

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
  ) {}

  async init() {
    this.shop = await fetch(this.base + 'lego/sets.json?v=' + __VERI__).then((r) => r.json());
    try {
      const s = JSON.parse(localStorage.getItem(KEY + this.me) ?? 'null') as BuildState | null;
      if (s && this.shop.some((x) => x.num === s.num)) { this.states.set(this.me, { ...s, id: this.me }); this.send(this.mine()!); }
    } catch { /* bozuk kayıt: yok say */ }
    await this.rebuild();
  }

  mine(): BuildState | undefined { return this.states.get(this.me); }
  mySet(): SetData | undefined { const s = this.mine(); return s && this.loaded.get(s.num); }

  private load(num: string): Promise<SetData> {
    let p = this.sets.get(num);
    if (!p) {
      p = fetch(`${this.base}lego/sets/${num}.json?v=${__VERI__}`).then((r) => r.json()).then((d: SetData) => { this.loaded.set(num, d); return d; });
      this.sets.set(num, p);
    }
    return p;
  }

  /** Mağazadan set seç: yarım kalan yapım silinir */
  async choose(num: string) {
    const old = this.mine();
    const bitenler = [...(old?.bitenler ?? []), ...(old?.doneAt ? [{ num: old.num, at: old.doneAt }] : [])];
    const s: BuildState = { id: this.me, num, placed: 0, doneAt: 0, bitenler };
    this.states.set(this.me, s);
    this.save(s);
    await this.rebuild();
  }

  /** Bitmemiş oyuncuların arsası: kimlik sırasına göre */
  slot(id: string): number {
    const ids = [...this.states.values()].filter((s) => !s.doneAt).map((s) => s.id).sort();
    return Math.max(0, ids.indexOf(id));
  }

  myPlot() { return plotOrigin(this.slot(this.me)); }

  near(x: number, z: number): boolean {
    const p = this.myPlot();
    return Math.hypot(x - p.x, z - p.z) < REACH;
  }

  /** Sıradaki parçayı takar; set bitince bitiş zamanı yazılır */
  placeNext(): boolean {
    const s = this.mine(), set = this.mySet();
    if (!s || !set || s.doneAt) return false;
    s.bitenler ??= [];
    s.placed = Math.min(set.parts, s.placed + 1);
    if (s.placed >= set.parts) s.doneAt = Date.now();
    this.save(s);
    void this.rebuild();
    return true;
  }

  /** Öteki oyuncudan gelen durum */
  receive(s: BuildState) {
    const old = this.states.get(s.id);
    if (old && JSON.stringify(old) === JSON.stringify(s)) return;
    this.states.set(s.id, s);
    void this.rebuild();
  }

  bag(): number { const s = this.mine(), set = this.mySet(); return s && set ? bagOf(set, s.placed) : -1; }

  private save(s: BuildState) {
    localStorage.setItem(KEY + this.me, JSON.stringify(s));
    this.send(s);
  }

  private async rebuild() {
    const all = [...this.states.values()];
    const done = finishedEntries(all);
    await Promise.all([...all.map((s) => s.num), ...done.map((d) => d.num)].map((n) => this.load(n)));
    const list = [...this.baseList];
    done.forEach((d, i) => list.push(...setPlacements(this.loaded.get(d.num)!, Infinity, mergedOrigin(i), false)));
    for (const s of all) {
      if (s.doneAt) continue;
      list.push(...setPlacements(this.loaded.get(s.num)!, s.placed, plotOrigin(this.slot(s.id)), s.id === this.me));
    }
    this.onChange();
    await this.lv.build(list);
  }
}
