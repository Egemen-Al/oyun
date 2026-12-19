// Bilgisayarda Tab basılı tutulunca: oyundaki oyuncular ve gecikmeleri (ping).

export interface Satir { id: string; ad: string; ben: boolean; renk?: string; ping?: number | null }

export const pingSinifi = (ms: number | null | undefined) => (ms == null ? 'yok' : ms < 80 ? 'iyi' : ms < 160 ? 'orta' : 'kotu');
export const pingYazi = (ms: number | null | undefined) => (ms == null ? '…' : `${Math.round(ms)} ms`);
export function sirala<T extends { ad: string; ben: boolean }>(l: T[]): T[] {
  return [...l].sort((a, b) => Number(b.ben) - Number(a.ben) || a.ad.localeCompare(b.ad, 'tr'));
}

/**
 * liste(): o anki oyuncular; olc(): ping ölçümünü başlat (Tab basılıyken 2 sn'de bir çağrılır).
 * Dokunmatik cihazlarda hiç kurulmaz.
 */
export function mountOyuncuListesi(liste: () => Satir[], olc: () => void) {
  const kutu = document.createElement('div');
  kutu.className = 'oyuncu-listesi';
  kutu.hidden = true;
  kutu.setAttribute('role', 'dialog');
  kutu.setAttribute('aria-label', 'Oyundaki oyuncular');
  document.body.append(kutu);

  let acik = false, t = 0, ciz = 0;
  const yaz = () => {
    const l = sirala(liste());
    const bas = document.createElement('div');
    bas.className = 'oyuncu-listesi-bas';
    bas.innerHTML = `<b>Oyuncular</b><span>${l.length} kişi</span>`;
    const tablo = document.createElement('div');
    tablo.className = 'oyuncu-listesi-satirlar';
    for (const s of l) {
      const r = document.createElement('div');
      r.className = 'oyuncu-satir' + (s.ben ? ' ben' : '');
      const nokta = document.createElement('i');
      nokta.style.background = s.renk || '#9ad';
      const ad = document.createElement('span');
      ad.className = 'oyuncu-ad';
      ad.textContent = s.ad + (s.ben ? ' (sen)' : '');
      const p = document.createElement('span');
      p.className = 'oyuncu-ping ' + pingSinifi(s.ping);
      p.innerHTML = `<em></em><em></em><em></em>${pingYazi(s.ping)}`;
      r.append(nokta, ad, p);
      tablo.append(r);
    }
    kutu.replaceChildren(bas, tablo);
  };
  const ac = (on: boolean) => {
    if (on === acik) return;
    acik = on;
    kutu.hidden = !on;
    clearInterval(t); clearInterval(ciz);
    if (on) {
      olc();
      yaz();
      t = window.setInterval(olc, 2000);
      ciz = window.setInterval(yaz, 250);
    }
  };
  const yaziyor = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || (a as HTMLElement).isContentEditable); };
  addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.code !== 'Tab' || document.body.classList.contains('dokunmatik-cihaz') || yaziyor()) return;
    e.preventDefault(); // sayfada odak gezmesin
    ac(true);
  });
  addEventListener('keyup', (e: KeyboardEvent) => { if (e.code === 'Tab') ac(false); });
  addEventListener('blur', () => ac(false));
  return { ac };
}
