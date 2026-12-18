import { describe, it, expect } from 'vitest';
import { PlayerController } from '../../src/player/controller';
import type { Box } from '../../src/player/collision';

describe('sıkışınca kurtulma', () => {
  it('bloğun içinde doğan oyuncu yürümeye çalışınca üstteki boş yere çıkar', () => {
    // y<=4 her yer dolu, üstü boş; oyuncu y=2'de (taşın içinde)
    const full: Box[] = [[0, 0, 0, 1, 1, 1]];
    const p = new PlayerController({ boxesAt: (_x, y) => (y <= 4 ? full : []), spawn: { x: 0.5, y: 2, z: 0.5 }, minY: -50 });
    for (let i = 0; i < 120; i++) p.update(1 / 60, { moveX: 0, moveZ: -1, jump: false, down: false, sprint: false, yaw: 0, pitch: 0 });
    expect(p.position.y).toBeGreaterThanOrEqual(5);
  });
  it('düz zeminde yürüyen oyuncuya dokunmaz', () => {
    const full: Box[] = [[0, 0, 0, 1, 1, 1]];
    const p = new PlayerController({ boxesAt: (_x, y) => (y <= 0 ? full : []), spawn: { x: 0.5, y: 1, z: 0.5 }, minY: -50 });
    for (let i = 0; i < 120; i++) p.update(1 / 60, { moveX: 0, moveZ: -1, jump: false, down: false, sprint: false, yaw: 0, pitch: 0 });
    expect(p.position.y).toBeCloseTo(1, 3);
    expect(p.position.z).toBeLessThan(-3);
  });
});
