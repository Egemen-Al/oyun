import { isIPad } from '../compat';
// Klavye + fare (pointer lock) ve dokunmatik (sol joystick, sağ bakış, zıplama düğmesi).
import type { PlayerInput } from './controller';
import { MouseFilter, DoubleTap } from './mouse';

export class InputManager {
  yaw = 0;
  pitch = -0.2;
  /** ayarlardan gelen bakış hassasiyeti çarpanı */
  sensitivity = 1;
  private keys = new Set<string>();
  // Kimlik yokken null: iPad Safari dokunuşlara eksi sayılı kimlik verebiliyor, -1 ile 'boş' ayırt edilemez
  private joy = { id: null as number | null, x0: 0, y0: 0, dx: 0, dy: 0 };
  private look = { id: null as number | null, x: 0, y: 0 };
  private jumpTouch = false;
  private downTouch = false;
  /** main her karede oyuncunun uçup uçmadığını yazar (Shift uçarken alçalır) */
  flying = false;
  private downBtn?: HTMLButtonElement;
  /** sohbet açıkken false: tuşlar ve fare oyuna gitmez */
  enabled = true;
  private mouse = new MouseFilter();
  private wTap = new DoubleTap(300);
  private wSprint = false;
  readonly touch: boolean;
  private stick?: HTMLDivElement;
  private knob?: HTMLDivElement;

  constructor(private canvas: HTMLCanvasElement) {
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || isIPad() || (import.meta.env.DEV && location.search.includes('dokunmatik')); // ?dokunmatik: geliştirirken dokunmatik arayüzü dene
    const GAME = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ControlLeft', 'ControlRight']);
    window.addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement;
      if (!this.enabled || t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      // oyun tuşları ve oyun sırasında Ctrl kısayolları tarayıcıya gitmesin (Ctrl+D yer işareti vb.)
      if (GAME.has(e.code) || (e.ctrlKey && document.pointerLockElement === canvas)) e.preventDefault();
      if (e.code === 'KeyW' && !e.repeat && this.wTap.press(performance.now())) this.wSprint = true;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyW') this.wSprint = false;
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.wSprint = false; });
    canvas.addEventListener('click', () => { if (!this.touch && this.enabled && document.pointerLockElement !== canvas) this.lock(); });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas || !this.enabled) return;
      if (!this.mouse.accept(e.movementX, e.movementY)) return;
      this.turn(e.movementX * 0.0025, e.movementY * 0.0025);
    });
    if (this.touch) this.setupTouch();
  }

  /** Ham fare hareketi (işletim sistemi hızlandırması yok) varsa onu iste */
  lock() {
    const c = this.canvas as HTMLCanvasElement & { requestPointerLock(o?: { unadjustedMovement?: boolean }): Promise<void> | void };
    try {
      const r = c.requestPointerLock({ unadjustedMovement: true });
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => { try { c.requestPointerLock(); } catch { /* yok say */ } });
    } catch { try { c.requestPointerLock(); } catch { /* yok say */ } }
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    this.keys.clear();
    this.wSprint = false;
    this.jumpTouch = this.downTouch = false;
    Object.assign(this.joy, { id: null, dx: 0, dy: 0 });
    this.look.id = null;
  }

  private turn(dx: number, dy: number) {
    this.yaw -= dx * this.sensitivity;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * this.sensitivity));
  }

  private setupTouch() {
    const ui = document.createElement('div');
    ui.className = 'dokunmatik';
    ui.innerHTML = '<div class="cubuk"><div class="topuz"></div></div><button class="zipla" aria-label="Zıpla (iki kez: uç)">⤒</button><button class="alcal" aria-label="Alçal" hidden>⤓</button>';
    document.body.appendChild(ui);
    this.stick = ui.querySelector('.cubuk')!;
    this.knob = ui.querySelector('.topuz')!;
    const jump = ui.querySelector<HTMLButtonElement>('.zipla')!;
    jump.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.enabled) this.jumpTouch = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) jump.addEventListener(ev, () => { this.jumpTouch = false; });
    this.downBtn = ui.querySelector<HTMLButtonElement>('.alcal')!;
    this.downBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.downTouch = true; });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.downBtn.addEventListener(ev, () => { this.downTouch = false; });

    const c = this.canvas;
    // Android: ilk dokunuşta tam ekran (adres çubuğu gizlenir). iPhone Safari desteklemez → ana ekrana ekleme ipucu.
    const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
    const fs = () => {
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
      if (document.fullscreenElement || standalone) return;
      if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      else el.webkitRequestFullscreen?.();
    };
    c.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') fs(); });
    if (!standalone && !document.documentElement.requestFullscreen && (/iPhone|iPad/.test(navigator.userAgent) || isIPad())) {
      const tip = document.createElement('div');
      tip.className = 'ipucu';
      tip.innerHTML = 'Tam ekran için: paylaş düğmesi → <b>Ana Ekrana Ekle</b>, sonra simgeden aç. <button aria-label="Kapat">✕</button>';
      tip.querySelector('button')!.addEventListener('click', () => tip.remove());
      document.body.appendChild(tip);
    }
    // Pointer Events: iPad Safari "masaüstü sitesi" kipinde de gelir (touch olayları orada gizli olabiliyor)
    const dokunus = (e: PointerEvent) => e.pointerType !== 'mouse';
    c.addEventListener('pointerdown', (e) => {
      if (!dokunus(e)) return;
      e.preventDefault();
      if (!this.enabled) return;
      try { c.setPointerCapture(e.pointerId); } catch { /* yok */ }
      if (e.clientX < innerWidth * 0.4 && this.joy.id === null) Object.assign(this.joy, { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
      else if (this.look.id === null) Object.assign(this.look, { id: e.pointerId, x: e.clientX, y: e.clientY });
    });
    c.addEventListener('pointermove', (e) => {
      if (!dokunus(e)) return;
      if (e.pointerId === this.joy.id) { this.joy.dx = e.clientX - this.joy.x0; this.joy.dy = e.clientY - this.joy.y0; }
      if (e.pointerId === this.look.id) { this.turn((e.clientX - this.look.x) * 0.006, (e.clientY - this.look.y) * 0.006); this.look.x = e.clientX; this.look.y = e.clientY; }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.joy.id) Object.assign(this.joy, { id: null, dx: 0, dy: 0 });
      if (e.pointerId === this.look.id) this.look.id = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  read(): PlayerInput {
    let mx = 0, mz = 0, sprint = false;
    const k = this.keys;
    const shift = k.has('ShiftLeft') || k.has('ShiftRight'), ctrl = k.has('ControlLeft') || k.has('ControlRight');
    // W'ye çift basış (Minecraft gibi) her zaman koşar/hızlı uçar; yerde Shift de koşar; uçarken Shift alçalır
    if (this.wSprint || ctrl || (shift && !this.flying)) sprint = true;
    const down = (this.flying && shift) || this.downTouch;
    if (this.downBtn) { this.downBtn.hidden = !this.flying; if (!this.flying) this.downTouch = false; }
    if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (this.joy.id !== null) {
      const R = 50, len = Math.hypot(this.joy.dx, this.joy.dy), f = Math.min(1, len / R) / (len || 1);
      mx += this.joy.dx * f; mz += this.joy.dy * f;
      // joystick'i sınırın ötesine itince koş
      if (len > R * 1.15) sprint = true;
    }
    this.stick?.classList.toggle('kosu', sprint && this.joy.id !== null);
    if (this.knob && this.stick) {
      const R = 50, len = Math.hypot(this.joy.dx, this.joy.dy), f = len > R ? R / len : 1;
      this.knob.style.transform = `translate(${this.joy.dx * f}px, ${this.joy.dy * f}px)`;
    }
    return { moveX: mx, moveZ: mz, jump: k.has('Space') || this.jumpTouch, down, sprint, yaw: this.yaw, pitch: this.pitch };
  }
}
