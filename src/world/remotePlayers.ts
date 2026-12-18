// Öteki oyuncular: seçtikleri karakter (kız/erkek), hareket animasyonu ve ad etiketi.
import * as THREE from 'three';
import { makeCharacter, type CharacterRig, type Karakter } from './character';
import type { Konum, Kisi } from '../net/presence';

interface Uzak { ses: THREE.Sprite; g: THREE.Group; rig: CharacterRig; kind: Karakter; hedef: THREE.Vector3; hedefYaw: number; sonGorulme: number; ilk: boolean; uc: boolean; once: THREE.Vector3 }

function etiket(ad: string): THREE.Sprite {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = '600 44px system-ui, sans-serif';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(ad).width) + 36;
  c.width = w; c.height = 64;
  ctx.font = font;
  ctx.fillStyle = '#000a';
  ctx.beginPath(); ctx.roundRect(0, 0, w, 64, 14); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(ad, w / 2, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set((w / 64) * 0.35, 0.35, 1);
  s.renderOrder = 10;
  return s;
}

/** Konuşurken başın üstünde görünen küçük ses işareti */
function sesIsareti(): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#7dffa0';
  g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#10131c';
  g.fillRect(14, 24, 10, 16);
  g.beginPath(); g.moveTo(24, 24); g.lineTo(36, 14); g.lineTo(36, 50); g.lineTo(24, 40); g.fill();
  g.strokeStyle = '#10131c'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.arc(38, 32, 8, -0.9, 0.9); g.stroke();
  g.beginPath(); g.arc(38, 32, 15, -0.9, 0.9); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(0.32, 0.32, 1);
  s.position.y = 2.75;
  s.renderOrder = 10;
  s.visible = false;
  return s;
}

export class RemotePlayers {
  private kisiler = new Map<string, Kisi>();
  private uzak = new Map<string, Uzak>();
  constructor(private scene: THREE.Scene) {}

  katildi(k: Kisi) {
    this.kisiler.set(k.id, k);
    // konumu adından önce geldiyse etiketi doğru adla yeniden kurulsun
    const u = this.uzak.get(k.id);
    if (u) { this.scene.remove(u.g); this.uzak.delete(k.id); }
  }

  ayrildi(id: string) {
    const u = this.uzak.get(id);
    if (u) { this.scene.remove(u.g); this.uzak.delete(id); }
    this.kisiler.delete(id);
  }

  konum(k: Konum, now: number) {
    let u = this.uzak.get(k.id);
    const kind: Karakter = k.k === 'kiz' ? 'kiz' : 'erkek';
    if (u && u.kind !== kind) { this.scene.remove(u.g); this.uzak.delete(k.id); u = undefined; }
    if (!u) {
      const kisi = this.kisiler.get(k.id) ?? { id: k.id, ad: '…', renk: '#cccccc' };
      const rig = makeCharacter(kind, kisi.renk);
      const g = rig.group;
      const e = etiket(kisi.ad);
      e.position.y = 2.3;
      g.add(e);
      const ses = sesIsareti();
      g.add(ses);
      this.scene.add(g);
      u = { ses, g, rig, kind, hedef: new THREE.Vector3(), hedefYaw: 0, sonGorulme: now, ilk: true, uc: false, once: new THREE.Vector3() };
      this.uzak.set(k.id, u);
    }
    u.hedef.set(k.x, k.y, k.z);
    u.hedefYaw = k.yaw;
    u.uc = !!k.uc;
    u.sonGorulme = now;
    if (u.ilk) { u.g.position.copy(u.hedef); u.once.copy(u.hedef); u.g.rotation.y = k.yaw; u.ilk = false; }
  }

  /** oyuncunun adı (sesli sohbet durumunda) */
  nameOf(id: string): string { return this.kisiler.get(id)?.ad ?? 'Öteki'; }

  /** öteki oyuncunun (yumuşatılmış) konumu; sesli sohbette sesin geldiği yer */
  positionOf(id: string): THREE.Vector3 | null { return this.uzak.get(id)?.g.position ?? null; }

  /** konuşanların başında ses işareti */
  setSpeaking(ids: Set<string>) { for (const [id, u] of this.uzak) u.ses.visible = ids.has(id); }

  update(dt: number, now: number) {
    const a = Math.min(1, dt * 12);
    for (const [id, u] of this.uzak) {
      if (now - u.sonGorulme > 15000) { this.ayrildi(id); continue; }
      u.g.position.lerp(u.hedef, a);
      let d = u.hedefYaw - u.g.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      u.g.rotation.y += d * a;
      const p = u.g.position;
      const speed = dt > 0 ? Math.hypot(p.x - u.once.x, p.z - u.once.z) / dt : 0;
      u.once.copy(p);
      u.rig.animate(dt, speed, u.uc);
    }
  }
}
