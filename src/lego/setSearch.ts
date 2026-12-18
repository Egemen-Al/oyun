// Mağazada set arama: LDraw Resmi Model Arşivi'nin listesi (yalnızca parça parça modeli olan setler eklenebilir).
export type KatalogSatir = [num: string, name: string, theme: string, year: number];

const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u' };
export const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/[çğıiöşü]/g, (c) => TR[c] ?? c).normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Türkçe aramayı İngilizce set adlarına çevirmek için birkaç sık kelime */
const SOZLUK: Record<string, string[]> = {
  noel: ['christmas', 'santa', 'holiday'], yilbasi: ['christmas', 'santa', 'winter'], kis: ['winter', 'snow'], kar: ['snow', 'winter'],
  araba: ['car', 'racer', 'speed'], yaris: ['race', 'racer', 'speed'], tren: ['train', 'rail'], ev: ['house', 'home', 'cabin'],
  ucak: ['plane', 'jet', 'aircraft'], gemi: ['ship', 'boat'], polis: ['police'], itfaiye: ['fire'], kale: ['castle'], uzay: ['space'],
  korsan: ['pirate'], kamyon: ['truck'], helikopter: ['helicopter'], dukkan: ['shop', 'store'], kopek: ['dog'], at: ['horse'],
};

/** Her kelime ya numarada, adda, temada, yılda ya da sözlükteki karşılıklarından birinde geçmeli */
export function searchSets(list: KatalogSatir[], q: string, max = 40): KatalogSatir[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out: [number, KatalogSatir][] = [];
  for (const r of list) {
    const text = norm(`${r[0]} ${r[1]} ${r[2]} ${r[3]}`);
    let score = 0, ok = true;
    for (const w of words) {
      const alts = [w, ...(SOZLUK[w] ?? [])];
      if (r[0].startsWith(w)) score += 3;
      else if (alts.some((a) => text.includes(a))) score += 1;
      else { ok = false; break; }
    }
    if (ok) out.push([score * 10000 + r[3], r]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, max).map((x) => x[1]);
}

/** Setin resmi (Rebrickable'ın set fotoğrafı) */
export const setImage = (num: string) => `https://cdn.rebrickable.com/media/sets/${num.toLowerCase()}.jpg`;
