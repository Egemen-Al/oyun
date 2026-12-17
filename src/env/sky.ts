// Gökyüzü, güneş/ay ışığı, sis ve İstanbul saatine göre gece/gündüz.
import * as THREE from 'three';

export type DayMode = 'gece' | 'gündüz' | 'otomatik';

const FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

export function istanbulHour(now: Date): number {
  const parts = Object.fromEntries(FMT.formatToParts(now).map((p) => [p.type, p.value]));
  return Number(parts.hour) + Number(parts.minute) / 60 + Number(parts.second) / 3600;
}

const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

/** 0 = gece, 1 = gündüz. Otomatik: 07:00-17:00 gündüz; 07-08 doğuş, 16-17 batış geçişi. */
export function sunFactor(mode: DayMode, now: Date): number {
  if (mode === 'gece') return 0;
  if (mode === 'gündüz') return 1;
  const h = istanbulHour(now);
  if (h < 7 || h >= 17) return 0;
  if (h < 8) return smooth(h - 7);
  if (h >= 16) return 1 - smooth(h - 16);
  return 1;
}

const DAY_TOP = new THREE.Color('#9aa6bd'), DAY_HORIZON = new THREE.Color('#c9d2e0');
const NIGHT_TOP = new THREE.Color('#0b1022'), NIGHT_HORIZON = new THREE.Color('#141a2e');
const DUSK = new THREE.Color('#e0a88a');

export class Sky {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  /** Malzemelerin gece parlaması için paylaşılan uniform (0 gündüz, 1 gece). */
  readonly night = { value: 0 };
  private mode: DayMode = 'otomatik';
  private dome: THREE.Mesh;
  private uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, stars: { value: 0 } };
  private factor = -1;

  constructor(private scene: THREE.Scene, _renderer: THREE.WebGLRenderer) {
    this.hemi = new THREE.HemisphereLight('#dfe8f5', '#8a7a6a', 1.6);
    this.sun = new THREE.DirectionalLight('#fff4e0', 1.4);
    scene.add(this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.Fog('#c9d2e0', 60, 170);
    const geo = new THREE.SphereGeometry(350, 24, 12);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform float stars; varying vec3 vDir;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){ float t = smoothstep(-0.05, 0.5, vDir.y); vec3 c = mix(horizon, top, t);
          vec3 q = floor(vDir * 220.0); float s = step(0.9975, h(q)) * stars * smoothstep(0.05, 0.3, vDir.y);
          gl_FragColor = vec4(c + s * 0.8, 1.0); }`,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.add(this.dome);
  }

  setMode(m: DayMode) { this.mode = m; this.factor = -1; }

  update(now: Date, camera: THREE.Camera) {
    this.dome.position.copy(camera.position);
    // güneş gölge kutusu oyuncuyu izler
    this.sun.target.position.copy(camera.position);
    this.sun.position.copy(camera.position).add(new THREE.Vector3(40, 80, 25));
    const f = sunFactor(this.mode, now);
    if (Math.abs(f - this.factor) < 0.002) return;
    this.factor = f;
    const dusk = 1 - Math.abs(f - 0.5) * 2; // geçişte 1
    const top = NIGHT_TOP.clone().lerp(DAY_TOP, f);
    const hor = NIGHT_HORIZON.clone().lerp(DAY_HORIZON, f).lerp(DUSK, dusk * 0.35);
    this.uniforms.top.value.copy(top);
    this.uniforms.horizon.value.copy(hor);
    this.uniforms.stars.value = 1 - f;
    (this.scene.fog as THREE.Fog).color.copy(hor);
    this.scene.background = hor;
    this.hemi.intensity = 0.35 + 1.25 * f;
    this.hemi.color.set('#9fb0e0').lerp(new THREE.Color('#dfe8f5'), f);
    this.sun.intensity = 0.15 + 1.25 * f;
    this.sun.color.set('#8fa4d8').lerp(new THREE.Color('#fff4e0'), f);
    this.night.value = 1 - f;
  }
}
