import { describe, it, expect } from 'vitest';
import { radyoSirala, temelAd } from '../../src/music/radyo';
import type { Track } from '../../src/music/spotifyApi';

const t = (id: string, name: string, artists: string): Track => ({ uri: 'spotify:track:' + id, id, name, artists, album: '', image: '', ms: 1 });
const sabit = () => 0.5;

describe('otomatik çalma (radyo) sırası', () => {
  const seed = t('s', 'Arada Sırada', 'Ajda Pekkan');

  it('çalan şarkıyı ve onun remikslerini koymaz', () => {
    const r = radyoSirala(seed, [
      { t: t('a', 'Arada Sırada - Dance Remix', 'Ajda Pekkan'), puan: 5 },
      { t: t('b', 'Arada Sırada', 'Ajda Pekkan'), puan: 5 },
      { t: t('c', 'Bambaşka Biri', 'Ajda Pekkan'), puan: 1 },
    ], 10, sabit);
    expect(r.map((x) => x.id)).toEqual(['c']);
  });

  it('aynı şarkıyı iki kez koymaz, puanları toplar', () => {
    const r = radyoSirala(seed, [
      { t: t('c', 'Yarı Çıplak', 'Gülben Ergen'), puan: 1 },
      { t: t('c', 'Yarı Çıplak', 'Gülben Ergen'), puan: 3 },
      { t: t('d', 'Arada Bir', 'Tarkan'), puan: 2 },
    ], 10, sabit);
    expect(r.map((x) => x.id)).toEqual(['c', 'd']);
  });

  it('elinden geldikçe aynı sanatçıyı arka arkaya koymaz', () => {
    const r = radyoSirala(seed, [
      { t: t('1', 'A', 'Tarkan'), puan: 9 },
      { t: t('2', 'B', 'Tarkan'), puan: 8 },
      { t: t('3', 'C', 'Sezen Aksu'), puan: 1 },
      { t: t('4', 'D', 'Sezen Aksu'), puan: 1 },
    ], 10, sabit);
    for (let i = 1; i < r.length; i++) expect(r[i].artists).not.toBe(r[i - 1].artists);
    expect(r).toHaveLength(4);
  });

  it('başka bir sanatçıdan en çok 2 şarkı', () => {
    const cok = Array.from({ length: 8 }, (_, i) => ({ t: t('x' + i, 'Şarkı ' + i, 'Tarkan'), puan: 5 }));
    const r = radyoSirala(seed, [...cok, { t: t('y', 'Y', 'Sertab Erener'), puan: 1 }], 20, sabit);
    expect(r.filter((x) => x.artists === 'Tarkan')).toHaveLength(2);
  });

  it('istenen sayıda keser', () => {
    const c = Array.from({ length: 30 }, (_, i) => ({ t: t('k' + i, 'Ş' + i, 'S' + i), puan: 1 }));
    expect(radyoSirala(seed, c, 12, sabit)).toHaveLength(12);
  });

  it('temel ad: parantez ve tire sonrası atılır', () => {
    expect(temelAd('Arada Sırada - Club Mix')).toBe(temelAd('arada sırada (Remastered 2005)'));
  });
});

import { radyoTopla, listeleriTara } from '../../src/music/radyo';
import type { SpotifyApi } from '../../src/music/spotifyApi';

describe('radyo adaylarını toplama', () => {
  it('kaynaklardan biri hata verse de çalışır, listedeki komşular gelir', async () => {
    const seed = { ...t('s', 'Arada Sırada', 'Ajda Pekkan'), artistIds: ['aj'] };
    const komsu = t('k', 'Kim Ne Derse Desin', 'Ajda Pekkan');
    const baska = t('b', 'Bambaşka', 'Sezen Aksu');
    const api = {
      playlists: async () => [{ id: 'p', count: 3 }],
      playlistTracks: async () => [komsu, seed, baska],
      artistGenres: async () => { throw new Error('yok'); },
      search: async () => [],
      artistAlbums: async () => [],
      albumTracks: async () => [],
      recentlyPlayed: async () => [],
      topTracks: async () => [],
      savedTracks: async () => [],
    } as unknown as SpotifyApi;
    await listeleriTara(api);
    const r = await radyoTopla(api, seed, 10, 200);
    expect(r.map((x) => x.id).sort()).toEqual(['b', 'k']);
  });
});

import { dilTahmini, baskinDil } from '../../src/music/radyo';

describe('şarkı dili', () => {
  it('Türkçe harf ya da sözcük varsa tr', () => {
    expect(dilTahmini('Kennedy\'i Ben Vurdum')).toBe('tr');
    expect(dilTahmini('Kör')).toBe('tr');
    expect(dilTahmini('Kardan Adam')).toBe('?');
  });
  it('İngilizce sözcükler varsa en', () => {
    expect(dilTahmini('(When You Gonna) Give It Up to Me')).toBe('en');
    expect(dilTahmini('Shape of You')).toBe('en');
  });
  it('belirsiz şarkıların dili sanatçının öbür şarkılarından çıkar', () => {
    expect(baskinDil(['Kaptan', 'Maraton', 'Kör', 'Keşke'])).toBe('tr');
    expect(baskinDil(['Kaptan'])).toBe('?');
  });
});

describe('radyo: sanatçı sınırları', () => {
  const seed = t('s', 'Irgalamaz Beni', 'Gülşen');
  it('önceki parçanın sanatçısıyla başlamaz, öncekiler sınıra sayılır', () => {
    const gecmis = [t('g1', 'Kayıp Kalp', 'BLOK3'), t('g2', 'Sevmeyi Denemedin', 'BLOK3')];
    const r = radyoSirala(seed, [
      { t: t('b3', 'Başka', 'BLOK3'), puan: 9 },
      { t: t('w', 'Kennedy\'i Ben Vurdum', 'Wegh'), puan: 1 },
    ], 10, sabit, gecmis);
    expect(r.map((x) => x.id)).toEqual(['w']);
  });
  it('çalanın sanatçısı dışında bir sanatçıdan en çok 2 şarkı', () => {
    const c = Array.from({ length: 5 }, (_, i) => ({ t: t('b' + i, 'B' + i, 'BLOK3'), puan: 5 }));
    const g = Array.from({ length: 5 }, (_, i) => ({ t: t('g' + i, 'G' + i, 'Gülşen'), puan: 5 }));
    const r = radyoSirala(seed, [...c, ...g, { t: t('x', 'X', 'Sıla'), puan: 1 }, { t: t('y', 'Y', 'Tarkan'), puan: 1 }], 20, sabit);
    expect(r.filter((x) => x.artists === 'BLOK3')).toHaveLength(2);
    expect(r.filter((x) => x.artists === 'Gülşen')).toHaveLength(3);
  });
});
