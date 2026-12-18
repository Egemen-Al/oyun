import { describe, it, expect } from 'vitest';
import { volumeAt, REF, MAX } from '../../src/net/voice';

describe('yakınlık sesi', () => {
  it('yakında tam, uzaklaştıkça azalır, sınırda kesilir', () => {
    expect(volumeAt(0)).toBe(1);
    expect(volumeAt(REF)).toBe(1);
    expect(volumeAt((REF + MAX) / 2)).toBeCloseTo(0.5);
    expect(volumeAt(MAX)).toBe(0);
    expect(volumeAt(100)).toBe(0);
  });
});
