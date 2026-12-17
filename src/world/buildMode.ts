// Yapı modu (sağ üstten ya da G ile açılır): Minecraft'taki gibi blok koy ve kır.
// E envanteri açar (sekmeler, arama, 3D simgeler); alttaki 9'luk çubuktan seçilir. Değişiklikler herkese gider ve saklanır.
import * as THREE from 'three';
import type { WorldView } from './worldView';
import type { AtlasJson } from './mesher';
import { resolveBlock } from './blocks';
import { castRay } from '../lego/aim';
import { BlockIcons } from './blockIcons';
import { TABS, ALL_ITEMS, trName } from './blockCatalog';

export interface BlockEdit { x: number; y: number; z: number; b: string }

const REACH = 6;
const HOTBAR_KEY = 'blok-cubugu';
const DEFAULT_HOTBAR = ['snow', 'spruce_planks', 'spruce_log', 'stone_bricks', 'cobblestone', 'glass', 'red_wool', 'lantern', 'spruce_stairs'].map((n) => 'minecraft:' + n);
const NAME_OK = /^minecraft:[a-z0-9_]+(\|[a-z0-9_:=,]+)?$/;
const PILLAR = /(_log|_stem|_wood|_hyphae|basalt|_pillar|bone_block|hay_block|bamboo_block)$/;
const REPLACEABLE = /^minecraft:(air|snow_layer|short_grass|tall_grass|fern|large_fern|water|deadbush|bush|leaf_litter)(\||$)/;

export interface BuildHooks {
  canvas: HTMLCanvasElement;
  touch: boolean;
  locked: () => boolean;
  player: () => { x: number; y: number; z: number };
  send: (e: BlockEdit) => void;
  /** mod açılıp kapanınca (LEGO çubuğunu gizlemek için) */
  onToggle: (on: boolean) => void;
  /** envanter açılınca imleci serbest bırak, kapanınca geri kilitle */
  setOpen: (open: boolean) => void;
}

export class BuildMode {
  on = false;
  private hotbar: string[];
  private sel = 0;
  private icons: BlockIcons;
  private btn = document.createElement('button');
  private bar = document.createElement('div');
  private nameTip = document.createElement('div');
  private inv = document.createElement('div');
  private touchBtns = document.createElement('div');
  private invOpen = false;
  private tab = TABS[0].id;
  private query = '';
  private outline: THREE.LineSegments;
  private tipTimer = 0;

  constructor(private world: WorldView, private camera: THREE.Camera, scene: THREE.Scene, readonly hooks: BuildHooks, atlasUrl: string, atlas: AtlasJson) {
    this.icons = new BlockIcons(atlasUrl, atlas);
    let saved: unknown = null;
    try { saved = JSON.parse(localStorage.getItem(HOTBAR_KEY) ?? 'null'); } catch { /* boş */ }
    this.hotbar = Array.isArray(saved) && saved.length === 9 && saved.every((s) => typeof s === 'string' && ALL_ITEMS.includes(s)) ? saved : [...DEFAULT_HOTBAR];

    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x10131c, transparent: true, opacity: 0.75 }));
    this.outline.visible = false;
    scene.add(this.outline);

    this.btn.className = 'yapi-dugme';
    this.btn.textContent = '🧱';
    this.btn.title = 'Yapı modu (G)';
    this.btn.setAttribute('aria-label', 'Yapı modu');
    this.btn.onclick = (e) => { e.stopPropagation(); this.toggle(); };
    this.bar.className = 'blok-cubuk';
    this.bar.hidden = true;
    this.nameTip.className = 'blok-adi';
    this.inv.className = 'blok-envanter';
    this.inv.hidden = true;
    this.inv.addEventListener('mousedown', (e) => e.stopPropagation());
    this.inv.addEventListener('click', (e) => { if (e.target === this.inv) this.toggleInv(false); });
    this.touchBtns.className = 'blok-dokunma';
    this.touchBtns.hidden = true;
    const kir = document.createElement('button'), koy = document.createElement('button');
    kir.textContent = 'Kır'; koy.textContent = 'Koy';
    kir.onclick = () => this.breakBlock(); koy.onclick = () => this.placeBlock();
    this.touchBtns.append(kir, koy);
    document.body.append(this.btn, this.bar, this.nameTip, this.inv, this.touchBtns);
    void this.icons.ready.then(() => this.renderBar());

    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && !(this.invOpen && e.code === 'Escape')) return;
      if (e.code === 'KeyG' && !e.repeat) this.toggle();
      if (!this.on) return;
      if (e.code === 'KeyE' && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); this.toggleInv(); }
      else if (e.code === 'Escape' && this.invOpen) this.toggleInv(false);
      else if (/^Digit[1-9]$/.test(e.code)) this.select(+e.code.slice(5) - 1);
    }, true);
    hooks.canvas.addEventListener('mousedown', (e) => {
      if (!this.on || !hooks.locked() || this.invOpen) return;
      if (e.button === 0) this.breakBlock();
      else if (e.button === 2) this.placeBlock();
      else if (e.button === 1) this.pickBlock();
    });
    hooks.canvas.addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); });
    window.addEventListener('wheel', (e: WheelEvent) => {
      if (!this.on || !hooks.locked() || this.invOpen) return;
      this.select((this.sel + (e.deltaY > 0 ? 1 : -1) + 9) % 9);
    }, { passive: true });
  }

  toggle(force?: boolean) {
    this.on = force ?? !this.on;
    this.btn.classList.toggle('acik', this.on);
    this.bar.hidden = !this.on;
    this.touchBtns.hidden = !(this.on && this.hooks.touch);
    if (!this.on) { this.toggleInv(false); this.outline.visible = false; }
    document.body.classList.toggle('yapi-modu', this.on);
    this.hooks.onToggle(this.on);
    if (this.on) this.showName();
  }

  /** her karede: bakılan bloğun çerçevesi */
  update() {
    if (!this.on || this.invOpen) { this.outline.visible = false; return; }
    const h = this.aim();
    if (!h) { this.outline.visible = false; return; }
    const [x, y, z] = this.cellOf(h.box);
    const bs = this.world.selectBoxesAt(x, y, z);
    const b = bs.reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.min(a[2], q[2]), Math.max(a[3], q[3]), Math.max(a[4], q[4]), Math.max(a[5], q[5])], [1, 1, 1, 0, 0, 0]);
    this.outline.position.set(x + (b[0] + b[3]) / 2, y + (b[1] + b[4]) / 2, z + (b[2] + b[5]) / 2);
    this.outline.scale.set(b[3] - b[0] + 0.004, b[4] - b[1] + 0.004, b[5] - b[2] + 0.004);
    this.outline.visible = true;
  }

  private select(i: number) {
    if (i < 0 || i > 8) return;
    this.sel = i;
    this.bar.querySelectorAll('.slot').forEach((b, k) => b.classList.toggle('secili', k === i));
    this.inv.querySelectorAll('.env-alt .slot').forEach((b, k) => b.classList.toggle('secili', k === i));
    this.showName();
  }

  private showName() {
    this.nameTip.textContent = trName(this.hotbar[this.sel]);
    this.nameTip.classList.add('gorunur');
    clearTimeout(this.tipTimer);
    this.tipTimer = window.setTimeout(() => this.nameTip.classList.remove('gorunur'), 1600);
  }

  private slot(name: string, cls = 'slot'): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = cls;
    b.title = trName(name);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    this.icons.draw(cv, name);
    b.append(cv);
    return b;
  }

  private renderBar() {
    const row = document.createElement('div');
    row.className = 'cubuk-slotlar';
    this.hotbar.forEach((n, i) => {
      const b = this.slot(n, 'slot' + (i === this.sel ? ' secili' : ''));
      if (!this.hooks.touch) { const s = document.createElement('small'); s.textContent = String(i + 1); b.append(s); }
      b.onclick = (e) => { e.stopPropagation(); this.select(i); };
      row.append(b);
    });
    const open = document.createElement('button');
    open.className = 'env-ac';
    open.textContent = '⋯';
    open.title = 'Bütün bloklar (E)';
    open.onclick = (e) => { e.stopPropagation(); this.toggleInv(); };
    row.append(open);
    this.bar.replaceChildren(row);
  }

  private toggleInv(force?: boolean) {
    const next = force ?? !this.invOpen;
    if (next === this.invOpen) return;
    this.invOpen = next;
    this.inv.hidden = !next;
    document.body.classList.toggle('blok-envanter-acik', next);
    if (next) { this.query = ''; void this.icons.ready.then(() => this.renderInv()); }
    this.hooks.setOpen(next);
  }

  private renderInv() {
    const panel = document.createElement('div');
    panel.className = 'env-pano';

    const tabs = document.createElement('div');
    tabs.className = 'env-sekmeler';
    for (const t of TABS) {
      const b = this.slot(t.icon, 'env-sekme' + (t.id === this.tab && !this.query ? ' acik' : ''));
      b.title = t.ad;
      b.onclick = () => { this.tab = t.id; this.query = ''; this.renderInv(); };
      tabs.append(b);
    }

    const head = document.createElement('div');
    head.className = 'env-baslik';
    const title = document.createElement('b');
    title.textContent = this.query ? 'Arama' : TABS.find((t) => t.id === this.tab)!.ad;
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Ara…';
    search.value = this.query;
    search.oninput = () => { this.query = search.value.trim(); this.fillGrid(grid); title.textContent = this.query ? 'Arama' : TABS.find((t) => t.id === this.tab)!.ad; tabs.querySelectorAll('.env-sekme').forEach((b, k) => b.classList.toggle('acik', !this.query && TABS[k].id === this.tab)); };
    const close = document.createElement('button');
    close.className = 'env-kapat';
    close.textContent = '✕';
    close.title = 'Kapat (E)';
    close.onclick = () => this.toggleInv(false);
    head.append(title, search, close);

    const grid = document.createElement('div');
    grid.className = 'env-izgara';
    this.fillGrid(grid);

    const hint = document.createElement('div');
    hint.className = 'env-ipucu';
    hint.textContent = 'Bir bloğa dokun: aşağıdaki seçili kutuya gelir.';

    const hot = document.createElement('div');
    hot.className = 'env-alt';
    this.hotbar.forEach((n, i) => {
      const b = this.slot(n, 'slot' + (i === this.sel ? ' secili' : ''));
      b.onclick = () => this.select(i);
      hot.append(b);
    });

    panel.append(head, grid, hint, hot);
    const wrap = document.createElement('div');
    wrap.className = 'env-sarmal';
    wrap.append(tabs, panel);
    this.inv.replaceChildren(wrap);
    if (!this.hooks.touch) search.focus({ preventScroll: true });
  }

  private fillGrid(grid: HTMLElement) {
    const q = this.query.toLocaleLowerCase('tr');
    const list = q
      ? ALL_ITEMS.filter((n) => trName(n).toLocaleLowerCase('tr').includes(q) || n.includes(q.replace(/ /g, '_')))
      : TABS.find((t) => t.id === this.tab)!.items;
    grid.replaceChildren(...list.map((n) => {
      const b = this.slot(n);
      b.onclick = () => this.put(n);
      return b;
    }));
    if (!list.length) { const p = document.createElement('p'); p.textContent = 'Böyle bir blok yok.'; grid.append(p); }
  }

  /** envanterden seçilen bloğu çubuğun seçili kutusuna koy */
  private put(name: string) {
    this.hotbar[this.sel] = name;
    localStorage.setItem(HOTBAR_KEY, JSON.stringify(this.hotbar));
    this.renderBar();
    const hot = this.inv.querySelectorAll<HTMLButtonElement>('.env-alt .slot')[this.sel];
    if (hot) { const c = hot.querySelector('canvas')!; this.icons.draw(c, name); hot.title = trName(name); hot.classList.remove('yeni'); void hot.offsetWidth; hot.classList.add('yeni'); }
    this.showName();
  }

  private aim() {
    const o = this.camera.getWorldPosition(new THREE.Vector3());
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    return castRay([o.x, o.y, o.z], [d.x, d.y, d.z], REACH, this.world.selectBoxesAt, []);
  }

  private cellOf(box: readonly number[]): [number, number, number] {
    return [Math.floor(box[0] + 1e-4), Math.floor(box[1] + 1e-4), Math.floor(box[2] + 1e-4)];
  }

  private breakBlock() {
    const h = this.aim();
    if (!h) return;
    const [x, y, z] = this.cellOf(h.box);
    if (this.world.blockName(x, y, z) === 'minecraft:bedrock' && y <= -18) return; // dünyanın tabanı kalsın
    this.apply({ x, y, z, b: 'minecraft:air' }, true);
  }

  /** orta tık: bakılan bloğu çubuğa al */
  private pickBlock() {
    const h = this.aim();
    if (!h) return;
    const [x, y, z] = this.cellOf(h.box);
    const n = this.world.blockName(x, y, z).split('|')[0];
    const found = ALL_ITEMS.find((i) => i === n);
    if (!found) return;
    const at = this.hotbar.indexOf(found);
    if (at >= 0) this.select(at); else this.put(found);
  }

  private placeBlock() {
    const h = this.aim();
    const base = this.hotbar[this.sel];
    if (!h || !base) return;
    const [hx, hy, hz] = this.cellOf(h.box);
    let [x, y, z] = [hx, hy, hz];
    // ot ya da kar katmanına bakıyorsak onun yerine koy, değilse yüzün öbür yanına
    if (!REPLACEABLE.test(this.world.blockName(hx, hy, hz))) { x += Math.round(h.normal[0]); y += Math.round(h.normal[1]); z += Math.round(h.normal[2]); }
    if (!REPLACEABLE.test(this.world.blockName(x, y, z))) return;
    const p = this.hooks.player();
    const def = resolveBlock(base);
    if (def.solid && x + 1 > p.x - 0.3 && x < p.x + 0.3 && z + 1 > p.z - 0.3 && z < p.z + 0.3 && y + 1 > p.y && y < p.y + 1.8) return;
    const d = this.camera.getWorldDirection(new THREE.Vector3());
    const upper = h.normal[1] < 0 || (h.normal[1] === 0 && h.point[1] - Math.floor(h.point[1]) > 0.5);
    let name = base;
    if (def.shape === 'stairs') {
      const f = Math.abs(d.x) > Math.abs(d.z) ? (d.x > 0 ? 0 : 1) : (d.z > 0 ? 2 : 3);
      name = `${base}|upside_down_bit=${upper ? 1 : 0},weirdo_direction=${f}`;
    } else if (def.shape === 'slab') name = `${base}|minecraft:vertical_half=${upper ? 'top' : 'bottom'}`;
    else if (PILLAR.test(base)) name = `${base}|pillar_axis=${h.normal[0] ? 'x' : h.normal[2] ? 'z' : 'y'}`;
    this.apply({ x, y, z, b: name }, true);
  }

  /** yerel ya da uzaktan gelen değişiklik */
  apply(e: BlockEdit, mine = false) {
    if (!NAME_OK.test(e.b) || e.b.length > 120) return;
    const id = e.b === 'minecraft:air' ? 0 : this.world.blockId(e.b);
    if (!this.world.setBlock(e.x, e.y, e.z, id)) return;
    if (mine) this.hooks.send(e);
  }
}
