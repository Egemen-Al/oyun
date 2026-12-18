// Sesli sohbet düğmesi: kapalı → (dokun) mikrofon açık → (dokun) sessiz → (dokun) açık. Uzun bas / sağ tık: sohbetten çık.
import type { SesliSohbet } from '../net/voice';

export function mountVoiceButton(ses: SesliSohbet, nameOf: (id: string) => string = (id) => id.slice(0, 6)) {
  const b = document.createElement('button');
  b.className = 'ses-dugme';
  const tip = document.createElement('div');
  tip.className = 'ses-ipucu';
  tip.hidden = true;
  document.body.append(b, tip);
  let tipT = 0;
  const say = (t: string, ms = 3500) => { tip.textContent = t; tip.hidden = false; clearTimeout(tipT); tipT = window.setTimeout(() => (tip.hidden = true), ms); };
  const render = () => {
    b.classList.toggle('acik', ses.on && !ses.muted);
    b.classList.toggle('sessiz', ses.on && ses.muted);
    b.textContent = ses.on && ses.muted ? '🔇' : '🎙';
    const n = ses.connected();
    b.title = !ses.on ? 'Sesli sohbete katıl (yakındakiler duyar)' : ses.muted ? 'Mikrofon kapalı · dokun: aç · sağ tık / uzun bas: sohbetten çık' : `Mikrofon açık · ${n} kişi bağlı · dokun: sessize al · sağ tık / uzun bas: çık`;
    b.setAttribute('aria-label', b.title);
  };
  ses.onChange = render;
  render();
  const leave = () => { if (ses.on) { ses.stop(); say('Sesli sohbetten çıktın'); } };
  b.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!ses.on) {
      try {
        await ses.start();
        say('Sesli sohbet açık: birbirinize yaklaştıkça sesiniz artar');
        setTimeout(async () => { if (ses.on) say((await ses.status(nameOf)).join('\n'), 8000); }, 6000);
      }
      catch { say('Mikrofon izni verilmedi. Tarayıcıda bu site için mikrofona izin ver.'); }
      return;
    }
    ses.setMuted(!ses.muted);
    const durum = await ses.status(nameOf);
    say((ses.muted ? 'Mikrofonun kapalı (öbürlerini duymaya devam edersin)' : 'Mikrofonun açık') + '\n' + durum.join('\n'), 8000);
  });
  b.addEventListener('contextmenu', (e) => { e.preventDefault(); leave(); });
  let hold = 0;
  b.addEventListener('touchstart', () => { hold = window.setTimeout(leave, 700); }, { passive: true });
  b.addEventListener('touchend', () => clearTimeout(hold));
  setInterval(render, 2000); // bağlı kişi sayısı
}
