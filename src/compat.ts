// Eski Safari (iPad) için küçük yamalar ve iPad'de istenmeyen dokunma davranışlarını kapatma.
export function installCompat() {
  // canvas roundRect: Safari 16 öncesinde yok
  const P = CanvasRenderingContext2D.prototype as CanvasRenderingContext2D & { roundRect?: unknown };
  if (typeof P.roundRect !== 'function') {
    (P as unknown as { roundRect: (x: number, y: number, w: number, h: number, r?: number | number[]) => void }).roundRect = function (this: CanvasRenderingContext2D, x, y, w, h, r = 0) {
      const rr = Math.max(0, Math.min(Array.isArray(r) ? (r[0] ?? 0) : r, w / 2, h / 2));
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
    };
  }
  // Safari'de iki parmakla yakınlaştırma oyunu bozmasın
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  // çift dokunma büyütmesini CSS (touch-action) kapatır; tıklamalar kaybolmasın diye burada engellenmez
}

/** iPadOS kendini Mac gibi tanıtır; dokunmatik Mac yok */
export const isIPad = () => /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
