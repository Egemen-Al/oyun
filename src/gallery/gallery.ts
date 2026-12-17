// Claude'un çizdiği dokular için onay galerisi. Dokular atlas'tan kesilir (tek indirme).
import { resolveBlock } from '../world/blocks';
import type { AtlasJson } from '../world/mesher';
import './gallery.css';

type Approval = { by: string; approved: boolean; note: string };
const BASE = import.meta.env.BASE_URL;
const KEY = 'kis-galeri-notlar';
const PER_PAGE = 20;

const root = document.getElementById('galeri')!;
root.innerHTML = '<p class="bilgi">Yükleniyor…</p>';

const [atlas, approvals, region, img] = await Promise.all([
  fetch(BASE + 'textures/atlas.json' + '?v=' + __VERI__).then((r) => r.json() as Promise<AtlasJson>),
  fetch(BASE + 'textures/approvals.json' + '?v=' + __VERI__).then((r) => r.json() as Promise<Record<string, Approval>>),
  fetch(BASE + 'world/region.json' + '?v=' + __VERI__).then((r) => r.json() as Promise<{ palette: string[] }>),
  new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = BASE + 'textures/atlas.png?v=' + __VERI__; }),
]);

// hangi doku hangi bloklarda kullanılıyor
const usedBy = new Map<string, Set<string>>();
for (const entry of region.palette) {
  const b = resolveBlock(entry);
  if (b.shape === 'none') continue;
  const name = entry.split('|')[0].replace('minecraft:', '').replace(/_/g, ' ');
  for (const t of new Set([b.tex.top, b.tex.side, b.tex.bottom])) {
    if (!usedBy.has(t)) usedBy.set(t, new Set());
    usedBy.get(t)!.add(name);
  }
}

const saved: Record<string, Approval> = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } })();
const state: Record<string, Approval> = {};
for (const [k, v] of Object.entries(approvals)) if (k.startsWith('c/')) state[k] = { ...v, ...saved[k] };
const names = Object.keys(state).filter((k) => atlas.tiles[k] && usedBy.has(k)).sort((a, b) => (usedBy.get(b)?.size ?? 0) - (usedBy.get(a)?.size ?? 0) || a.localeCompare(b));
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* yok say */ } };

const tileCache = new Map<string, string>();
function tileUrl(name: string): string {
  if (tileCache.has(name)) return tileCache.get(name)!;
  const t = atlas.tiles[name] ?? atlas.tiles['eksik'];
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(img, t[0] * atlas.width, t[1] * atlas.height, 16, 16, 0, 0, 16, 16);
  const url = c.toDataURL();
  tileCache.set(name, url);
  return url;
}

const SNOW = 'e/grass_block/grass_block_top', SPRUCE = Object.keys(atlas.tiles).find((k) => k.startsWith('e/') && k.includes('spruce_leaves')) ?? SNOW;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

let page = 0;
function render() {
  const pages = Math.ceil(names.length / PER_PAGE);
  const done = names.filter((n) => state[n].approved).length;
  const slice = names.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
  root.innerHTML = `
    <header>
      <h1>Doku onay galerisi</h1>
      <p>Senin pack'inde olmayan blokları ben çizdim. Beğendiğini onayla, beğenmediğine not yaz. Bitince en alttaki düğmeyle notları kopyalayıp bana yapıştır.</p>
      <p class="ilerleme"><b>${done}</b> / ${names.length} onaylı</p>
    </header>
    <div class="kartlar">${slice.map((n) => {
      const u = tileUrl(n), used = [...(usedBy.get(n) ?? [])];
      const s = state[n];
      return `<article class="kart${s.approved ? ' onayli' : ''}" data-n="${esc(n)}">
        <div class="ust">
          <img class="buyuk" src="${u}" alt="">
          <div class="kup-sahne"><div class="kup">${['on', 'arka', 'sag', 'sol', 'ust', 'alt'].map((f) => `<i class="${f}" style="background-image:url(${u})"></i>`).join('')}</div></div>
        </div>
        <div class="dizi"><img src="${tileUrl(SNOW)}" alt=""><img src="${u}" alt=""><img src="${tileUrl(SPRUCE)}" alt=""><img src="${u}" alt=""><img src="${tileUrl(SNOW)}" alt=""></div>
        <h2>${esc(n.slice(2).replace(/_/g, ' '))}</h2>
        <p class="kullanim">${used.length ? esc(used.slice(0, 5).join(', ')) + (used.length > 5 ? ` +${used.length - 5}` : '') : 'köyde kullanılmıyor'}</p>
        <textarea placeholder="Not (ör. daha açık olsun)" rows="2">${esc(s.note)}</textarea>
        <button class="onay" aria-pressed="${s.approved}">${s.approved ? '✓ Onaylandı' : 'Onayla'}</button>
      </article>`;
    }).join('')}</div>
    <nav>${Array.from({ length: pages }, (_, i) => `<button data-p="${i}" aria-current="${i === page}">${i + 1}</button>`).join('')}</nav>
    <footer>
      <button class="hepsi">Bu sayfadakilerin hepsini onayla</button>
      <button class="kopyala">Notları kopyala</button>
      <span class="durum" role="status"></span>
    </footer>`;
}

root.addEventListener('click', async (e) => {
  const el = e.target as HTMLElement;
  const card = el.closest<HTMLElement>('.kart');
  if (el.matches('.onay') && card) {
    const s = state[card.dataset.n!];
    s.approved = !s.approved;
    s.by = 'claude';
    persist();
    render();
  } else if (el.dataset.p) {
    page = Number(el.dataset.p);
    render();
    scrollTo({ top: 0 });
  } else if (el.matches('.hepsi')) {
    for (const n of names.slice(page * PER_PAGE, (page + 1) * PER_PAGE)) state[n].approved = true;
    persist();
    render();
  } else if (el.matches('.kopyala')) {
    const text = JSON.stringify(state, null, 1);
    const status = root.querySelector('.durum')!;
    try { await navigator.clipboard.writeText(text); status.textContent = 'Kopyalandı, sohbete yapıştırabilirsin.'; }
    catch {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      status.textContent = 'Kopyalandı.';
    }
  }
});
root.addEventListener('input', (e) => {
  const ta = e.target as HTMLTextAreaElement;
  const card = ta.closest<HTMLElement>('.kart');
  if (!card) return;
  state[card.dataset.n!].note = ta.value;
  persist();
});

render();
