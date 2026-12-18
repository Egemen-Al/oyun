// Ayarlar: localStorage'da saklanır; sağ üstte dişli ile açılan panel.
import type { DayMode } from '../env/sky';
import type { SnowLevel } from '../env/snow';
import type { QualityMode } from '../env/quality';

export interface Settings { day: DayMode; snow: SnowLevel; quality: QualityMode; showFps: boolean; sensitivity: number; fov: number }

const KEY = 'kis-ayarlar';
const DEFAULTS: Settings = { day: 'otomatik', snow: 'hafif', quality: 'otomatik', showFps: false, sensitivity: 1, fov: 75 };
const RANGES = { sensitivity: [0.2, 3, 0.1], fov: [60, 100, 1] } as const;
const num = (v: unknown, k: keyof typeof RANGES) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(RANGES[k][1], Math.max(RANGES[k][0], v)) : DEFAULTS[k]);
const DAY: DayMode[] = ['gece', 'gündoğumu', 'gündüz', 'günbatımı', 'otomatik'];
const SNOW: SnowLevel[] = ['kapalı', 'hafif', 'yoğun'];
const QUALITY: QualityMode[] = ['otomatik', 'düşük', 'orta', 'yüksek'];

export function loadSettings(storage: Storage): Settings {
  let raw: Partial<Record<keyof Settings, unknown>> = {};
  try { raw = JSON.parse(storage.getItem(KEY) ?? '{}') ?? {}; } catch { raw = {}; }
  const pick = <T>(v: unknown, list: T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
  return {
    day: pick(raw.day, DAY, DEFAULTS.day),
    snow: pick(raw.snow, SNOW, DEFAULTS.snow),
    quality: pick(raw.quality, QUALITY, DEFAULTS.quality),
    showFps: typeof raw.showFps === 'boolean' ? raw.showFps : DEFAULTS.showFps,
    sensitivity: num(raw.sensitivity, 'sensitivity'),
    fov: num(raw.fov, 'fov'),
  };
}

export function saveSettings(storage: Storage, s: Settings): void {
  try { storage.setItem(KEY, JSON.stringify(s)); } catch { /* gizli sekmede yazılamayabilir */ }
}

const SLIDERS: { key: 'sensitivity' | 'fov'; title: string; fmt: (v: number) => string }[] = [
  { key: 'sensitivity', title: 'Bakış hassasiyeti', fmt: (v) => v.toFixed(1) + 'x' },
  { key: 'fov', title: 'Görüş açısı (FOV)', fmt: (v) => v + '°' },
];

const GROUPS: { key: keyof Settings; title: string; options: [string, string][] }[] = [
  { key: 'day', title: 'Gün', options: [['gündoğumu', 'Gündoğumu'], ['gündüz', 'Gündüz'], ['günbatımı', 'Günbatımı'], ['gece', 'Gece'], ['otomatik', 'Otomatik']] },
  { key: 'snow', title: 'Kar', options: [['kapalı', 'Kapalı'], ['hafif', 'Hafif'], ['yoğun', 'Yoğun']] },
  { key: 'quality', title: 'Grafik', options: [['otomatik', 'Otomatik'], ['düşük', 'Düşük'], ['orta', 'Orta'], ['yüksek', 'Yüksek']] },
  { key: 'showFps', title: 'FPS', options: [['false', 'Gizle'], ['true', 'Göster']] },
];

export function mountSettingsPanel(storage: Storage, onChange: (s: Settings) => void): Settings {
  let s = loadSettings(storage);
  const btn = document.createElement('button');
  btn.className = 'ayar-dugme';
  btn.setAttribute('aria-label', 'Ayarlar');
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4L10.6 6a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>';
  const panel = document.createElement('div');
  panel.className = 'ayar-panel';
  panel.hidden = true;
  const render = () => {
    panel.innerHTML = '<h2>Ayarlar</h2>' + GROUPS.map((g) => `<fieldset><legend>${g.title}</legend>${g.options.map(([v, label]) =>
      `<button data-k="${g.key}" data-v="${v}" aria-pressed="${String(s[g.key]) === v}">${label}</button>`).join('')}</fieldset>`).join('')
      + SLIDERS.map((r) => `<label class="kaydirici"><span>${r.title} <b>${r.fmt(s[r.key])}</b></span><input type="range" id="ayar-${r.key}" data-r="${r.key}" min="${RANGES[r.key][0]}" max="${RANGES[r.key][1]}" step="${RANGES[r.key][2]}" value="${s[r.key]}"></label>`).join('');
  };
  render();
  panel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b?.dataset.k) return;
    const k = b.dataset.k as keyof Settings, v = b.dataset.v!;
    s = { ...s, [k]: k === 'showFps' ? v === 'true' : v } as Settings;
    saveSettings(storage, s);
    render();
    onChange(s);
  });
  panel.addEventListener('input', (e) => {
    const inp = e.target as HTMLInputElement;
    const k = inp.dataset.r as 'sensitivity' | 'fov' | undefined;
    if (!k) return;
    s = { ...s, [k]: Number(inp.value) };
    saveSettings(storage, s);
    const b = inp.parentElement!.querySelector('b')!;
    b.textContent = SLIDERS.find((r) => r.key === k)!.fmt(s[k]);
    onChange(s);
  });
  btn.addEventListener('click', (e) => { e.stopPropagation(); panel.hidden = !panel.hidden; if (!panel.hidden) document.exitPointerLock?.(); });
  for (const el of [btn, panel]) for (const ev of ['touchstart', 'touchmove', 'mousedown', 'click'] as const) el.addEventListener(ev, (e) => e.stopPropagation());
  document.body.append(btn, panel);
  return s;
}
