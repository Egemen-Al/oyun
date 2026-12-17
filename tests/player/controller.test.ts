import { describe, it, expect } from 'vitest';
import { PlayerController } from '../../src/player/controller';

const floor = (x: number, y: number) => (y === 0 ? [[0, 0, 0, 1, 1, 1] as [number, number, number, number, number, number]] : []);
const still = { moveX: 0, moveZ: 0, jump: false, down: false, sprint: false, yaw: 0, pitch: 0 };

describe('oyuncu', () => {
  it('yürür ve zıplar', () => {
    const p = new PlayerController({ boxesAt: floor, spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -10 });
    for (let i = 0; i < 30; i++) p.update(1 / 60, still);
    p.update(1 / 60, { ...still, jump: true });
    for (let i = 0; i < 10; i++) p.update(1 / 60, still);
    expect(p.position.y).toBeGreaterThan(1.5);
    for (let i = 0; i < 120; i++) p.update(1 / 60, still);
    expect(p.position.y).toBeCloseTo(1, 5);
  });

  it('ileri yürüme hızı 4.3 blok/sn', () => {
    const p = new PlayerController({ boxesAt: floor, spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -10 });
    for (let i = 0; i < 50; i++) p.update(1 / 60, { ...still, moveZ: -1 });
    const z0 = p.position.z;
    for (let i = 0; i < 60; i++) p.update(1 / 60, { ...still, moveZ: -1 });
    expect(z0 - p.position.z).toBeCloseTo(4.3, 1); // kararlı hız
    expect(0.5 - z0).toBeGreaterThan(4.3 * 50 / 60 - 0.3); // hızlanma kısa sürer
  });

  it('koşarken 5.6 blok/sn', () => {
    const p = new PlayerController({ boxesAt: floor, spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -10 });
    for (let i = 0; i < 50; i++) p.update(1 / 60, { ...still, moveZ: -1, sprint: true });
    const z0 = p.position.z;
    for (let i = 0; i < 60; i++) p.update(1 / 60, { ...still, moveZ: -1, sprint: true });
    expect(z0 - p.position.z).toBeCloseTo(5.6, 1);
    expect(p.sprinting).toBe(true);
  });

  it('çift zıplama uçmayı açar, yerçekimi yok, inince kapanır', () => {
    const p = new PlayerController({ boxesAt: floor, spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -10 });
    for (let i = 0; i < 10; i++) p.update(1 / 60, still);
    p.update(1 / 60, { ...still, jump: true });
    for (let i = 0; i < 6; i++) p.update(1 / 60, still);
    p.update(1 / 60, { ...still, jump: true });
    expect(p.flying).toBe(true);
    for (let i = 0; i < 60; i++) p.update(1 / 60, { ...still, jump: true });
    const high = p.position.y;
    expect(high).toBeGreaterThan(5);
    for (let i = 0; i < 50; i++) p.update(1 / 60, still);
    const settled = p.position.y;
    expect(settled - high).toBeGreaterThan(0.05); // bırakınca biraz süzülür
    expect(settled - high).toBeLessThan(1.5);
    for (let i = 0; i < 30; i++) p.update(1 / 60, still);
    expect(Math.abs(p.position.y - settled)).toBeLessThan(0.05); // sonra havada durur
    for (let i = 0; i < 300 && p.flying; i++) p.update(1 / 60, { ...still, down: true });
    expect(p.flying).toBe(false);
    expect(p.position.y).toBeCloseTo(1, 5);
  });

  it('uçarken ileri hızlanır, bırakınca süzülerek durur', () => {
    const p = new PlayerController({ boxesAt: () => [], spawn: { x: 0.5, y: 50, z: 0.5 }, minY: -10 });
    p.flying = true;
    for (let i = 0; i < 60; i++) p.update(1 / 60, { ...still, moveZ: -1 });
    const z1 = p.position.z;
    p.update(1 / 60, { ...still, moveZ: -1 });
    expect((z1 - p.position.z) * 60).toBeGreaterThan(10); // ~10.9 blok/sn
    const z2 = p.position.z;
    for (let i = 0; i < 120; i++) p.update(1 / 60, still);
    expect(z2 - p.position.z).toBeGreaterThan(0.8); // süzülme
    expect(z2 - p.position.z).toBeLessThan(4);
    const z3 = p.position.z;
    p.update(1 / 60, still);
    expect(p.position.z).toBeCloseTo(z3, 3);
  });

  it('koşma bir basışla başlar, W bırakılana kadar sürer (Minecraft gibi)', () => {
    const p = new PlayerController({ boxesAt: floor, spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -10 });
    p.update(1 / 60, { ...still, moveZ: -1, sprint: true });
    for (let i = 0; i < 30; i++) p.update(1 / 60, { ...still, moveZ: -1 });
    expect(p.sprinting).toBe(true);
    p.update(1 / 60, still);
    expect(p.sprinting).toBe(false);
    for (let i = 0; i < 5; i++) p.update(1 / 60, { ...still, moveZ: -1 });
    expect(p.sprinting).toBe(false);
  });

  it('duvara çarpınca koşma biter', () => {
    const wall = (_x: number, y: number, z: number) => (y === 0 || z <= -4 ? [[0, 0, 0, 1, 1, 1] as [number, number, number, number, number, number]] : []);
    const p = new PlayerController({ boxesAt: wall, spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -10 });
    p.update(1 / 60, { ...still, moveZ: -1, sprint: true });
    for (let i = 0; i < 20; i++) p.update(1 / 60, { ...still, moveZ: -1 });
    expect(p.sprinting).toBe(true);
    for (let i = 0; i < 90; i++) p.update(1 / 60, { ...still, moveZ: -1 });
    expect(p.position.z).toBeGreaterThan(-3.1);
    expect(p.sprinting).toBe(false);
  });

  it('yavaş iki zıplama uçmayı açmaz', () => {
    const p = new PlayerController({ boxesAt: floor, spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -10 });
    p.update(1 / 60, { ...still, jump: true });
    for (let i = 0; i < 60; i++) p.update(1 / 60, still);
    p.update(1 / 60, { ...still, jump: true });
    expect(p.flying).toBe(false);
  });

  it('dünyadan düşünce ışınlanır', () => {
    const p = new PlayerController({ boxesAt: () => [], spawn: { x: 3.5, y: 10, z: 3.5 }, minY: 0 });
    for (let i = 0; i < 240; i++) p.update(1 / 60, still);
    expect(p.position.y).toBeGreaterThan(-5);
    expect(p.position.x).toBe(3.5);
  });
});
