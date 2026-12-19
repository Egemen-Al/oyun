// Müzik: Spotify girişini, çalma durumunu, ortak listeyi ve "birlikte dinle"yi tek yerde toplar.
// Arayüz (src/ui/musicIsland.ts) yalnızca bunu kullanır.
import { SpotifyAuth, type OrtakJetonDeposu } from './spotifyAuth';
import { SpotifyApi, SpotifyError, type Device, type Playlist, type PlayState, type Track } from './spotifyApi';
import { WebPlayer, sdkSupported } from './webPlayer';
import { radyoTopla, listeleriTara } from './radyo';

/** Oyun kanalından giden/gelen müzik mesajları */
export type MuzikMesaj =
  | { t: 'liste'; from: string; ad: string; id: string; uri: string; name: string }
  | { t: 'calan'; from: string; ad: string; uri: string; pos: number; at: number; playing: boolean }
  /** Spotify'a bağlı olan (ev sahibi) çalanı herkese duyurur */
  | { t: 'durum'; from: string; ad: string; s: PlayState | null; shared: Muzik['shared'] }
  /** Spotify'ı olmayan (misafir) ev sahibinden bir şey ister */
  | { t: 'istek'; from: string; ad: string; to: string; rid: string; ne: Istek; q?: string; uri?: string; ctx?: string; v?: number }
  | { t: 'yanit'; from: string; ad: string; to: string; rid: string; tracks?: Track[]; playlists?: Playlist[]; hata?: string };

export type Istek = 'ara' | 'cal' | 'liste-cal' | 'kuyruk' | 'dur' | 'ileri' | 'geri' | 'seek' | 'ses' | 'karisik' | 'tekrar' | 'listeler' | 'liste' | 'ortak' | 'ortak-ekle' | 'ortak-yap' | 'liste-yap' | 'sira';

const K_ORTAK = 'muzik-ortak-liste', K_BIRLIKTE = 'muzik-birlikte';

/** "Birlikte dinle": öbürünün çaldığına uymak gerekiyor mu (farklı şarkı ya da 4 sn'den fazla kayma) */
export function needsSync(remote: { uri: string; pos: number; at: number; playing: boolean }, local: PlayState | null, now = Date.now()): 'play' | 'pause' | 'seek' | null {
  if (!remote.playing) return local?.playing ? 'pause' : null;
  const want = remote.pos + (now - remote.at);
  if (!local || !local.track || local.track.uri !== remote.uri || !local.playing) return 'play';
  const have = local.progress + (local.playing ? now - local.at : 0);
  return Math.abs(have - want) > 4000 ? 'seek' : null;
}

export class Muzik {
  readonly auth: SpotifyAuth;
  readonly api: SpotifyApi;
  readonly web: WebPlayer;
  me: { id: string; name: string; premium: boolean } | null = null;
  state: PlayState | null = null;
  shared: { id: string; uri: string; name: string; from: string } | null = null;
  /** öbürünün daveti (henüz katılmadıysam) */
  invite: MuzikMesaj & { t: 'liste' } | null = null;
  together = localStorage.getItem(K_BIRLIKTE) === '1';
  partner: (MuzikMesaj & { t: 'calan' }) | null = null;
  error = '';
  /** Spotify'a bağlı öteki oyuncu: ben bağlı değilsem müziği onun hesabı üzerinden yönetirim */
  host: { id: string; ad: string; seen: number } | null = null;
  onChange: () => void = () => {};
  private bekleyen = new Map<string, (m: MuzikMesaj & { t: 'yanit' }) => void>();
  private durumSig = '';
  private durumAt = 0;
  private sonDeneme = 0;
  /** tek şarkı açılınca arkasından gelen benzer şarkılar (Spotify'daki otomatik çalma gibi) */
  private radyo: string[] = [];
  private radyoSarkilar: Track[] = [];
  private radyoUzuyor = false;
  private timer = 0;
  private lastSent = '';

  constructor(clientId: string, private oyuncu: { id: string; ad: string }, private send: (m: MuzikMesaj) => void, ortak: OrtakJetonDeposu | null = null) {
    this.auth = new SpotifyAuth(clientId, localStorage, ortak);
    this.api = new SpotifyApi(() => this.auth.access(), () => this.auth.refresh());
    this.web = new WebPlayer(() => this.auth.access(), `Kış Dünyası · ${oyuncu.ad}`);
    try { this.shared = JSON.parse(localStorage.getItem(K_ORTAK) ?? 'null'); } catch { this.shared = null; }
  }

  get loggedIn() { return this.auth.loggedIn; }
  /** misafir: kendi Spotify'ım yok ama bağlı biri oyunda */
  get guest() { return !this.loggedIn && !!this.host && Date.now() - this.host.seen < 45_000; }
  /** arayüz bir şey gösterebilir mi */
  get ready() { return this.loggedIn || this.guest; }
  get canBrowserPlay() { return sdkSupported(); }

  /** sitedeki çalarda şarkı değişince hemen yenile (çok sık gelirse birleştir) */
  private durumT = 0;
  private cicekBagla() {
    this.web.onReady = () => this.onChange();
    this.web.onError = (m) => this.fail(m);
    this.web.onState = () => { clearTimeout(this.durumT); this.durumT = window.setTimeout(() => void this.poll(), 300); };
  }

  async init() {
    await this.auth.handleRedirect().catch(() => false);
    await this.auth.yukle();
    if (!this.auth.loggedIn) { this.onChange(); return; }
    setTimeout(() => void listeleriTara(this.api), 4000); // otomatik çalma için listeleri arkada tara
    try {
      this.me = await this.api.me();
      // Spotify artık /me'de "premium" bilgisini vermeyebiliyor: masaüstünde çaları her zaman aç,
      // Premium yoksa çalar kendisi "account_error" verir.
      if (sdkSupported() && !this.web.started) {
        this.cicekBagla();
        void this.web.start(0.5);
      }
    } catch (e) { this.fail(e); }
    await this.poll();
  }

  login() { return this.auth.login(); }
  logout() { this.web.stop(); this.auth.logout(true); this.me = null; this.state = null; this.onChange(); }

  /** çalma durumunu yenile; açıkken sık, kapalıyken seyrek */
  async poll() {
    clearTimeout(this.timer);
    if (!this.auth.loggedIn) return;
    try {
      this.state = await this.api.state();
      this.error = '';
      this.announce();
      this.durumGonder();
      void this.radyoyuUzat();
    } catch (e) { this.fail(e); }
    this.onChange();
    this.timer = window.setTimeout(() => void this.poll(), this.state?.playing ? 3000 : 8000);
  }

  /** şu anki çalma konumu (son okumadan bu yana geçen süre eklenir) */
  progress(): number {
    const s = this.state;
    if (!s?.track) return 0;
    return Math.min(s.track.ms, s.progress + (s.playing ? Date.now() - s.at : 0));
  }

  // ---------- düğmeler ----------
  /** Hiçbir cihaz çalmıyorsa tarayıcıdaki çalara geçer */
  private async device(): Promise<string | undefined> {
    if (this.state?.device?.active) return undefined;
    if (this.web.deviceId) return this.web.deviceId;
    // masaüstünde site kendisi çalar: çalar daha bağlanıyorsa onu bekle
    if (sdkSupported()) {
      if (!this.web.started) { this.cicekBagla(); void this.web.start(0.5); }
      const id = await this.web.hazir();
      if (id) return id;
    }
    const d = await this.api.devices();
    const pick = d.find((x) => x.active) ?? d[0];
    if (!pick) throw new SpotifyError(404, sdkSupported() ? 'Sitedeki çalar açılamadı, sayfayı yenileyip tekrar dene' : 'Telefonda site müziği kendisi çalamıyor: bilgisayarda oyunu ya da Spotify uygulamasını aç');
    return pick.id;
  }
  private async act(f: () => Promise<unknown>) {
    this.web.unlock();
    try { await f(); this.error = ''; } catch (e) { this.fail(e); }
    // Spotify yeni durumu biraz geç bildirebiliyor: hemen ve biraz sonra yine bak
    setTimeout(() => void this.poll(), 350);
    setTimeout(() => void this.poll(), 1500);
  }
  /** misafirken isteği ev sahibine yolla; yanıt gerekmiyorsa beklemez */
  private uzak(ne: Istek, x: { q?: string; uri?: string; ctx?: string; v?: number } = {}, yanit = false): Promise<MuzikMesaj & { t: 'yanit' }> {
    const h = this.host!;
    const rid = Math.random().toString(36).slice(2, 10);
    this.send({ t: 'istek', from: this.oyuncu.id, ad: this.oyuncu.ad, to: h.id, rid, ne, ...x });
    if (!yanit) return Promise.resolve({ t: 'yanit', from: h.id, ad: h.ad, to: this.oyuncu.id, rid });
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.bekleyen.delete(rid); rej(new Error(`${h.ad} cevap vermedi`)); }, 8000);
      this.bekleyen.set(rid, (m) => { clearTimeout(t); this.bekleyen.delete(rid); if (m.hata) rej(new Error(m.hata)); else res(m); });
    });
  }

  // ---------- arayüzün kullandığı, iki kipte de çalışan işlemler ----------
  async search(q: string): Promise<Track[]> { return this.guest ? (await this.uzak('ara', { q }, true)).tracks ?? [] : this.api.search(q); }
  async playlistsList(): Promise<Playlist[]> { return this.guest ? (await this.uzak('listeler', {}, true)).playlists ?? [] : this.api.playlists(); }
  async playlistTracks(id: string): Promise<Track[]> { return this.guest ? (await this.uzak('liste', { uri: id }, true)).tracks ?? [] : this.api.playlistTracks(id); }
  async upcoming(): Promise<Track[]> { return this.guest ? (await this.uzak('sira', {}, true)).tracks ?? [] : this.api.upcoming(); }
  async createPlaylist(name: string) { if (this.guest) await this.uzak('liste-yap', { q: name }, true); else await this.api.createPlaylist(name); }

  toggle() { if (this.guest) return this.uzak('dur'); return this.act(async () => (this.state?.playing ? this.api.pause() : this.api.play({ deviceId: await this.device() }))); }
  next() { if (this.guest) return this.uzak('ileri'); return this.act(() => this.api.next()); }
  previous() { if (this.guest) return this.uzak('geri'); return this.act(() => (this.progress() > 3000 ? this.api.seek(0) : this.api.previous())); }
  seek(ms: number) { if (this.state) { this.state.progress = ms; this.state.at = Date.now(); } if (this.guest) return this.uzak('seek', { v: ms }); return this.act(() => this.api.seek(ms)); }
  shuffle() { if (this.guest) return this.uzak('karisik'); return this.act(() => this.api.shuffle(!this.state?.shuffle)); }
  repeat() {
    if (this.guest) return this.uzak('tekrar');
    const n = { off: 'context', context: 'track', track: 'off' } as const;
    return this.act(() => this.api.repeat(n[this.state?.repeat ?? 'off']));
  }
  /** ses: tarayıcıda çalıyorsa çalarınki, değilse cihazınki (telefonlarda Spotify izin vermeyebilir) */
  async volume(pct: number) {
    if (this.guest) { if (this.state?.device) this.state.device.volume = pct; await this.uzak('ses', { v: pct }); return; }
    if (this.state?.device && this.state.device.id === this.web.deviceId) { await this.web.setVolume(pct / 100); this.state.device.volume = pct; return; }
    if (this.state?.device) this.state.device.volume = pct;
    return this.act(() => this.api.volume(pct));
  }
  playTrack(t: Track, context?: string) {
    if (this.guest) return this.uzak('cal', { uri: t.uri, ctx: context });
    return this.act(async () => {
      const deviceId = await this.device();
      if (context) { this.radyo = []; return this.api.play({ context, offset: t.uri, deviceId }); }
      const benzer = await radyoTopla(this.api, t).catch(() => []);
      this.radyo = [t.uri, ...benzer.map((x) => x.uri)];
      this.radyoSarkilar = [t, ...benzer];
      return this.api.play({ uris: this.radyo, deviceId });
    });
  }

  /** radyo bitmek üzereyse çalan şarkıdan yola çıkıp sıraya yenilerini ekle */
  private async radyoyuUzat() {
    const s = this.state;
    if (!this.radyo.length || this.radyoUzuyor || !s?.track || s.context) return;
    const i = this.radyo.indexOf(s.track.uri);
    if (i < 0) { this.radyo = []; return; } // başka bir şey açıldı
    if (i < this.radyo.length - 3) return;
    this.radyoUzuyor = true;
    try {
      // sıradakilerin sanatçıları da sayılsın: aynı sanatçı üst üste gelmesin
      const yeni = (await radyoTopla(this.api, s.track, 12, 3000, this.radyoSarkilar.slice(-12))).filter((t) => !this.radyo.includes(t.uri));
      for (const t of yeni) { await this.api.queue(t.uri); this.radyo.push(t.uri); this.radyoSarkilar.push(t); }
    } catch { /* sonra yine dener */ } finally { this.radyoUzuyor = false; }
  }
  playPlaylist(p: Playlist) { if (this.guest) return this.uzak('liste-cal', { ctx: p.uri }); return this.act(async () => this.api.play({ context: p.uri, deviceId: await this.device() })); }
  /** sıraya ekle; hiçbir şey çalmıyorsa (sıra yok) şarkıyı doğrudan sitedeki çalarda başlat */
  queue(t: Track) {
    if (this.guest) return this.uzak('kuyruk', { uri: t.uri });
    return this.act(async () => {
      if (!this.state?.device?.active) { await this.playTrack(t); return; }
      return this.api.queue(t.uri);
    });
  }
  async devices(): Promise<Device[]> { try { return await this.api.devices(); } catch (e) { this.fail(e); return []; } }
  transfer(d: Device) { return this.act(() => this.api.transfer(d.id, true)); }

  // ---------- ortak liste ----------
  async createShared(name: string) {
    if (this.guest) { try { await this.uzak('ortak-yap', { q: name }, true); } catch (e) { this.fail(e); } return; }
    try {
      const p = await this.api.createPlaylist(name, true, 'Kış Dünyası ortak listemiz');
      this.setShared({ id: p.id, uri: p.uri, name: p.name, from: this.oyuncu.id });
      this.send({ t: 'liste', from: this.oyuncu.id, ad: this.oyuncu.ad, id: p.id, uri: p.uri, name: p.name });
    } catch (e) { this.fail(e); }
  }
  async joinShared() {
    const i = this.invite;
    if (!i) return;
    try {
      await this.api.follow(i.uri);
      this.setShared({ id: i.id, uri: i.uri, name: i.name, from: i.from });
      this.invite = null;
    } catch (e) { this.fail(e); }
    this.onChange();
  }
  async addToShared(t: Track) {
    if (!this.shared) return;
    if (this.guest) { await this.uzak('ortak-ekle', { uri: t.uri }); return; }
    try { await this.api.addToPlaylist(this.shared.id, [t.uri]); this.error = ''; } catch (e) { this.fail(e); }
    this.onChange();
  }
  async sharedTracks(): Promise<Track[]> {
    if (!this.shared) return [];
    if (this.guest) return (await this.uzak('ortak', {}, true)).tracks ?? [];
    return this.api.playlistTracks(this.shared.id);
  }
  private setShared(s: Muzik['shared']) {
    this.shared = s;
    localStorage.setItem(K_ORTAK, JSON.stringify(s));
    this.onChange();
  }
  /** ev sahibiysem çalanı herkese duyur (değişince ya da 15 sn'de bir) */
  durumGonder(zorla = false) {
    if (!this.loggedIn) return;
    const s = this.state;
    const sig = `${s?.track?.uri}|${s?.playing}|${s?.shuffle}|${s?.repeat}|${s?.device?.volume}|${this.shared?.id}|${Math.round((s?.progress ?? 0) / 10000)}`;
    if (!zorla && sig === this.durumSig && Date.now() - this.durumAt < 15000) return;
    this.durumSig = sig;
    this.durumAt = Date.now();
    this.send({ t: 'durum', from: this.oyuncu.id, ad: this.oyuncu.ad, s, shared: this.shared });
  }

  /** misafirin isteğini kendi Spotify'ımla yap */
  private async isteYanit(m: MuzikMesaj & { t: 'istek' }) {
    if (!this.loggedIn || m.to !== this.oyuncu.id) return;
    const yanit = (x: { tracks?: Track[]; playlists?: Playlist[]; hata?: string } = {}) => this.send({ t: 'yanit', from: this.oyuncu.id, ad: this.oyuncu.ad, to: m.from, rid: m.rid, ...x });
    try {
      switch (m.ne) {
        case 'ara': return yanit({ tracks: await this.api.search(String(m.q ?? '')) });
        case 'listeler': return yanit({ playlists: await this.api.playlists() });
        case 'liste': return yanit({ tracks: await this.api.playlistTracks(String(m.uri)) });
        case 'sira': return yanit({ tracks: await this.api.upcoming() });
        case 'ortak': return yanit({ tracks: await this.sharedTracks() });
        case 'liste-yap': await this.api.createPlaylist(String(m.q ?? 'Yeni liste')); return yanit();
        case 'ortak-yap': await this.createShared(String(m.q ?? 'Ortak liste')); return yanit();
        case 'cal': if (m.uri) await this.playTrack({ uri: m.uri, id: m.uri.split(':').pop() ?? '', name: '', artists: '', album: '', image: '', ms: 0 }, m.ctx); break;
        case 'liste-cal': if (m.ctx) await this.playPlaylist({ uri: m.ctx } as Playlist); break;
        case 'kuyruk': if (m.uri) await this.queue({ uri: m.uri } as Track); break;
        case 'ortak-ekle': if (m.uri) await this.addToShared({ uri: m.uri } as Track); break;
        case 'dur': await this.toggle(); break;
        case 'ileri': await this.next(); break;
        case 'geri': await this.previous(); break;
        case 'seek': await this.seek(Number(m.v ?? 0)); break;
        case 'ses': await this.volume(Number(m.v ?? 50)); break;
        case 'karisik': await this.shuffle(); break;
        case 'tekrar': await this.repeat(); break;
      }
    } catch (e) { return yanit({ hata: String((e as Error)?.message ?? e) }); }
    setTimeout(() => this.durumGonder(true), 600);
  }

  /** yeni gelen oyuncu ortak listeyi öğrensin */
  announceShared() {
    this.durumGonder(true);
    const s = this.shared;
    if (s) this.send({ t: 'liste', from: this.oyuncu.id, ad: this.oyuncu.ad, id: s.id, uri: s.uri, name: s.name });
  }

  // ---------- birlikte dinle ----------
  setTogether(on: boolean) {
    this.together = on;
    localStorage.setItem(K_BIRLIKTE, on ? '1' : '0');
    this.lastSent = '';
    if (on) { this.announce(); void this.followPartner(); }
    this.onChange();
  }
  private announce() {
    const s = this.state;
    if (!this.together || !s?.track) return;
    const sig = `${s.track.uri}|${s.playing}|${Math.round(s.progress / 5000)}`;
    if (sig === this.lastSent) return;
    this.lastSent = sig;
    this.send({ t: 'calan', from: this.oyuncu.id, ad: this.oyuncu.ad, uri: s.track.uri, pos: s.progress, at: s.at, playing: s.playing });
  }
  private async followPartner() {
    const p = this.partner;
    if (!this.together || !p || !this.auth.loggedIn) return;
    const what = needsSync(p, this.state);
    if (!what) return;
    this.lastSent = `${p.uri}|${p.playing}|${Math.round((p.pos + Date.now() - p.at) / 5000)}`; // geri yankı olmasın
    await this.act(async () => {
      if (what === 'pause') return this.api.pause();
      if (what === 'seek') return this.api.seek(p.pos + Date.now() - p.at);
      return this.api.play({ uris: [p.uri], positionMs: p.pos + Date.now() - p.at, deviceId: await this.device() });
    });
  }

  /** oyun kanalından gelen müzik mesajı */
  receive(m: MuzikMesaj) {
    if (m.from === this.oyuncu.id) return;
    if (m.t === 'durum') {
      if (this.loggedIn) return;
      // öbürü az önce bağlandıysa jeton Supabase'dedir: ben de doğrudan bağlanayım
      if (Date.now() - this.sonDeneme > 60_000) { this.sonDeneme = Date.now(); void this.auth.yukle().then(() => { if (this.loggedIn) void this.init(); }); }
      this.host = { id: m.from, ad: m.ad, seen: Date.now() };
      this.state = m.s ? { ...m.s, at: Date.now() } : null;
      this.shared = m.shared;
      this.onChange();
      return;
    }
    if (m.t === 'istek') { void this.isteYanit(m); return; }
    if (m.t === 'yanit') { if (m.to === this.oyuncu.id) this.bekleyen.get(m.rid)?.(m); return; }
    if (m.t === 'liste') {
      if (!this.loggedIn) return; // misafir ortak listeyi ev sahibinin durumundan görür
      if (this.shared?.id === m.id) return;
      this.invite = m;
      this.onChange();
    } else {
      if (!this.loggedIn) return;
      this.partner = m;
      this.onChange();
      void this.followPartner();
    }
  }

  private fail(e: unknown) {
    const s = e instanceof SpotifyError ? e : null;
    this.error = !s ? String((e as Error)?.message ?? e)
      : s.status === 401 ? 'Spotify oturumu bitti, yeniden bağlan'
      : s.status === 403 ? (s.reason === 'PREMIUM_REQUIRED' ? 'Bunun için Spotify Premium gerekiyor' : 'Spotify buna izin vermedi (uygulamaya ekli kullanıcı mısın?)')
      : s.status === 404 ? (s.reason.includes('Açık') ? s.reason : 'Açık Spotify yok: telefonda ya da bilgisayarda Spotify\'ı aç')
      : s.reason;
    this.onChange();
  }
}
