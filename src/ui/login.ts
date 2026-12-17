// Giriş ekranı: oyuncu adını yazar, Egemen'in ona verdiği şifreyi girer.
// Hiç yönetici yoksa (ilk açılış) yönetici hesabını oluşturma formu çıkar.
import { sb, yonetim, benKimim, type Oyuncu } from '../net/supabase';
import { loginOf, emailOf } from '../net/login';

export async function girisYap(): Promise<Oyuncu> {
  const mevcut = await benKimim().catch(() => null);
  if (mevcut) return mevcut;
  await sb.auth.signOut({ scope: 'local' }).catch(() => {});

  const kurulmus = await yonetim<{ kurulmus: boolean }>({ islem: 'durum' }).then((r) => r.kurulmus !== false).catch(() => true);

  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'giris';
    root.innerHTML = `
      <form class="giris-kutu" autocomplete="on">
        <h1>Kış Dünyası</h1>
        <p class="giris-alt">${kurulmus ? 'Adını ve sana verilen şifreyi yaz.' : 'İlk açılış: yönetici hesabını oluştur. Bu hesapla diğer oyunculara şifre vereceksin.'}</p>
        <label>Adın<input name="ad" autocomplete="username" maxlength="24" required autocapitalize="words" spellcheck="false"></label>
        <label>Şifre<input name="sifre" type="password" autocomplete="${kurulmus ? 'current-password' : 'new-password'}" minlength="6" required></label>
        ${kurulmus ? '' : '<label>Şifre (tekrar)<input name="sifre2" type="password" autocomplete="new-password" minlength="6" required></label>'}
        <button type="submit">${kurulmus ? 'Gir' : 'Yönetici hesabını oluştur'}</button>
        <p class="giris-hata" role="alert"></p>
      </form>`;
    document.body.appendChild(root);
    const form = root.querySelector('form')!;
    const hata = root.querySelector('.giris-hata')!;
    const btn = root.querySelector('button')!;
    (form.elements.namedItem('ad') as HTMLInputElement).focus();
    // oyun tuşları giriş yazarken çalışmasın
    root.addEventListener('keydown', (e) => e.stopPropagation());

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const ad = String(f.get('ad') ?? '').trim();
      const sifre = String(f.get('sifre') ?? '');
      hata.textContent = '';
      if (!loginOf(ad)) { hata.textContent = 'Adında en az bir harf ya da rakam olmalı.'; return; }
      if (!kurulmus && sifre !== String(f.get('sifre2') ?? '')) { hata.textContent = 'Şifreler aynı değil.'; return; }
      btn.disabled = true;
      try {
        if (!kurulmus) {
          const r = await yonetim({ islem: 'kurulum', ad, sifre });
          if (r.hata) throw new Error(r.hata);
        }
        const { error } = await sb.auth.signInWithPassword({ email: emailOf(loginOf(ad)), password: sifre });
        if (error) throw new Error(/invalid/i.test(error.message) ? 'Ad ya da şifre yanlış.' : 'Giriş yapılamadı: ' + error.message);
        const ben = await benKimim();
        if (!ben) { await sb.auth.signOut({ scope: 'local' }); throw new Error('Bu hesap oyunda kayıtlı değil.'); }
        root.remove();
        resolve(ben);
      } catch (err) {
        hata.textContent = err instanceof Error ? err.message : 'Bir şeyler ters gitti.';
        btn.disabled = false;
      }
    });
  });
}
