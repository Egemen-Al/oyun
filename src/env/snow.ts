// Kamerayı izleyen kutu içinde GPU kar parçacıkları (CPU'da parçacık güncellemesi yok).
import * as THREE from 'three';

export type SnowLevel = 'kapalı' | 'hafif' | 'yoğun';
const MAX = 8000;
const BOX = new THREE.Vector3(60, 36, 60);

export class Snow {
  private points: THREE.Points;
  private uniforms = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: BOX }, uSize: { value: 1 } };

  constructor(scene: THREE.Scene) {
    const pos = new Float32Array(MAX * 3), seed = new Float32Array(MAX);
    for (let i = 0; i < MAX; i++) {
      pos[i * 3] = Math.random() * BOX.x; pos[i * 3 + 1] = Math.random() * BOX.y; pos[i * 3 + 2] = Math.random() * BOX.z;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: `uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uSize; attribute float seed; varying float vA;
        void main(){
          vec3 p = position;
          p.y -= uTime * (1.2 + seed * 1.3);
          p.x += sin(uTime * (0.6 + seed) + seed * 40.0) * 0.6;
          p.z += cos(uTime * (0.5 + seed * 0.7) + seed * 23.0) * 0.6;
          p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * (1.5 + seed * 2.0) * (30.0 / -mv.z);
          vA = smoothstep(uBox.x * 0.5, uBox.x * 0.2, length(p.xz - uCam.xz));
        }`,
      fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.15, length(d)); gl_FragColor = vec4(vec3(1.0), a * 0.9 * vA); }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    scene.add(this.points);
  }

  setLevel(l: SnowLevel, budget: number) {
    const n = l === 'kapalı' ? 0 : Math.round(Math.min(MAX, budget) * (l === 'hafif' ? 0.35 : 1));
    this.points.geometry.setDrawRange(0, n);
    this.points.visible = n > 0;
  }

  setPixelRatio(pr: number) { this.uniforms.uSize.value = pr; }

  update(dt: number, camera: THREE.Camera) {
    this.uniforms.uTime.value += dt;
    this.uniforms.uCam.value.copy(camera.position);
  }
}
