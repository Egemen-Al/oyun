import { describe, it, expect } from 'vitest';
import * as THREE from 'three';

describe('iskelet', () => {
  it('three yüklenir', () => {
    expect(new THREE.Vector3(1, 2, 3).length()).toBeCloseTo(3.7417, 3);
  });
});
