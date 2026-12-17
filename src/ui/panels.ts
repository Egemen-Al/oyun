// Sağ üstteki paneller (ayarlar, hesap, mağaza) üst üste binmesin: biri açılınca ötekiler kapanır.
export function exclusivePanels() {
  const SEL = '.ayar-panel, .magaza-panel';
  const obs = new MutationObserver((recs) => {
    for (const r of recs) {
      const t = r.target as HTMLElement;
      if (!t.matches(SEL) || t.hidden) continue;
      document.querySelectorAll<HTMLElement>(SEL).forEach((p) => {
        if (p === t || p.hidden) return;
        if (p.classList.contains('magaza-panel')) document.querySelector<HTMLButtonElement>('.magaza-dugme')?.click();
        else p.hidden = true;
      });
    }
  });
  obs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
}
