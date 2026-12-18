// Hesap paneli (sağ üstte, dişlinin solunda): adın ve çıkış.
// Yöneticiye ayrıca oyuncu ekleme, şifre verme/değiştirme ve silme.
import { sb, yonetim, type Oyuncu } from '../net/supabase';

interface Satir { id: string; ad: string; login: string; yonetici: boolean; renk: string }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function mountAccountPanel(ben: Oyuncu) {
  const btn = document.createElement('button');
  btn.className = 'hesap-dugme';
  btn.setAttribute('aria-label', ben.yonetici ? 'Hesap ve yönetim' : 'Hesap');
  btn.innerHTML = `<span style="background:${esc(ben.renk)}"></span>`;
  const panel = document.createElement('div');
  panel.className = 'ayar-panel hesap-panel';
  panel.hidden = true;
  document.body.append(btn, panel);
  panel.addEventListener('keydown', (e) => e.stopPropagation());

  let liste: Satir[] = [];
  let mesaj = '';
  const render = () => {
    const kar = localStorage.getItem('karakter') === 'kiz' ? 'kiz' : 'erkek';
    panel.innerHTML = `<h2>${esc(ben.ad)}${ben.yonetici ? ' <small>yönetici</small>' : ''}</h2>`
      + `<fieldset><legend>Karakterim</legend><button data-i="karakter" data-v="kiz" aria-pressed="${kar === 'kiz'}">Kız</button><button data-i="karakter" data-v="erkek" aria-pressed="${kar === 'erkek'}">Erkek</button></fieldset>`
      + (ben.yonetici ? `
        <h3>Oyuncular</h3>
        <ul class="oyuncu-liste">${liste.map((o) => `
          <li><i style="background:${esc(o.renk)}"></i><b>${esc(o.ad)}</b>${o.yonetici ? ' <small>(sen)</small>' : ''}
            <span><button data-i="sifre" data-id="${o.id}">Şifre ver</button>${o.yonetici ? '' : `<button data-i="sil" data-id="${o.id}">Sil</button>`}</span></li>`).join('')}</ul>
        <form class="oyuncu-ekle">
          <h3>Yeni oyuncu</h3>
          <input name="ad" placeholder="Adı" maxlength="24" required autocomplete="off">
          <input name="sifre" placeholder="Şifresi (en az 6)" minlength="6" required autocomplete="off">
          <button type="submit">Ekle</button>
        </form>
        <h3>Haritayı sıfırla</h3>
        <div class="sifirla">
          <button data-i="sifirla" data-ne="lego">LEGO'lar</button>
          <button data-i="sifirla" data-ne="blok">Bloklar</button>
          <button data-i="sifirla" data-ne="hepsi">İkisi de</button>
        </div>
        <p class="hesap-mesaj" role="status">${esc(mesaj)}</p>` : '')
      + '<button class="cikis" data-i="cikis">Çıkış yap</button>';
  };
  const yukle = async () => {
    const r = await yonetim<{ oyuncular: Satir[] }>({ islem: 'liste' });
    if (r.hata) mesaj = r.hata; else liste = r.oyuncular;
    render();
  };
  render();

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = !panel.hidden;
    if (!panel.hidden) { document.exitPointerLock?.(); if (ben.yonetici) yukle(); }
  });
  panel.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest('button');
    const i = b?.dataset.i;
    if (!b || !i) return;
    if (i === 'cikis') { await sb.auth.signOut(); location.reload(); return; }
    if (i === 'karakter') { localStorage.setItem('karakter', b.dataset.v!); dispatchEvent(new Event('karakter')); render(); return; }
    if (i === 'sifirla') {
      const ne = b.dataset.ne!;
      const ad = ne === 'lego' ? 'Haritadaki bütün LEGO setleri (herkesin, yarım ve biten)' : ne === 'blok' ? 'Yapı modunda konan ve kırılan bütün bloklar' : 'Bütün LEGO setleri ve bütün blok değişiklikleri';
      if (!confirm(`${ad} silinecek. Harita ilk hâline döner. Geri alınamaz. Emin misin?`)) return;
      mesaj = 'Sıfırlanıyor…'; render();
      const r = await yonetim({ islem: 'sifirla', ne });
      if (r.hata) { mesaj = r.hata; render(); return; }
      dispatchEvent(new CustomEvent('harita-sifirlandi', { detail: ne }));
      return;
    }
    const o = liste.find((x) => x.id === b.dataset.id);
    if (!o) return;
    if (i === 'sifre') {
      const sifre = prompt(`${o.ad} için yeni şifre (en az 6 karakter):`);
      if (!sifre) return;
      const r = await yonetim({ islem: 'sifre', id: o.id, sifre });
      mesaj = r.hata ?? `${o.ad} için şifre değişti.`;
    } else if (i === 'sil') {
      if (!confirm(`${o.ad} silinsin mi? Hesabı ve mesajları gider, geri alınamaz.`)) return;
      const r = await yonetim({ islem: 'sil', id: o.id });
      mesaj = r.hata ?? `${o.ad} silindi.`;
    }
    await yukle();
  });
  panel.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target as HTMLFormElement);
    const ad = String(f.get('ad') ?? '').trim();
    const r = await yonetim({ islem: 'ekle', ad, sifre: String(f.get('sifre') ?? '') });
    mesaj = r.hata ?? `${ad} eklendi. Adını ve şifresini ona sen ilet.`;
    await yukle();
  });
}
