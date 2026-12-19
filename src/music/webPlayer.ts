// Spotify Web Playback SDK: tarayıcının kendisi bir Spotify hoparlörü olur ("Kış Dünyası").
// Premium ister ve telefon/tablet tarayıcılarında çalışmaz; orada telefondaki Spotify uygulaması yönetilir.

interface SdkPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(ev: string, cb: (x: { device_id?: string; message?: string }) => void): void;
  setVolume(v: number): Promise<void>;
  activateElement?(): Promise<void>;
}
declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: { Player: new (o: { name: string; getOAuthToken: (cb: (t: string) => void) => void; volume?: number }) => SdkPlayer };
  }
}

/** Bu tarayıcıda SDK çalışır mı (masaüstü) */
export function sdkSupported(): boolean {
  const ua = navigator.userAgent;
  const mobile = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return !mobile && typeof window.MediaSource !== 'undefined';
}

let loading: Promise<void> | null = null;
function loadSdk(): Promise<void> {
  loading ??= new Promise((res, rej) => {
    if (window.Spotify) return res();
    window.onSpotifyWebPlaybackSDKReady = () => res();
    const s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js';
    s.async = true;
    s.onerror = () => rej(new Error('Spotify çalar yüklenemedi'));
    document.head.appendChild(s);
  });
  return loading;
}

export class WebPlayer {
  deviceId: string | null = null;
  private p: SdkPlayer | null = null;
  onReady: (id: string) => void = () => {};
  onError: (msg: string) => void = () => {};
  /** çalarda bir şey değişti (şarkı geçti, durdu…) */
  onState: () => void = () => {};

  constructor(private token: () => Promise<string | null>, private ad = 'Kış Dünyası') {}

  async start(volume = 0.5): Promise<boolean> {
    if (!sdkSupported()) return false;
    await loadSdk();
    if (!window.Spotify) return false;
    this.p = new window.Spotify.Player({
      name: this.ad,
      volume,
      getOAuthToken: (cb) => { void this.token().then((t) => t && cb(t)); },
    });
    this.p.addListener('player_state_changed', () => this.onState());
    this.p.addListener('ready', ({ device_id }) => { this.deviceId = device_id ?? null; if (device_id) this.onReady(device_id); });
    this.p.addListener('not_ready', () => { this.deviceId = null; });
    for (const ev of ['initialization_error', 'authentication_error', 'account_error', 'playback_error']) {
      this.p.addListener(ev, ({ message }) => this.onError(ev === 'account_error' ? 'Tarayıcıda çalmak için Spotify Premium gerekiyor' : String(message ?? ev)));
    }
    return this.p.connect();
  }

  get started() { return !!this.p; }

  /** çalar hazır olana kadar bekle (en çok ms); hazır değilse null */
  async hazir(ms = 8000): Promise<string | null> {
    const son = Date.now() + ms;
    while (!this.deviceId && this.p && Date.now() < son) await new Promise((r) => setTimeout(r, 200));
    return this.deviceId;
  }

  /** tarayıcılar sesi ancak bir dokunuştan sonra açar */
  unlock() { void this.p?.activateElement?.(); }
  setVolume(v: number) { return this.p?.setVolume(Math.max(0, Math.min(1, v))); }
  stop() { this.p?.disconnect(); this.p = null; this.deviceId = null; }
}
