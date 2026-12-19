import { describe, it, expect, vi, afterEach } from 'vitest';
import { SpotifyApi, SpotifyError } from '../../src/music/spotifyApi';

const api = () => new SpotifyApi(async () => 't', async () => {});
afterEach(() => vi.unstubAllGlobals());

describe('Spotify yanıtları', () => {
  it('başarılı ama JSON olmayan yanıt (ileri/geri) hata sayılmaz', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('VvTt9VMt4J', { status: 200 })));
    await expect(api().next()).resolves.toBeNull();
  });
  it('hata yanıtı JSON değilse yine okunur bir hata verir', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Bad gateway', { status: 502, statusText: 'Bad Gateway' })));
    await expect(api().next()).rejects.toBeInstanceOf(SpotifyError);
  });
});
