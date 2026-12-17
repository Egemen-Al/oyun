// ?olcum ile açılınca: her kalite profili için meydanda ve köy kenarında kare süresi, çizim çağrısı, üçgen sayısı.
import * as THREE from 'three';
import { profileFor, type QualityProfile } from './env/quality';

interface Ctx { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; applyProfile: (p: QualityProfile) => void; update: () => void; spots: { name: string; pos: THREE.Vector3; yaw: number }[] }

export async function runBench(ctx: Ctx): Promise<string> {
  const { renderer, scene, camera } = ctx;
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  const rows: string[] = ['| Profil | Yer | Ort. kare (ms) | En kötü (ms) | Çizim çağrısı | Üçgen |', '|---|---|---|---|---|---|'];
  for (const mode of ['düşük', 'orta', 'yüksek'] as const) {
    ctx.applyProfile(profileFor(mode));
    for (const spot of ctx.spots) {
      camera.position.copy(spot.pos);
      camera.rotation.set(-0.1, spot.yaw, 0);
      ctx.update();
      for (let i = 0; i < 5; i++) renderer.render(scene, camera);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const times: number[] = [];
      for (let i = 0; i < 40; i++) {
        camera.rotation.y = spot.yaw + i * 0.05;
        ctx.update();
        const t = performance.now();
        renderer.render(scene, camera);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        times.push(performance.now() - t);
        await new Promise((r) => setTimeout(r, 0));
      }
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      rows.push(`| ${mode} | ${spot.name} | ${avg.toFixed(1)} | ${Math.max(...times).toFixed(1)} | ${renderer.info.render.calls} | ${renderer.info.render.triangles.toLocaleString('tr-TR')} |`);
    }
  }
  return rows.join('\n');
}
