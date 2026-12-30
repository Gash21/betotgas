import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import type { Road } from "../../sim/road/road";

const FOLLOW_HEIGHT = 5;
const FOLLOW_DISTANCE = 9;
const FOLLOW_SPEED_DISTANCE = 4;
const FOLLOW_LOOK_AHEAD = 6;
const ORBIT_RADIUS = 11;
const ORBIT_HEIGHT = 4.5;
const ORBIT_PER_SECOND = 0.22;
const FLY_SPEED = 18;
const CLIMB_SPEED = 8;
const HIGHEST_PITCH = 0.6;
const LOWEST_PITCH = -1.5;

/** Enough to stay clear of the bushes on the cliff. */
const CLEARANCE = 2.5;
const CEILING = 60;
/** The land ends 170 m from the road. */
export const LEASH = 110;
/** Leashes away. Only a bike that starts again gets this far. */
const LOST = 1.5;

export interface FilmedBike {
  s: number;
  d: number;
  speed: number;
  position: Vector3;
}

/** Each from -1 to 1. */
export interface Sticks {
  forward: number;
  right: number;
  up: number;
}

/** Closes the same share of the gap every second, whatever the frame rate. */
const share = (perSecond: number, seconds: number) => 1 - Math.exp(-perSecond * seconds);

export class Drone {
  readonly position = new Vector3();
  private readonly aim = new Vector3();
  private readonly velocity = new Vector3();
  /** What is left of the way from the last view to this one. */
  private readonly shift = new Vector3();
  private isArriving = false;
  private followD = 0;
  private turn = 0;
  private yaw = 0;
  private pitch = 0;

  constructor(private readonly road: Road, private readonly groundHeight: (x: number, z: number) => number) {}

  /** Call before the first frame of a view, with the place where the camera is now. */
  startFrom(camera: Vector3, bike: FilmedBike): void {
    this.position.copy(camera);
    this.followD = bike.d;
    this.turn = Math.atan2(camera.x - bike.position.x, camera.z - bike.position.z);
    this.isArriving = true;
  }

  follow(bike: FilmedBike, seconds: number): void {
    this.followD += (bike.d - this.followD) * share(2, seconds);
    const distance = FOLLOW_DISTANCE + FOLLOW_SPEED_DISTANCE * Math.min(bike.speed / 28, 1);
    const behind = this.road.toWorld(bike.s - distance, this.followD * 0.6);
    const ahead = this.road.toWorld(bike.s + FOLLOW_LOOK_AHEAD, this.followD);
    this.aim.set(ahead.x, ahead.y, ahead.z).add(bike.position).multiplyScalar(0.5);
    this.aim.y += 0.8;
    this.arrive(behind.x, Math.max(behind.y, bike.position.y) + FOLLOW_HEIGHT, behind.z, seconds);
  }

  circle(bike: FilmedBike, seconds: number): void {
    this.turn += ORBIT_PER_SECOND * seconds;
    this.aim.copy(bike.position);
    this.aim.y += 0.8;
    this.arrive(
      bike.position.x + Math.sin(this.turn) * ORBIT_RADIUS,
      bike.position.y + ORBIT_HEIGHT,
      bike.position.z + Math.cos(this.turn) * ORBIT_RADIUS,
      seconds,
    );
  }

  startFlying(camera: Vector3, bike: FilmedBike): void {
    this.position.copy(camera);
    this.velocity.set(0, 0, 0);
    const { x, y, z } = this.aim.copy(bike.position).sub(camera);
    this.yaw = Math.atan2(-x, -z);
    this.pitch = MathUtils.clamp(Math.atan2(y, Math.hypot(x, z)), LOWEST_PITCH, HIGHEST_PITCH);
  }

  look(right: number, up: number): void {
    this.yaw -= right;
    this.pitch = MathUtils.clamp(this.pitch + up, LOWEST_PITCH, HIGHEST_PITCH);
  }

  fly(bike: FilmedBike, { forward, right, up }: Sticks, seconds: number): void {
    const push = FLY_SPEED / Math.max(Math.hypot(forward, right), 1);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    this.aim.set((right * cos - forward * sin) * push, up * CLIMB_SPEED, (-right * sin - forward * cos) * push);
    this.velocity.lerp(this.aim, share(3, seconds));
    this.position.addScaledVector(this.velocity, seconds);

    const x = this.position.x - bike.position.x;
    const z = this.position.z - bike.position.z;
    const tooFar = Math.max(Math.hypot(x, z) / LEASH, 1);
    if (tooFar > LOST) {
      const behind = this.road.toWorld(bike.s - FOLLOW_DISTANCE, bike.d);
      this.startFlying(new Vector3(behind.x, behind.y + FOLLOW_HEIGHT, behind.z), bike);
      return;
    }
    this.position.x = bike.position.x + x / tooFar;
    this.position.z = bike.position.z + z / tooFar;
    this.stayAboveGround();
    this.position.y = Math.min(this.position.y, this.groundHeight(this.position.x, this.position.z) + CEILING);
  }

  place(camera: PerspectiveCamera, isFlying: boolean): void {
    camera.position.copy(this.position);
    if (isFlying) camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    else camera.lookAt(this.aim);
    camera.fov = camera.aspect < 1 ? 72 : 55;
    camera.updateProjectionMatrix();
  }

  private arrive(x: number, y: number, z: number, seconds: number): void {
    if (this.isArriving) this.shift.copy(this.position).sub(this.position.set(x, y, z));
    this.isArriving = false;
    if (this.shift.length() > LEASH) this.shift.set(0, 0, 0);
    this.shift.multiplyScalar(1 - share(2.5, seconds));
    this.position.set(x, y, z).add(this.shift);
    this.stayAboveGround();
  }

  private stayAboveGround(): void {
    this.position.y = Math.max(this.position.y, this.groundHeight(this.position.x, this.position.z) + CLEARANCE);
  }
}
