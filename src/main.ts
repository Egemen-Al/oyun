import * as THREE from 'three';
import { WorldView } from './world/worldView';
import { PlayerController } from './player/controller';
import { InputManager } from './player/input';
import './style.css';

const canvas = document.getElementById('oyun') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
scene.background = new THREE.Color('#aab4c8');
scene.fog = new THREE.Fog('#aab4c8', 60, 170);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
camera.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight('#dfe8f5', '#8a7a6a', 1.6));
const sun = new THREE.DirectionalLight('#fff4e0', 1.4);
sun.position.set(40, 80, 20);
scene.add(sun);

const loading = document.createElement('div');
loading.className = 'yukleniyor';
loading.textContent = 'Köy yükleniyor…';
document.body.appendChild(loading);

const world = new WorldView(scene, import.meta.env.BASE_URL);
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
  const dbg = window as unknown as { world: WorldView; player: PlayerController; input: InputManager };
  Object.assign(dbg, { world, player, input });
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = (now - last) / 1000;
    last = now;
    player.update(dt, input.read());
    const e = player.eye();
    camera.position.set(e.x, e.y, e.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    world.update(camera);
    renderer.render(scene, camera);
  });
});
