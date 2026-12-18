// Eldeki parça: baktığın yeri çerçeveler, parçanın takılacağı yeri gösterir, tıklayınca takar.
import * as THREE from 'three';
import type { LegoView } from './legoView';
import type { BuildManager } from './buildManager';
import type { Box } from '../player/collision';
import { castRay, rayBox, snapStud, type CastHit } from './aim';
import { BUILD_AREA } from '../world/edits';
import type { Origin } from './sets';

export const REACH = 8;

export class Hand {
  /** elde tutulan parça (envanterden seçilen) */
  selected: { part: string; color: number } | null = null;
  /** setin dönüşü, ilk parça takılmadan önce R ile */
  rot = 0;
  /** şu an tıklanınca takılabilir mi */
  canPlace = false;
  /** ilk parça için ipucu metni ya da boş */
  hint = '';
  private placeIdx = -1;
  private firstOrigin: Origin | null = null;
  private outline: THREE.LineSegments;
  hit: CastHit | null = null;
  /** taşıma: setin kapladığı kutu (kök 0'dayken) ve dönüşü */
  moving: { num: string; r: number; box: number[] | null; done: (o: Origin) => Promise<void> } | null = null;
  onMoved: () => void = () => {};
  private moveOrigin: Origin | null = null;
  private moveBox: THREE.LineSegments;

  constructor(scene: THREE.Scene, private lv: LegoView, private bm: BuildManager, private worldAt: (x: number, y: number, z: number) => Box[]) {
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    g.translate(0.5, 0.5, 0.5);
    this.outline = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x10131c, transparent: true, opacity: 0.55, depthTest: true }));
    this.outline.visible = false;
    this.outline.renderOrder = 3;
    scene.add(this.outline);
    const mg = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    mg.translate(0.5, 0.5, 0.5);
    this.moveBox = new THREE.LineSegments(mg, new THREE.LineBasicMaterial({ color: 0x5cff8a, depthTest: false, transparent: true }));
    this.moveBox.visible = false;
    this.moveBox.renderOrder = 5;
    scene.add(this.moveBox);
  }

  /** taşırken R: 90° çevir (kutu yeniden hesaplanır) */
  async rotateMove() {
    const m = this.moving;
    if (!m) return;
    m.r = (m.r + 1) % 4;
    m.box = await this.bm.bounds(m.num, m.r);
  }

  /** panel açıkken elde parça gösterilmez */
  hidden = false;

  update(camera: THREE.Camera) {
    const hs = this.selected && !this.hidden && !this.moving && this.bm.mySet() && !this.bm.activeFinished() ? this.selected : null;
    this.lv.setHeld(camera, hs?.part ?? null, hs?.color ?? 0);
    const o = camera.getWorldPosition(new THREE.Vector3());
    const d = camera.getWorldDirection(new THREE.Vector3());
    const hit = (this.hit = castRay([o.x, o.y, o.z], [d.x, d.y, d.z], REACH, this.worldAt, this.lv.boxes));
    if (hit) {
      const b = hit.box, e = 0.004;
      this.outline.position.set(b[0] - e, b[1] - e, b[2] - e);
      this.outline.scale.set(b[3] - b[0] + 2 * e, b[4] - b[1] + 2 * e, b[5] - b[2] + 2 * e);
      this.outline.visible = true;
    } else this.outline.visible = false;

    this.canPlace = false;
    this.hint = '';
    this.moveOrigin = null;
    this.moveBox.visible = false;
    if (this.moving && !this.hidden) {
      this.lv.setGhost('el', null); this.lv.setGhost('hedef', null);
      const m = this.moving, b = m.box;
      // yere ya da bir şeyin üstüne bakıyorsan oraya oturur; değilse havada, baktığın yönde durur
      const up = hit && hit.normal[1] === 1 && hit.t < 14;
      const dist = Math.min(hit ? hit.t - 0.4 : 7, 7);
      const p = up ? hit!.point : [o.x + d.x * dist, o.y + d.y * dist, o.z + d.z * dist];
      const at = { x: snapStud(p[0]), y: up ? p[1] : Math.round(p[1] * 8) / 8, z: snapStud(p[2]) };
      const inside = at.x > BUILD_AREA.x0 && at.x < BUILD_AREA.x1 && at.z > BUILD_AREA.z0 && at.z < BUILD_AREA.z1;
      if (!b || !inside) { this.hint = 'LEGO alanının içine bak · Esc: vazgeç'; return; }
      const org: Origin = { x: at.x - (b[0] + b[3]) / 2, y: at.y - b[1], z: at.z - (b[2] + b[5]) / 2, r: m.r };
      this.moveBox.position.set(org.x + b[0], org.y + b[1], org.z + b[2]);
      this.moveBox.scale.set(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
      this.moveBox.visible = true;
      this.moveOrigin = org;
      this.canPlace = true;
      this.hint = up ? 'Tıkla: buraya koy · R: çevir · Esc: vazgeç' : 'Havada · Tıkla: buraya koy · R: çevir · Esc: vazgeç';
      return;
    }
    if (this.hidden) { this.lv.setGhost('el', null); this.lv.setGhost('hedef', null); return; }
    this.firstOrigin = null;
    const set = this.bm.mySet();
    const sel = this.selected;
    const idx = sel && set && !this.bm.activeFinished() ? this.bm.target(sel.part, sel.color) : -1;
    this.placeIdx = idx;
    if (idx < 0) { this.lv.setGhost('el', null); this.lv.setGhost('hedef', null); return; }
    const up = hit && hit.normal[1] === 1;
    const at = hit && up ? { x: snapStud(hit.point[0]), y: hit.point[1], z: snapStud(hit.point[2]) } : null;

    if (this.bm.needsOrigin()) {
      this.lv.setGhost('hedef', null);
      const inside = at && at.x > BUILD_AREA.x0 && at.x < BUILD_AREA.x1 && at.z > BUILD_AREA.z0 && at.z < BUILD_AREA.z1;
      if (!at || !inside) { this.lv.setGhost('el', null); this.hint = 'Setini kurmak istediğin yere, LEGO alanında yere bak'; return; }
      const org = this.bm.originAt(idx, at, this.rot);
      const w = org && this.bm.where(idx, org);
      if (!w) return;
      this.lv.setGhost('el', sel!.part, w.m, w.o, 'tamam');
      this.firstOrigin = org;
      this.canPlace = true;
      this.hint = 'Tıkla: ilk parçayı buraya koy · R: döndür';
      return;
    }

    const w = this.bm.where(idx);
    if (!w) return;
    const tb = w.box, pad = 0.12;
    const grown = [tb[0] - pad, tb[1] - pad, tb[2] - pad, tb[3] + pad, tb[4] + pad, tb[5] + pad];
    const rh = rayBox([o.x, o.y, o.z], [d.x, d.y, d.z], grown);
    const near = hit && distToBox(hit.point, tb) < 0.3;
    const snapped = !!((rh && rh.t <= REACH && (!hit || rh.t <= hit.t + 0.3)) || near);
    this.lv.setGhost('hedef', sel!.part, w.m, w.o, snapped ? 'tamam' : 'hedef');
    this.lv.setGhost('el', null); // takıldıktan sonra yalnızca sıradakinin yeri görünür
    this.canPlace = snapped;
  }

  /** tıklayınca: takılabiliyorsa tak */
  click(): boolean {
    if (this.moving) {
      if (!this.moveOrigin) return false;
      const m = this.moving;
      this.moving = null;
      void m.done(this.moveOrigin).then(() => this.onMoved());
      return true;
    }
    if (!this.canPlace || this.placeIdx < 0) return false;
    return this.bm.place(this.placeIdx, this.firstOrigin ?? undefined);
  }
}

function distToBox(p: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let k = 0; k < 3; k++) { const v = Math.max(b[k] - p[k], 0, p[k] - b[k + 3]); s += v * v; }
  return Math.sqrt(s);
}
