// Yapım alanına girince sağda duran parça vitrini: her parça, kış renklerinde, sıra sıra.
import { LDU } from './partData';
import { BUILD_AREA, GATE } from '../world/edits';
import type { PartInfo, Placement } from './legoView';

/** beyaz, kırmızı, koyu yeşil, açık gri, buz mavisi, ten */
export const WINTER_COLORS = [15, 4, 288, 71, 322, 19];

export function showcase(parts: Record<string, PartInfo>): Placement[] {
  const ids = Object.keys(parts).filter((id) => parts[id].basic).sort((a, b) => {
    const wa = parts[a].box[3] - parts[a].box[0], wb = parts[b].box[3] - parts[b].box[0];
    return wa - wb || a.localeCompare(b);
  });
  const gap = 0.5;
  const out: Placement[] = [];
  let x = BUILD_AREA.x0 + 6;
  const z0 = GATE.z1 + 4;
  for (const id of ids) {
    const b = parts[id].box;
    const w = (b[3] - b[0]) * LDU, d = (b[5] - b[2]) * LDU;
    let z = z0;
    for (const color of WINTER_COLORS) {
      out.push({ part: id, color, x: x - b[0] * LDU, y: BUILD_AREA.groundY, z: z - b[2] * LDU });
      z += d + gap;
    }
    x += w + gap;
  }
  return out;
}
