import * as THREE from "three";
import type { BikeFit } from "../content/catalog";
import type { RiderPose } from "../rider/rider-view";

const FULL_STEER_ANGLE = 0.35;
const FORK_PIVOT = new THREE.Vector3(0, 0.95, -0.4);
const UP = new THREE.Vector3(0, 1, 0);

const onRight = (point: readonly [number, number, number]) => new THREE.Vector3(...point);
const onLeft = ([x, y, z]: readonly [number, number, number]) => new THREE.Vector3(-x, y, z);

/** The turn of the fork about its upright axis, positive to the left. */
export function forkAngle(steer: number, speed: number): number {
  return (-steer * FULL_STEER_ANGLE) / (1 + speed / 4);
}

export function restingRider({ rightGrip, rightFootrest }: BikeFit): RiderPose {
  return {
    leftHand: onLeft(rightGrip),
    rightHand: onRight(rightGrip),
    leftFoot: onLeft(rightFootrest),
    rightFoot: onRight(rightFootrest),
    standing: 0,
  };
}

function turnWithFork(point: THREE.Vector3, angle: number): void {
  point.sub(FORK_PIVOT).applyAxisAngle(UP, angle).add(FORK_PIVOT);
}

export function holdGrips(rider: RiderPose, { rightGrip }: BikeFit, angle: number): void {
  turnWithFork(rider.leftHand.copy(onLeft(rightGrip)), angle);
  turnWithFork(rider.rightHand.copy(onRight(rightGrip)), angle);
}

export function placeDashboard(panel: THREE.Object3D, { dashboard }: BikeFit, angle: number): void {
  const turn = dashboard.turnsWithBars ? angle : 0;
  panel.position.set(...dashboard.position);
  turnWithFork(panel.position, turn);
  panel.rotation.set(dashboard.tilt, turn, 0, "YXZ");
}
