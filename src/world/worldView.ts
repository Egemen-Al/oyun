// Dünyayı yükler, parçaları worker'larda mesh'e çevirip sahneye ekler.
import * as THREE from 'three';
import { resolveBlock, type BlockDef } from './blocks';
import { loadChunk, type ChunkData } from './chunk';
import type { AtlasJson, PackedPart } from './mesher';
import type { WorkerIn, WorkerOut } from './mesher.worker';
import { collisionBoxes, type Box } from '../player/collision';
import { applyEdits, SPAWN_OVERRIDE } from './edits';

interface Region { origin: [number, number, number]; size: [number, number, number]; chunk: number; palette: string[]; spawn: [number, number, number]; spawnYaw?: number }

export class WorldView {
  readonly spawn = new THREE.Vector3();
  spawnYaw = 0;
  readonly bounds = new THREE.Box3();
  readonly group = new THREE.Group();
  materials!: { opaque: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial; cutout: THREE.Material; transparent: THREE.Material };
  viewDistance = 160;
  onProgress?: (done: number, total: number) => void;

  private region!: Region;
  private defs: BlockDef[] = [];
  private chunks = new Map<string, ChunkData>();
  private meshes = new Map<string, THREE.Object3D>();
  private atlasTex!: THREE.Texture;
  atlasJson: AtlasJson | null = null;
  private remesher: Worker | null = null;
  private dirty = new Set<string>();
  private busy = false;

  constructor(private scene: THREE.Scene, private baseUrl: string) {
    scene.add(this.group);
  }

  async load(): Promise<void> {
    const [region, atlas] = await Promise.all([
      fetch(this.baseUrl + 'world/region.json?v=' + __VERI__).then((r) => r.json() as Promise<Region>),
      fetch(this.baseUrl + 'textures/atlas.json?v=' + __VERI__).then((r) => r.json() as Promise<AtlasJson>),
    ]);
    this.region = region;
    this.defs = region.palette.map(resolveBlock);
    const [ox, oy, oz] = region.origin, [sx, sy, sz] = region.size;
    this.bounds.set(new THREE.Vector3(ox, oy, oz), new THREE.Vector3(ox + sx, oy + sy, oz + sz));
    this.spawn.set(region.spawn[0] + 0.5, region.spawn[1], region.spawn[2] + 0.5);
    this.spawnYaw = region.spawnYaw ?? 0;
    if (SPAWN_OVERRIDE) {
      this.spawn.set(SPAWN_OVERRIDE.x + 0.5, SPAWN_OVERRIDE.y, SPAWN_OVERRIDE.z + 0.5);
      if (SPAWN_OVERRIDE.yaw !== undefined) this.spawnYaw = SPAWN_OVERRIDE.yaw;
    }

    this.atlasTex = await new THREE.TextureLoader().loadAsync(this.baseUrl + 'textures/atlas.png?v=' + __VERI__);
    const t = this.atlasTex;
    t.flipY = false;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapLinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    this.makeMaterials(false);

    const n = sx / 16, m = sz / 16;
    const order: [number, number][] = [];
    for (let cx = 0; cx < n; cx++) for (let cz = 0; cz < m; cz++) order.push([cx, cz]);
    const scx = (region.spawn[0] - ox) / 16, scz = (region.spawn[2] - oz) / 16;
    order.sort((a, b) => Math.hypot(a[0] - scx, a[1] - scz) - Math.hypot(b[0] - scx, b[1] - scz));

    // Veriyi sırayla indir (aynı anda 12 istek)
    let next = 0, loaded = 0;
    await Promise.all(Array.from({ length: 12 }, async () => {
      while (next < order.length) {
        const [cx, cz] = order[next++];
        const c = await loadChunk(`${this.baseUrl}world/chunks/c_${cx}_${cz}.bin.gz?v=${__VERI__}`, cx, cz, sy);
        this.chunks.set(`${cx},${cz}`, c);
        this.onProgress?.(++loaded, order.length * 2);
      }
    }));

    applyEdits(this.chunks, region.origin, region.palette);

    // Mesh'leri worker'larda üret
    this.atlasJson = atlas;
    const workers = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) },
      () => new Worker(new URL('./mesher.worker.ts', import.meta.url), { type: 'module' }));
    for (const w of workers) w.postMessage({ type: 'init', palette: region.palette, atlas } satisfies WorkerIn);
    let q = 0, meshed = 0;
    await Promise.all(workers.map((w) => new Promise<void>((resolve) => {
      const send = () => {
        if (q >= order.length) { w.terminate(); resolve(); return; }
        const [cx, cz] = order[q++];
        const g = (a: number, b: number) => this.chunks.get(`${a},${b}`);
        w.postMessage({ type: 'mesh', key: `${cx},${cz}`, chunk: g(cx, cz)!, px: g(cx + 1, cz), nx: g(cx - 1, cz), pz: g(cx, cz + 1), nz: g(cx, cz - 1) } satisfies WorkerIn);
      };
      w.onmessage = (ev: MessageEvent<WorkerOut>) => {
        this.addMesh(ev.data);
        this.onProgress?.(order.length + ++meshed, order.length * 2);
        send();
      };
      send();
    })));
  }

  /** Gece parlaması: 0 gündüz, 1 gece (Sky.night ile paylaşılır). */
  night = { value: 0 };

  makeMaterials(standard: boolean) {
    const Mat = standard ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial;
    const extra = standard ? { roughness: 0.92, metalness: 0 } : {};
    const night = this.night;
    const glow = <T extends THREE.Material>(m: T): T => {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = night;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying float vGlow;')
          .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vGlow * vec3(1.0, 0.72, 0.42) * (0.25 + 0.95 * uNight);\n#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => 'glow';
      return m;
    };
    const opaque = glow(new Mat({ map: this.atlasTex, vertexColors: true, ...extra }));
    const cutout = glow(new Mat({ map: this.atlasTex, vertexColors: true, alphaTest: 0.5, ...extra }));
    const transparent = glow(new Mat({ map: this.atlasTex, vertexColors: true, transparent: true, depthWrite: false, ...extra }));
    const old = this.materials;
    this.materials = { opaque, cutout, transparent };
    for (const obj of this.meshes.values()) obj.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = this.materials[o.userData.kind as 'opaque' | 'cutout' | 'transparent'];
    });
    if (old) { old.opaque.dispose(); old.cutout.dispose(); old.transparent.dispose(); }
  }

  private addMesh(m: WorkerOut) {
    const [cx, cz] = m.key.split(',').map(Number);
    const [ox, oy, oz] = this.region.origin;
    const g = new THREE.Group();
    g.position.set(ox + cx * 16, oy, oz + cz * 16);
    for (const kind of ['opaque', 'cutout', 'transparent'] as const) {
      const part: PackedPart = m.mesh[kind];
      if (!part.indices.length) continue;
      const geo = new THREE.BufferGeometry();
      // GPU'ya yüklendikten sonra JS kopyasını bırak (telefonda bellek)
      const free = function (this: THREE.BufferAttribute) { (this as unknown as { array: null }).array = null; };
      const attr = (a: THREE.TypedArray, n: number, norm: boolean) => new THREE.BufferAttribute(a, n, norm).onUpload(free);
      geo.setAttribute('position', attr(part.positions, 3, false));
      geo.setAttribute('normal', attr(part.normals, 3, true));
      geo.setAttribute('uv', attr(part.uvs, 2, true));
      geo.setAttribute('color', attr(part.colors, 3, true));
      geo.setAttribute('glow', attr(part.glow, 1, true));
      geo.setIndex(new THREE.BufferAttribute(part.indices, 1).onUpload(free));
      geo.computeBoundingSphere(); // dizi henüz bellekte
      const mesh = new THREE.Mesh(geo, this.materials[kind]);
      mesh.scale.setScalar(1 / 16);
      mesh.updateMatrix();
      mesh.userData.kind = kind;
      mesh.castShadow = kind !== 'transparent';
      mesh.receiveShadow = true;
      if (kind === 'transparent') mesh.renderOrder = 1;
      mesh.matrixAutoUpdate = false;
      g.add(mesh);
    }
    g.updateMatrixWorld(true);
    g.matrixAutoUpdate = false;
    this.meshes.set(m.key, g);
    this.group.add(g);
  }

  update(camera: THREE.Camera) {
    const p = camera.position;
    for (const [key, g] of this.meshes) {
      const [cx, cz] = key.split(',').map(Number);
      const x = this.region.origin[0] + cx * 16 + 8, z = this.region.origin[2] + cz * 16 + 8;
      g.visible = Math.hypot(x - p.x, z - p.z) < this.viewDistance + 12;
    }
  }

  blockDefAt(x: number, y: number, z: number): BlockDef {
    const [ox, oy, oz] = this.region.origin;
    const lx = Math.floor(x) - ox, ly = Math.floor(y) - oy, lz = Math.floor(z) - oz;
    const c = this.chunks.get(`${lx >> 4},${lz >> 4}`);
    if (!c || ly < 0 || ly >= c.height) return this.defs[0];
    return this.defs[c.blocks[(ly * 16 + (lz & 15)) * 16 + (lx & 15)]] ?? this.defs[0];
  }

  /** Bloğun palet sırası; haritada hiç olmayan blok ilk kullanımda palete eklenir. */
  blockId(name: string): number {
    let i = this.region.palette.indexOf(name);
    if (i < 0) {
      this.region.palette.push(name);
      this.defs.push(resolveBlock(name));
      i = this.region.palette.length - 1;
      this.remesher?.postMessage({ type: 'init', palette: this.region.palette, atlas: this.atlasJson! } satisfies WorkerIn);
    }
    return i;
  }
  blockName(x: number, y: number, z: number): string { return this.region.palette[this.idAt(x, y, z)] ?? 'minecraft:air'; }
  get palette(): readonly string[] { return this.region.palette; }

  private idAt(x: number, y: number, z: number): number {
    const [ox, oy, oz] = this.region.origin;
    const lx = Math.floor(x) - ox, ly = Math.floor(y) - oy, lz = Math.floor(z) - oz;
    const c = this.chunks.get(`${lx >> 4},${lz >> 4}`);
    if (!c || ly < 0 || ly >= c.height) return 0;
    return c.blocks[(ly * 16 + (lz & 15)) * 16 + (lx & 15)];
  }

  /** Yapı modu: bloğu değiştirir ve o parçanın (kenardaysa komşunun da) görüntüsünü yeniden kurar. */
  setBlock(x: number, y: number, z: number, id: number): boolean {
    const [ox, oy, oz] = this.region.origin;
    const lx = Math.floor(x) - ox, ly = Math.floor(y) - oy, lz = Math.floor(z) - oz;
    const cx = lx >> 4, cz = lz >> 4;
    const c = this.chunks.get(`${cx},${cz}`);
    if (!c || ly < 0 || ly >= c.height || id < 0 || id >= this.region.palette.length) return false;
    const i = (ly * 16 + (lz & 15)) * 16 + (lx & 15);
    if (c.blocks[i] === id) return false;
    c.blocks[i] = id;
    this.dirty.add(`${cx},${cz}`);
    if ((lx & 15) === 0) this.dirty.add(`${cx - 1},${cz}`);
    if ((lx & 15) === 15) this.dirty.add(`${cx + 1},${cz}`);
    if ((lz & 15) === 0) this.dirty.add(`${cx},${cz - 1}`);
    if ((lz & 15) === 15) this.dirty.add(`${cx},${cz + 1}`);
    this.pump();
    return true;
  }

  private pump() {
    if (this.busy || !this.dirty.size || !this.atlasJson) return;
    if (!this.remesher) {
      this.remesher = new Worker(new URL('./mesher.worker.ts', import.meta.url), { type: 'module' });
      this.remesher.postMessage({ type: 'init', palette: this.region.palette, atlas: this.atlasJson } satisfies WorkerIn);
      this.remesher.onmessage = (ev: MessageEvent<WorkerOut>) => {
        const old = this.meshes.get(ev.data.key);
        this.addMesh(ev.data);
        if (old) {
          this.group.remove(old);
          old.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        }
        this.busy = false;
        this.pump();
      };
    }
    const key = this.dirty.values().next().value as string;
    this.dirty.delete(key);
    const [cx, cz] = key.split(',').map(Number);
    const g = (a: number, b: number) => this.chunks.get(`${a},${b}`);
    if (!g(cx, cz)) { this.pump(); return; }
    this.busy = true;
    this.remesher.postMessage({ type: 'mesh', key, chunk: g(cx, cz)!, px: g(cx + 1, cz), nx: g(cx - 1, cz), pz: g(cx, cz + 1), nz: g(cx, cz - 1) } satisfies WorkerIn);
  }

  /** Oyuncu çarpışması için: blok koordinatındaki kutular. */
  boxesAt = (x: number, y: number, z: number): Box[] => collisionBoxes(this.blockDefAt(x, y, z));

  /** Yapı modunda hedeflemek için: çarpışmasız bitkiler ve halılar da seçilebilsin. */
  selectBoxesAt = (x: number, y: number, z: number): Box[] => {
    const d = this.blockDefAt(x, y, z);
    if (d.shape === 'none' || d.shape === 'liquid') return [];
    if (d.shape === 'cross' || d.shape === 'torch' || d.shape === 'lantern' || d.shape === 'campfire') return [[0.15, 0, 0.15, 0.85, 0.85, 0.85]];
    if (d.shape === 'layer') return [[0, 0, 0, 1, Math.max(0.0625, d.params?.height ?? 0.0625), 1]];
    if (d.shape === 'door') return [[0, 0, 0, 1, 1, 0.1875]];
    const b = collisionBoxes(d).map((q) => [q[0], q[1], q[2], q[3], Math.min(1, q[4]), q[5]] as Box);
    return b.length ? b : [[0, 0, 0, 1, 1, 1]];
  };

  isSolid(x: number, y: number, z: number): boolean {
    return this.blockDefAt(x, y, z).solid;
  }
}
