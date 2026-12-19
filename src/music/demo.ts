// Yalnız geliştirirken: ?muzik=demo ile Spotify'a bağlanmadan arayüzü sahte verilerle göster.
import { Muzik } from './music';
import type { Playlist, Track } from './spotifyApi';
import { mountMusicIsland } from '../ui/musicIsland';

const kapak = (h: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},70%,60%)"/><stop offset="1" stop-color="hsl(${h + 60},70%,35%)"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><circle cx="32" cy="32" r="12" fill="#fff3"/></svg>`)}`;
const sarki = (i: number, name: string, artists: string): Track => ({ uri: `spotify:track:demo${i}`, id: `demo${i}`, name, artists, album: 'Demo', image: kapak(i * 47), ms: 180000 + i * 13000 });
const SARKILAR = [sarki(1, 'Kar Tanesi', 'Kuzey Işıkları'), sarki(2, 'Sıcak Çikolata', 'Şömine'), sarki(3, 'Gece Treni', 'Rüzgâr ve Kar'), sarki(4, 'Buz Pateni', 'Kristal'), sarki(5, 'Kış Masalı', 'Orman Evi')];
const LISTELER: Playlist[] = [
  { id: 'l1', uri: 'spotify:playlist:l1', name: 'Kış Akşamları', image: kapak(200), owner: 'Egemen', ownerId: 'e', collaborative: false, count: 42 },
  { id: 'l2', uri: 'spotify:playlist:l2', name: 'Yolculuk', image: kapak(20), owner: 'Egemen', ownerId: 'e', collaborative: false, count: 18 },
];

export function startDemo() {
  const m = new Muzik('demo', { id: 'ben', ad: 'Egemen' }, () => {});
  Object.defineProperty(m, 'loggedIn', { get: () => true });
  m.me = { id: 'ben', name: 'Egemen', premium: true };
  m.state = { track: SARKILAR[0], playing: true, progress: 42000, at: Date.now(), shuffle: false, repeat: 'off', device: { id: 'd', name: 'Kış Dünyası', type: 'Computer', active: true, volume: 60, canVolume: true }, context: null };
  m.invite = { t: 'liste', from: 'o', ad: 'Tinay', id: 'l3', uri: 'spotify:playlist:l3', name: 'Bizim Şarkılar' };
  let sira = 0;
  const yenile = () => { m.state!.at = Date.now(); m.onChange(); };
  m.poll = async () => { m.onChange(); };
  m.toggle = async () => { const s = m.state!; s.progress = m.progress(); s.playing = !s.playing; yenile(); };
  m.next = async () => { sira = (sira + 1) % SARKILAR.length; Object.assign(m.state!, { track: SARKILAR[sira], progress: 0, playing: true }); yenile(); };
  m.previous = async () => { sira = (sira + SARKILAR.length - 1) % SARKILAR.length; Object.assign(m.state!, { track: SARKILAR[sira], progress: 0, playing: true }); yenile(); };
  m.seek = async (ms) => { m.state!.progress = ms; yenile(); };
  m.shuffle = async () => { m.state!.shuffle = !m.state!.shuffle; yenile(); };
  m.repeat = async () => { const n = { off: 'context', context: 'track', track: 'off' } as const; m.state!.repeat = n[m.state!.repeat]; yenile(); };
  m.volume = async (v) => { m.state!.device!.volume = v; };
  m.playTrack = async (t) => { Object.assign(m.state!, { track: t, progress: 0, playing: true }); yenile(); };
  m.playPlaylist = async () => { Object.assign(m.state!, { track: SARKILAR[2], progress: 0, playing: true }); yenile(); };
  m.queue = async () => {};
  m.devices = async () => [{ id: 'd', name: 'Kış Dünyası (bu tarayıcı)', type: 'Computer', active: true, volume: 60, canVolume: true }, { id: 'p', name: 'Egemen\'in telefonu', type: 'Smartphone', active: false, volume: null, canVolume: false }];
  m.joinShared = async () => { m.shared = { id: 'l3', uri: 'spotify:playlist:l3', name: 'Bizim Şarkılar', from: 'o' }; m.invite = null; m.onChange(); };
  m.addToShared = async () => {};
  m.sharedTracks = async () => SARKILAR.slice(1, 4);
  m.api.search = async (q) => SARKILAR.filter((t) => (t.name + t.artists).toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')));
  m.api.playlists = async () => LISTELER;
  m.api.playlistTracks = async () => SARKILAR;
  const SIRA: Track[] = [];
  m.queue = async (t) => { SIRA.push(t); };
  m.upcoming = async () => [...SIRA, ...SARKILAR.filter((x) => x.uri !== m.state?.track?.uri)];
  return mountMusicIsland(m);
}
