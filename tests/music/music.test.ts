import { describe, it, expect } from 'vitest';
import { needsSync } from '../../src/music/music';
import { challengeOf } from '../../src/music/spotifyAuth';
import { toTrack, toPlaylist } from '../../src/music/spotifyApi';

const tr = (uri: string) => ({ uri, id: 'x', name: 'n', artists: 'a', album: 'b', image: '', ms: 200000 });
const st = (uri: string, progress: number, playing = true, at = 1000) => ({ track: tr(uri), playing, progress, at, shuffle: false, repeat: 'off' as const, device: null, context: null });

describe('birlikte dinle', () => {
  it('farklı şarkı çalıyorsa çal', () => {
    expect(needsSync({ uri: 'a', pos: 0, at: 1000, playing: true }, st('b', 0), 1000)).toBe('play');
  });
  it('aynı şarkı, 4 sn içinde: dokunma', () => {
    expect(needsSync({ uri: 'a', pos: 10000, at: 1000, playing: true }, st('a', 12000), 1000)).toBeNull();
  });
  it('aynı şarkı, çok kaymış: ilerlet', () => {
    expect(needsSync({ uri: 'a', pos: 10000, at: 1000, playing: true }, st('a', 30000), 1000)).toBe('seek');
  });
  it('öbürü durdurduysa ben de dururum', () => {
    expect(needsSync({ uri: 'a', pos: 0, at: 1000, playing: false }, st('a', 0), 1000)).toBe('pause');
    expect(needsSync({ uri: 'a', pos: 0, at: 1000, playing: false }, st('a', 0, false), 1000)).toBeNull();
  });
  it('geçen süreyi hesaba katar', () => {
    // öbürü 5 sn önce 10. saniyedeydi, ben 15. saniyedeyim (şimdi okundu): uyumlu
    expect(needsSync({ uri: 'a', pos: 10000, at: 0, playing: true }, st('a', 15000, true, 5000), 5000)).toBeNull();
  });
});

describe('Spotify', () => {
  it('PKCE: SHA-256 + base64url (Node crypto ile karşılaştır)', async () => {
    const { createHash } = await import('node:crypto');
    const v = 'abc-DEF_123.xyz~verifier-0123456789-0123456789-0123456789';
    expect(await challengeOf(v)).toBe(createHash('sha256').update(v).digest('base64url'));
  });
  it('şarkı ve liste dönüşümü (yeni "items" alanı da)', () => {
    const t = toTrack({ uri: 'spotify:track:1', id: '1', name: 'Ş', duration_ms: 1000, artists: [{ name: 'A' }, { name: 'B' }], album: { name: 'Al', images: [{ url: 'big' }, { url: 'mid' }] } });
    expect(t).toMatchObject({ name: 'Ş', artists: 'A, B', image: 'mid', ms: 1000 });
    expect(toPlaylist({ id: 'p', uri: 'u', name: 'L', images: [], owner: { id: 'o', display_name: 'O' }, collaborative: true, items: { total: 3 } })).toMatchObject({ count: 3, collaborative: true, owner: 'O' });
  });
});
