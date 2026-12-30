import * as THREE from "three";
import { expect, test } from "vitest";
import { Joints, SIDES, type RestJoints } from "./joints";
import type { RiderPose } from "./rider-view";

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const REST: RestJoints = {
  torso: at(0, 0.87, 0.32),
  head: at(0, 1.62, 0.15),
  upper_arm_left: at(-0.2, 1.355, 0.225), upper_arm_right: at(0.2, 1.355, 0.225),
  lower_arm_left: at(-0.335, 1.13, 0.05), lower_arm_right: at(0.335, 1.13, 0.05),
  hand_left: at(-0.315, 1.095, -0.245), hand_right: at(0.315, 1.095, -0.245),
  thigh_left: at(-0.09, 0.9, 0.3), thigh_right: at(0.09, 0.9, 0.3),
  shin_left: at(-0.185, 0.8, -0.09), shin_right: at(0.185, 0.8, -0.09),
  foot_left: at(-0.165, 0.5, -0.09), foot_right: at(0.165, 0.5, -0.09),
};

function poseAt(standing: number, barAngle = 0): RiderPose {
  const pivot = at(0, 0.95, -0.4);
  const grip = (x: number) => at(x, 1.072, -0.285).sub(pivot).applyAxisAngle(at(0, 1, 0), barAngle).add(pivot);
  return { leftHand: grip(-0.32), rightHand: grip(0.32), leftFoot: at(-0.165, 0.38, -0.03), rightFoot: at(0.165, 0.38, -0.03), standing };
}

const everyPose = [0, 0.25, 0.5, 0.75, 1].flatMap((standing) =>
  [-0.35, -0.2, 0, 0.2, 0.35].map((barAngle) => ({ standing, barAngle })),
);

test("limbs keep their length, so no joint opens up", () => {
  const joints = new Joints(REST);
  for (const { standing, barAngle } of everyPose) {
    joints.solve(poseAt(standing, barAngle));
    for (const side of SIDES) {
      for (const [from, to] of [["upper_arm", "lower_arm"], ["lower_arm", "hand"], ["thigh", "shin"], ["shin", "foot"]] as const) {
        const [a, b] = [`${from}_${side}`, `${to}_${side}`] as const;
        const length = joints.position[a].distanceTo(joints.position[b]);
        expect(length, `${a} standing ${standing} bars ${barAngle}`).toBeCloseTo(REST[a].distanceTo(REST[b]), 4);
      }
    }
  }
});

test("each part points at the next joint", () => {
  const joints = new Joints(REST);
  joints.solve(poseAt(0.6, 0.3));
  const elbow = REST.lower_arm_left.clone().sub(REST.upper_arm_left)
    .applyQuaternion(joints.turn.upper_arm_left).add(joints.position.upper_arm_left);
  expect(elbow.distanceTo(joints.position.lower_arm_left)).toBeLessThan(1e-4);
});

test("elbows and knees always keep a bend", () => {
  const joints = new Joints(REST);
  const arm = REST.upper_arm_left.distanceTo(REST.lower_arm_left) + REST.lower_arm_left.distanceTo(REST.hand_left);
  const leg = REST.thigh_left.distanceTo(REST.shin_left) + REST.shin_left.distanceTo(REST.foot_left);
  for (const { standing, barAngle } of everyPose) {
    joints.solve(poseAt(standing, barAngle));
    for (const side of SIDES) {
      const { position } = joints;
      expect(position[`upper_arm_${side}`].distanceTo(position[`hand_${side}`])).toBeLessThan(arm * 0.985);
      expect(position[`thigh_${side}`].distanceTo(position[`foot_${side}`])).toBeLessThan(leg * 0.985);
    }
  }
});

test("standing up and steering move every joint in small steps", () => {
  const joints = new Joints(REST);
  const before = new THREE.Vector3();
  for (const name of ["head", "lower_arm_left", "shin_right"] as const) {
    joints.solve(poseAt(0, -0.35));
    for (let step = 1; step <= 100; step++) {
      before.copy(joints.position[name]);
      joints.solve(poseAt(step / 100, -0.35 + 0.007 * step));
      expect(joints.position[name].distanceTo(before), `${name} step ${step}`).toBeLessThan(0.02);
    }
  }
});

test("both sides mirror each other when riding straight", () => {
  const joints = new Joints(REST);
  joints.solve(poseAt(0.4));
  expect(joints.position.lower_arm_left.x).toBeCloseTo(-joints.position.lower_arm_right.x);
  expect(joints.position.shin_left.z).toBeCloseTo(joints.position.shin_right.z);
});
