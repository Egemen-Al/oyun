// Kalite profilleri ve kare süresine göre otomatik ayar.
export type QualityMode = 'otomatik' | 'düşük' | 'orta' | 'yüksek';
export interface QualityProfile { pixelRatio: number; viewChunks: number; shadows: boolean; shadowMapSize: number; post: boolean; snowBudget: number; standardMaterial: boolean }

const PROFILES: Record<Exclude<QualityMode, 'otomatik'>, QualityProfile> = {
  düşük: { pixelRatio: 1, viewChunks: 6, shadows: false, shadowMapSize: 0, post: false, snowBudget: 1500, standardMaterial: false },
  orta: { pixelRatio: 1.5, viewChunks: 9, shadows: true, shadowMapSize: 1024, post: false, snowBudget: 4000, standardMaterial: false },
  yüksek: { pixelRatio: 2, viewChunks: 14, shadows: true, shadowMapSize: 2048, post: true, snowBudget: 8000, standardMaterial: true },
};
const MAX = PROFILES.yüksek;

export function profileFor(mode: Exclude<QualityMode, 'otomatik'>): QualityProfile {
  return { ...PROFILES[mode] };
}

export function initialProfile(mode: QualityMode, device: { touch: boolean; minSide: number; dpr: number }): QualityProfile {
  if (mode !== 'otomatik') return profileFor(mode);
  if (device.touch && device.minSide < 700) {
    // telefon: gölge ve son işlem kapalı, piksel oranı en fazla 1.5
    return { ...PROFILES.orta, pixelRatio: Math.min(1.5, device.dpr), viewChunks: 8, shadows: false, shadowMapSize: 0 };
  }
  // tablet: gölgesiz başla (eski iPad'ler zorlanıyor); otomatik kalite hızlıysa sonra yükseltir
  if (device.touch) return { ...PROFILES.orta, pixelRatio: Math.min(1.5, device.dpr), shadows: false, shadowMapSize: 0 };
  return profileFor('orta');
}

const WINDOW = 2000, SLOW = 33, FAST = 14, STABLE = 10000;

export class AutoQuality {
  private p: QualityProfile;
  private acc = 0;
  private n = 0;
  private fastFor = 0;

  constructor(start: QualityProfile) { this.p = { ...start }; }

  get profile(): QualityProfile { return { ...this.p }; }

  /** Her karede çağrılır; profil değiştiyse yenisini döner. */
  sample(frameMs: number): QualityProfile | null {
    this.acc += frameMs;
    this.n++;
    if (this.acc < WINDOW) return null;
    const avg = this.acc / this.n;
    const span = this.acc;
    this.acc = 0;
    this.n = 0;
    if (avg > SLOW) { this.fastFor = 0; return this.down(); }
    if (avg < FAST) {
      this.fastFor += span;
      if (this.fastFor >= STABLE) { this.fastFor = 0; return this.up(); }
    } else this.fastFor = 0;
    return null;
  }

  private down(): QualityProfile | null {
    const p = this.p;
    if (p.pixelRatio > 0.75) p.pixelRatio = Math.max(0.75, p.pixelRatio - 0.25);
    else if (p.viewChunks > 4) p.viewChunks = Math.max(4, p.viewChunks - 2);
    else if (p.shadows) { p.shadows = false; p.shadowMapSize = 0; }
    else if (p.post) p.post = false;
    else return null;
    return this.profile;
  }

  private up(): QualityProfile | null {
    const p = this.p;
    if (p.pixelRatio < MAX.pixelRatio) p.pixelRatio = Math.min(MAX.pixelRatio, p.pixelRatio + 0.25);
    else if (p.viewChunks < MAX.viewChunks) p.viewChunks = Math.min(MAX.viewChunks, p.viewChunks + 2);
    else return null;
    return this.profile;
  }
}
