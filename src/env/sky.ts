// Gökyüzü, güneş/ay ışığı, sis ve İstanbul saatine göre gece/gündüz.
import * as THREE from 'three';

export type DayMode = 'gece' | 'gündüz' | 'gündoğumu' | 'günbatımı' | 'otomatik';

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
  const h = modeHour(mode, now);
  if (h < 7 || h >= 17) return 0;
  if (h < 8) return smooth(h - 7);
  if (h >= 16) return 1 - smooth(h - 16);
  return 1;
}

/** Seçilen kipe göre saat: gün doğumu ve batımında güneş ufukta, gök turuncu */
export function modeHour(mode: DayMode, now: Date): number {
  switch (mode) {
    case 'gündüz': return 12;
    case 'gece': return 23;
    case 'gündoğumu': return 7.55;
    case 'günbatımı': return 16.45;
    default: return istanbulHour(now);
  }
}

/** Kışın İstanbul: güneş ~07:30 doğar, ~16:30 batar, öğlen güneyde alçak bir yayda durur */
const RISE = 7.5, SET = 16.5, TILT = (35 * Math.PI) / 180;

/** Güneşin yönü (birim vektör, +x doğu, +z güney, +y yukarı). Gece ufkun altında döner. */
export function sunDirection(hour: number): [number, number, number] {
  const h = ((hour % 24) + 24) % 24;
  const day = SET - RISE;
  let th: number;
  if (h >= RISE && h <= SET) th = (Math.PI * (h - RISE)) / day;
  else {
    const sinceSet = (((h - SET) % 24) + 24) % 24; // batıştan beri geçen saat
    th = Math.PI + (Math.PI * sinceSet) / (24 - day);
  }
  return [Math.cos(th), Math.sin(th) * Math.sin(TILT), Math.sin(th) * Math.cos(TILT)];
}

/** Ay, güneşin karşısında */
export function moonDirection(hour: number): [number, number, number] {
  const s = sunDirection(hour);
  return [-s[0], -s[1], -s[2]];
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
  private uniforms = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, stars: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, -1, 0) }, dusk: { value: 0 } };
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
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform float stars; uniform vec3 sunDir; uniform vec3 moonDir; uniform float dusk; varying vec3 vDir;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float t = smoothstep(-0.05, 0.5, d.y);
          vec3 c = mix(horizon, top, t);
          // gün doğumu / batımı: güneşin olduğu yanda ufuk turuncu-pembe, karşı yanda mor
          vec2 a = normalize(d.xz + 1e-5), b = normalize(sunDir.xz + 1e-5);
          float side = dot(a, b) * 0.5 + 0.5;
          float low = 1.0 - smoothstep(-0.02, 0.8, d.y);
          vec3 warm = mix(vec3(0.55, 0.38, 0.62), vec3(1.0, 0.55, 0.28), side * side);
          c = mix(c, warm, dusk * low * (0.45 + 0.5 * side));
          c = mix(c, vec3(0.95, 0.62, 0.55), dusk * (1.0 - t) * 0.15);
          // yıldızlar
          vec3 q = floor(d * 220.0); float s = step(0.9975, h(q)) * stars * smoothstep(0.05, 0.3, d.y);
          c += s * 0.8;
          // güneş: disk + hale (ufukta daha büyük ve turuncu)
          float up = smoothstep(-0.04, 0.03, sunDir.y);
          float sd = max(dot(d, sunDir), 0.0);
          vec3 sunCol = mix(vec3(1.0, 0.97, 0.88), vec3(1.0, 0.55, 0.25), dusk);
          c += sunCol * (smoothstep(0.99955, 0.9998, sd) * 2.2 + pow(sd, 90.0) * 0.55 + pow(sd, 6.0) * 0.22 * dusk) * up;
          // ay: soluk gri disk, hafif lekeler, etrafında ince hale
          float mup = smoothstep(-0.04, 0.03, moonDir.y);
          float md = max(dot(d, moonDir), 0.0);
          float disk = smoothstep(0.99965, 0.99985, md);
          float spots = 0.82 + 0.18 * h(floor(d * 900.0));
          c = mix(c, vec3(0.92, 0.94, 1.0) * spots, disk * mup * 0.95);
          c += vec3(0.55, 0.62, 0.8) * pow(md, 400.0) * 0.35 * mup;
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.add(this.dome);
  }

  setMode(m: DayMode) { this.mode = m; this.factor = -1; }

  /** Deneme için: İstanbul saatini elle ver (null: gerçek saat) */
  testHour: number | null = null;

  update(now: Date, camera: THREE.Camera) {
    if (this.testHour !== null) { const h = this.testHour; now = new Date(Date.UTC(2026, 11, 17, Math.floor(h) - 3, Math.round((h % 1) * 60))); }
    this.dome.position.copy(camera.position);
    const hour = modeHour(this.mode, now);
    const sd = sunDirection(hour), md = moonDirection(hour);
    this.uniforms.sunDir.value.set(...sd);
    this.uniforms.moonDir.value.set(...md);
    // ışık gündüz güneşten, gece aydan gelir; gölge kutusu oyuncuyu izler
    const from = sd[1] > -0.02 ? sd : md;
    const y = Math.max(from[1], 0.25); // çok yatık ışık uzun, titrek gölgeler yapmasın
    this.sun.target.position.copy(camera.position);
    this.sun.position.copy(camera.position).add(new THREE.Vector3(from[0] * 100, y * 100, from[2] * 100));
    this.uniforms.dusk.value = sd[1] > -0.2 ? 1 - Math.min(1, Math.abs(sd[1]) / 0.32) : 0;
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
    this.sun.color.set('#8fa4d8').lerp(new THREE.Color('#fff4e0'), f).lerp(new THREE.Color('#ffb27a'), dusk * 0.6);
    this.night.value = 1 - f;
  }
}
