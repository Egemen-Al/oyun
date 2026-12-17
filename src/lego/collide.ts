// LEGO parçalarının çarpışma kutuları: her kutu değdiği blok hücrelerine kırpılarak yazılır,
// böylece oyuncu fiziği bloklar ve parçalar için aynı yolu kullanır.
import type { Box } from '../player/collision';

export class CellBoxes {
  private cells = new Map<string, Box[]>();

  clear() { this.cells.clear(); }

  /** Dünya koordinatında kutu [x0,y0,z0,x1,y1,z1] */
  add(b: Box) {
    for (let x = Math.floor(b[0]); x < b[3]; x++) for (let y = Math.floor(b[1]); y < b[4]; y++) for (let z = Math.floor(b[2]); z < b[5]; z++) {
      const k = x + ',' + y + ',' + z;
      let l = this.cells.get(k);
      if (!l) this.cells.set(k, (l = []));
      l.push([Math.max(b[0], x) - x, Math.max(b[1], y) - y, Math.max(b[2], z) - z, Math.min(b[3], x + 1) - x, Math.min(b[4], y + 1) - y, Math.min(b[5], z + 1) - z]);
    }
  }

  at(x: number, y: number, z: number): Box[] { return this.cells.get(x + ',' + y + ',' + z) ?? []; }
}

/** Parçanın LDU kutusunu yerleşime göre dünya kutusuna çevirir (y: parçanın altı, dönüş 90°'nin katı) */
export function placementBox(box: number[], ldu: number, p: { x: number; y: number; z: number; rotY?: number }): Box {
  const q = Math.round(((p.rotY ?? 0) / (Math.PI / 2)) % 4 + 4) % 4;
  let [x0, , z0, x1, , z1] = box;
  for (let i = 0; i < q; i++) [x0, z0, x1, z1] = [z0, -x1, z1, -x0]; // y ekseni etrafında +90°: (x,z) → (z,-x)
  const h = (box[4] - box[1]) * ldu;
  return [p.x + x0 * ldu, p.y, p.z + z0 * ldu, p.x + x1 * ldu, p.y + h, p.z + z1 * ldu];
}
