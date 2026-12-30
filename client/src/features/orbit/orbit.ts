import { MathUtils, Vector3 } from "three";
import type { Road } from "../../sim/road/road";
import { bankHeight } from "../../world/terrain";

const RADIANS_PER_PIXEL = 0.008;
const SPIN_PER_SECOND = 0.22;
const LOWEST_PITCH = -0.1;
const HIGHEST_PITCH = 1.35;
const NEAREST = 1.8;
const FARTHEST = 6;
const CLEARANCE = 0.3;
const ROAD_SEARCH = 12;

/** A camera that circles one point. Turn is 0 behind the bike and grows to its right. */
export class Orbit {
  turn = 0;
  pitch = 0;
  distance = 0;

  constructor() {
    this.showOff();
  }

  /** From the front quarter, which shows a bike at its best. */
  showOff(): void {
    this.turn = 2.5;
    this.pitch = 0.18;
    this.distance = 3.7;
  }

  /** Starts where the camera already is, or behind the bike when the camera sits on it. */
  startFrom(camera: Vector3, target: Vector3, heading: number): void {
    const offset = camera.clone().sub(target);
    const isOnBike = Math.hypot(offset.x, offset.z) < NEAREST;
    this.turn = isOnBike ? 0 : Math.atan2(offset.x, offset.z) + heading;
    this.pitch = isOnBike ? 0.3 : MathUtils.clamp(Math.asin(offset.y / offset.length()), LOWEST_PITCH, HIGHEST_PITCH);
    this.distance = isOnBike ? 3.7 : MathUtils.clamp(offset.length(), NEAREST, FARTHEST);
  }

  spin(seconds: number): void {
    this.turn += SPIN_PER_SECOND * seconds;
  }

  /** The scene follows the finger, so the camera goes the other way. */
  drag(right: number, down: number): void {
    this.turn -= right * RADIANS_PER_PIXEL;
    this.pitch = MathUtils.clamp(this.pitch + down * RADIANS_PER_PIXEL, LOWEST_PITCH, HIGHEST_PITCH);
  }

  /** Above 1 comes closer. */
  zoom(factor: number): void {
    this.distance = MathUtils.clamp(this.distance / factor, NEAREST, FARTHEST);
  }

  place(camera: Vector3, target: Vector3, heading: number): void {
    const turn = this.turn - heading;
    const across = Math.cos(this.pitch) * this.distance;
    camera.set(
      target.x + Math.sin(turn) * across, target.y + Math.sin(this.pitch) * this.distance, target.z + Math.cos(turn) * across,
    );
  }
}

/** The lowest a camera may be at this place, near distance `s` along the road. */
export function lowestCamera(road: Road, s: number, x: number, z: number): number {
  let nearest = Infinity;
  let height = -Infinity;
  for (let along = s - ROAD_SEARCH; along <= s + ROAD_SEARCH; along++) {
    const point = road.at(along);
    const squared = (point.x - x) ** 2 + (point.z - z) ** 2;
    if (squared >= nearest) continue;
    nearest = squared;
    const d = (x - point.x) * Math.cos(point.heading) + (z - point.z) * Math.sin(point.heading);
    height = point.y + Math.max(bankHeight([], along, d, road.cliffShareAt(along, d)), 0);
  }
  return height + CLEARANCE;
}
