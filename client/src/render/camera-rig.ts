import * as THREE from "three";
import type { BikePose } from "../bike/bike-view";
import type { Road } from "../sim/road/road";

/** Keeps a thrown rider in the picture, who stops behind the bike. */
const FALL_STEP_BACK = 3.5;
/** Metres the hardest bump shakes the view. */
const COCKPIT_JOLT = 0.05;
const CHASE_JOLT = 0.07;
/** Bent knees soak up part of a bump. */
const KNEES_SOAK_UP = 0.6;

/** Radians the rider looks down. Upright they look further down, which leaves room for the buttons below the handlebar. */
const LOOK_DOWN = { sideways: 0.34, upright: 0.46 };
/** Degrees from the bottom to the top of the picture. */
const COCKPIT_VIEW = { sideways: 74, upright: 94 };
/** Metres from the grip to the outside of the hand, and back to the wrist. */
const HAND = { outside: 0.07, behind: 0.07 };
const MOST_STEP_BACK = 0.45;

const joltOf = ({ frontJolt = 0, rearJolt = 0, standing }: BikePose) =>
  Math.max(frontJolt, rearJolt) * (1 - standing * KNEES_SOAK_UP);

export class CameraRig {
  private cameraD = 0;
  private cameraHeading = 0;
  private shake = 0;
  private stepBack = 0;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  /** Metres the eyes move back so that both hands fit in a narrow picture. The grip is measured from the eyes. */
  stepBackToShow(grip: THREE.Vector3): number {
    if (this.camera.aspect >= 1) return 0;
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(COCKPIT_VIEW.upright / 2)) * this.camera.aspect;
    const [ahead, down] = [Math.cos(LOOK_DOWN.upright), Math.sin(LOOK_DOWN.upright)];
    const depth = (-grip.z - HAND.behind) * ahead - grip.y * down;
    const wantedDepth = (Math.abs(grip.x) + HAND.outside) / halfWidth;
    return THREE.MathUtils.clamp((wantedDepth - depth) / ahead, 0, MOST_STEP_BACK);
  }

  /** The view from the rider's eyes. */
  rideAlong(pose: BikePose, eye: THREE.Vector3, road: Road): void {
    this.camera.position.copy(eye);
    const speedShare = Math.min(pose.speed / 28, 1);
    this.shake = pose.isFallen ? 0.04 : speedShare ** 2 * 0.006 + joltOf(pose) * COCKPIT_JOLT;
    this.camera.position.y += this.jitter();
    const { heading, grade } = road.at(pose.s);
    const { heading: bendHeading } = road.at(pose.s + 6 + pose.speed * 0.6);
    const lookHeading = heading + pose.heading * 0.6 + (bendHeading - heading) * 0.45;
    const hold = this.camera.aspect < 1 ? "upright" : "sideways";
    const lookPitch = Math.atan(grade) - LOOK_DOWN[hold] + pose.wheelie * 0.45;
    this.camera.rotation.set(lookPitch, -lookHeading, -pose.lean * 0.6, "YXZ");
    this.zoomTo(COCKPIT_VIEW[hold] + speedShare * 8);
  }

  snapTo(pose: BikePose): void {
    this.cameraD = pose.d;
    this.cameraHeading = pose.heading;
  }

  follow(pose: BikePose, road: Road, seconds: number): void {
    const catchUp = 1 - Math.exp(-seconds * 5);
    this.cameraD += (pose.d - this.cameraD) * catchUp;
    this.cameraHeading += (pose.heading - this.cameraHeading) * catchUp;
    const speedShare = Math.min(pose.speed / 28, 1);
    const bike = road.toWorld(pose.s, pose.d);
    const point = road.at(pose.s);
    const heading = point.heading + this.cameraHeading * 0.7;
    this.stepBack += ((pose.isFallen ? FALL_STEP_BACK : 0) - this.stepBack) * (1 - Math.exp(-seconds * 1.5));
    const distance = 3.7 + speedShare * 0.9 + this.stepBack;
    const behind = road.at(pose.s - distance);
    this.shake = pose.isFallen ? 0.05 * Math.min(pose.speed / 5, 1) : speedShare ** 3 * 0.012 + joltOf(pose) * CHASE_JOLT;
    this.camera.position.set(
      bike.x - Math.sin(heading) * distance + Math.cos(heading) * (this.cameraD - pose.d) + this.jitter(),
      Math.max(behind.y, bike.y) + 1.95 + this.jitter(),
      bike.z + Math.cos(heading) * distance + Math.sin(heading) * (this.cameraD - pose.d),
    );
    const ahead = road.toWorld(pose.s + 9, pose.d * 0.7);
    this.camera.lookAt(
      THREE.MathUtils.lerp(bike.x, ahead.x, 0.5), (bike.y + ahead.y) / 2 + 1, THREE.MathUtils.lerp(bike.z, ahead.z, 0.5),
    );
    this.camera.rotateZ(-pose.lean * 0.12);
    this.zoomTo((this.camera.aspect < 1 ? 74 : 58) + speedShare * 12);
  }

  private zoomTo(fov: number): void {
    if (Math.abs(this.camera.fov - fov) < 0.1) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  private jitter(): number {
    return (Math.random() - 0.5) * this.shake;
  }
}
