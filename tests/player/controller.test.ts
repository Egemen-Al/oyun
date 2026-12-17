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
    for (let i = 0; i < 60; i++) p.update(1 / 60, { ...still, moveZ: -1 });
    expect(p.position.z).toBeCloseTo(0.5 - 4.3, 1);
  });

  it('koşarken 5.6 blok/sn', () => {
    const p = new PlayerController({ boxesAt: floor, spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -10 });
    for (let i = 0; i < 60; i++) p.update(1 / 60, { ...still, moveZ: -1, sprint: true });
    expect(p.position.z).toBeCloseTo(0.5 - 5.6, 1);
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
    for (let i = 0; i < 60; i++) p.update(1 / 60, still);
    expect(p.position.y).toBeCloseTo(high, 5);
    for (let i = 0; i < 300 && p.flying; i++) p.update(1 / 60, { ...still, down: true });
    expect(p.flying).toBe(false);
    expect(p.position.y).toBeCloseTo(1, 5);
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
