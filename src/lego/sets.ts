// Mağazadaki resmi setler: torba torba, parçayı ele alıp kendi takarak yapım.
import type { Placement } from './legoView';
import { matrixBox } from './collide';
import type { Box } from '../player/collision';

/** [parça, renk, adım, m00..m22, tx, ty, tz] — dönüş Y yukarı, öteleme LDU */
export type SetItem = [string, number, number, ...number[]];
export interface SetData { num: string; name: string; parts: number; bags: { n: number; from: number; to: number }[]; items: SetItem[] }
export interface ShopSet { num: string; name: string; parts: number; bags: number; image: string | null }
/** Setin dünyadaki yeri: kök noktası ve y ekseni etrafında 90°'lik dönüş sayısı */
export interface Origin { x: number; y: number; z: number; r: number }
/** Bir oyuncunun yapımı: set, takılan parçaların sıra numaraları, yeri (ilk parçayla seçilir), bitiş zamanı */
export interface BuildState {
  id: string; num: string; takilan: number[]; origin: Origin | null; doneAt: number;
  bitenler?: { num: string; at: number; origin: Origin }[];
  /** birlikte yapılan set (bu oyuncunun payı) */
  ortak?: import('./ortak').Ortak | null;
  /** birleşmiş (bitmiş) eski ortak setler: yeni ortak sete geçince buraya taşınır */
  ortakBiten?: import('./ortak').Ortak[];
  /** şu an hangisine parça takıyor */
  aktif?: 'tek' | 'ortak';
  /** bitmiş setlerin taşınması (herkesinki): k = setin anahtarı, t = zaman; en yenisi geçerli */
  tasima?: { k: string; o: Origin; t: number }[];
  /** yönetici haritayı sıfırladığında yazılan zaman: daha eski yerel kayıt geçersiz */
  sifir?: number;
  /** oyuncunun adı (öteki oyuncu çevrimdışıyken de görünsün) */
  ad?: string;
}

/** İçinde takılmamış parça kalan ilk torba; set bittiyse -1 */
export function openBag(set: SetData, done: Set<number>): number {
  return set.bags.findIndex((b) => { for (let i = b.from; i < b.to; i++) if (!done.has(i)) return true; return false; });
}

export interface BagLine { part: string; color: number; left: number; total: number }
/** Torbadaki parçalar (parça+renk başına, ilk geliş sırasıyla), kaçının daha takılmadığıyla */
export function bagParts(set: SetData, bag: number, done: Set<number>): BagLine[] {
  const b = set.bags[bag];
  const lines = new Map<string, BagLine>();
  for (let i = b.from; i < b.to; i++) {
    const [part, color] = set.items[i];
    const k = part + '|' + color;
    let l = lines.get(k);
    if (!l) lines.set(k, (l = { part, color, left: 0, total: 0 }));
    l.total++;
    if (!done.has(i)) l.left++;
  }
  return [...lines.values()];
}

/** Elindeki parçanın açık torbada gideceği yer (ilk takılmamış eşi); yoksa -1 */
export function targetFor(set: SetData, done: Set<number>, part: string, color: number): number {
  const bag = openBag(set, done);
  if (bag < 0) return -1;
  const b = set.bags[bag];
  for (let i = b.from; i < b.to; i++) if (!done.has(i) && set.items[i][0] === part && set.items[i][1] === color) return i;
  return -1;
}

/** Torbadaki sıradaki parça (yapım sırasında ilk takılmamış) */
export function nextItem(set: SetData, done: Set<number>): number {
  const bag = openBag(set, done);
  if (bag < 0) return -1;
  for (let i = set.bags[bag].from; i < set.bags[bag].to; i++) if (!done.has(i)) return i;
  return -1;
}

/** Parçanın set içindeki matrisi, set r kez 90° döndürülmüş olarak: (x,z) → (z,-x) */
export function itemMatrix(set: SetData, i: number, r: number): number[] {
  let m = set.items[i].slice(3) as number[];
  for (let k = 0; k < ((r % 4) + 4) % 4; k++) {
    m = [
      m[6], m[7], m[8],
      m[3], m[4], m[5],
      -m[0], -m[1], -m[2],
      m[11], m[10], -m[9],
    ];
  }
  return m;
}

/** Parçanın dünyadaki kutusu */
export function itemBox(box: number[], set: SetData, i: number, o: Origin, ldu: number): Box {
  return matrixBox(box, itemMatrix(set, i, o.r), ldu, o);
}

/** İlk parçayı `at` noktasına (altının ortası) koyacak kök */
export function originFor(box: number[], set: SetData, i: number, r: number, at: { x: number; y: number; z: number }, ldu: number): Origin {
  const b = matrixBox(box, itemMatrix(set, i, r), ldu, { x: 0, y: 0, z: 0 });
  return { x: at.x - (b[0] + b[3]) / 2, y: at.y - b[1], z: at.z - (b[2] + b[5]) / 2, r };
}

/** Takılan parçaların çizimi */
export function solidPlacements(set: SetData, done: Iterable<number>, o: Origin): Placement[] {
  const out: Placement[] = [];
  for (const i of [...done].sort((a, b) => a - b)) {
    const it = set.items[i];
    if (!it) continue;
    out.push({ part: it[0], color: it[1], x: o.x, y: o.y, z: o.z, m: itemMatrix(set, i, o.r) });
  }
  return out;
}

/** Bitmiş setlerin ortak sırası: herkesin bitirdikleri, önce biten önce */
export function finishedEntries(states: BuildState[]): { key: string; id: string; num: string; at: number }[] {
  const out: { key: string; id: string; num: string; at: number }[] = [];
  for (const s of states) {
    (s.bitenler ?? []).forEach((b, i) => out.push({ key: `${s.id}#${i}`, id: s.id, num: b.num, at: b.at }));
    if (s.doneAt > 0) out.push({ key: `${s.id}#now`, id: s.id, num: s.num, at: s.doneAt });
  }
  return out.sort((a, b) => a.at - b.at);
}
