// Sohbet: bilgisayarda sol altta, T ile açılır, Enter gönderir, Esc kapatır.
// Telefonda sol üstteki düğmeyle açılır. Mesajlar Minecraft gibi bir süre görünüp solar.
// Taşıyıcı Supabase (src/net/chatTransport.ts): mesajlar tabloda kalır, Realtime ile anında gelir.
import { ChatLog, cleanText, type ChatMsg } from './chatLog';

export interface ChatTransport {
  send(m: ChatMsg): void;
  onMessage(cb: (m: ChatMsg) => void): void;
}

const SHOW_MS = 10000;

export class Chat {
  open = false;
  private log = new ChatLog(100);
  private root = document.createElement('div');
  private list = document.createElement('div');
  private form = document.createElement('form');
  private field = document.createElement('input');
  private btn?: HTMLButtonElement;

  constructor(private opts: { touch: boolean; name: () => string; transport: ChatTransport; onOpenChange: (open: boolean) => void }) {
    this.root.className = 'sohbet' + (opts.touch ? ' dokunmatik' : '');
    this.list.className = 'sohbet-liste';
    this.list.setAttribute('aria-live', 'polite');
    this.form.className = 'sohbet-form';
    this.field.type = 'text';
    this.field.maxLength = 200;
    this.field.placeholder = opts.touch ? 'Mesaj yaz…' : 'Mesaj yaz, Enter ile gönder, Esc ile kapat';
    this.field.autocomplete = 'off';
    this.field.enterKeyHint = 'send';
    this.form.appendChild(this.field);
    this.root.append(this.list, this.form);
    document.body.appendChild(this.root);

    if (opts.touch) {
      this.btn = document.createElement('button');
      this.btn.className = 'sohbet-dugme';
      this.btn.type = 'button';
      this.btn.setAttribute('aria-label', 'Sohbet');
      this.btn.textContent = '💬';
      this.btn.addEventListener('click', () => (this.open ? this.close() : this.show()));
      document.body.appendChild(this.btn);
    }

    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = cleanText(this.field.value);
      this.field.value = '';
      if (text) {
        const m: ChatMsg = { id: crypto.randomUUID?.() ?? String(Math.random()), name: opts.name(), text, at: Date.now() };
        this.receive(m);
        opts.transport.send(m);
      }
      this.close();
    });
    this.field.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); this.close(); }
      e.stopPropagation();
    });
    window.addEventListener('keydown', (e) => {
      if (this.open || opts.touch) return;
      const t = e.target as HTMLElement;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyT' || e.code === 'Enter') { e.preventDefault(); this.show(); }
    });
    // telefonda oyuna dokununca sohbet kapanır, kontroller geri gelir
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' && this.open && e.target instanceof HTMLCanvasElement) this.close();
    }, { capture: true });
    opts.transport.onMessage((m) => this.receive(m));
  }

  show() {
    if (this.open) return;
    this.open = true;
    this.root.classList.add('acik');
    this.opts.onOpenChange(true);
    if (document.pointerLockElement) document.exitPointerLock();
    this.renderAll();
    setTimeout(() => this.field.focus(), 0);
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.classList.remove('acik');
    this.field.blur();
    this.opts.onOpenChange(false);
    this.renderAll();
  }

  /** Sistem duyurusu (ör. "Ayşe oyuna katıldı"): yalnız bu ekranda, sarı yazıyla */
  system(text: string) {
    this.receive({ id: 'sys-' + Date.now() + Math.random(), name: '', text, at: Date.now() });
  }

  private receive(m: ChatMsg) {
    const sys = m.id.startsWith('sys-');
    if (!this.log.add({ ...m, name: sys ? '' : cleanText(String(m.name)).slice(0, 24) || 'Biri', text: cleanText(String(m.text)) })) return;
    this.renderAll();
  }

  private renderAll() {
    const now = Date.now();
    const items = this.open ? this.log.items.slice(-50) : this.log.items.filter((m) => now - m.at < SHOW_MS).slice(-8);
    this.list.replaceChildren(...items.map((m) => {
      const row = document.createElement('div');
      row.className = 'sohbet-satir';
      if (m.id.startsWith('sys-')) {
        row.classList.add('sistem');
        row.textContent = m.text;
      } else {
        const who = document.createElement('b');
        who.textContent = m.name + ': ';
        row.append(who, document.createTextNode(m.text));
      }
      if (!this.open) row.style.animationDelay = `${Math.max(0, SHOW_MS - (now - m.at) - 1500)}ms`;
      return row;
    }));
    this.list.scrollTop = this.list.scrollHeight;
    if (!this.open && items.length) {
      clearTimeout(this.fadeT);
      this.fadeT = window.setTimeout(() => this.renderAll(), SHOW_MS);
    }
  }
  private fadeT = 0;
}
