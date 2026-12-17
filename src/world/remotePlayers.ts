// Öteki oyuncular: şimdilik basit bir şekil (renkli gövde + bakış yönünü gösteren göz bandı + ad etiketi).
// Karakterler en son gelecek; o zaman sadece makeBody değişir.
import * as THREE from 'three';
import type { Konum, Kisi } from '../net/presence';

interface Uzak { g: THREE.Group; hedef: THREE.Vector3; hedefYaw: number; sonGorulme: number; ilk: boolean }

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

function makeBody(renk: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: renk, roughness: 0.35, metalness: 0.05 });
  const govde = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 4, 12), mat);
  govde.position.y = 0.85;
  govde.castShadow = true;
  const bant = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: '#1b2238', roughness: 0.2 }));
  bant.position.set(0, 1.5, -0.22); // -z: baktığı yön (kamera gibi)
  g.add(govde, bant);
  return g;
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
    if (!u) {
      const kisi = this.kisiler.get(k.id) ?? { id: k.id, ad: '…', renk: '#cccccc' };
      const g = makeBody(kisi.renk);
      const e = etiket(kisi.ad);
      e.position.y = 2.15;
      g.add(e);
      this.scene.add(g);
      u = { g, hedef: new THREE.Vector3(), hedefYaw: 0, sonGorulme: now, ilk: true };
      this.uzak.set(k.id, u);
    }
    u.hedef.set(k.x, k.y, k.z);
    u.hedefYaw = k.yaw;
    u.sonGorulme = now;
    if (u.ilk) { u.g.position.copy(u.hedef); u.g.rotation.y = k.yaw; u.ilk = false; }
  }

  update(dt: number, now: number) {
    const a = Math.min(1, dt * 12);
    for (const [id, u] of this.uzak) {
      if (now - u.sonGorulme > 15000) { this.ayrildi(id); continue; }
      u.g.position.lerp(u.hedef, a);
      let d = u.hedefYaw - u.g.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      u.g.rotation.y += d * a;
    }
  }
}
