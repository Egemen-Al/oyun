// Yakınlık sesli sohbeti: ses tarayıcıdan tarayıcıya (WebRTC) gider, kurulum mesajları dünya kanalından geçer.
// Ses, öteki oyuncunun konumundan gelir: yaklaştıkça artar, uzaklaştıkça azalır ve ~32 blokta kesilir.
// İsteğe bağlı: mikrofon yalnızca 🎙 düğmesine basınca açılır.

export interface SesMesaj { from: string; to?: string; t: 'merhaba' | 'sdp' | 'ice' | 'hosca'; d?: unknown }

const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
/** Bu uzaklıktan yakında ses tam, MAX'ta sıfır */
export const REF = 2, MAX = 32;

/** Uzaklığa göre ses düzeyi (doğrusal azalma): oyun mantığı ve testler için */
export function volumeAt(dist: number): number {
  if (dist <= REF) return 1;
  if (dist >= MAX) return 0;
  return 1 - (dist - REF) / (MAX - REF);
}

interface Es {
  pc: RTCPeerConnection;
  polite: boolean;
  making: boolean;
  ignore: boolean;
  panner?: PannerNode;
  el?: HTMLAudioElement;
  analyser?: AnalyserNode;
}

export class SesliSohbet {
  private local: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private peers = new Map<string, Es>();
  private buf = new Uint8Array(256);
  /** mikrofon açık mı (sohbete katıldı mı) */
  on = false;
  /** kendi sesimi kapattım mı */
  muted = false;
  onChange: () => void = () => {};

  constructor(private me: string, private send: (m: SesMesaj) => void) {}

  /** Sohbete katıl: mikrofon izni ister. Kullanıcı dokunuşuyla çağrılmalı (ses motoru için). */
  async start(): Promise<void> {
    if (this.on) return;
    this.ctx ??= new AudioContext();
    await this.ctx.resume();
    this.local = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.on = true;
    this.muted = false;
    this.send({ from: this.me, t: 'merhaba' });
    this.onChange();
  }

  stop() {
    if (!this.on) return;
    this.send({ from: this.me, t: 'hosca' });
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = null;
    this.on = false;
    this.onChange();
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.local?.getAudioTracks().forEach((t) => (t.enabled = !m));
    this.onChange();
  }

  /** Durum özeti: kimle, hangi aşamada; sorun ararken ekranda gösterilir */
  async status(nameOf: (id: string) => string): Promise<string[]> {
    const out: string[] = [];
    for (const [id, p] of this.peers) {
      const st = p.pc.connectionState, ice = p.pc.iceConnectionState;
      let yol = '', gelen = 0;
      try {
        const stats = await p.pc.getStats();
        let pair = null as { localCandidateId?: string; remoteCandidateId?: string } | null;
        const cands = new Map<string, { candidateType?: string }>();
        stats.forEach((r) => {
          if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r;
          if (r.type === 'local-candidate' || r.type === 'remote-candidate') cands.set(r.id, r);
          if (r.type === 'inbound-rtp' && r.kind === 'audio') gelen = r.bytesReceived ?? 0;
        });
        if (pair) yol = `${cands.get(pair.localCandidateId!)?.candidateType ?? '?'}→${cands.get(pair.remoteCandidateId!)?.candidateType ?? '?'}`;
      } catch { /* yok */ }
      const ad = nameOf(id);
      if (st === 'connected') out.push(`${ad}: bağlı ✓ (${yol}, ${Math.round(gelen / 1024)} KB ses geldi${p.panner ? '' : ', ses henüz çalınmıyor'})`);
      else if (st === 'failed' || ice === 'failed') out.push(`${ad}: bağlantı kurulamadı ✗ (ağ engelliyor olabilir)`);
      else out.push(`${ad}: bağlanıyor… (${p.pc.signalingState}, ${ice})`);
    }
    if (!out.length) out.push(this.on ? 'Sohbette başka kimse yok. Öteki kişi de 🎙 düğmesine basmalı.' : 'Sohbete katılmadın.');
    return out;
  }

  /** kaç kişiyle bağlı */
  connected(): number {
    let n = 0;
    for (const p of this.peers.values()) if (p.pc.connectionState === 'connected') n++;
    return n;
  }

  /** Kanal mesajı geldi */
  async receive(m: SesMesaj) {
    if (!m || m.from === this.me || (m.to && m.to !== this.me)) return;
    if (m.t === 'hosca') { this.drop(m.from); this.onChange(); return; }
    if (!this.on) return; // sohbette değilsem kimseyle bağlanmam
    if (m.t === 'merhaba') {
      // yeni gelen: ona ben de buradayım de, bağlantıyı kibar olmayan taraf başlatır
      if (!this.peers.has(m.from)) { this.peer(m.from); this.send({ from: this.me, to: m.from, t: 'merhaba' }); }
      return;
    }
    const p = this.peers.get(m.from) ?? this.peer(m.from);
    try {
      if (m.t === 'sdp') {
        const desc = m.d as RTCSessionDescriptionInit;
        const collision = desc.type === 'offer' && (p.making || p.pc.signalingState !== 'stable');
        p.ignore = !p.polite && collision;
        if (p.ignore) return;
        await p.pc.setRemoteDescription(desc);
        if (desc.type === 'offer') {
          await p.pc.setLocalDescription();
          this.send({ from: this.me, to: m.from, t: 'sdp', d: p.pc.localDescription?.toJSON() });
        }
      } else if (m.t === 'ice') {
        try { await p.pc.addIceCandidate(m.d as RTCIceCandidateInit); } catch (e) { if (!p.ignore) throw e; }
      }
    } catch (e) { console.warn('Sesli sohbet:', e); }
  }

  private peer(id: string): Es {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    // "kibarlık" çakışmada kimin geri çekileceğini belirler; iki tarafta da aynı sonucu verir
    const es: Es = { pc, polite: this.me < id, making: false, ignore: false };
    this.peers.set(id, es);
    for (const t of this.local?.getTracks() ?? []) pc.addTrack(t, this.local!);
    pc.onnegotiationneeded = async () => {
      try {
        es.making = true;
        await pc.setLocalDescription();
        this.send({ from: this.me, to: id, t: 'sdp', d: pc.localDescription?.toJSON() });
      } catch (e) { console.warn('Sesli sohbet:', e); } finally { es.making = false; }
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) this.send({ from: this.me, to: id, t: 'ice', d: candidate.toJSON() }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') pc.restartIce();
      this.onChange();
    };
    pc.ontrack = ({ streams }) => {
      const stream = streams[0];
      if (!stream || !this.ctx || es.panner) return;
      // Chrome: uzak ses, sessiz bir <audio> öğesine bağlanmadan ses motoruna akmaz
      const el = new Audio();
      el.muted = true;
      el.srcObject = stream;
      void el.play().catch(() => undefined);
      const src = this.ctx.createMediaStreamSource(stream);
      const panner = new PannerNode(this.ctx, { panningModel: 'HRTF', distanceModel: 'linear', refDistance: REF, maxDistance: MAX, rolloffFactor: 1 });
      const analyser = this.ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      src.connect(panner).connect(this.ctx.destination);
      Object.assign(es, { panner, el, analyser });
      this.onChange();
    };
    return es;
  }

  private drop(id: string) {
    const p = this.peers.get(id);
    if (!p) return;
    p.pc.close();
    p.panner?.disconnect();
    if (p.el) p.el.srcObject = null;
    this.peers.delete(id);
  }

  /** Her karede: dinleyici kamerada, her ses kendi oyuncusunun başında */
  update(cam: { x: number; y: number; z: number; fx: number; fy: number; fz: number }, posOf: (id: string) => { x: number; y: number; z: number } | null) {
    if (!this.ctx || !this.on) return;
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(cam.x, t, 0.05); l.positionY.setTargetAtTime(cam.y, t, 0.05); l.positionZ.setTargetAtTime(cam.z, t, 0.05);
      l.forwardX.setTargetAtTime(cam.fx, t, 0.05); l.forwardY.setTargetAtTime(cam.fy, t, 0.05); l.forwardZ.setTargetAtTime(cam.fz, t, 0.05);
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else {
      l.setPosition(cam.x, cam.y, cam.z);
      l.setOrientation(cam.fx, cam.fy, cam.fz, 0, 1, 0);
    }
    for (const [id, p] of this.peers) {
      if (!p.panner) continue;
      const q = posOf(id);
      if (!q) { p.panner.positionX.setTargetAtTime(cam.x, t, 0.05); p.panner.positionY.setTargetAtTime(cam.y + 1000, t, 0.05); continue; } // görünmüyorsa susar
      p.panner.positionX.setTargetAtTime(q.x, t, 0.05);
      p.panner.positionY.setTargetAtTime(q.y + 1.6, t, 0.05);
      p.panner.positionZ.setTargetAtTime(q.z, t, 0.05);
    }
  }

  /** Konuşan oyuncular (ses düzeyi eşiği aşanlar) */
  speaking(): Set<string> {
    const out = new Set<string>();
    for (const [id, p] of this.peers) {
      if (!p.analyser) continue;
      p.analyser.getByteTimeDomainData(this.buf);
      let s = 0;
      for (let i = 0; i < this.buf.length; i++) { const v = (this.buf[i] - 128) / 128; s += v * v; }
      if (Math.sqrt(s / this.buf.length) > 0.04) out.add(id);
    }
    return out;
  }
}
