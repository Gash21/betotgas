import * as THREE from "three";
import { expect, test } from "vitest";
import type { Vector } from "../sim/ride/ragdoll";
import { Joints, type JointName, type RestJoints } from "./joints";
import { LimpBody } from "./limp-body";

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const REST: RestJoints = {
  torso: at(0, 0.87, 0.32), chest: at(0, 1.11, 0.278), head: at(0, 1.62, 0.15),
  upper_arm_left: at(-0.2, 1.355, 0.225), upper_arm_right: at(0.2, 1.355, 0.225),
  lower_arm_left: at(-0.335, 1.13, 0.05), lower_arm_right: at(0.335, 1.13, 0.05),
  hand_left: at(-0.315, 1.095, -0.245), hand_right: at(0.315, 1.095, -0.245),
  fingers_left: at(-0.295, 1.106, -0.312), fingers_right: at(0.295, 1.106, -0.312),
  thigh_left: at(-0.09, 0.9, 0.3), thigh_right: at(0.09, 0.9, 0.3),
  shin_left: at(-0.185, 0.8, -0.09), shin_right: at(0.185, 0.8, -0.09),
  foot_left: at(-0.165, 0.5, -0.09), foot_right: at(0.165, 0.5, -0.09),
};

function letGo() {
  const joints = new Joints(REST);
  joints.solve({
    leftHand: at(-0.32, 1.047, -0.21), rightHand: at(0.32, 1.047, -0.21), leftFoot: at(-0.19, 0.385, -0.05), rightFoot: at(0.19, 0.385, -0.05),
    standing: 0, lean: 0.6, look: 0.3,
  });
  const root = new THREE.Group();
  root.position.set(40, 7, -90);
  root.rotation.set(0.1, 0.8, -0.6);
  const before = Object.fromEntries(
    Object.keys(REST).map((name) => [name, { position: joints.position[name as JointName].clone(), turn: joints.turn[name as JointName].clone() }]),
  ) as Record<JointName, { position: THREE.Vector3; turn: THREE.Quaternion }>;
  return { joints, root, before, body: new LimpBody(joints, root) };
}
const names = Object.keys(REST) as JointName[];

test("letting go of the bike does not make the body jump", () => {
  const { joints, before, body } = letGo();
  body.follow((name) => body.start[name]);
  for (const name of names) {
    expect(joints.position[name].distanceTo(before[name].position), name).toBeLessThan(1e-6);
    expect(joints.turn[name].angleTo(before[name].turn), name).toBeLessThan(1e-6);
  }
});

test("the body stays where the ragdoll is when the bike slides on", () => {
  const { joints, root, body } = letGo();
  const [quarter, middle] = [new THREE.Quaternion().setFromAxisAngle(at(1, 0, 0), -Math.PI / 2), at(40, 7, -90)];
  const lying = (name: keyof typeof body.start) => at(...body.start[name]).sub(middle).applyQuaternion(quarter).add(middle).toArray() as Vector;
  const turnBefore = root.getWorldQuaternion(new THREE.Quaternion()).multiply(joints.turn.shin_left);
  root.position.x += 5;
  root.rotation.y += 1;
  body.follow(lying);
  expect(root.localToWorld(joints.position.head.clone()).distanceTo(at(...lying("neck")))).toBeLessThan(1e-6);
  const turnAfter = root.getWorldQuaternion(new THREE.Quaternion()).multiply(joints.turn.shin_left);
  expect(turnAfter.angleTo(quarter.multiply(turnBefore))).toBeLessThan(1e-6);
});
