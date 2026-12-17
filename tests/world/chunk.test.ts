import { describe, it, expect } from 'vitest';
import { gzipSync } from 'node:zlib';
import { decodeChunkBytes } from '../../src/world/chunk';

describe('parça çözme', () => {
  const raw = new Uint16Array([1, 2, 3, 65535]);
  it('gzip içeriği açar', async () => {
    const gz = gzipSync(Buffer.from(raw.buffer));
    expect(Array.from(await decodeChunkBytes(gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength)))).toEqual([1, 2, 3, 65535]);
  });
  it('sunucu zaten açtıysa ham veriyi kullanır', async () => {
    expect(Array.from(await decodeChunkBytes(raw.buffer.slice(0)))).toEqual([1, 2, 3, 65535]);
  });
});
