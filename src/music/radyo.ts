// Otomatik çalma ("radyo"): tek bir şarkı açılınca Spotify uygulamasındaki gibi arkasından
// ona benzeyen şarkılar gelsin. Spotify'ın öneri servisi yeni uygulamalara kapalı olduğu için
// benzerliği kendimiz kuruyoruz:
//   - senin listelerinde bu şarkıyla birlikte duran şarkılar (en güçlü işaret)
//   - aynı türden (Spotify'ın sanatçıya verdiği türler) şarkılar
//   - şarkıdaki sanatçıların ve konuk sanatçıların başka şarkıları
//   - son dinlediklerin, en çok dinlediklerin ve beğendiklerin (benzer sanatçıysa daha çok)
import type { SpotifyApi, Track } from './spotifyApi';

export interface Aday { t: Track; puan: number }

/** "Arada Sırada - Club Mix", "arada sırada (Remastered)" → "arada sırada" */
export function temelAd(ad: string): string {
  return ad.toLocaleLowerCase('tr').replace(/\s*[([].*$/, '').replace(/\s+-\s+.*$/, '').replace(/\s+/g, ' ').trim();
}
const anaSanatci = (t: Track) => (t.artists.split(',')[0] ?? '').trim().toLocaleLowerCase('tr');

/**
 * Adaylardan çalma sırası çıkarır: çalan şarkı ve onun başka sürümleri çıkar, aynı şarkı bir kez,
 * puanı yüksek olan daha önce gelme eğiliminde (ağırlıklı rastgele), bir sanatçıdan en çok 3 şarkı,
 * aynı sanatçı elden geldikçe arka arkaya gelmez.
 */
export function radyoSirala(seed: Track, adaylar: Aday[], n = 25, rnd: () => number = Math.random): Track[] {
  const yasak = temelAd(seed.name) + '|' + anaSanatci(seed);
  const birlesik = new Map<string, Aday>();
  const adGoruldu = new Map<string, string>(); // temel ad + sanatçı → ilk id (aynı şarkının farklı sürümleri tek)
  for (const a of adaylar) {
    if (!a.t?.id || a.t.id === seed.id || a.puan <= 0) continue;
    const anahtar = temelAd(a.t.name) + '|' + anaSanatci(a.t);
    if (anahtar === yasak) continue;
    const id = adGoruldu.get(anahtar) ?? a.t.id;
    adGoruldu.set(anahtar, id);
    const v = birlesik.get(id);
    if (v) v.puan += a.puan; else birlesik.set(id, { t: a.t, puan: a.puan });
  }
  // ağırlıklı rastgele sıra: anahtar = u^(1/puan), büyük olan önce
  const sirali = [...birlesik.values()]
    .map((a) => ({ a, k: Math.pow(Math.max(1e-9, rnd()), 1 / a.puan) }))
    .sort((x, y) => y.k - x.k || y.a.puan - x.a.puan)
    .map((x) => x.a.t);
  const out: Track[] = [];
  const sayi = new Map<string, number>();
  const kalan = [...sirali];
  while (out.length < n && kalan.length) {
    const son = out.length ? anaSanatci(out[out.length - 1]) : '';
    let i = kalan.findIndex((t) => anaSanatci(t) !== son && (sayi.get(anaSanatci(t)) ?? 0) < 3);
    if (i < 0) i = kalan.findIndex((t) => (sayi.get(anaSanatci(t)) ?? 0) < 3);
    if (i < 0) break;
    const [t] = kalan.splice(i, 1);
    sayi.set(anaSanatci(t), (sayi.get(anaSanatci(t)) ?? 0) + 1);
    out.push(t);
  }
  return out;
}

// ---------- adayları toplamak ----------
/** listelerin içeriği bir kez okunur, 15 dk saklanır */
let listeIndeksi: { at: number; listeler: Track[][] } | null = null;
let indeksYapiliyor: Promise<void> | null = null;

/** listelerini arka planda tara (ilk açılışta çağrılır, ilk şarkıyı bekletmez) */
export function listeleriTara(api: SpotifyApi): Promise<void> {
  if (listeIndeksi && Date.now() - listeIndeksi.at < 15 * 60_000) return Promise.resolve();
  indeksYapiliyor ??= (async () => {
    const pl = (await api.playlists().catch(() => [])).filter((p) => p.count > 0 && p.count <= 1500).slice(0, 25);
    const listeler: Track[][] = [];
    for (let i = 0; i < pl.length; i += 4) {
      const parca = await Promise.all(pl.slice(i, i + 4).map((p) => api.playlistTracks(p.id, 200).catch(() => [] as Track[])));
      listeler.push(...parca);
    }
    listeIndeksi = { at: Date.now(), listeler };
  })().finally(() => { indeksYapiliyor = null; });
  return indeksYapiliyor;
}

const sure = <T>(p: Promise<T>, ms: number, yedek: T) => Promise.race([p.catch(() => yedek), new Promise<T>((r) => setTimeout(() => r(yedek), ms))]);

/** seed'e benzeyen şarkıları topla ve sırala. En çok `bekle` ms sürer; yetişmeyen kaynak atlanır. */
export async function radyoTopla(api: SpotifyApi, seed: Track, n = 25, bekle = 1500): Promise<Track[]> {
  // misafirden yalnızca adres gelir: şarkının kendisini sor
  if (!seed.artists) seed = (await api.track(seed.id || seed.uri.split(':').pop()!).catch(() => null)) ?? seed;
  const adaylar: Aday[] = [];
  const ekle = (list: Track[], puan: number) => { for (const t of list) adaylar.push({ t, puan }); };
  const sanatcilar = seed.artists.split(',').map((s) => s.trim()).filter(Boolean);
  const ids = seed.artistIds ?? [];
  const benzerSanatci = new Set(sanatcilar.map((s) => s.toLocaleLowerCase('tr')));

  // 1) senin listelerinde bu şarkının yanındakiler; yakın sıradakiler daha güçlü
  if (listeIndeksi) {
    for (const l of listeIndeksi.listeler) {
      const i = l.findIndex((t) => t.id === seed.id || temelAd(t.name) + anaSanatci(t) === temelAd(seed.name) + anaSanatci(seed));
      if (i < 0) continue;
      l.forEach((t, j) => {
        if (j === i) return;
        const yakin = Math.abs(j - i) <= 5 ? 2 : 0;
        adaylar.push({ t, puan: 2 + yakin + (l.length < 60 ? 1 : 0) });
        benzerSanatci.add(anaSanatci(t));
      });
    }
  } else void listeleriTara(api);

  const isler: Promise<void>[] = [];
  // 2) türler (Spotify vermiyorsa atlanır)
  if (ids[0]) isler.push((async () => {
    const turler = (await api.artistGenres(ids[0])).slice(0, 2);
    const listeler = await Promise.all(turler.map((g) => api.search(`genre:"${g}"`).catch(() => [])));
    for (const l of listeler) { ekle(l, 2.5); for (const t of l) benzerSanatci.add(anaSanatci(t)); }
  })().catch(() => {}));
  // 3) aynı ve konuk sanatçıların başka şarkıları
  for (const [k, s] of sanatcilar.slice(0, 3).entries()) isler.push(api.search(`artist:"${s}"`).then((l) => ekle(l, k === 0 ? 2 : 1.5)).catch(() => {}));
  // 4) ana sanatçının bir iki albümünden
  if (ids[0]) isler.push((async () => {
    const al = await api.artistAlbums(ids[0]);
    const sec = al.sort(() => Math.random() - 0.5).slice(0, 2);
    for (const l of await Promise.all(sec.map((a) => api.albumTracks(a.id, a.image).catch(() => [])))) ekle(l, 1);
  })().catch(() => {}));
  // 5) senin zevkin: son dinlediklerin, en çok dinlediklerin, beğendiklerin
  const zevk: Track[] = [];
  isler.push(Promise.all([api.recentlyPlayed(), api.topTracks(), api.savedTracks()].map((p) => p.catch(() => [] as Track[]))).then((ls) => { for (const l of ls) zevk.push(...l); }));

  await sure(Promise.all(isler), bekle, []);
  // zevk listesinden benzer sanatçılarınki çok, öbürleri az puan alır
  for (const t of zevk) adaylar.push({ t, puan: benzerSanatci.has(anaSanatci(t)) ? 2.5 : 0.4 });
  return radyoSirala(seed, adaylar, n);
}
