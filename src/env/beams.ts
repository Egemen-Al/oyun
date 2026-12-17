// Yapım alanı girişindeki ışık sütunları: gökyüzüne uzanan, yukarı doğru akan parlak huzme.
import * as THREE from 'three';

export class Beams {
  private uniforms = { uTime: { value: 0 }, uNight: { value: 0 } };
  readonly group = new THREE.Group();

  constructor(scene: THREE.Scene, spots: { x: number; z: number; color: string }[], groundY: number, night: { value: number }) {
    this.uniforms.uNight = night;
    const H = 240;
    const geo = new THREE.CylinderGeometry(0.55, 0.55, H, 16, 1, true);
    geo.translate(0, H / 2, 0);
    const core = new THREE.CylinderGeometry(0.22, 0.22, H, 8, 1, true);
    core.translate(0, H / 2, 0);
    for (const s of spots) {
      const color = { value: new THREE.Color(s.color) };
      const mk = (g: THREE.BufferGeometry, strength: number) => new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, uColor: color, uStrength: { value: strength } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
        fragmentShader: `uniform float uTime; uniform float uNight; uniform vec3 uColor; uniform float uStrength; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main(){
            float rim = pow(abs(dot(vN, vV)), 1.5);
            float fade = pow(1.0 - vUv.y, 1.6);
            float flow = 0.75 + 0.25 * sin(vUv.y * 140.0 - uTime * 6.0);
            float a = rim * fade * flow * uStrength * (0.55 + 0.6 * uNight);
            gl_FragColor = vec4(uColor * a, a);
          }`,
      }));
      const beam = mk(geo, 0.9);
      const inner = mk(core, 1.6);
      // yerde yumuşak ışık halkası (nokta ışık yerine: tüm sahnenin gölgelendiricisini ağırlaştırmaz)
      const disc = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.ShaderMaterial({
        uniforms: { ...this.uniforms, uColor: color },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy / 4.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 uColor; uniform float uNight; varying vec2 vP; void main(){ float a = pow(max(0.0, 1.0 - length(vP)), 2.0) * (0.25 + 0.5 * uNight); gl_FragColor = vec4(uColor * a, a); }',
      }));
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.2;
      const g = new THREE.Group();
      g.position.set(s.x, groundY, s.z);
      g.add(beam, inner, disc);
      beam.renderOrder = inner.renderOrder = 3;
      this.group.add(g);
    }
    scene.add(this.group);
  }

  update(dt: number) {
    this.uniforms.uTime.value += dt;
  }
}
