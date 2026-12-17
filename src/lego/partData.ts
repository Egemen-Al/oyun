// tools/lego/convert.mjs çıktısını çözer. Koordinatlar LDraw birimi (LDU), Y yukarı.

/** 1 LDU kaç blok: bir stud aralığı (20 LDU) = 0.25 blok, 2x4 tuğla yarım blok x bir blok */
export const LDU = 0.25 / 20;

export interface PartGroup { color: number; start: number; count: number }
export interface PartData {
  position: Float32Array;
  /** xyz + dolgu, Int8 (normalize) */
  normal: Int8Array;
  index: Uint16Array | Uint32Array;
  groups: PartGroup[];
}

export function decodePart(buf: ArrayBuffer): PartData {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x4c45474f) throw new Error('parça dosyası değil');
  const nv = dv.getUint32(4, true), ni = dv.getUint32(8, true), g = dv.getUint32(12, true);
  const ng = g & 0x7fffffff, big = (g & 0x80000000) !== 0;
  const groups: PartGroup[] = [];
  for (let i = 0; i < ng; i++) groups.push({ color: dv.getInt32(16 + i * 12, true), start: dv.getUint32(20 + i * 12, true), count: dv.getUint32(24 + i * 12, true) });
  const head = 16 + ng * 12;
  const position = new Float32Array(buf, head, nv * 3);
  const normal = new Int8Array(buf, head + nv * 12, nv * 4);
  const io = head + nv * 16;
  const index = big ? new Uint32Array(buf, io, ni) : new Uint16Array(buf, io, ni);
  return { position, normal, index, groups };
}
