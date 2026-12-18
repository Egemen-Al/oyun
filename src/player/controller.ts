// Oyuncu fiziği: yürüme 4.3 b/sn, zıplama 8.4, yerçekimi 28, kutu 0.6x1.8x0.6.
import { moveAABB, overlaps, type BoxesAt, type Vec3 } from './collision';

export interface PlayerInput { moveX: number; moveZ: number; jump: boolean; down: boolean; sprint: boolean; yaw: number; pitch: number }

export const SPEED = 4.3, SPRINT = 5.6, FLY = 10.9, FLY_SPRINT = 21.6, FLY_UP = 7.5, DOUBLE_TAP = 0.3, JUMP = 8.4, GRAVITY = 28, EYE = 1.62;
const SIZE = { x: 0.6, y: 1.8, z: 0.6 };

export class PlayerController {
  position: Vec3;
  velocityY = 0;
  onGround = false;
  yaw = 0;
  pitch = 0;
  /** sadece ileri giderken koşulur */
  sprinting = false;
  /** çift zıplamayla açılır (Minecraft yaratıcı modu gibi), yere değince kapanır */
  flying = false;
  private spawn: Vec3;
  private lastJumpDown = -1;
  private jumpWas = false;
  private time = 0;
  /** yatay hız (blok/sn); hedef hıza üstel yaklaşır → uçarken süzülme, yürürken çok hafif ivme */
  private vx = 0;
  private vz = 0;

  constructor(private opts: { boxesAt: BoxesAt; spawn: Vec3; minY: number }) {
    this.spawn = { ...opts.spawn };
    this.position = { ...opts.spawn };
  }

  update(dt: number, input: PlayerInput) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    // zıplama tuşunun basılma anı: 0.3 sn içinde ikinci basış uçmayı açar/kapatır
    if (input.jump && !this.jumpWas) {
      if (this.lastJumpDown >= 0 && this.time - this.lastJumpDown < DOUBLE_TAP) {
        this.flying = !this.flying;
        this.velocityY = 0;
        this.lastJumpDown = -1;
      } else this.lastJumpDown = this.time;
    }
    this.jumpWas = input.jump;
    this.yaw = input.yaw;
    this.pitch = input.pitch;
    let mx = input.moveX, mz = input.moveZ;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    // yaw = 0 iken ileri (moveZ = -1) -z yönü
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // Minecraft gibi: koşma tuşuna bir kez basmak yeter; ileri gitmeyi bırakınca ya da duvara takılınca biter
    const forward = mz < -0.3;
    if (!forward) this.sprinting = false;
    else if (input.sprint) this.sprinting = true;
    const sp = this.flying ? (this.sprinting ? FLY_SPRINT : FLY) : this.sprinting ? SPRINT : SPEED;
    const tx = (mx * c + mz * s) * sp, tz = (-mx * s + mz * c) * sp;
    // Minecraft hissi: yerde neredeyse anında, havada biraz, uçarken belirgin süzülme
    const kh = this.flying ? 5 : this.onGround ? 30 : 10;
    const fh = Math.exp(-kh * dt);
    this.vx = tx + (this.vx - tx) * fh;
    this.vz = tz + (this.vz - tz) * fh;
    const wx = this.vx, wz = this.vz;

    if (this.flying) {
      const ty = (input.jump ? FLY_UP : 0) - (input.down ? FLY_UP : 0);
      this.velocityY = ty + (this.velocityY - ty) * Math.exp(-6 * dt);
    } else {
      if (input.jump && this.onGround) this.velocityY = JUMP;
      this.velocityY -= GRAVITY * dt;
      if (this.velocityY < -60) this.velocityY = -60;
    }

    const before = this.position;
    this.unstick(dt, Math.hypot(tx, tz));
    const r = moveAABB(this.position, SIZE, { x: wx * dt, y: this.velocityY * dt, z: wz * dt }, this.opts.boxesAt, this.onGround);
    this.position = r.pos;
    // duvara çarpınca o yöndeki hız sıfırlanır (süzülürken duvara yapışıp kaymasın)
    if (Math.abs(r.pos.x - before.x) + 1e-6 < Math.abs(wx * dt)) this.vx = (r.pos.x - before.x) / dt;
    if (Math.abs(r.pos.z - before.z) + 1e-6 < Math.abs(wz * dt)) this.vz = (r.pos.z - before.z) / dt;
    if (this.sprinting && Math.hypot(r.pos.x - before.x, r.pos.z - before.z) < Math.hypot(wx, wz) * dt * 0.3 && Math.hypot(wx, wz) > 2) this.sprinting = false;
    this.onGround = r.onGround;
    if (this.flying && r.onGround) this.flying = false;
    if (r.onGround || r.hitHead) this.velocityY = r.onGround ? 0 : Math.min(0, this.velocityY);

    if (this.position.y < this.opts.minY) this.respawn();
  }

  private stuck = 0;
  private lastPos: Vec3 | null = null;
  /** Bir şeyin içinde sıkışıp kaldıysa (yürümek istiyor ama yerinden kımıldamıyor) yukarıdaki ilk boş yere çıkar */
  private unstick(dt: number, want: number) {
    const p = this.position, l = this.lastPos;
    const moved = l ? Math.hypot(p.x - l.x, p.z - l.z) : 1;
    this.lastPos = { ...p };
    if (this.flying || want < 1 || moved > want * dt * 0.05) { this.stuck = 0; return; }
    this.stuck += dt;
    if (this.stuck < 1.2) return;
    this.stuck = 0;
    if (!overlaps(p, SIZE, this.opts.boxesAt) && !this.boxedIn()) return;
    for (let up = 1; up <= 30; up++) {
      const q = { x: p.x, y: Math.floor(p.y) + up, z: p.z };
      if (!overlaps(q, SIZE, this.opts.boxesAt)) { this.teleport(q); return; }
    }
    this.respawn();
  }
  /** dört yanı da kapalı mı */
  private boxedIn() {
    const p = this.position;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => overlaps({ x: p.x + dx * 0.3, y: p.y + 0.05, z: p.z + dz * 0.3 }, SIZE, this.opts.boxesAt));
  }

  teleport(to: Vec3) {
    this.position = { ...to };
    this.velocityY = 0;
    this.vx = this.vz = 0;
    this.sprinting = false;
  }

  respawn() {
    this.position = { ...this.spawn };
    this.velocityY = 0;
    this.vx = this.vz = 0;
    this.flying = false;
  }

  eye(): Vec3 { return { x: this.position.x, y: this.position.y + EYE, z: this.position.z }; }
}
