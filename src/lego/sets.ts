// Mağazadaki resmi setler: torba torba, yapım sırasıyla parça takma.
import type { Placement } from './legoView';

/** [parça, renk, adım, m00..m22, tx, ty, tz] — dönüş Y yukarı, öteleme LDU */
export type SetItem = [string, number, number, ...number[]];
export interface SetData { num: string; name: string; parts: number; bags: { n: number; from: number; to: number }[]; items: SetItem[] }
export interface ShopSet { num: string; name: string; parts: number; bags: number; image: string | null }
/** Bir oyuncunun yapımı: hangi set, kaç parça takıldı, ne zaman bitti (ms, 0 = bitmedi) */
export interface BuildState { id: string; num: string; placed: number; doneAt: number; bitenler?: { num: string; at: number }[] }

/** `placed` parça takılıyken açık torbanın sırası; set bittiyse -1 */
export function bagOf(set: SetData, placed: number): number {
  return set.bags.findIndex((b) => placed >= b.from && placed < b.to);
}

export interface BagLine { part: string; color: number; left: number; total: number }
/** Torbadaki parçalar (parça+renk başına), kaçının daha takılmadığıyla */
export function bagParts(set: SetData, bag: number, placed: number): BagLine[] {
  const b = set.bags[bag];
  const lines = new Map<string, BagLine>();
  for (let i = b.from; i < b.to; i++) {
    const [part, color] = set.items[i];
    const k = part + '|' + color;
    let l = lines.get(k);
    if (!l) lines.set(k, (l = { part, color, left: 0, total: 0 }));
    l.total++;
    if (i >= placed) l.left++;
  }
  return [...lines.values()];
}

/** Takılan parçalar dolu, açık torbanın kalanı hayalet (nereye takılacağını gösterir) */
export function setPlacements(set: SetData, placed: number, o: { x: number; y: number; z: number }, ghosts = true): Placement[] {
  const bag = bagOf(set, placed);
  const end = ghosts && bag >= 0 ? set.bags[bag].to : placed;
  const out: Placement[] = [];
  for (let i = 0; i < Math.min(end, set.items.length); i++) {
    const it = set.items[i];
    out.push({ part: it[0], color: it[1], x: o.x, y: o.y, z: o.z, m: it.slice(3) as number[], ...(i >= placed ? { ghost: true } : {}), ...(i === placed ? { next: true } : {}) });
  }
  return out;
}

/** Oyuncu arsaları: vitrinin güneyinde, yan yana */
export function plotOrigin(slot: number) {
  return { x: -145 + slot * 40, y: 0, z: -120 };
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

/** Birleşik sıradaki i. setin yeri: arsaların güneyinde, batıdan doğuya */
export function mergedOrigin(i: number) {
  return { x: -150 + (i % 7) * 13, y: 0, z: -104 + Math.floor(i / 7) * 11 };
}
