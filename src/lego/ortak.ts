// Ortak yapım: iki kişi aynı seti torba torba birlikte yapar.
// Herkes kendi kaydına yalnızca kendi taktığı parçaları ve aldığı torbayı yazar; ortak görünüm bunların birleşimidir.
// Böylece aynı satıra iki kişi yazmaz, çakışma olmaz. Bütün torbalar bitince set doğru sırayla birleşir.
import type { BuildState, Origin, SetData } from './sets';

export interface Ortak {
  /** ortak yapımın kimliği (başlatanın id'si + zaman) */
  key: string;
  num: string;
  /** setin son (birleşmiş) hâlinin yeri; torbalar bunun önünde ayrı ayrı yapılır */
  origin: Origin;
  /** başlatan */
  kur: string;
  /** bu oyuncunun taktığı parçalar */
  takilan: number[];
  /** bu oyuncunun üzerinde çalıştığı torba (-1: yok) */
  torba: number;
  at: number;
  /** birleşme zamanı (biri bütün torbaların bittiğini görünce yazar) */
  birlesti?: number;
  /** silindi (biri silince herkeste kalkar) */
  silindi?: number;
}

export interface OrtakView {
  key: string;
  num: string;
  origin: Origin;
  kur: string;
  members: string[];
  done: Set<number>;
  /** torba → üzerinde çalışan oyuncu */
  claims: Map<number, string>;
  merged: number;
  deleted: boolean;
  at: number;
}

/** Bütün oyuncuların kayıtlarından ortak yapımları birleştir */
export function ortakViews(states: BuildState[]): OrtakView[] {
  const by = new Map<string, OrtakView>();
  for (const s of states) for (const o of [s.ortak, ...(Array.isArray(s.ortakBiten) ? s.ortakBiten : [])]) {
    if (!o || typeof o.key !== 'string' || !Array.isArray(o.takilan)) continue;
    let v = by.get(o.key);
    if (!v) {
      v = { key: o.key, num: o.num, origin: o.origin, kur: o.kur, members: [], done: new Set(), claims: new Map(), merged: 0, deleted: false, at: o.at };
      by.set(o.key, v);
    }
    // yerini başlatanın kaydı belirler
    if (s.id === o.kur) v.origin = o.origin;
    if (!v.members.includes(s.id)) v.members.push(s.id);
    for (const i of o.takilan) v.done.add(i);
    if (o.torba >= 0 && o === s.ortak) v.claims.set(o.torba, s.id);
    v.merged = Math.max(v.merged, o.birlesti ?? 0);
    if (o.silindi) v.deleted = true;
  }
  return [...by.values()];
}

export function bagComplete(set: SetData, bag: number, done: Set<number>): boolean {
  const b = set.bags[bag];
  for (let i = b.from; i < b.to; i++) if (!done.has(i)) return false;
  return true;
}

/** Torbadaki sıradaki parça (ilk takılmamış) */
export function nextInBag(set: SetData, bag: number, done: Set<number>): number {
  const b = set.bags[bag];
  if (!b) return -1;
  for (let i = b.from; i < b.to; i++) if (!done.has(i)) return i;
  return -1;
}

/** Elindeki parçanın bu torbada gideceği ilk boş yer */
export function targetInBag(set: SetData, bag: number, done: Set<number>, part: string, color: number): number {
  const b = set.bags[bag];
  if (!b) return -1;
  for (let i = b.from; i < b.to; i++) if (!done.has(i) && set.items[i][0] === part && set.items[i][1] === color) return i;
  return -1;
}

/** Boşta olan ilk torba: bitmemiş ve kimsenin üzerinde çalışmadığı (kendi torbam boşta sayılır) */
export function freeBag(set: SetData, v: OrtakView, me: string): number {
  for (let b = 0; b < set.bags.length; b++) {
    if (bagComplete(set, b, v.done)) continue;
    const who = v.claims.get(b);
    if (!who || who === me) return b;
  }
  return -1;
}

/**
 * Torbaların çalışma yerleri: setin son yerinin önünde (güneyinde) bir ızgara.
 * bagBoxes: her torbanın kök (0,0,0) iken kapladığı kutu; whole: bütün setin kutusu.
 * Dönen: her torbanın kökü; torbanın en alt parçası yere oturur.
 */
export function bagOrigins(origin: Origin, whole: number[], bagBoxes: (number[] | null)[], gap = 1): Origin[] {
  const w = whole[3] - whole[0] + gap, d = whole[5] - whole[2] + gap;
  const cols = Math.max(1, Math.ceil(Math.sqrt(bagBoxes.length)));
  return bagBoxes.map((b, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const lift = b ? b[1] - whole[1] : 0;
    return { x: origin.x + col * w, y: origin.y - lift, z: origin.z + d + gap + row * d, r: origin.r };
  });
}

/** Yeni ortak sete geçmeden önce: bitmiş (birleşmiş) ortak seti kaybolmasın diye arşive al. */
export function arsivle(s: BuildState, views: OrtakView[]): BuildState {
  const o = s.ortak;
  if (!o || o.silindi) return s;
  const v = views.find((x) => x.key === o.key);
  if (!v || !v.merged || v.deleted) return s;
  const eski = (s.ortakBiten ?? []).filter((x) => x.key !== o.key);
  return { ...s, ortakBiten: [...eski, { ...o, takilan: [...v.done].sort((a, b) => a - b), torba: -1, birlesti: v.merged }] };
}
