// Oyuncu fiziği: yürüme 4.3 b/sn, zıplama 8.4, yerçekimi 28, kutu 0.6x1.8x0.6.
import { moveAABB, type BoxesAt, type Vec3 } from './collision';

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
    this.sprinting = input.sprint && mz < -0.3;
    const sp = this.flying ? (this.sprinting ? FLY_SPRINT : FLY) : this.sprinting ? SPRINT : SPEED;
    const wx = (mx * c + mz * s) * sp, wz = (-mx * s + mz * c) * sp;

    if (this.flying) {
      this.velocityY = (input.jump ? FLY_UP : 0) - (input.down ? FLY_UP : 0);
    } else {
      if (input.jump && this.onGround) this.velocityY = JUMP;
      this.velocityY -= GRAVITY * dt;
      if (this.velocityY < -60) this.velocityY = -60;
    }

    const r = moveAABB(this.position, SIZE, { x: wx * dt, y: this.velocityY * dt, z: wz * dt }, this.opts.boxesAt, this.onGround);
    this.position = r.pos;
    this.onGround = r.onGround;
    if (this.flying && r.onGround) this.flying = false;
    if (r.onGround || r.hitHead) this.velocityY = r.onGround ? 0 : Math.min(0, this.velocityY);

    if (this.position.y < this.opts.minY) this.respawn();
  }

  respawn() {
    this.position = { ...this.spawn };
    this.velocityY = 0;
  }

  eye(): Vec3 { return { x: this.position.x, y: this.position.y + EYE, z: this.position.z }; }
}
