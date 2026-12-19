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
// ---------- dil: Türkçe şarkıdan sonra İngilizce gelmesin ----------
const TR_SOZ = new Set('ben sen o biz siz onlar bir ve bu şu ne da de ki mi mu mı mü yok var değil gel git aşk aşkım sevgilim canım gönül kalp yar yalan gece gün hayat dünya olmaz oldu bana sana beni seni her hiç gibi için kadar artık yine daha çok bile neden nasıl kim deli güzel sevda ayrılık hasret'.split(' '));
const EN_SOZ = new Set('the you me my your i i\'m it to up gonna wanna love baby of in on and is are be don\'t can\'t we she he they this that what when with for all no yeah oh feat remix girl boy night heart time just like get got want need know'.split(' '));

/** şarkı adından dil: 'tr', 'en' ya da belli değil */
export function dilTahmini(ad: string): 'tr' | 'en' | '?' {
  // Türkçe küçük harfe çevirmek "It"i "ıt" yapar; o yüzden harf kontrolü ham adda, sözcükler düz küçük harfle
  const a = ad.replace(/\s*[-–]\s*(remix|mix|edit|version|remaster).*$/i, '');
  if (/[çğışöüÇĞİŞÖÜ]/.test(a)) return 'tr';
  const soz = a.toLowerCase().replace(/[()[\].,!?"]/g, ' ').split(/\s+/).filter(Boolean);
  let tr = 0, en = 0;
  for (const w of soz) { if (TR_SOZ.has(w)) tr++; if (EN_SOZ.has(w)) en++; }
  if (tr > en) return 'tr';
  if (en > tr) return 'en';
  return '?';
}

/** birkaç şarkı adından baskın dil (en az 2 belli şarkı ve açık çoğunluk) */
export function baskinDil(adlar: string[]): 'tr' | 'en' | '?' {
  let tr = 0, en = 0;
  for (const a of adlar) { const d = dilTahmini(a); if (d === 'tr') tr++; else if (d === 'en') en++; }
  if (tr + en < 2) return '?';
  if (tr >= (tr + en) * 0.7) return 'tr';
  if (en >= (tr + en) * 0.7) return 'en';
  return '?';
}

const anaSanatci = (t: Track) => (t.artists.split(',')[0] ?? '').trim().toLocaleLowerCase('tr');

/**
 * Adaylardan çalma sırası çıkarır: çalan şarkı ve onun başka sürümleri çıkar, aynı şarkı bir kez,
 * puanı yüksek olan daha önce gelme eğiliminde (ağırlıklı rastgele), bir sanatçıdan en çok 3 şarkı,
 * aynı sanatçı elden geldikçe arka arkaya gelmez.
 */
export function radyoSirala(seed: Track, adaylar: Aday[], n = 25, rnd: () => number = Math.random, gecmis: Track[] = []): Track[] {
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
  // sınır: çalanın sanatçısından 3, öbürlerinden 2; az önce çalanlar (gecmis) da sayılır
  const sayi = new Map<string, number>();
  for (const g of gecmis.slice(-12)) sayi.set(anaSanatci(g), (sayi.get(anaSanatci(g)) ?? 0) + 1);
  const seedSanatci = anaSanatci(seed);
  const sinir = (a: string) => (a === seedSanatci ? 3 : 2);
  const bos = (t: Track) => (sayi.get(anaSanatci(t)) ?? 0) < sinir(anaSanatci(t));
  const kalan = [...sirali];
  while (out.length < n && kalan.length) {
    const sonT = out.length ? out[out.length - 1] : gecmis[gecmis.length - 1];
    const son = sonT ? anaSanatci(sonT) : '';
    let i = kalan.findIndex((t) => anaSanatci(t) !== son && bos(t));
    if (i < 0 && out.length + gecmis.length > 0 && kalan.every((t) => anaSanatci(t) === son)) i = -1; // yalnız aynı sanatçı kaldıysa bitir
    else if (i < 0) i = kalan.findIndex(bos);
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
export async function radyoTopla(api: SpotifyApi, seed: Track, n = 25, bekle = 1500, gecmis: Track[] = []): Promise<Track[]> {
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
        // büyük karışık listelerde uzaktakiler sanatçıyı "benzer" yapmasın
        if (Math.abs(j - i) <= 8) benzerSanatci.add(anaSanatci(t));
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
  const sanatciAdlari: string[] = [seed.name];
  for (const [k, s] of sanatcilar.slice(0, 3).entries()) isler.push(api.search(`artist:"${s}"`).then((l) => { ekle(l, k === 0 ? 2 : 1.5); if (k === 0) sanatciAdlari.push(...l.map((t) => t.name)); }).catch(() => {}));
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
  // zevk listesinden yalnızca benzer sanatçılarınki
  // aynı şarkı son dinlenenlerde, en çoklarda ve beğenilenlerde üç kez geçebilir: bir kez say
  const zevkGoruldu = new Set<string>();
  for (const t of zevk) {
    if (zevkGoruldu.has(t.id) || !benzerSanatci.has(anaSanatci(t))) continue;
    zevkGoruldu.add(t.id);
    adaylar.push({ t, puan: 1.5 });
  }
  // dil: şarkı belli değilse sanatçının öbür şarkılarına bak; öbür dildekileri çıkar
  let dil = dilTahmini(seed.name);
  if (dil === '?') dil = baskinDil(sanatciAdlari);
  const uygun = dil === '?' ? adaylar : adaylar.filter((a) => { const d = dilTahmini(a.t.name); return d === '?' || d === dil; });
  return radyoSirala(seed, uygun, n, Math.random, gecmis);
}
