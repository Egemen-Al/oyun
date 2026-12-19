import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SpotifyAuth, type Token, type OrtakJetonDeposu } from '../../src/music/spotifyAuth';

class Bellek implements Storage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

/** Supabase'deki tek satırı taklit eder */
function depo(ilk: Token | null) {
  const d = { satir: ilk, yaz: 0 };
  const api: OrtakJetonDeposu = {
    oku: async () => d.satir,
    yaz: async (t, eski) => {
      if (eski !== undefined && d.satir && d.satir.refresh !== eski) return false;
      d.satir = t; d.yaz++; return true;
    },
    sil: async () => { d.satir = null; },
  };
  return { d, api };
}

const tok = (access: string, refresh: string, kalan: number): Token => ({ access, refresh, expires: Date.now() + kalan, scope: 's' });

describe('Spotify jetonu Supabase\'de ortak', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('bu cihazda giriş yoksa ortak jetonla açılır', async () => {
    const { api } = depo(tok('A1', 'R1', 3600_000));
    const a = new SpotifyAuth('id', new Bellek(), api);
    expect(a.loggedIn).toBe(false);
    await a.yukle();
    expect(a.loggedIn).toBe(true);
    expect(await a.access()).toBe('A1');
  });

  it('süresi dolunca önce ortakta yenisi var mı bakar, varsa Spotify\'a gitmez', async () => {
    const yerel = new Bellek();
    yerel.setItem('spotify-token', JSON.stringify(tok('A1', 'R1', -1000)));
    const { d, api } = depo(tok('A2', 'R2', 3600_000));
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const a = new SpotifyAuth('id', yerel, api);
    expect(await a.access()).toBe('A2');
    expect(f).not.toHaveBeenCalled();
    expect(d.yaz).toBe(0);
  });

  it('kimse yenilememişse yeniler ve ortağa yazar', async () => {
    const { d, api } = depo(tok('A1', 'R1', -1000));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ access_token: 'A3', refresh_token: 'R3', expires_in: 3600, scope: 's' }))));
    const a = new SpotifyAuth('id', new Bellek(), api);
    await a.yukle();
    expect(await a.access()).toBe('A3');
    expect(d.satir?.refresh).toBe('R3');
  });

  it('aynı anda öbür cihaz yenilediyse onunkini kullanır', async () => {
    const { d, api } = depo(tok('A1', 'R1', -1000));
    vi.stubGlobal('fetch', vi.fn(async () => {
      d.satir = tok('B2', 'RB', 3600_000); // öbür cihaz araya girdi
      return new Response(JSON.stringify({ access_token: 'A3', refresh_token: 'R3', expires_in: 3600, scope: 's' }));
    }));
    const a = new SpotifyAuth('id', new Bellek(), api);
    await a.yukle();
    expect(await a.access()).toBe('B2');
    expect(d.satir?.refresh).toBe('RB');
  });

  it('girişten sonra jeton ortağa yazılır', async () => {
    const yerel = new Bellek();
    yerel.setItem('spotify-state', 'st'); yerel.setItem('spotify-verifier', 'v');
    vi.stubGlobal('history', { replaceState: () => {} });
    vi.stubGlobal('location', { origin: 'https://x', pathname: '/oyun/' });
    const { d, api } = depo(null);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ access_token: 'A1', refresh_token: 'R1', expires_in: 3600, scope: 's' }))));
    const a = new SpotifyAuth('id', yerel, api);
    expect(await a.handleRedirect(new URL('https://x/oyun/?code=c&state=st'))).toBe(true);
    expect(d.satir?.access).toBe('A1');
  });
});
