// LEGO parçalarını parlak plastik olarak çizer. Her (parça, renk, ayrıntı) için tek InstancedMesh.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { decodePart, LDU, type PartData } from './partData';
import { CellBoxes, placementBox, matrixBox } from './collide';

export interface LegoColor { name: string; hex: string; alpha?: number; finish: string }
export interface PartInfo { name: string; tris: number; trisLo: number; box: number[]; basic?: boolean }
/** x,y,z blok. m yoksa: parçanın altı y'de, rotY ile döner. m varsa: x,y,z setin kökü, m 3x3+öteleme (LDU, Y yukarı) */
export interface Placement { part: string; color: number; x: number; y: number; z: number; rotY?: number; m?: number[]; ghost?: boolean; next?: boolean }

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(buf);
  if (b.length < 2 || b[0] !== 0x1f || b[1] !== 0x8b) return buf; // geliştirme sunucusu açmış olabilir
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export class LegoView {
  readonly group = new THREE.Group();
  /** oyuncunun içinden geçemediği parça kutuları */
  readonly cells = new CellBoxes();
  parts: Record<string, PartInfo> = {};
  colors: Record<string, LegoColor> = {};
  private geos = new Map<string, Promise<THREE.BufferGeometry>>();
  private mats = new Map<string, THREE.Material>();
  private envMap: THREE.Texture | null = null;
  /** sıradaki torbanın parçaları: nereye takılacağını gösteren yarı saydam buz mavisi */
  private ghostMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.22, depthWrite: false });
  /** sıradaki parça: daha belirgin, sarı */
  private nextMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.7, depthWrite: false });
  private gen = 0;
  private meshes: THREE.InstancedMesh[] = [];
  private placements: Placement[] = [];
  /** yüksek: 48 dilimli yuvarlaklar ve cilalı (clearcoat) yüzey; değilse 16 dilim, sade parlaklık */
  private high = true;
  private shadows = true;

  constructor(private scene: THREE.Scene, private renderer: THREE.WebGLRenderer, private base: string, private night: { value: number }) {
    scene.add(this.group);
  }

  async load(): Promise<void> {
    const [parts, colors] = await Promise.all([
      fetch(this.base + 'lego/parts.json?v=' + __VERI__).then((r) => r.json()),
      fetch(this.base + 'lego/colors.json?v=' + __VERI__).then((r) => r.json()),
    ]);
    this.parts = parts;
    this.colors = colors;
    // parlak plastik için yansıma: sahnenin kendisine değil, yalnızca LEGO malzemelerine
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }

  setQuality(high: boolean, shadows: boolean) {
    const changed = high !== this.high || shadows !== this.shadows;
    this.high = high;
    this.shadows = shadows;
    if (changed && this.placements.length) void this.build(this.placements);
  }

  /** Gece yansımalar kısılır, yoksa karanlıkta parçalar parlar */
  update() {
    const k = 1 - 0.85 * this.night.value;
    for (const m of this.mats.values()) (m as THREE.MeshStandardMaterial).envMapIntensity = k;
  }

  private geometry(part: string): Promise<THREE.BufferGeometry> {
    const key = part + (this.high ? '' : '.lo');
    let g = this.geos.get(key);
    if (!g) {
      g = fetch(`${this.base}lego/parts/${key}.bin.gz?v=${__VERI__}`)
        .then((r) => { if (!r.ok) throw new Error(part + ' yüklenemedi'); return r.arrayBuffer(); })
        .then(gunzip)
        .then((b) => toGeometry(decodePart(b)));
      this.geos.set(key, g);
    }
    return g;
  }

  private material(code: number): THREE.Material {
    const key = code + (this.high ? 'h' : 'l');
    let m = this.mats.get(key);
    if (m) return m;
    const c = this.colors[code] ?? this.colors[71];
    const color = new THREE.Color(c.hex);
    const clear = c.finish === 'seffaf';
    const metal = c.finish === 'krom' || c.finish === 'metal';
    const p = {
      color,
      roughness: metal ? 0.15 : c.finish === 'lastik' ? 0.8 : clear ? 0.05 : 0.25,
      metalness: metal ? 0.9 : c.finish === 'inci' ? 0.4 : 0,
      envMap: this.envMap,
      transparent: clear,
      opacity: clear ? Math.max(0.35, c.alpha ?? 0.5) : 1,
      depthWrite: !clear,
    };
    m = this.high
      ? new THREE.MeshPhysicalMaterial({ ...p, clearcoat: clear || metal ? 0 : 0.8, clearcoatRoughness: 0.08 })
      : new THREE.MeshStandardMaterial(p);
    this.mats.set(key, m);
    return m;
  }

  /** Verilen yerleşimleri (blok koordinatı, parçanın altı y'de) çizer; öncekileri siler */
  async build(list: Placement[]) {
    const gen = ++this.gen;
    this.placements = list;
    this.cells.clear();
    for (const p of list) if (this.parts[p.part] && !p.ghost) this.cells.add(p.m ? matrixBox(this.parts[p.part].box, p.m, LDU, p) : placementBox(this.parts[p.part].box, LDU, p));
    const byKey = new Map<string, Placement[]>();
    for (const p of list) {
      if (!this.parts[p.part]) continue;
      const k = p.part + '|' + p.color + (p.next ? '|n' : p.ghost ? '|g' : '');
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k)!.push(p);
    }
    const made: THREE.InstancedMesh[] = [];
    const tmp = new THREE.Object3D();
    const mat4 = new THREE.Matrix4();
    await Promise.all([...byKey].map(async ([k, items]) => {
      const [part, color, ghost] = k.split('|');
      const geo = await this.geometry(part);
      const groups = geo.groups;
      const mats = groups.map((g) => (ghost === 'n' ? this.nextMat : ghost ? this.ghostMat : this.material(g.materialIndex === 16 ? +color : g.materialIndex!)));
      // InstancedMesh malzeme dizisinde grupların materialIndex'i sıra numarası olmalı
      const g2 = geo.clone();
      g2.groups.forEach((g, i) => (g.materialIndex = i));
      const mesh = new THREE.InstancedMesh(g2, mats, items.length);
      const minY = this.parts[part].box[1];
      items.forEach((p, i) => {
        if (p.m) {
          const m = p.m;
          mat4.set(
            m[0] * LDU, m[1] * LDU, m[2] * LDU, p.x + m[9] * LDU,
            m[3] * LDU, m[4] * LDU, m[5] * LDU, p.y + m[10] * LDU,
            m[6] * LDU, m[7] * LDU, m[8] * LDU, p.z + m[11] * LDU,
            0, 0, 0, 1,
          );
          mesh.setMatrixAt(i, mat4);
        } else {
          tmp.position.set(p.x, p.y - minY * LDU, p.z);
          tmp.rotation.set(0, p.rotY ?? 0, 0);
          tmp.scale.setScalar(LDU);
          tmp.updateMatrix();
          mesh.setMatrixAt(i, tmp.matrix);
        }
      });
      mesh.castShadow = this.shadows && !ghost;
      mesh.receiveShadow = this.shadows && !ghost;
      mesh.computeBoundingSphere();
      made.push(mesh);
    }));
    if (gen !== this.gen) { for (const m of made) m.geometry.dispose(); return; } // daha yenisi başladı
    for (const m of this.meshes) { this.group.remove(m); m.geometry.dispose(); }
    this.meshes = made;
    for (const m of made) this.group.add(m);
  }
}

function toGeometry(p: PartData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(p.normal, 4), 3, 0, true));
  g.setIndex(new THREE.BufferAttribute(p.index, 1));
  for (const gr of p.groups) g.addGroup(gr.start, gr.count, gr.color);
  g.computeBoundingSphere();
  return g;
}
