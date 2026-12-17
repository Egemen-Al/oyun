// Yapı modu (sağ üstten açılır): Minecraft'taki gibi blok koy ve kır. Değişiklikler herkese gider ve saklanır.
import * as THREE from 'three';
import type { WorldView } from './worldView';
import type { AtlasJson } from './mesher';
import { resolveBlock } from './blocks';
import { castRay } from '../lego/aim';

export interface BlockEdit { x: number; y: number; z: number; b: string }

const BLOCKS = [
  'minecraft:snow', 'minecraft:spruce_planks', 'minecraft:oak_planks', 'minecraft:birch_planks', 'minecraft:dark_oak_planks',
  'minecraft:spruce_log|pillar_axis=y', 'minecraft:stripped_spruce_log|pillar_axis=y', 'minecraft:stone_bricks', 'minecraft:cobblestone',
  'minecraft:smooth_stone', 'minecraft:quartz_block|pillar_axis=y', 'minecraft:glass', 'minecraft:packed_ice', 'minecraft:blue_ice',
  'minecraft:white_wool', 'minecraft:red_wool', 'minecraft:green_wool', 'minecraft:light_blue_wool', 'minecraft:yellow_wool',
  'minecraft:white_concrete', 'minecraft:red_concrete', 'minecraft:mud_bricks', 'minecraft:lantern', 'minecraft:sea_lantern',
];
const TR: Record<string, string> = {
  snow: 'Kar', spruce_planks: 'Ladin tahta', oak_planks: 'Meşe tahta', birch_planks: 'Huş tahta', dark_oak_planks: 'Koyu meşe tahta',
  spruce_log: 'Ladin kütük', stripped_spruce_log: 'Soyulmuş kütük', stone_bricks: 'Taş tuğla', cobblestone: 'Parke taşı',
  smooth_stone: 'Düz taş', quartz_block: 'Kuvars', glass: 'Cam', packed_ice: 'Sıkışmış buz', blue_ice: 'Mavi buz',
  white_wool: 'Beyaz yün', red_wool: 'Kırmızı yün', green_wool: 'Yeşil yün', light_blue_wool: 'Açık mavi yün', yellow_wool: 'Sarı yün',
  white_concrete: 'Beyaz beton', red_concrete: 'Kırmızı beton', mud_bricks: 'Kerpiç', lantern: 'Fener', sea_lantern: 'Deniz feneri',
};
const REACH = 6;

export interface BuildHooks {
  canvas: HTMLCanvasElement;
  touch: boolean;
  locked: () => boolean;
  /** oyuncunun kutusu (koyulan blok içine girmesin) */
  player: () => { x: number; y: number; z: number };
  send: (e: BlockEdit) => void;
  /** mod açılıp kapanınca (LEGO çubuğunu gizlemek için) */
  onToggle: (on: boolean) => void;
}

export class BuildMode {
  on = false;
  private blocks: { name: string; id: number }[];
  private sel = 0;
  private btn = document.createElement('button');
  private bar = document.createElement('div');
  private touchBtns = document.createElement('div');
  private edits = new Map<string, string>();

  constructor(private world: WorldView, private camera: THREE.Camera, readonly hooks: BuildHooks, atlasUrl: string, atlas: AtlasJson) {
    this.blocks = BLOCKS.map((name) => ({ name, id: world.blockId(name) })).filter((b) => b.id > 0);
    this.btn.className = 'yapi-dugme';
    this.btn.textContent = '🧱';
    this.btn.title = 'Yapı modu (G)';
    this.btn.setAttribute('aria-label', 'Yapı modu');
    this.btn.onclick = (e) => { e.stopPropagation(); this.toggle(); };
    this.bar.className = 'blok-cubuk';
    this.bar.hidden = true;
    this.touchBtns.className = 'blok-dokunma';
    this.touchBtns.hidden = true;
    const kir = document.createElement('button'), koy = document.createElement('button');
    kir.textContent = 'Kır'; koy.textContent = 'Koy';
    kir.onclick = () => this.breakBlock(); koy.onclick = () => this.placeBlock();
    this.touchBtns.append(kir, koy);
    document.body.append(this.btn, this.bar, this.touchBtns);
    void this.renderBar(atlasUrl, atlas);
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.code === 'KeyG' && !e.repeat) this.toggle();
      else if (this.on && /^Digit[1-9]$/.test(e.code)) this.select(+e.code.slice(5) - 1);
    });
    hooks.canvas.addEventListener('mousedown', (e) => {
      if (!this.on || !hooks.locked()) return;
      if (e.button === 0) this.breakBlock();
      else if (e.button === 2) this.placeBlock();
    });
    hooks.canvas.addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); });
    window.addEventListener('wheel', (e: WheelEvent) => {
      if (!this.on || !hooks.locked()) return;
      this.select((this.sel + (e.deltaY > 0 ? 1 : -1) + this.blocks.length) % this.blocks.length);
    }, { passive: true });
  }

  toggle(force?: boolean) {
    this.on = force ?? !this.on;
    this.btn.classList.toggle('acik', this.on);
    this.bar.hidden = !this.on;
    this.touchBtns.hidden = !(this.on && this.hooks.touch);
    document.body.classList.toggle('yapi-modu', this.on);
    this.hooks.onToggle(this.on);
  }

  private select(i: number) {
    if (!this.blocks[i]) return;
    this.sel = i;
    [...this.bar.querySelectorAll('button')].forEach((b, k) => b.classList.toggle('secili', k === i));
    const name = this.bar.querySelector('.blok-ad');
    if (name) name.textContent = this.label(this.blocks[i].name);
  }

  private label(n: string) {
    const k = n.replace(/^minecraft:/, '').split('|')[0];
    return TR[k] ?? k;
  }

  private async renderBar(atlasUrl: string, atlas: AtlasJson) {
    const img = new Image();
    img.src = atlasUrl;
    await img.decode().catch(() => undefined);
    const row = document.createElement('div');
    row.className = 'cubuk-slotlar';
    this.blocks.forEach((b, i) => {
      const btn = document.createElement('button');
      btn.className = 'slot' + (i === this.sel ? ' secili' : '');
      btn.title = this.label(b.name);
      const cv = document.createElement('canvas');
      cv.width = cv.height = 32;
      const uv = atlas.tiles[resolveBlock(b.name).tex.side];
      const ctx = cv.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      if (uv && img.naturalWidth) ctx.drawImage(img, uv[0] * atlas.width, uv[1] * atlas.height, (uv[2] - uv[0]) * atlas.width, (uv[3] - uv[1]) * atlas.height, 0, 0, 32, 32);
      btn.append(cv);
      if (i < 9 && !this.hooks.touch) { const s = document.createElement('small'); s.textContent = String(i + 1); btn.append(s); }
      btn.onclick = (e) => { e.stopPropagation(); this.select(i); };
      row.append(btn);
    });
    const head = document.createElement('div');
    head.className = 'cubuk-baslik';
    const t = document.createElement('b'); t.textContent = 'Yapı modu';
    const n = document.createElement('span'); n.className = 'blok-ad'; n.textContent = ' · ' + this.label(this.blocks[this.sel]?.name ?? '');
    const h = document.createElement('span');
    h.textContent = this.hooks.touch ? '' : ' · Sol tık kır, sağ tık koy, G kapatır';
    head.append(t, n, h);
    this.bar.replaceChildren(head, row);
  }

  private aim() {
    const o = this.camera.getWorldPosition(new THREE.Vector3());
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    return castRay([o.x, o.y, o.z], [d.x, d.y, d.z], REACH, this.world.boxesAt, []);
  }

  private breakBlock() {
    const h = this.aim();
    if (!h) return;
    // vuruşun biraz içinden, hangi bloğa ait olduğunu bul
    const x = Math.floor(h.point[0] - h.normal[0] * 0.01), y = Math.floor(h.point[1] - h.normal[1] * 0.01), z = Math.floor(h.point[2] - h.normal[2] * 0.01);
    this.apply({ x, y, z, b: 'minecraft:air' }, true);
  }

  private placeBlock() {
    const h = this.aim();
    const b = this.blocks[this.sel];
    if (!h || !b) return;
    const x = Math.floor(h.point[0] + h.normal[0] * 0.01), y = Math.floor(h.point[1] + h.normal[1] * 0.01), z = Math.floor(h.point[2] + h.normal[2] * 0.01);
    const p = this.hooks.player();
    // oyuncunun içine blok koyma (gövde 0.6 geniş, 1.8 boy)
    if (x + 1 > p.x - 0.3 && x < p.x + 0.3 && z + 1 > p.z - 0.3 && z < p.z + 0.3 && y + 1 > p.y && y < p.y + 1.8) return;
    if (this.world.blockName(x, y, z) !== 'minecraft:air' && !/snow_layer|short_grass|tall_grass|fern/.test(this.world.blockName(x, y, z))) return;
    this.apply({ x, y, z, b: b.name }, true);
  }

  /** yerel ya da uzaktan gelen değişiklik */
  apply(e: BlockEdit, mine = false) {
    const id = e.b === 'minecraft:air' ? 0 : this.world.blockId(e.b);
    if (id < 0) return;
    if (!this.world.setBlock(e.x, e.y, e.z, id) && !mine) return;
    this.edits.set(`${e.x},${e.y},${e.z}`, e.b);
    if (mine) this.hooks.send(e);
  }
}
