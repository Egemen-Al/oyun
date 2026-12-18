import { describe, it, expect } from 'vitest';
import { gzipSync } from 'node:zlib';
import { gunzip } from '../src/gunzip';

const data = new Uint8Array([1, 2, 3, 250, 0, 7, 7, 7]);
const gz = () => { const b = gzipSync(data); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };

describe('gzip açma', () => {
  it('yerleşik açıcıyla', async () => {
    expect(new Uint8Array(await gunzip(gz()))).toEqual(data);
  });
  it('eski Safari: DecompressionStream yokken de açar', async () => {
    const g = globalThis as { DecompressionStream?: unknown };
    const keep = g.DecompressionStream;
    delete g.DecompressionStream;
    try { expect(new Uint8Array(await gunzip(gz()))).toEqual(data); } finally { g.DecompressionStream = keep; }
  });
  it('açılmış veriyi olduğu gibi bırakır', async () => {
    expect(new Uint8Array(await gunzip(data.buffer.slice(0)))).toEqual(data);
  });
});
