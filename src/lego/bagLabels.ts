// Ortak sette torbaların üstündeki numaralar: biten torbada yalnızca sayı, yapılanda sayı ve kimin yaptığı.
import * as THREE from 'three';
import type { BagLabel } from './buildManager';

const COLORS: Record<BagLabel['kind'], [string, string]> = {
  bitti: ['#2f9e44', '#ffffff'],
  yapiliyor: ['#f2c94c', '#2b2b2b'],
  bos: ['#ffffffcc', '#333333'],
};

export class BagLabels {
  private group = new THREE.Group();
  private items = new Map<string, { s: THREE.Sprite; sig: string }>();

  constructor(scene: THREE.Scene) {
    this.group.name = 'torba-etiketleri';
    scene.add(this.group);
  }

  set(list: BagLabel[]) {
    const keep = new Set<string>();
    for (const l of list) {
      keep.add(l.key);
      const sig = l.text + '|' + l.kind;
      let it = this.items.get(l.key);
      if (!it || it.sig !== sig) {
        if (it) { this.group.remove(it.s); (it.s.material as THREE.SpriteMaterial).map?.dispose(); it.s.material.dispose(); }
        const s = this.sprite(l);
        it = { s, sig };
        this.items.set(l.key, it);
        this.group.add(s);
      }
      it.s.position.set(l.x, l.y, l.z);
    }
    for (const [k, it] of this.items) if (!keep.has(k)) { this.group.remove(it.s); (it.s.material as THREE.SpriteMaterial).map?.dispose(); it.s.material.dispose(); this.items.delete(k); }
  }

  private sprite(l: BagLabel) {
    const fs = 64, pad = 22;
    const c = document.createElement('canvas');
    const g = c.getContext('2d')!;
    g.font = `bold ${fs}px system-ui, sans-serif`;
    const w = Math.max(fs + pad, Math.ceil(g.measureText(l.text).width) + pad * 2), h = fs + pad;
    c.width = w; c.height = h;
    const [bg, fg] = COLORS[l.kind];
    g.fillStyle = bg;
    const r = h / 2;
    g.beginPath(); g.roundRect(0, 0, w, h, r); g.fill();
    g.font = `bold ${fs}px system-ui, sans-serif`;
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(l.text, w / 2, h / 2 + 3);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, opacity: 0.9, sizeAttenuation: false }));
    s.renderOrder = 10;
    // ekranda hep aynı küçük boyutta: yaklaşınca büyüyüp LEGO'yu kapatmaz
    const scale = 0.045;
    s.scale.set((w / h) * scale, scale, 1);
    s.center.set(0.5, 0); // etiket noktanın üstünde dursun
    return s;
  }
}
