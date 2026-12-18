// Tek oturum: aynı hesapla ikinci bir cihazdan (ya da sekmeden) girilince eskisi durur.
// Böylece iki cihaz aynı kayda yazıp birbirinin LEGO ilerlemesini silemez.
export const oturum = {
  /** bu açılışın kimliği */
  sid: Math.random().toString(36).slice(2, 10),
  /** açılış zamanı (bilgi için; cihaz saatleri farklı olabileceğinden karşılaştırmada kullanılmaz) */
  at: Date.now(),
  /** başka cihazdan girildi: artık hiçbir şey kaydedilmez */
  bitti: false,
};

/** Oturumu bitir ve ekranı kapat; "Burada devam et" sayfayı yeniler (bu cihaz yeniden en yeni olur) */
export function oturumuBitir() {
  if (oturum.bitti) return;
  oturum.bitti = true;
  if (document.pointerLockElement) document.exitPointerLock();
  const d = document.createElement('div');
  d.className = 'oturum-bitti';
  d.innerHTML = '<div><b>Başka bir cihazdan girildi</b><p>Bu hesapla başka bir yerde oyun açıldı. İlerlemen kaybolmasın diye burada oyun durduruldu.</p><button type="button">Burada devam et</button></div>';
  d.querySelector('button')!.addEventListener('click', () => location.reload());
  for (const ev of ['keydown', 'keyup', 'pointerdown', 'touchstart', 'wheel'] as const) d.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(d);
}
