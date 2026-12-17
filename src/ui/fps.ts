// FPS ve kare süresi göstergesi (yarım saniyede bir güncellenir).
export class FpsMeter {
  private el = document.createElement('div');
  private frames = 0;
  private time = 0;
  private worst = 0;

  constructor() {
    this.el.className = 'fps';
    this.el.hidden = true;
    document.body.appendChild(this.el);
  }

  set visible(v: boolean) { this.el.hidden = !v; }

  frame(ms: number, extra = '') {
    this.frames++;
    this.time += ms;
    this.worst = Math.max(this.worst, ms);
    if (this.time < 500) return;
    if (!this.el.hidden) this.el.textContent = `${Math.round((this.frames * 1000) / this.time)} FPS · ${(this.time / this.frames).toFixed(1)} ms · en kötü ${this.worst.toFixed(0)} ms${extra}`;
    this.frames = 0; this.time = 0; this.worst = 0;
  }
}
