// Fare kilidindeki ani sıçramaları (Chrome/Windows'ta bilinen hata) ayıklar.
export class MouseFilter {
  private avg = 0;

  accept(dx: number, dy: number): boolean {
    const m = Math.hypot(dx, dy);
    // tek olayda ortalamanın çok üstüne fırlayan ve büyük olan hareket sahtedir
    const bad = m > 200 && m > (this.avg + 25) * 5;
    if (!bad) this.avg = this.avg * 0.8 + m * 0.2;
    return !bad;
  }
}

/** Aynı tuşa belirli süre içinde iki kez basıldı mı (W ile koşma, Boşluk ile uçma). */
export class DoubleTap {
  private last = -Infinity;
  constructor(private windowMs: number) {}
  press(nowMs: number): boolean {
    const hit = nowMs - this.last < this.windowMs;
    this.last = hit ? -Infinity : nowMs;
    return hit;
  }
}
