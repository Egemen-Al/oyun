// Müzik: Spotify girişini, çalma durumunu, ortak listeyi ve "birlikte dinle"yi tek yerde toplar.
// Arayüz (src/ui/musicIsland.ts) yalnızca bunu kullanır.
import { SpotifyAuth } from './spotifyAuth';
import { SpotifyApi, SpotifyError, type Device, type Playlist, type PlayState, type Track } from './spotifyApi';
import { WebPlayer, sdkSupported } from './webPlayer';

/** Oyun kanalından giden/gelen müzik mesajları */
export type MuzikMesaj =
  | { t: 'liste'; from: string; ad: string; id: string; uri: string; name: string }
  | { t: 'calan'; from: string; ad: string; uri: string; pos: number; at: number; playing: boolean };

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
  onChange: () => void = () => {};
  private timer = 0;
  private lastSent = '';

  constructor(clientId: string, private oyuncu: { id: string; ad: string }, private send: (m: MuzikMesaj) => void) {
    this.auth = new SpotifyAuth(clientId);
    this.api = new SpotifyApi(() => this.auth.access(), () => this.auth.refresh());
    this.web = new WebPlayer(() => this.auth.access());
    try { this.shared = JSON.parse(localStorage.getItem(K_ORTAK) ?? 'null'); } catch { this.shared = null; }
  }

  get loggedIn() { return this.auth.loggedIn; }
  get canBrowserPlay() { return sdkSupported(); }

  async init() {
    await this.auth.handleRedirect().catch(() => false);
    if (!this.auth.loggedIn) { this.onChange(); return; }
    try {
      this.me = await this.api.me();
      if (this.me.premium && sdkSupported()) {
        this.web.onReady = () => this.onChange();
        this.web.onError = (m) => this.fail(m);
        void this.web.start(0.5);
      }
    } catch (e) { this.fail(e); }
    await this.poll();
  }

  login() { return this.auth.login(); }
  logout() { this.web.stop(); this.auth.logout(); this.me = null; this.state = null; this.onChange(); }

  /** çalma durumunu yenile; açıkken sık, kapalıyken seyrek */
  async poll() {
    clearTimeout(this.timer);
    if (!this.auth.loggedIn) return;
    try {
      this.state = await this.api.state();
      this.error = '';
      this.announce();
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
    const d = await this.api.devices();
    const pick = d.find((x) => x.active) ?? d[0];
    if (!pick) throw new SpotifyError(404, 'Açık Spotify yok: telefonda Spotify uygulamasını aç');
    return pick.id;
  }
  private async act(f: () => Promise<unknown>) {
    this.web.unlock();
    try { await f(); this.error = ''; } catch (e) { this.fail(e); }
    setTimeout(() => void this.poll(), 350);
  }
  toggle() { return this.act(async () => (this.state?.playing ? this.api.pause() : this.api.play({ deviceId: await this.device() }))); }
  next() { return this.act(() => this.api.next()); }
  previous() { return this.act(() => (this.progress() > 3000 ? this.api.seek(0) : this.api.previous())); }
  seek(ms: number) { if (this.state) { this.state.progress = ms; this.state.at = Date.now(); } return this.act(() => this.api.seek(ms)); }
  shuffle() { return this.act(() => this.api.shuffle(!this.state?.shuffle)); }
  repeat() {
    const n = { off: 'context', context: 'track', track: 'off' } as const;
    return this.act(() => this.api.repeat(n[this.state?.repeat ?? 'off']));
  }
  /** ses: tarayıcıda çalıyorsa çalarınki, değilse cihazınki (telefonlarda Spotify izin vermeyebilir) */
  async volume(pct: number) {
    if (this.state?.device && this.state.device.id === this.web.deviceId) { await this.web.setVolume(pct / 100); this.state.device.volume = pct; return; }
    if (this.state?.device) this.state.device.volume = pct;
    return this.act(() => this.api.volume(pct));
  }
  playTrack(t: Track, context?: string) {
    return this.act(async () => this.api.play(context ? { context, offset: t.uri, deviceId: await this.device() } : { uris: [t.uri], deviceId: await this.device() }));
  }
  playPlaylist(p: Playlist) { return this.act(async () => this.api.play({ context: p.uri, deviceId: await this.device() })); }
  queue(t: Track) { return this.act(() => this.api.queue(t.uri)); }
  async devices(): Promise<Device[]> { try { return await this.api.devices(); } catch (e) { this.fail(e); return []; } }
  transfer(d: Device) { return this.act(() => this.api.transfer(d.id, true)); }

  // ---------- ortak liste ----------
  async createShared(name: string) {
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
    try { await this.api.addToPlaylist(this.shared.id, [t.uri]); this.error = ''; } catch (e) { this.fail(e); }
    this.onChange();
  }
  sharedTracks() { return this.shared ? this.api.playlistTracks(this.shared.id) : Promise.resolve([]); }
  private setShared(s: Muzik['shared']) {
    this.shared = s;
    localStorage.setItem(K_ORTAK, JSON.stringify(s));
    this.onChange();
  }
  /** yeni gelen oyuncu ortak listeyi öğrensin */
  announceShared() {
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
    if (m.t === 'liste') {
      if (this.shared?.id === m.id) return;
      this.invite = m;
      this.onChange();
    } else {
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
