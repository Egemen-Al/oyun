// Müzik adası: ekranın üst ortasında, iPhone'daki "Dynamic Island" gibi siyah bir hap.
// Kapalıyken: kapak + çalan şarkı + ses dalgası. Dokununca büyür: kontroller, ses, arama, listeler, ortak liste.
import { kaydirilabilir } from './kaydir';
import type { Muzik } from '../music/music';
import type { Playlist, Track } from '../music/spotifyApi';

type Sekme = 'ara' | 'sira' | 'listeler' | 'ortak' | 'cihaz';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
/** kapağın baskın rengi (parlıklığı ayarlanmış), okunamazsa null */
function baskinRenk(img: HTMLImageElement): string | null {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 12;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 12, 12);
    const d = g.getImageData(0, 0, 12, 12).data;
    let r = 0, gr = 0, b = 0, w = 0;
    for (let i = 0; i < d.length; i += 4) {
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      const k = 0.15 + (mx - mn) / 255; // canlı renkler daha çok sayılsın
      r += d[i] * k; gr += d[i + 1] * k; b += d[i + 2] * k; w += k;
    }
    if (!w) return null;
    const [R, G, B] = [r / w, gr / w, b / w];
    const mx = Math.max(R, G, B, 1), olcek = Math.min(2.2, 200 / mx);
    return `rgb(${Math.round(R * olcek)}, ${Math.round(G * olcek)}, ${Math.round(B * olcek)})`;
  } catch { return null; }
}

const sure = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const IKON = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M6 6l8.5 6L6 18zM16 6h2.2v12H16z"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M18 6l-8.5 6L18 18zM5.8 6H8v12H5.8z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M16 4h4v4M20 4l-6.5 6.5M16 20h4v-4M20 20L4 4M4 20l5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  repeat: '<svg viewBox="0 0 24 24"><path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  vol0: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/></svg>',
  vol: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  queue: '<svg viewBox="0 0 24 24"><path d="M4 6h12M4 11h12M4 16h7M17 14v6M14 17h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

export function mountMusicIsland(m: Muzik) {
  const ada = el('div', 'muzik-ada');
  ada.setAttribute('role', 'region');
  ada.setAttribute('aria-label', 'Müzik');
  document.body.appendChild(ada);

  // kapalı hâl
  const hap = el('button', 'muzik-hap');
  hap.type = 'button';
  hap.setAttribute('aria-label', 'Müziği aç');
  const hapKapak = el('img', 'muzik-hap-kapak') as HTMLImageElement;
  hapKapak.alt = '';
  const hapYazi = el('span', 'muzik-hap-yazi');
  const dalga = el('span', 'muzik-dalga');
  for (let i = 0; i < 4; i++) dalga.append(el('i'));
  hap.append(hapKapak, hapYazi, dalga);

  // açık hâl
  const kart = el('div', 'muzik-kart');
  // arka plan: çalan şarkının kapağı, bulanık; şarkı değişince yumuşakça geçer
  const arka = [el('div', 'muzik-fon'), el('div', 'muzik-fon')];
  const karartma = el('div', 'muzik-fon-karart');
  let fonAktif = 0, fonResim = '';
  function fon(url: string) {
    if (url === fonResim) return;
    fonResim = url;
    if (!url) { for (const a of arka) a.classList.remove('gorunur'); ada.style.removeProperty('--muzik-renk'); return; }
    const yeni = arka[1 - fonAktif], eski = arka[fonAktif];
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (fonResim !== url) return;
      yeni.style.backgroundImage = `url("${url}")`;
      yeni.classList.add('gorunur');
      eski.classList.remove('gorunur');
      fonAktif = 1 - fonAktif;
      const r = baskinRenk(img);
      if (r) ada.style.setProperty('--muzik-renk', r); else ada.style.removeProperty('--muzik-renk');
    };
    img.src = url;
  }
  ada.append(...arka, karartma, hap, kart);

  let acik = false;
  let sekme: Sekme | null = null;
  const ac = (on: boolean) => {
    acik = on;
    ada.classList.toggle('acik', on);
    if (on && document.pointerLockElement) document.exitPointerLock();
    if (on) void m.poll();
    render();
  };
  hap.addEventListener('click', () => ac(!acik));
  // dışarı dokununca kapanır
  window.addEventListener('pointerdown', (e) => { if (acik && !ada.contains(e.target as Node)) ac(false); }, { capture: true });
  // yazarken oyun tuşları çalışmasın
  ada.addEventListener('keydown', (e) => { if (e.key === 'Escape') ac(false); e.stopPropagation(); });
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
    if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey) ac(!acik);
  });

  // ---------- açık kartın parçaları (bir kez kurulur, render güncellenir) ----------
  const ust = el('div', 'muzik-ust');
  const kapak = el('img', 'muzik-kapak') as HTMLImageElement;
  kapak.alt = '';
  const bilgi = el('div', 'muzik-bilgi');
  const ad = el('b'), sanatci = el('span');
  bilgi.append(ad, sanatci);
  const ustDalga = dalga.cloneNode(true) as HTMLElement;
  ust.append(kapak, bilgi, ustDalga);

  const ilerleme = el('div', 'muzik-ilerleme');
  const gecen = el('span', '', '0:00'), kalan = el('span', '', '0:00');
  const cubuk = el('input', 'muzik-cubuk') as HTMLInputElement;
  cubuk.type = 'range'; cubuk.min = '0'; cubuk.max = '1000'; cubuk.value = '0';
  cubuk.setAttribute('aria-label', 'Şarkıda ilerle');
  let surukleniyor = false;
  cubuk.addEventListener('input', () => { surukleniyor = true; gecen.textContent = sure((+cubuk.value / 1000) * (m.state?.track?.ms ?? 0)); });
  cubuk.addEventListener('change', () => { surukleniyor = false; void m.seek((+cubuk.value / 1000) * (m.state?.track?.ms ?? 0)); });
  ilerleme.append(gecen, cubuk, kalan);

  const dugme = (ikon: string, label: string, f: () => void, cls = '') => {
    const b = el('button', 'muzik-d ' + cls);
    b.type = 'button';
    b.innerHTML = ikon;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', f);
    return b;
  };
  const karisik = dugme(IKON.shuffle, 'Karışık çal', () => void m.shuffle(), 'kucuk');
  const geri = dugme(IKON.prev, 'Önceki', () => void m.previous());
  const oynat = dugme(IKON.play, 'Çal', () => void m.toggle(), 'buyuk');
  const ileri = dugme(IKON.next, 'Sonraki', () => void m.next());
  const tekrar = dugme(IKON.repeat, 'Tekrarla', () => void m.repeat(), 'kucuk');
  const kontrol = el('div', 'muzik-kontrol');
  kontrol.append(karisik, geri, oynat, ileri, tekrar);

  const ses = el('div', 'muzik-ses');
  const sesCubuk = el('input', 'muzik-cubuk') as HTMLInputElement;
  sesCubuk.type = 'range'; sesCubuk.min = '0'; sesCubuk.max = '100'; sesCubuk.value = '50';
  sesCubuk.setAttribute('aria-label', 'Ses');
  let sesT = 0, sesDegisiyor = false;
  sesCubuk.addEventListener('input', () => {
    sesDegisiyor = true;
    clearTimeout(sesT);
    sesT = window.setTimeout(() => { sesDegisiyor = false; void m.volume(+sesCubuk.value); }, 180);
  });
  const sesKis = el('span', 'muzik-ses-ikon'); sesKis.innerHTML = IKON.vol0;
  const sesAc = el('span', 'muzik-ses-ikon'); sesAc.innerHTML = IKON.vol;
  ses.append(sesKis, sesCubuk, sesAc);

  const sekmeler = el('div', 'muzik-sekmeler');
  const sekmeDugme: Record<Sekme, HTMLButtonElement> = {} as Record<Sekme, HTMLButtonElement>;
  for (const [k, t] of [['ara', 'Ara'], ['sira', 'Sırada'], ['listeler', 'Listelerim'], ['ortak', 'Ortak liste'], ['cihaz', 'Cihaz']] as [Sekme, string][]) {
    const b = el('button', '', t);
    b.type = 'button';
    b.addEventListener('click', () => { sekme = sekme === k ? null : k; render(); void doldur(); });
    sekmeDugme[k] = b;
    sekmeler.append(b);
  }
  const panel = el('div', 'muzik-panel');
  const hata = el('div', 'muzik-hata');
  const davet = el('div', 'muzik-davet');
  const birlikte = el('label', 'muzik-birlikte');
  const birlikteKutu = el('input') as HTMLInputElement;
  birlikteKutu.type = 'checkbox';
  birlikteKutu.addEventListener('change', () => m.setTogether(birlikteKutu.checked));
  const birlikteYazi = el('span');
  birlikte.append(birlikteKutu, birlikteYazi);

  const girisKutu = el('div', 'muzik-giris');
  const girisDugme = el('button', 'muzik-spotify', 'Spotify\'a bağlan');
  girisDugme.type = 'button';
  girisDugme.addEventListener('click', () => void m.login());
  girisKutu.append(el('b', '', 'Müzik'), el('p', '', 'Spotify hesabınla bağlan: şarkı ara, çal, listelerini aç, birlikte liste yap. Spotify\'ı bağlı biri oyundaysa onun müziğini buradan hesapsız da yönetebilirsin.'), girisDugme);

  const alt = el('div', 'muzik-alt');
  const cikis = el('button', 'muzik-link', 'Spotify bağlantısını kes');
  cikis.type = 'button';
  cikis.addEventListener('click', () => { if (confirm('Spotify bağlantısı kesilsin mi? İkinizin de bütün cihazlarından çıkar, yeniden bağlanmak gerekir.')) m.logout(); });
  const altYazi = el('span', '', 'Spotify ile');
  const kendiGiris = el('button', 'muzik-link', 'Kendi Spotify\'ımla bağlan');
  kendiGiris.type = 'button';
  kendiGiris.addEventListener('click', () => void m.login());
  alt.append(altYazi, cikis, kendiGiris);

  // ---------- sekme içerikleri ----------
  const aramaKutu = el('input', 'muzik-ara') as HTMLInputElement;
  aramaKutu.type = 'search';
  aramaKutu.placeholder = 'Şarkı ya da sanatçı ara';
  aramaKutu.enterKeyHint = 'search';
  const aramaSonuc = el('div', 'muzik-liste');
  let aramaT = 0;
  aramaKutu.addEventListener('input', () => {
    clearTimeout(aramaT);
    aramaT = window.setTimeout(async () => sarkilar(aramaSonuc, await m.search(aramaKutu.value).catch(() => [])), 300);
  });

  /** şarkı satırları: dokun → çal · sağa kaydır ya da ≡+ → sıraya · sola kaydır ya da + → ortak listeye */
  function sarkilar(kutu: HTMLElement, list: Track[], context?: string, numara = false) {
    const calanUri = m.state?.track?.uri;
    kutu.replaceChildren(...list.map((t, n) => {
      const r = el('div', 'muzik-satir');
      r.dataset.uri = t.uri;
      const sirayaEkle = () => { const bos = !m.state?.device?.active; void m.queue(t); bildir(bos ? `Çalıyor: ${t.name}` : `Sıraya eklendi: ${t.name}`); if (sekme === 'sira') setTimeout(() => void doldur(true), 900); };
      const ortagaEkle = m.shared && context !== m.shared.uri ? () => { void m.addToShared(t); bildir(`"${m.shared!.name}" listesine eklendi`); } : undefined;
      const arka = el('div', 'muzik-satir-arka');
      const solIkon = el('span', 'sag-ikon'); solIkon.innerHTML = IKON.queue;
      const sagIkon = el('span', 'sol-ikon'); sagIkon.innerHTML = IKON.plus;
      arka.append(solIkon, sagIkon);
      const on = el('div', 'muzik-satir-on');
      const i = el('img') as HTMLImageElement; i.src = t.image; i.alt = ''; i.loading = 'lazy';
      const y = el('div', 'muzik-satir-yazi'); y.append(el('b', '', t.name), el('span', '', t.artists));
      const cal = el('button', 'muzik-satir-cal'); cal.type = 'button'; cal.title = 'Çal';
      if (numara) cal.append(el('span', 'muzik-no', String(n + 1)));
      cal.append(i, y);
      if (t.ms) cal.append(el('span', 'muzik-sure', sure(t.ms)));
      if (t.uri === calanUri) r.classList.add('simdi');
      cal.addEventListener('click', () => void m.playTrack(t, context));
      const kuyruk = dugme(IKON.queue, 'Sıraya ekle', () => { sirayaEkle(); kuyruk.classList.add('oldu'); }, 'kucuk');
      on.append(cal, kuyruk);
      if (ortagaEkle) {
        const ekle = dugme(IKON.plus, `"${m.shared!.name}" listesine ekle`, () => { ortagaEkle(); ekle.classList.add('oldu'); }, 'kucuk');
        on.append(ekle);
      }
      r.append(arka, on);
      kaydirilabilir(r, on, { sag: sirayaEkle, sol: ortagaEkle });
      return r;
    }));
    if (!list.length) kutu.append(el('p', 'muzik-bos', kutu === aramaSonuc && aramaKutu.value ? 'Bulunamadı' : 'Boş'));
  }

  /** kısa bildirim (kaydırınca ne olduğunu göstermek için) */
  const bildirim = el('div', 'muzik-bildirim');
  let bildirimT = 0;
  function bildir(yazi: string) {
    bildirim.textContent = yazi;
    bildirim.classList.add('gorunur');
    clearTimeout(bildirimT);
    bildirimT = window.setTimeout(() => bildirim.classList.remove('gorunur'), 1600);
  }

  /** bir listenin içi: üstte kapak, ad, çal ve karışık çal; altta şarkılar */
  async function listeAc(kutu: HTMLElement, p: Playlist, geriDon: () => void) {
    const bas = el('div', 'muzik-liste-bas');
    const geriD = dugme(IKON.prev, 'Geri', geriDon, 'kucuk geri-ok');
    const kap = el('img', 'muzik-liste-kapak') as HTMLImageElement; kap.src = p.image; kap.alt = '';
    const yazi = el('div', 'muzik-satir-yazi'); yazi.append(el('b', '', p.name), el('span', '', `${p.count} şarkı · ${p.owner}`));
    const calD = dugme(IKON.play, 'Listeyi çal', () => void m.playPlaylist(p), 'buyuk yesil');
    bas.append(geriD, kap, yazi, calD);
    const sarki = el('div', 'muzik-liste');
    sarki.append(el('p', 'muzik-bos', 'Yükleniyor…'));
    kutu.replaceChildren(bas, sarki);
    panel.scrollTop = 0;
    sarkilar(sarki, await m.playlistTracks(p.id).catch(() => []), p.uri, true);
  }

  function listeler(kutu: HTMLElement, list: Playlist[]) {
    const ciz = () => {
      kutu.replaceChildren(...list.map((p) => {
        const r = el('div', 'muzik-satir');
        r.dataset.ctx = p.uri;
        const on = el('div', 'muzik-satir-on');
        const i = el('img') as HTMLImageElement; i.src = p.image; i.alt = ''; i.loading = 'lazy';
        const y = el('div', 'muzik-satir-yazi'); y.append(el('b', '', p.name), el('span', '', `${p.count} şarkı · ${p.owner}${p.collaborative ? ' · ortak' : ''}`));
        const ac = el('button', 'muzik-satir-cal'); ac.type = 'button'; ac.append(i, y); ac.title = 'Şarkıları göster';
        if (m.state?.context === p.uri) r.classList.add('simdi');
        ac.addEventListener('click', () => void listeAc(kutu, p, ciz));
        const cal = dugme(IKON.play, 'Listeyi çal', () => void m.playPlaylist(p), 'kucuk');
        on.append(ac, cal);
        r.append(on);
        return r;
      }));
      if (!list.length) kutu.append(el('p', 'muzik-bos', 'Liste yok'));
    };
    ciz();
  }

  let dolNesil = 0;
  async function doldur(yerindeKal = false) {
    if (!sekme) return;
    // üst üste çağrılırsa yalnız sonuncusu ekrana yazsın
    const nesil = ++dolNesil;
    const eski = () => nesil !== dolNesil;
    const kaydirma = yerindeKal ? panel.scrollTop : 0;
    if (sekme === 'ara') { panel.replaceChildren(aramaKutu, aramaSonuc); aramaKutu.focus(); return; }
    panel.replaceChildren(el('p', 'muzik-bos', 'Yükleniyor…'));
    if (sekme === 'sira') {
      const t = m.state?.track;
      const simdi = el('div', 'muzik-liste');
      if (t) sarkilar(simdi, [t], m.state?.context ?? undefined);
      const sonra = el('div', 'muzik-liste');
      panel.replaceChildren(el('p', 'muzik-baslik', 'Şimdi çalan'), simdi, el('p', 'muzik-baslik', 'Sırada'), sonra);
      if (!t) simdi.append(el('p', 'muzik-bos', 'Bir şey çalmıyor'));
      const l = await m.upcoming().catch(() => []);
      if (eski()) return;
      sarkilar(sonra, l.slice(0, 30));
      if (!l.length) sonra.replaceChildren(el('p', 'muzik-bos', 'Sıra boş. Bir şarkıyı sağa kaydırınca buraya gelir.'));
      panel.scrollTop = kaydirma;
    } else if (sekme === 'listeler') {
      const yeni = el('button', 'muzik-link', '+ Yeni liste');
      yeni.type = 'button';
      yeni.addEventListener('click', async () => {
        const n = prompt('Listenin adı?');
        if (n?.trim()) { await m.createPlaylist(n.trim()).catch(() => null); void doldur(); }
      });
      const kutu = el('div', 'muzik-liste');
      panel.replaceChildren(yeni, kutu);
      const pl = await m.playlistsList().catch(() => []);
      if (eski()) return;
      listeler(kutu, pl);
    } else if (sekme === 'ortak') {
      if (!m.shared) {
        const yap = el('button', 'muzik-spotify', 'Ortak liste oluştur');
        yap.type = 'button';
        yap.addEventListener('click', async () => {
          const n = prompt('Ortak listenin adı?', 'Kış Dünyası ❄');
          if (n?.trim()) { await m.createShared(n.trim()); void doldur(); }
        });
        panel.replaceChildren(el('p', 'muzik-bos', 'İkinizin de şarkı ekleyebildiği bir liste. Oluşturunca öbürüne davet gider.'), yap);
        return;
      }
      const s = m.shared;
      const bas = el('div', 'muzik-ortak-bas');
      const cal = el('button', 'muzik-spotify', 'Listeyi çal');
      cal.type = 'button';
      cal.addEventListener('click', () => void m.playPlaylist({ uri: s.uri } as Playlist));
      bas.append(el('b', '', s.name), cal);
      const kutu = el('div', 'muzik-liste');
      panel.replaceChildren(bas, el('p', 'muzik-ipucu', 'Ara sekmesinde bir şarkıyı sola kaydır ya da + ile buraya ekle.'), kutu);
      const st = await m.sharedTracks().catch(() => []);
      if (eski()) return;
      sarkilar(kutu, st, s.uri, true);
    } else if (sekme === 'cihaz') {
      const d = await m.devices();
      if (eski()) return;
      const kutu = el('div', 'muzik-liste');
      kutu.append(...d.map((x) => {
        const b = el('button', 'muzik-cihaz' + (x.active ? ' etkin' : ''), `${x.name}${x.active ? ' · çalıyor' : ''}`);
        b.type = 'button';
        b.addEventListener('click', async () => { await m.transfer(x); void doldur(); });
        return b;
      }));
      if (!d.length) kutu.append(el('p', 'muzik-bos', m.canBrowserPlay ? 'Çalar hazırlanıyor… Premium yoksa telefonda Spotify\'ı aç.' : 'Telefonda ya da bilgisayarda Spotify uygulamasını aç, burada görünür.'));
      const durum = !m.canBrowserPlay ? 'Bu cihazın tarayıcısı Spotify çalamıyor (telefon/tablet).' : m.web.deviceId ? 'Bu sitedeki çalar hazır ✓' : m.web.started ? 'Bu sitedeki çalar bağlanıyor…' : 'Bu sitedeki çalar kapalı';
      panel.replaceChildren(el('p', 'muzik-ipucu', durum), el('p', 'muzik-ipucu', 'Müzik nereden çalsın?'), kutu);
    }
  }

  let sonUri: string | undefined;
  let sonCtx: string | null | undefined;
  function render() {
    const s = m.state, t = s?.track;
    // şarkı değişince: Sırada sekmesini yenile, listelerde çalanı işaretle
    if (t?.uri !== sonUri || s?.context !== sonCtx) {
      sonUri = t?.uri; sonCtx = s?.context;
      if (acik && sekme === 'sira') void doldur(true);
      for (const r of panel.querySelectorAll<HTMLElement>('.muzik-satir')) {
        if (r.dataset.uri) r.classList.toggle('simdi', r.dataset.uri === sonUri);
        else if (r.dataset.ctx) r.classList.toggle('simdi', r.dataset.ctx === sonCtx);
      }
    }
    const calan = !!s?.playing;
    ada.classList.toggle('caliyor', calan);
    hapKapak.hidden = !t;
    if (t && hapKapak.src !== t.image) hapKapak.src = t.image;
    fon(m.ready && t?.image ? t.image : '');
    hapYazi.textContent = !m.ready ? '♪ Müzik' : t ? t.name : '♪ Müzik';
    hap.setAttribute('aria-label', t ? `Müzik: ${t.name}, ${t.artists}` : 'Müziği aç');
    if (!acik) return;

    if (!m.ready) { kart.replaceChildren(girisKutu); return; }
    altYazi.textContent = m.guest ? `${m.host!.ad}'in Spotify'ı` : 'Spotify ile';
    cikis.hidden = m.guest;
    kendiGiris.hidden = !m.guest;
    sekmeDugme.cihaz.hidden = m.guest;
    birlikte.hidden = m.guest;
    if (m.guest && sekme === 'cihaz') sekme = null;
    kapak.hidden = !t;
    if (t && kapak.src !== t.image) kapak.src = t.image;
    ad.textContent = t?.name ?? 'Şu an bir şey çalmıyor';
    sanatci.textContent = t ? t.artists : (s?.device ? s.device.name : 'Bir şarkı ara ya da listeni aç');
    oynat.innerHTML = calan ? IKON.pause : IKON.play;
    oynat.setAttribute('aria-label', calan ? 'Duraklat' : 'Çal');
    karisik.classList.toggle('acik', !!s?.shuffle);
    tekrar.classList.toggle('acik', s?.repeat !== 'off' && !!s);
    tekrar.classList.toggle('tek', s?.repeat === 'track');
    const vol = s?.device?.volume;
    ses.hidden = vol == null || s?.device?.canVolume === false;
    if (vol != null && !sesDegisiyor) sesCubuk.value = String(vol);
    for (const k of Object.keys(sekmeDugme) as Sekme[]) sekmeDugme[k].classList.toggle('secili', sekme === k);

    // davet ve birlikte dinle
    davet.replaceChildren();
    if (m.invite) {
      const katil = el('button', 'muzik-spotify', 'Katıl');
      katil.type = 'button';
      katil.addEventListener('click', () => void m.joinShared());
      davet.append(el('span', '', `${m.invite.ad} "${m.invite.name}" ortak listesine çağırıyor`), katil);
    }
    davet.hidden = !m.invite;
    birlikteKutu.checked = m.together;
    birlikteYazi.textContent = m.together ? (m.partner ? `Birlikte dinliyorsunuz (${m.partner.ad})` : 'Birlikte dinle: öbürünü bekliyor') : 'Birlikte dinle';
    hata.textContent = m.error;
    hata.hidden = !m.error;

    const parts: HTMLElement[] = [ust, ilerleme, kontrol, ses, davet, hata, birlikte, sekmeler];
    if (sekme) parts.push(panel);
    parts.push(alt, bildirim);
    if (kart.childElementCount !== parts.length || parts.some((p, i) => kart.children[i] !== p)) kart.replaceChildren(...parts);
    tick();
  }

  // ilerleme çubuğu her karede değil, saniyede birkaç kez
  function tick() {
    const t = m.state?.track;
    if (!acik || !t || surukleniyor) return;
    const p = m.progress();
    cubuk.value = String(Math.round((p / t.ms) * 1000));
    gecen.textContent = sure(p);
    kalan.textContent = '-' + sure(t.ms - p);
  }
  setInterval(tick, 500);
  // ev sahibinden ses kesilince misafir ekranı güncellensin
  let eskiHazir = m.ready;
  setInterval(() => { if (m.ready !== eskiHazir) { eskiHazir = m.ready; render(); } }, 5000);

  m.onChange = render;
  render();
  return { open: () => ac(true), close: () => ac(false), render };
}
