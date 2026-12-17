import * as THREE from 'three';
import { WorldView } from './world/worldView';

const canvas = document.getElementById('oyun') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
scene.background = new THREE.Color('#aab4c8');
scene.fog = new THREE.Fog('#aab4c8', 60, 170);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
scene.add(new THREE.HemisphereLight('#dfe8f5', '#8a7a6a', 1.6));
const sun = new THREE.DirectionalLight('#fff4e0', 1.4);
sun.position.set(40, 80, 20);
scene.add(sun);

const world = new WorldView(scene, import.meta.env.BASE_URL);
(window as unknown as { world: WorldView }).world = world;

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

world.load().then(() => {
  const s = world.spawn;
  renderer.setAnimationLoop((t) => {
    const a = t / 20000;
    camera.position.set(s.x + Math.cos(a) * 60, s.y + 35, s.z + Math.sin(a) * 60);
    camera.lookAt(s.x, s.y, s.z);
    world.update(camera);
    renderer.render(scene, camera);
  });
});
