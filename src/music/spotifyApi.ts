// Spotify Web API (Kişisel/Personal kademe, Şubat 2026 sonrası uç noktaları):
//   arama en fazla 10 sonuç; liste oluşturma POST /me/playlists; liste öğeleri /playlists/{id}/items;
//   listeyi takip etmek PUT /me/library. Çalma kontrolü Premium ister.

export interface Track { uri: string; id: string; name: string; artists: string; album: string; image: string; ms: number; artistIds?: string[] }
export interface Playlist { id: string; uri: string; name: string; image: string; owner: string; ownerId: string; collaborative: boolean; count: number }
export interface Device { id: string; name: string; type: string; active: boolean; volume: number | null; canVolume: boolean }
export interface PlayState { track: Track | null; playing: boolean; progress: number; at: number; shuffle: boolean; repeat: 'off' | 'track' | 'context'; device: Device | null; context: string | null }

type Json = Record<string, unknown>;
const img = (images: unknown, i = 0): string => (Array.isArray(images) && images.length ? String((images[Math.min(i, images.length - 1)] as Json).url ?? '') : '');

export function toTrack(t: Json | null | undefined): Track | null {
  if (!t || t.type === 'episode' && !t.album) return null;
  const album = (t.album ?? {}) as Json;
  return {
    uri: String(t.uri), id: String(t.id), name: String(t.name ?? ''),
    artists: Array.isArray(t.artists) ? (t.artists as Json[]).map((a) => a.name).join(', ') : '',
    album: String(album.name ?? ''), image: img(album.images, 1), ms: Number(t.duration_ms ?? 0),
    artistIds: Array.isArray(t.artists) ? (t.artists as Json[]).map((a) => String(a.id ?? '')).filter(Boolean) : [],
  };
}

export function toPlaylist(p: Json): Playlist {
  const owner = (p.owner ?? {}) as Json;
  const items = (p.items ?? p.tracks ?? {}) as Json;
  return {
    id: String(p.id), uri: String(p.uri), name: String(p.name ?? ''), image: img(p.images),
    owner: String(owner.display_name ?? owner.id ?? ''), ownerId: String(owner.id ?? ''),
    collaborative: !!p.collaborative, count: Number(items.total ?? 0),
  };
}

export function toDevice(d: Json): Device {
  return { id: String(d.id), name: String(d.name), type: String(d.type), active: !!d.is_active, volume: d.volume_percent == null ? null : Number(d.volume_percent), canVolume: d.supports_volume !== false };
}

export class SpotifyError extends Error {
  constructor(public status: number, public reason: string) { super(`${status} ${reason}`); }
}

export class SpotifyApi {
  constructor(private token: () => Promise<string | null>, private refresh: () => Promise<unknown>, private base = 'https://api.spotify.com/v1') {}

  async call<T = Json>(method: string, path: string, body?: unknown, retried = false): Promise<T | null> {
    const t = await this.token();
    if (!t) throw new SpotifyError(401, 'giriş yok');
    const r = await fetch(this.base + path, {
      method,
      headers: { Authorization: `Bearer ${t}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401 && !retried) { await this.refresh(); return this.call<T>(method, path, body, true); }
    if (r.status === 429 && !retried) {
      const wait = Math.min(10, Number(r.headers.get('Retry-After') ?? 1)) * 1000;
      await new Promise((res) => setTimeout(res, wait));
      return this.call<T>(method, path, body, true);
    }
    if (r.status === 204 || r.status === 202) return null;
    const text = await r.text();
    // ileri/geri gibi uçlar bazen 200 ile düz yazı (JSON olmayan) döndürüyor: hata sayma
    let j: Json | null = null;
    if (text) try { j = JSON.parse(text) as Json; } catch { j = null; }
    if (!r.ok) {
      const e = (j?.error ?? {}) as Json;
      throw new SpotifyError(r.status, String(e.reason ?? e.message ?? r.statusText));
    }
    return j as T;
  }

  // ---------- kullanıcı ----------
  async me() {
    const j = await this.call('GET', '/me');
    return { id: String(j?.id ?? ''), name: String(j?.display_name ?? j?.id ?? ''), premium: j?.product === 'premium' };
  }

  // ---------- arama ----------
  async search(q: string, limit = 10): Promise<Track[]> {
    if (!q.trim()) return [];
    const j = await this.call('GET', `/search?${new URLSearchParams({ q, type: 'track', limit: String(Math.min(10, limit)) })}`);
    return (((j?.tracks as Json)?.items ?? []) as Json[]).map(toTrack).filter((t): t is Track => !!t);
  }

  // ---------- çalma ----------
  async state(): Promise<PlayState | null> {
    const j = await this.call('GET', '/me/player?additional_types=track');
    if (!j) return null;
    return {
      track: toTrack(j.item as Json), playing: !!j.is_playing, progress: Number(j.progress_ms ?? 0), at: Date.now(),
      shuffle: !!j.shuffle_state, repeat: (j.repeat_state as PlayState['repeat']) ?? 'off',
      device: j.device ? toDevice(j.device as Json) : null, context: ((j.context as Json | null)?.uri as string) ?? null,
    };
  }
  async devices(): Promise<Device[]> {
    const j = await this.call('GET', '/me/player/devices');
    return ((j?.devices ?? []) as Json[]).map(toDevice);
  }
  transfer(deviceId: string, play = true) { return this.call('PUT', '/me/player', { device_ids: [deviceId], play }); }
  /** uris: şarkılar; ya da context: liste/albüm + offset (sıra ya da şarkı uri'si) */
  play(o: { uris?: string[]; context?: string; offset?: number | string; positionMs?: number; deviceId?: string } = {}) {
    const body: Json = {};
    if (o.uris) body.uris = o.uris;
    if (o.context) body.context_uri = o.context;
    if (o.offset !== undefined) body.offset = typeof o.offset === 'number' ? { position: o.offset } : { uri: o.offset };
    if (o.positionMs) body.position_ms = Math.round(o.positionMs);
    return this.call('PUT', `/me/player/play${o.deviceId ? `?device_id=${o.deviceId}` : ''}`, Object.keys(body).length ? body : undefined);
  }
  pause() { return this.call('PUT', '/me/player/pause'); }
  next() { return this.call('POST', '/me/player/next'); }
  previous() { return this.call('POST', '/me/player/previous'); }
  seek(ms: number) { return this.call('PUT', `/me/player/seek?position_ms=${Math.max(0, Math.round(ms))}`); }
  volume(pct: number) { return this.call('PUT', `/me/player/volume?volume_percent=${Math.max(0, Math.min(100, Math.round(pct)))}`); }
  shuffle(on: boolean) { return this.call('PUT', `/me/player/shuffle?state=${on}`); }
  repeat(mode: PlayState['repeat']) { return this.call('PUT', `/me/player/repeat?state=${mode}`); }
  queue(uri: string) { return this.call('POST', `/me/player/queue?uri=${encodeURIComponent(uri)}`); }
  async upcoming(): Promise<Track[]> {
    const j = await this.call('GET', '/me/player/queue');
    const simdi = toTrack(j?.currently_playing as Json);
    // Spotify sıra boşken şu an çalanı tekrar tekrar gösteriyor: onları ve art arda aynıları at
    const out: Track[] = [];
    for (const t of ((j?.queue ?? []) as Json[]).map(toTrack)) {
      if (!t || t.uri === simdi?.uri || t.uri === out[out.length - 1]?.uri) continue;
      out.push(t);
    }
    return out.slice(0, 30);
  }

  // ---------- otomatik çalma için ----------
  async track(id: string): Promise<Track | null> { return toTrack(await this.call('GET', `/tracks/${id}`)); }
  async artistGenres(id: string): Promise<string[]> {
    const j = await this.call('GET', `/artists/${id}`);
    return Array.isArray(j?.genres) ? (j!.genres as string[]) : [];
  }
  async artistAlbums(id: string): Promise<{ id: string; image: string }[]> {
    const j = await this.call('GET', `/artists/${id}/albums?include_groups=album,single&limit=10`);
    return ((j?.items ?? []) as Json[]).map((a) => ({ id: String(a.id), image: img(a.images, 1) }));
  }
  async albumTracks(id: string, image = ''): Promise<Track[]> {
    const j = await this.call('GET', `/albums/${id}/tracks?limit=20`);
    return ((j?.items ?? []) as Json[]).map((t) => toTrack({ ...t, album: { name: '', images: image ? [{ url: image }, { url: image }] : [] } })).filter((t): t is Track => !!t);
  }
  async recentlyPlayed(): Promise<Track[]> {
    const j = await this.call('GET', '/me/player/recently-played?limit=50');
    return ((j?.items ?? []) as Json[]).map((it) => toTrack(it.track as Json)).filter((t): t is Track => !!t);
  }
  async topTracks(): Promise<Track[]> {
    const j = await this.call('GET', '/me/top/tracks?limit=50&time_range=short_term');
    return ((j?.items ?? []) as Json[]).map(toTrack).filter((t): t is Track => !!t);
  }
  async savedTracks(): Promise<Track[]> {
    const j = await this.call('GET', '/me/tracks?limit=50');
    return ((j?.items ?? []) as Json[]).map((it) => toTrack(it.track as Json)).filter((t): t is Track => !!t);
  }

  // ---------- listeler ----------
  async playlists(): Promise<Playlist[]> {
    const out: Playlist[] = [];
    let path: string | null = '/me/playlists?limit=50';
    while (path && out.length < 200) {
      const j: Json | null = await this.call('GET', path);
      out.push(...((j?.items ?? []) as Json[]).filter(Boolean).map(toPlaylist));
      path = typeof j?.next === 'string' ? j.next.replace(this.base, '') : null;
    }
    return out;
  }
  async playlist(id: string): Promise<Playlist> { return toPlaylist((await this.call('GET', `/playlists/${id}`))!); }
  async playlistTracks(id: string, max = 500): Promise<Track[]> {
    const out: Track[] = [];
    let path: string | null = `/playlists/${id}/items?limit=50`;
    while (path && out.length < max) {
      const j: Json | null = await this.call('GET', path);
      for (const it of (j?.items ?? []) as Json[]) { const t = toTrack((it.item ?? it.track) as Json); if (t) out.push(t); }
      path = typeof j?.next === 'string' ? j.next.replace(this.base, '') : null;
    }
    return out;
  }
  /** Ortak liste için collaborative: true (Spotify'da ortak listeler gizli olmak zorunda) */
  async createPlaylist(name: string, collaborative = false, description = ''): Promise<Playlist> {
    const j = await this.call('POST', '/me/playlists', { name, public: false, collaborative, description });
    return toPlaylist(j!);
  }
  addToPlaylist(id: string, uris: string[]) { return this.call('POST', `/playlists/${id}/items`, { uris }); }
  removeFromPlaylist(id: string, uris: string[]) { return this.call('DELETE', `/playlists/${id}/items`, { items: uris.map((uri) => ({ uri })) }); }
  /** başkasının listesini kendi kitaplığına ekle (ortak listeye katılmak) */
  follow(uri: string) { return this.call('PUT', `/me/library?uris=${encodeURIComponent(uri)}`); }
}
