// Dünyada duran, tıklanınca ışınlayan yazılar. Bilgisayarda nişangâhla bakıp tıkla, telefonda yazıya dokun.
import * as THREE from 'three';
import { PORTALS, rayHitsBox, type Portal } from './portalMath';

const W = 3.2, H = 0.8, REACH = 10;

function label(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(12,20,40,0.78)';
  g.beginPath(); g.roundRect(4, 4, 504, 120, 28); g.fill();
  g.strokeStyle = '#9fd8ff'; g.lineWidth = 5; g.stroke();
  g.fillStyle = '#ffffff';
  g.font = '600 50px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('✦ ' + text + ' ✦', 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Portals {
  private items: { p: Portal; sprite: THREE.Sprite; mat: THREE.SpriteMaterial }[] = [];
  private aimed: Portal | null = null;
  private ray = new THREE.Raycaster();

  constructor(scene: THREE.Scene, private camera: THREE.Camera, private canvas: HTMLCanvasElement, private go: (p: Portal) => void) {
    for (const p of PORTALS) {
      const mat = new THREE.SpriteMaterial({ map: label(p.text), depthTest: true, transparent: true, fog: false });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(...p.at);
      sprite.scale.set(W, H, 1);
      scene.add(sprite);
      this.items.push({ p, sprite, mat });
    }
    // bilgisayar: fare kilitliyken tıklama, nişangâhın baktığı yazıyı çalıştırır
    canvas.addEventListener('click', () => { if (document.pointerLockElement === canvas && this.aimed) this.go(this.aimed); });
    // telefon: kısa dokunuş
    let start: { x: number; y: number; t: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') start = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse') return;
      const t = e;
      if (!start || performance.now() - start.t > 300 || Math.hypot(t.clientX - start.x, t.clientY - start.y) > 12) return;
      const p = this.pick((t.clientX / innerWidth) * 2 - 1, -(t.clientY / innerHeight) * 2 + 1);
      if (p) this.go(p);
    });
  }

  private pick(nx: number, ny: number): Portal | null {
    this.ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    for (const it of this.items) {
      // yazı her zaman kameraya döner; kalın bir kutu yeterince iyi
      const half = [W / 2, H / 2, W / 2];
      if (rayHitsBox([o.x, o.y, o.z], [d.x, d.y, d.z], it.p.at, half, REACH)) return it.p;
    }
    return null;
  }

  /** her kare: nişangâhın altındaki yazı parlar */
  update(time: number) {
    this.aimed = this.pick(0, 0);
    for (const it of this.items) {
      const on = it.p === this.aimed;
      const s = on ? 1.08 : 1 + Math.sin(time * 2) * 0.02;
      it.sprite.scale.set(W * s, H * s, 1);
      it.mat.color.setScalar(on ? 1.25 : 1);
    }
  }
}
