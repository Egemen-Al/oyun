// Gzip'li veriyi açar. Yeni tarayıcılarda yerleşik DecompressionStream; eski Safari'de (iPadOS 16.4 öncesi) fflate.
import { gunzipSync } from 'fflate';

export async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(buf);
  if (b.length < 2 || b[0] !== 0x1f || b[1] !== 0x8b) return buf; // sunucu zaten açmış
  if (typeof DecompressionStream === 'function') {
    try { return await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch { /* aşağıda */ }
  }
  const out = gunzipSync(b);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}
