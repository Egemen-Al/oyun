import { describe, it, expect } from 'vitest';
import { ortakViews, bagComplete, nextInBag, targetInBag, freeBag, bagOrigins, type Ortak } from '../../src/lego/ortak';
import type { BuildState, SetData } from '../../src/lego/sets';

const S: SetData = {
  num: '1-1', name: 'Deneme', parts: 5,
  bags: [{ n: 1, from: 0, to: 3 }, { n: 2, from: 3, to: 5 }],
  items: [
    ['3001', 4, 0], ['3001', 4, 0], ['3005', 15, 1], ['3005', 15, 2], ['3001', 2, 2],
  ],
};
const O = { x: 0, y: 0, z: 0, r: 0 };
const st = (id: string, o: Partial<Ortak> | null): BuildState => ({
  id, num: '', takilan: [], origin: null, doneAt: 0,
  ortak: o && { key: 'k1', num: '1-1', origin: O, kur: 'a', takilan: [], torba: -1, at: 1, ...o },
});

describe('ortak yapım', () => {
  it('iki oyuncunun taktıkları birleşir, torbalar kimin üzerindeyse görünür', () => {
    const [v] = ortakViews([st('a', { takilan: [0, 1], torba: 0 }), st('b', { takilan: [3], torba: 1, origin: { x: 9, y: 9, z: 9, r: 1 } }), st('c', null)]);
    expect([...v.done].sort()).toEqual([0, 1, 3]);
    expect(v.claims.get(0)).toBe('a');
    expect(v.claims.get(1)).toBe('b');
    expect(v.members).toEqual(['a', 'b']);
    expect(v.origin).toEqual(O); // başlatanın yeri geçerli
  });
  it('biri birleştirdi ya da sildiyse herkeste öyle', () => {
    const [v] = ortakViews([st('a', {}), st('b', { birlesti: 50, silindi: 60 })]);
    expect(v.merged).toBe(50);
    expect(v.deleted).toBe(true);
  });
  it('torba içinde sıra ve hedef', () => {
    const d = new Set([0]);
    expect(nextInBag(S, 0, d)).toBe(1);
    expect(nextInBag(S, 1, d)).toBe(3);
    expect(targetInBag(S, 1, d, '3001', 2)).toBe(4);
    expect(targetInBag(S, 0, d, '3001', 2)).toBe(-1);
    expect(bagComplete(S, 0, new Set([0, 1, 2]))).toBe(true);
    expect(bagComplete(S, 1, new Set([0, 1, 2]))).toBe(false);
  });
  it('boştaki torba: bitmemiş ve başkasının almadığı', () => {
    const [v] = ortakViews([st('a', { torba: 0 }), st('b', {})]);
    expect(freeBag(S, v, 'b')).toBe(1);
    expect(freeBag(S, v, 'a')).toBe(0);
    const [w] = ortakViews([st('a', { takilan: [0, 1, 2], torba: -1 }), st('b', { torba: 1 })]);
    expect(freeBag(S, w, 'a')).toBe(-1);
  });
  it('torbalar setin önünde ızgaraya dizilir, her biri yere oturur', () => {
    const whole = [0, 0, 0, 2, 3, 1];
    const os = bagOrigins(O, whole, [[0, 0, 0, 2, 1, 1], [0, 1, 0, 2, 3, 1]]);
    expect(os[0]).toEqual({ x: 0, y: 0, z: 3, r: 0 });
    expect(os[1]).toEqual({ x: 3, y: -1, z: 3, r: 0 });
  });
});

describe('bitmiş ortak setin arşivi', () => {
  it('yeni ortak sete geçince birleşmiş set kaybolmaz', async () => {
    const { arsivle, ortakViews } = await import('../../src/lego/ortak');
    const o = { key: 'k1', num: 'x', origin: { x: 0, y: 0, z: 0, r: 0 }, kur: 'a', takilan: [0, 1], torba: -1, at: 1, birlesti: 5 };
    const a = { id: 'a', num: '', takilan: [], origin: null, doneAt: 0, ortak: o };
    const b = { id: 'b', num: '', takilan: [], origin: null, doneAt: 0, ortak: { ...o, takilan: [2, 3], birlesti: undefined } };
    const views = ortakViews([a, b]);
    const a2 = { ...arsivle(a, views), ortak: { ...o, key: 'k2', takilan: [], birlesti: undefined } };
    const v = ortakViews([a2]).find((x) => x.key === 'k1')!;
    expect(v.merged).toBe(5);
    expect([...v.done].sort()).toEqual([0, 1, 2, 3]);
  });
  it('birleşmemiş set arşive girmez', async () => {
    const { arsivle, ortakViews } = await import('../../src/lego/ortak');
    const o = { key: 'k1', num: 'x', origin: { x: 0, y: 0, z: 0, r: 0 }, kur: 'a', takilan: [0], torba: 0, at: 1 };
    const a = { id: 'a', num: '', takilan: [], origin: null, doneAt: 0, ortak: o };
    expect(arsivle(a, ortakViews([a])).ortakBiten).toBeUndefined();
  });
});
