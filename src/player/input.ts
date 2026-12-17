// Klavye + fare (pointer lock) ve dokunmatik (sol joystick, sağ bakış, zıplama düğmesi).
import type { PlayerInput } from './controller';

export class InputManager {
  yaw = 0;
  pitch = -0.2;
  private keys = new Set<string>();
  private joy = { id: -1, x0: 0, y0: 0, dx: 0, dy: 0 };
  private look = { id: -1, x: 0, y: 0 };
  private jumpTouch = false;
  readonly touch: boolean;
  private stick?: HTMLDivElement;
  private knob?: HTMLDivElement;

  constructor(private canvas: HTMLCanvasElement) {
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    window.addEventListener('keydown', (e) => { if (!(e.target instanceof HTMLInputElement)) this.keys.add(e.code); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('click', () => { if (!this.touch && document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); });
    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.turn(e.movementX * 0.0025, e.movementY * 0.0025);
    });
    if (this.touch) this.setupTouch();
  }

  private turn(dx: number, dy: number) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy));
  }

  private setupTouch() {
    const ui = document.createElement('div');
    ui.className = 'dokunmatik';
    ui.innerHTML = '<div class="cubuk"><div class="topuz"></div></div><button class="zipla" aria-label="Zıpla">⤒</button>';
    document.body.appendChild(ui);
    this.stick = ui.querySelector('.cubuk')!;
    this.knob = ui.querySelector('.topuz')!;
    const jump = ui.querySelector<HTMLButtonElement>('.zipla')!;
    jump.addEventListener('touchstart', (e) => { e.preventDefault(); this.jumpTouch = true; }, { passive: false });
    jump.addEventListener('touchend', () => { this.jumpTouch = false; });

    const c = this.canvas;
    c.addEventListener('touchstart', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.clientX < innerWidth * 0.4 && this.joy.id < 0) Object.assign(this.joy, { id: t.identifier, x0: t.clientX, y0: t.clientY, dx: 0, dy: 0 });
        else if (this.look.id < 0) Object.assign(this.look, { id: t.identifier, x: t.clientX, y: t.clientY });
      }
    }, { passive: false });
    c.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joy.id) { this.joy.dx = t.clientX - this.joy.x0; this.joy.dy = t.clientY - this.joy.y0; }
        if (t.identifier === this.look.id) { this.turn((t.clientX - this.look.x) * 0.006, (t.clientY - this.look.y) * 0.006); this.look.x = t.clientX; this.look.y = t.clientY; }
      }
    }, { passive: false });
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joy.id) Object.assign(this.joy, { id: -1, dx: 0, dy: 0 });
        if (t.identifier === this.look.id) this.look.id = -1;
      }
    };
    c.addEventListener('touchend', end);
    c.addEventListener('touchcancel', end);
  }

  read(): PlayerInput {
    let mx = 0, mz = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (this.joy.id >= 0) {
      const R = 50, len = Math.hypot(this.joy.dx, this.joy.dy), f = Math.min(1, len / R) / (len || 1);
      mx += this.joy.dx * f; mz += this.joy.dy * f;
    }
    if (this.knob && this.stick) {
      const R = 50, len = Math.hypot(this.joy.dx, this.joy.dy), f = len > R ? R / len : 1;
      this.knob.style.transform = `translate(${this.joy.dx * f}px, ${this.joy.dy * f}px)`;
    }
    return { moveX: mx, moveZ: mz, jump: k.has('Space') || this.jumpTouch, yaw: this.yaw, pitch: this.pitch };
  }
}
