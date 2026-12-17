import * as THREE from 'three';
import { WorldView } from './world/worldView';
import { PlayerController } from './player/controller';
import { InputManager } from './player/input';
import { Sky } from './env/sky';
import { Snow } from './env/snow';
import { AutoQuality, initialProfile, profileFor, type QualityProfile } from './env/quality';
import { mountSettingsPanel, type Settings } from './ui/settings';
import { FpsMeter } from './ui/fps';
import { runBench } from './bench';
import './style.css';

const canvas = document.getElementById('oyun') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
camera.rotation.order = 'YXZ';
const sky = new Sky(scene, renderer);
const snow = new Snow(scene);
const fps = new FpsMeter();

const loading = document.createElement('div');
loading.className = 'yukleniyor';
loading.textContent = 'Köy yükleniyor…';
document.body.appendChild(loading);

const world = new WorldView(scene, import.meta.env.BASE_URL);
world.night = sky.night;
world.onProgress = (d, t) => { loading.textContent = `Köy yükleniyor… %${Math.round((d / t) * 100)}`; };

const device = { touch: matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window, minSide: Math.min(screen.width, screen.height), dpr: devicePixelRatio };
let settings: Settings;
let profile: QualityProfile;
let auto: AutoQuality | null = null;
let ready = false;

function applyProfile(p: QualityProfile) {
  const shadowsChanged = !profile || p.shadows !== profile.shadows || p.standardMaterial !== profile.standardMaterial;
  profile = p;
  renderer.setPixelRatio(Math.min(p.pixelRatio, Math.max(1, devicePixelRatio)));
  snow.setPixelRatio(renderer.getPixelRatio());
  world.viewDistance = p.viewChunks * 16;
  const fog = scene.fog as THREE.Fog;
  fog.far = world.viewDistance;
  fog.near = world.viewDistance * 0.45;
  camera.far = world.viewDistance + 40;
  camera.updateProjectionMatrix();
  renderer.shadowMap.enabled = p.shadows;
  sky.sun.castShadow = p.shadows;
  if (p.shadows) {
    const sc = sky.sun.shadow;
    sc.mapSize.set(p.shadowMapSize, p.shadowMapSize);
    sc.map?.dispose();
    sc.map = null as unknown as THREE.WebGLRenderTarget;
    Object.assign(sc.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
    sc.camera.updateProjectionMatrix();
    sc.bias = -0.0005;
    sc.normalBias = 0.04;
  }
  if (shadowsChanged && ready) world.makeMaterials(p.standardMaterial);
  snow.setLevel(settings.snow, p.snowBudget);
}

function applySettings(s: Settings) {
  settings = s;
  sky.setMode(s.day);
  fps.visible = s.showFps;
  const p = initialProfile(s.quality, device);
  auto = s.quality === 'otomatik' ? new AutoQuality(p) : null;
  applyProfile(p);
}

settings = mountSettingsPanel(localStorage, applySettings);
applySettings(settings);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

world.load().then(() => {
  ready = true;
  world.makeMaterials(profile.standardMaterial);
  loading.remove();
  const input = new InputManager(canvas);
  const player = new PlayerController({ boxesAt: world.boxesAt, spawn: world.spawn, minY: world.bounds.min.y - 5 });
  Object.assign(window, { world, player, input, sky, snow, renderer, profileFor, applyProfile });
  if (new URLSearchParams(location.search).has('olcum')) {
    const out = document.createElement('pre');
    out.className = 'olcum';
    out.textContent = 'Ölçülüyor…';
    document.body.appendChild(out);
    const sp = world.spawn;
    runBench({
      renderer, scene, camera, applyProfile,
      update: () => { sky.update(new Date(), camera); world.update(camera); },
      spots: [
        { name: 'meydan', pos: new THREE.Vector3(sp.x, sp.y + 1.6, sp.z), yaw: 0 },
        { name: 'köy kenarı', pos: new THREE.Vector3(world.bounds.min.x + 40, sp.y + 8, world.bounds.min.z + 40), yaw: -Math.PI * 0.75 },
      ],
    }).then((t) => { out.textContent = t + `\n\n${navigator.userAgent}\ndpr ${devicePixelRatio}, ekran ${innerWidth}x${innerHeight}`; (window as unknown as { olcum: string }).olcum = t; });
    return;
  }
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const ms = now - last;
    last = now;
    const dt = ms / 1000;
    player.update(dt, input.read());
    const e = player.eye();
    camera.position.set(e.x, e.y, e.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    sky.update(new Date(), camera);
    snow.update(dt, camera);
    world.update(camera);
    renderer.render(scene, camera);
    fps.frame(ms, auto ? ` · oto ${profile.pixelRatio}x/${profile.viewChunks}` : '');
    if (auto && document.visibilityState === 'visible') { const np = auto.sample(ms); if (np) applyProfile(np); }
  });
});
