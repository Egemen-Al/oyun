// Envanter için 3D (izometrik) blok simgeleri: atlas dokularından, WebGL'siz, 2D canvas ile.
import { resolveBlock, type BlockDef } from './blocks';
import type { AtlasJson } from './mesher';

type B = [number, number, number, number, number, number];

export class BlockIcons {
  private shades: HTMLCanvasElement[] = [];
  private cache = new Map<string, HTMLCanvasElement>();
  ready: Promise<void>;

  constructor(atlasUrl: string, private atlas: AtlasJson, private size = 64) {
    this.ready = (async () => {
      const img = new Image();
      img.src = atlasUrl;
      await img.decode();
      // üst 1.0, sol 0.8, sağ 0.62 aydınlık (Minecraft envanterindeki gibi)
      for (const k of [1, 0.8, 0.62]) {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const x = c.getContext('2d')!;
        x.drawImage(img, 0, 0);
        if (k < 1) {
          x.globalCompositeOperation = 'source-atop';
          x.fillStyle = `rgba(0,0,0,${1 - k})`;
          x.fillRect(0, 0, c.width, c.height);
        }
        this.shades.push(c);
      }
    })();
  }

  /** Simgeyi verilen canvas'a çizer (önce hazır olmalı). */
  draw(target: HTMLCanvasElement, name: string) {
    let c = this.cache.get(name);
    if (!c) { c = this.render(name); this.cache.set(name, c); }
    const ctx = target.getContext('2d')!;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, 0, 0, target.width, target.height);
  }

  private tile(t: string) { return this.atlas.tiles[t] ?? this.atlas.tiles['eksik']; }

  private render(name: string): HTMLCanvasElement {
    const S = this.size;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const d = resolveBlock(name);
    const p = d.params ?? {};
    const flat = () => this.face(ctx, d.tex.side, 0, [S * 0.1, S * 0.1], [S * 0.8, 0], [0, S * 0.8], 0, 0, 1, 1);
    switch (d.shape) {
      case 'cross': case 'lantern': case 'torch': case 'campfire': case 'door': flat(); break;
      case 'pane': flat(); break;
      case 'slab': this.boxes(ctx, d, [[0, 0, 0, 1, 0.5, 1]]); break;
      case 'layer': this.boxes(ctx, d, [[0, 0, 0, 1, Math.max(0.125, p.height ?? 0.125), 1]]); break;
      case 'stairs': this.boxes(ctx, d, [[0, 0, 0, 1, 0.5, 1], [0, 0.5, 0, 1, 1, 0.5]]); break;
      case 'fence': this.boxes(ctx, d, [[0.1, 0.375, 0.44, 0.9, 0.5, 0.56], [0.1, 0.75, 0.44, 0.9, 0.875, 0.56], [0.06, 0, 0.42, 0.22, 1, 0.58], [0.78, 0, 0.42, 0.94, 1, 0.58]]); break;
      case 'wall': this.boxes(ctx, d, [[0, 0, 0.3, 1, 0.8, 0.7], [0.25, 0, 0.25, 0.75, 1, 0.75]]); break;
      case 'liquid': this.boxes(ctx, d, [[0, 0, 0, 1, 0.875, 1]]); break;
      default: this.boxes(ctx, d, [[0, 0, 0, 1, 1, 1]]);
    }
    return c;
  }

  // izometrik izdüşüm: +x sağ-aşağı, +z sol-aşağı, +y yukarı
  private P(x: number, y: number, z: number): [number, number] {
    const S = this.size, s = S * 0.47;
    return [S / 2 + (x - z) * s * 0.866, S * 0.5 + (x + z - 1) * s * 0.5 - (y - 0.5) * s];
  }

  private boxes(ctx: CanvasRenderingContext2D, d: BlockDef, list: B[]) {
    // arkadan öne
    list.sort((a, b) => (a[1] - b[1]) || ((a[0] + a[2]) - (b[0] + b[2])));
    for (const [x0, y0, z0, x1, y1, z1] of list) {
      const sub = (a: [number, number], b: [number, number]): [number, number] => [b[0] - a[0], b[1] - a[1]];
      // üst yüz
      let O = this.P(x0, y1, z0);
      this.face(ctx, d.tex.top, 0, O, sub(O, this.P(x1, y1, z0)), sub(O, this.P(x0, y1, z1)), x0, z0, x1 - x0, z1 - z0);
      // sol yüz (+z)
      O = this.P(x0, y1, z1);
      this.face(ctx, d.tex.side, 1, O, sub(O, this.P(x1, y1, z1)), sub(O, this.P(x0, y0, z1)), x0, 1 - y1, x1 - x0, y1 - y0);
      // sağ yüz (+x)
      O = this.P(x1, y1, z1);
      this.face(ctx, d.tex.side, 2, O, sub(O, this.P(x1, y1, z0)), sub(O, this.P(x1, y0, z1)), 1 - z1, 1 - y1, z1 - z0, y1 - y0);
    }
  }

  /** dokunun (u,v,w,h) kesrini O + U*s + V*t paralelkenarına çizer */
  private face(ctx: CanvasRenderingContext2D, tex: string, shade: number, O: [number, number], U: [number, number], V: [number, number], u: number, v: number, w: number, h: number) {
    const r = this.tile(tex);
    const img = this.shades[shade];
    if (!r || !img) return;
    const W = img.width, H = img.height;
    const sx = r[0] * W, sy = r[1] * H, tw = (r[2] - r[0]) * W, th = (r[3] - r[1]) * H;
    ctx.save();
    ctx.setTransform(U[0], U[1], V[0], V[1], O[0], O[1]);
    // 0.01 taşma: yüzler arasında ince çizgi kalmasın
    ctx.drawImage(img, sx + u * tw, sy + v * th, Math.max(0.5, w * tw), Math.max(0.5, h * th), -0.005, -0.005, 1.01, 1.01);
    ctx.restore();
  }
}
