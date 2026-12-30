import * as THREE from "three";
import type { RiderPose } from "../rider/rider-view";

const FULL_STEER_ANGLE = 0.35;
const FORK_PIVOT = new THREE.Vector3(0, 0.95, -0.4);
const LEFT_GRIP = new THREE.Vector3(-0.32, 1.072, -0.285);
const RIGHT_GRIP = new THREE.Vector3(0.32, 1.072, -0.285);
const UP = new THREE.Vector3(0, 1, 0);

/** The turn of the fork about its upright axis, positive to the left. */
export function forkAngle(steer: number, speed: number): number {
  return (-steer * FULL_STEER_ANGLE) / (1 + speed / 4);
}

export function restingRider(): RiderPose {
  return {
    leftHand: LEFT_GRIP.clone(),
    rightHand: RIGHT_GRIP.clone(),
    leftFoot: new THREE.Vector3(-0.165, 0.38, -0.03),
    rightFoot: new THREE.Vector3(0.165, 0.38, -0.03),
    standing: 0,
  };
}

export function holdGrips(rider: RiderPose, angle: number): void {
  const turnWithFork = (hand: THREE.Vector3, grip: THREE.Vector3) =>
    hand.copy(grip).sub(FORK_PIVOT).applyAxisAngle(UP, angle).add(FORK_PIVOT);
  turnWithFork(rider.leftHand, LEFT_GRIP);
  turnWithFork(rider.rightHand, RIGHT_GRIP);
}
