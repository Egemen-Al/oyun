import * as THREE from 'three';
import { WorldView } from './world/worldView';
import { PlayerController } from './player/controller';
import { InputManager } from './player/input';
import { Sky } from './env/sky';
import { Snow } from './env/snow';
import './style.css';

const canvas = document.getElementById('oyun') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
camera.rotation.order = 'YXZ';
const sky = new Sky(scene, renderer);
const snow = new Snow(scene);
snow.setLevel('hafif', 4000);

const loading = document.createElement('div');
loading.className = 'yukleniyor';
loading.textContent = 'Köy yükleniyor…';
document.body.appendChild(loading);

const world = new WorldView(scene, import.meta.env.BASE_URL);
world.night = sky.night;
world.onProgress = (d, t) => { loading.textContent = `Köy yükleniyor… %${Math.round((d / t) * 100)}`; };

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

world.load().then(() => {
  loading.remove();
  const input = new InputManager(canvas);
  const player = new PlayerController({ boxesAt: world.boxesAt, spawn: world.spawn, minY: world.bounds.min.y - 5 });
  Object.assign(window, { world, player, input, sky, snow });
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = (now - last) / 1000;
    last = now;
    player.update(dt, input.read());
    const e = player.eye();
    camera.position.set(e.x, e.y, e.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    sky.update(new Date(), camera);
    snow.update(dt, camera);
    world.update(camera);
    renderer.render(scene, camera);
  });
});
