// LDraw Resmi Model Arşivi'nden (OMR, CC BY) set arama ve ekleme.
//
//   node tools/lego/omr.mjs katalog            OMR'deki bütün setlerin listesini indirir (kaynak/omr-katalog.json)
//   node tools/lego/omr.mjs ara <kelime...>    katalogda arar: ad, tema, numara, yıl
//   node tools/lego/omr.mjs bilgi <num>        setin OMR sayfası, model dosyası ve parça sayısı
//   node tools/lego/omr.mjs ekle <num> "<Türkçe ad>"
//                                              model dosyasını ve resmini kaynak/setler'e indirir, setler.json'a ekler
//   node tools/lego/omr.mjs istekler           mağazadan istenen setleri (Supabase set_istekleri) ekler; eklenenleri yazar
//   sonra: npm run lego                        bütün setleri oyunun dosyalarına çevirir
//
// Yalnızca OMR'deki setler eklenebilir (parça parça, adım adım model gerekiyor). LEGO'nun kendi talimat
// kitapçıkları (PDF) indirilmez ve sitede barındırılmaz.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMpd, expandModel } from './sets.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SITE = 'https://library.ldraw.org';
const KATALOG = join(ROOT, 'kaynak', 'omr-katalog.json');
const SETLER = join(ROOT, 'tools', 'lego', 'setler.json');
const SETS_DIR = join(ROOT, 'kaynak', 'setler');
const UA = { 'User-Agent': 'kis-dunyasi-set-araci/1.0' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const decode = (s) => s.replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

async function get(url, type = 'text') {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { headers: UA }).catch(() => null);
    if (r?.ok) return type === 'buf' ? Buffer.from(await r.arrayBuffer()) : r.text();
    if (r && r.status === 404) return null;
    await wait(1000 * (i + 1));
  }
  throw new Error('indirilemedi: ' + url);
}

/** Liste sayfasındaki satırlar: { id, num, name, theme, year } */
export function parseListPage(html) {
  const rows = new Map();
  const re = /table\.record\.(\d+)\.column\.(number|name|theme\.name|year)"[\s\S]*?class="fi-ta-col"\s*>([\s\S]*?)<\/a>/g;
  for (let m; (m = re.exec(html));) {
    const id = +m[1];
    const v = decode(m[3].replace(/<[^>]*>/g, ''));
    const row = rows.get(id) ?? { id, num: '', name: '', theme: '', year: 0 };
    if (m[2] === 'number') row.num = v; else if (m[2] === 'name') row.name = v; else if (m[2] === 'theme.name') row.theme = v; else row.year = +v || 0;
    rows.set(id, row);
  }
  return [...rows.values()].filter((r) => r.num);
}

async function katalog() {
  const all = new Map();
  for (let page = 1; page < 200; page++) {
    const rows = parseListPage(await get(`${SITE}/omr/sets?page=${page}`));
    const yeni = rows.filter((r) => !all.has(r.id));
    for (const r of rows) all.set(r.id, r);
    process.stdout.write(`\rsayfa ${page}: ${all.size} set`);
    if (!yeni.length) break;
    await wait(300); // siteyi yormamak için
  }
  const list = [...all.values()].sort((a, b) => a.num.localeCompare(b.num, 'en', { numeric: true }));
  mkdirSync(dirname(KATALOG), { recursive: true });
  writeFileSync(KATALOG, JSON.stringify(list, null, 1));
  writePublic(list);
  console.log(`\n${list.length} set → ${KATALOG}`);
}

/** Mağazadaki arama için küçük liste: [numara, ad, tema, yıl] */
function writePublic(list) {
  writeFileSync(join(ROOT, 'public', 'lego', 'omr-katalog.json'), JSON.stringify(list.map((r) => [r.num, r.name, r.theme, r.year])));
}

const SB_URL = 'https://khoinykohtbsykntrswi.supabase.co';
const SB_KEY = process.env.SUPABASE_KEY ?? 'sb_publishable_urDR9KF7PYE6nXgqHOtheA_jTFT67Ip';

/** Mağazadan istenip henüz eklenmemiş setleri ekle. Eklenen numaraları döndürür. */
async function istekler() {
  const r = await fetch(`${SB_URL}/rest/v1/set_istekleri?select=num,ad&order=created_at`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } });
  if (!r.ok) throw new Error('istekler okunamadı: ' + r.status);
  const have = loadSetler();
  const yeni = (await r.json()).filter((x) => /^\d{1,7}-\d{1,3}$/.test(x.num) && !have[x.num]);
  if (!yeni.length) { console.log('yeni istek yok'); return []; }
  if (!existsSync(KATALOG)) await katalog();
  const eklenen = [];
  for (const x of yeni) {
    const ad = String(x.ad).replace(/[\r\n]/g, ' ').slice(0, 60).trim() || x.num;
    try { await ekle(x.num, ad); eklenen.push(x.num); } catch (e) { console.warn(x.num, 'eklenemedi:', e.message); }
  }
  writeFileSync(join(ROOT, 'eklenen-setler.txt'), eklenen.join(' '));
  return eklenen;
}

function loadKatalog() {
  if (!existsSync(KATALOG)) { console.error('Önce: node tools/lego/omr.mjs katalog'); process.exit(1); }
  return JSON.parse(readFileSync(KATALOG, 'utf8'));
}
const loadSetler = () => JSON.parse(readFileSync(SETLER, 'utf8'));

/** Kelimelerin hepsi ad/tema/numara/yıl içinde geçen setler */
export function search(list, words) {
  const ws = words.map((w) => w.toLocaleLowerCase('en'));
  return list.filter((r) => { const t = `${r.num} ${r.name} ${r.theme} ${r.year}`.toLocaleLowerCase('en'); return ws.every((w) => t.includes(w)); });
}

function ara(words) {
  if (!words.length) { console.error('Ne arayayım? Örnek: ara christmas'); process.exit(1); }
  const have = loadSetler();
  const found = search(loadKatalog(), words);
  for (const r of found.slice(0, 60)) console.log(`${have[r.num] ? '✓' : ' '} ${r.num.padEnd(10)} ${String(r.year || '').padEnd(5)} ${r.name}  (${r.theme})`);
  console.log(`${found.length} sonuç${found.length > 60 ? ', ilk 60' : ''}. ✓: mağazada var.`);
}

/** Setin OMR sayfasından model dosyasının yerini bul */
async function modelOf(num) {
  const r = loadKatalog().find((x) => x.num === num);
  if (!r) throw new Error(`${num} OMR'de yok (katalogu yenilemek için: katalog)`);
  const html = await get(`${SITE}/omr/sets/${r.id}`);
  const ids = [...new Set([...html.matchAll(/media\/omr_models\/(\d+)\//g)].map((m) => m[1]))];
  for (const mid of ids) {
    for (const ext of ['mpd', 'ldr']) {
      const url = `${SITE}/media/omr_models/${mid}/${num}.${ext}`;
      const text = await get(url);
      if (text) return { r, url, text, image: `${SITE}/media/omr_models/${mid}/${num}.png` };
    }
  }
  throw new Error(`${num}: model dosyası bulunamadı (${SITE}/omr/sets/${r.id})`);
}

async function bilgi(num) {
  const m = await modelOf(num);
  const items = expandModel(parseMpd(m.text));
  const steps = new Set(items.map((i) => i.step)).size;
  console.log(`${m.r.num} · ${m.r.name} · ${m.r.theme} · ${m.r.year}`);
  console.log(`sayfa: ${SITE}/omr/sets/${m.r.id}\nmodel: ${m.url}`);
  console.log(`${items.length} parça, ${steps} adım, ~${Math.max(1, Math.round(items.length / 45))} torba`);
}

async function ekle(num, ad) {
  if (!num || !ad) { console.error('Kullanım: ekle <num> "<Türkçe ad>"'); process.exit(1); }
  const m = await modelOf(num);
  mkdirSync(SETS_DIR, { recursive: true });
  writeFileSync(join(SETS_DIR, `${num}.mpd`), m.text);
  const img = await get(m.image, 'buf').catch(() => null);
  if (img) writeFileSync(join(SETS_DIR, `${num}.png`), img);
  const setler = loadSetler();
  setler[num] = ad;
  writeFileSync(SETLER, JSON.stringify(setler, null, 1) + '\n');
  const n = expandModel(parseMpd(m.text)).length;
  console.log(`${num} eklendi: ${ad} (${n} parça${img ? ', resimli' : ', resimsiz'}). Şimdi: npm run lego`);
}

const [cmd, ...args] = process.argv.slice(2);
if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}` || process.argv[1]?.endsWith('omr.mjs')) {
  const run = { katalog: () => katalog(), istekler: () => istekler(), ara: () => ara(args), bilgi: () => bilgi(args[0]), ekle: () => ekle(args[0], args.slice(1).join(' ')) }[cmd];
  if (!run) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 11).join('\n')); }
  else Promise.resolve().then(run).catch((e) => { console.error(e.message); process.exit(1); });
}
