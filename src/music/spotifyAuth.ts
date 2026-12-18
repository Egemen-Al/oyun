// Spotify girişi: "Authorization Code + PKCE" (gizli anahtar gerekmez, tamamen tarayıcıda).
// Spotify geliştirici panelinde Redirect URI olarak sitenin adresi kayıtlı olmalı:
//   https://egemen-al.github.io/oyun/   ve geliştirirken   http://127.0.0.1:5317/oyun/
// (Spotify "localhost"u kabul etmiyor; 127.0.0.1 kullanılmalı.)

export const SCOPES = [
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'streaming', // tarayıcıda çalmak için (Web Playback SDK, Premium)
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-private',
  'playlist-modify-public',
  'user-library-read',
  'user-library-modify', // ortak listeye katılmak (takip etmek) için
];

const AUTH = 'https://accounts.spotify.com/authorize';
const TOKEN = 'https://accounts.spotify.com/api/token';
const K_TOKEN = 'spotify-token', K_VERIFIER = 'spotify-verifier', K_STATE = 'spotify-state';

export interface Token { access: string; refresh: string; expires: number; scope: string }

/** Sitenin kendi adresi (sorgu ve # olmadan); Spotify'a dönüş adresi olarak gider */
export const redirectUri = () => location.origin + location.pathname;

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomString(n = 64): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return b64url(a).slice(0, n);
}

export async function challengeOf(verifier: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(d));
}

export class SpotifyAuth {
  private token: Token | null = null;
  private refreshing: Promise<Token | null> | null = null;

  constructor(private clientId: string, private store: Storage = localStorage) {
    try { this.token = JSON.parse(store.getItem(K_TOKEN) ?? 'null'); } catch { this.token = null; }
  }

  get loggedIn() { return !!this.token; }

  /** Spotify giriş sayfasına git */
  async login() {
    const verifier = randomString(64), state = randomString(16);
    this.store.setItem(K_VERIFIER, verifier);
    this.store.setItem(K_STATE, state);
    const q = new URLSearchParams({
      client_id: this.clientId,
      response_type: 'code',
      redirect_uri: redirectUri(),
      code_challenge_method: 'S256',
      code_challenge: await challengeOf(verifier),
      scope: SCOPES.join(' '),
      state,
    });
    location.assign(`${AUTH}?${q}`);
  }

  /** Spotify'dan dönüşte (?code=…) jetonu al ve adres çubuğunu temizle. Dönüş değilse false. */
  async handleRedirect(url = new URL(location.href)): Promise<boolean> {
    const code = url.searchParams.get('code'), state = url.searchParams.get('state'), err = url.searchParams.get('error');
    if (!code && !err) return false;
    const clean = () => {
      for (const k of ['code', 'state', 'error']) url.searchParams.delete(k);
      history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
    };
    if (err || state !== this.store.getItem(K_STATE)) { clean(); return false; }
    const verifier = this.store.getItem(K_VERIFIER) ?? '';
    const t = await this.request({ grant_type: 'authorization_code', code: code!, redirect_uri: redirectUri(), code_verifier: verifier });
    this.store.removeItem(K_VERIFIER);
    this.store.removeItem(K_STATE);
    clean();
    return !!t;
  }

  /** Geçerli erişim jetonu; süresi dolmak üzereyse yeniler */
  async access(): Promise<string | null> {
    if (!this.token) return null;
    if (Date.now() < this.token.expires - 60_000) return this.token.access;
    return (await this.refresh())?.access ?? null;
  }

  refresh(): Promise<Token | null> {
    if (!this.token) return Promise.resolve(null);
    this.refreshing ??= this.request({ grant_type: 'refresh_token', refresh_token: this.token.refresh }).finally(() => { this.refreshing = null; });
    return this.refreshing;
  }

  logout() {
    this.token = null;
    this.store.removeItem(K_TOKEN);
  }

  private async request(body: Record<string, string>): Promise<Token | null> {
    const r = await fetch(TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.clientId, ...body }),
    }).catch(() => null);
    if (!r || !r.ok) {
      // yenileme jetonu geçersiz: yeniden giriş gerekir
      if (r && body.grant_type === 'refresh_token' && r.status === 400) this.logout();
      return null;
    }
    const j = await r.json() as { access_token: string; refresh_token?: string; expires_in: number; scope: string };
    this.token = { access: j.access_token, refresh: j.refresh_token ?? this.token?.refresh ?? '', expires: Date.now() + j.expires_in * 1000, scope: j.scope };
    this.store.setItem(K_TOKEN, JSON.stringify(this.token));
    return this.token;
  }
}
