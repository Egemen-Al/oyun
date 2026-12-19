// Spotify'daki gibi: şarkı satırını sağa kaydır → sıraya ekle, sola kaydır → ortak listeye ekle.

/** bırakınca ne olacak: eşik satır genişliğinin üçte biri, en çok 80 px */
export function kaydirmaKarari(dx: number, genislik: number): 'sag' | 'sol' | null {
  const esik = Math.min(80, genislik / 3);
  if (dx >= esik) return 'sag';
  if (dx <= -esik) return 'sol';
  return null;
}

/**
 * Satırı parmakla/fareyle kaydırılabilir yapar. `on` öndeki (kayan) kısım,
 * arkada yeşil ya da mor şerit belirir. Dikey kaydırma (listeyi gezmek) bozulmaz.
 */
export function kaydirilabilir(satir: HTMLElement, on: HTMLElement, islem: { sag?: () => void; sol?: () => void }) {
  let id: number | null = null, x0 = 0, y0 = 0, dx = 0, yatay = false, kaydi = false;
  const yaz = (x: number) => {
    on.style.transform = x ? `translateX(${x}px)` : '';
    const g = satir.clientWidth || 300;
    const k = kaydirmaKarari(x, g);
    satir.classList.toggle('sag', x > 0 && !!islem.sag);
    satir.classList.toggle('sol', x < 0 && !!islem.sol);
    satir.classList.toggle('hazir', !!k);
  };
  on.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || id !== null) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; yatay = false; kaydi = false;
  });
  on.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const ddx = e.clientX - x0, ddy = e.clientY - y0;
    if (!yatay) {
      if (Math.abs(ddy) > 10 && Math.abs(ddy) > Math.abs(ddx)) { id = null; return; } // liste kaydırılıyor
      if (Math.abs(ddx) < 8) return;
      yatay = true;
      on.setPointerCapture(e.pointerId);
      satir.classList.add('kayiyor');
    }
    // işlemi olmayan yöne az gider; eşikten sonra direnç
    const izin = (ddx > 0 && islem.sag) || (ddx < 0 && islem.sol);
    const g = satir.clientWidth || 300;
    dx = izin ? Math.sign(ddx) * Math.min(Math.abs(ddx), g * 0.45 + Math.max(0, Math.abs(ddx) - g * 0.45) * 0.25) : ddx * 0.15;
    kaydi = true;
    yaz(dx);
  });
  const birak = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    satir.classList.remove('kayiyor');
    if (!yatay) return;
    const k = kaydirmaKarari(dx, satir.clientWidth || 300);
    if (k === 'sag' && islem.sag) islem.sag();
    if (k === 'sol' && islem.sol) islem.sol();
    if (k && (islem[k])) {
      satir.classList.add('oldu');
      setTimeout(() => satir.classList.remove('oldu'), 700);
    }
    // satır yerine dönerken arkadaki renk de yavaşça kaybolsun
    on.style.transform = '';
    satir.classList.remove('hazir');
    setTimeout(() => { if (id === null) satir.classList.remove('sag', 'sol'); }, 280);
  };
  on.addEventListener('pointerup', birak);
  on.addEventListener('pointercancel', birak);
  // kaydırmanın sonunda gelen tıklama şarkıyı çalmasın
  on.addEventListener('click', (e) => { if (kaydi) { e.stopPropagation(); e.preventDefault(); kaydi = false; } }, true);
}
