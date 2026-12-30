import * as THREE from "three";
import type { BodyPoint, Vector } from "../sim/ride/ragdoll";
import { SIDES, type JointName, type Joints } from "./joints";

/** The middle of the helmet, seen from where the head turns. */
const CROWN = new THREE.Vector3(0, 0.12, -0.02);

const LIMB_POINTS = SIDES.flatMap((side) => [
  [`upper_arm_${side}`, `shoulder_${side}`], [`lower_arm_${side}`, `elbow_${side}`], [`hand_${side}`, `hand_${side}`],
  [`thigh_${side}`, `hip_${side}`], [`shin_${side}`, `knee_${side}`], [`foot_${side}`, `foot_${side}`],
] as [JointName, BodyPoint][]);
const JOINT_POINTS: [JointName, BodyPoint][] = [["torso", "pelvis"], ["chest", "waist"], ["head", "neck"], ...LIMB_POINTS];

/** The two halves of the torso, with the points that show which way they are up and which way is right. */
const HALVES = {
  torso: ["pelvis", "waist", "hip_left", "hip_right"],
  chest: ["waist", "neck", "shoulder_left", "shoulder_right"],
} as const;
type Half = keyof typeof HALVES;

/** Each part that turns, the point it turns towards and the part it hangs from. Parents come first. */
const PARTS: [part: JointName, from: BodyPoint, to: BodyPoint, parent: JointName][] = [
  ["head", "neck", "crown", "chest"],
  ...SIDES.flatMap((side) => [
    [`upper_arm_${side}`, `shoulder_${side}`, `elbow_${side}`, "chest"],
    [`lower_arm_${side}`, `elbow_${side}`, `hand_${side}`, `upper_arm_${side}`],
    [`thigh_${side}`, `hip_${side}`, `knee_${side}`, "torso"],
    [`shin_${side}`, `knee_${side}`, `foot_${side}`, `thigh_${side}`],
  ] as [JointName, BodyPoint, BodyPoint, JointName][]),
];
const ENDS: [JointName, JointName][] = SIDES.flatMap((side) => [
  [`hand_${side}`, `lower_arm_${side}`], [`foot_${side}`, `shin_${side}`],
] as [JointName, JointName][]);

type Points = (name: BodyPoint) => Vector;

function turnOf(half: Half, points: Points): THREE.Quaternion {
  const [bottom, top, leftPoint, rightPoint] = HALVES[half];
  const up = direction(points, bottom, top);
  const right = direction(points, leftPoint, rightPoint);
  right.addScaledVector(up, -right.dot(up)).normalize();
  const back = new THREE.Vector3().crossVectors(right, up);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back));
}

const direction = (points: Points, from: BodyPoint, to: BodyPoint) =>
  new THREE.Vector3(...points(to)).sub(new THREE.Vector3(...points(from))).normalize();

/** Hands the body over to the ragdoll in the pose it had on the bike, and then lets it lead. */
export class LimpBody {
  /** Where every part of the body was in the world when it let go. */
  readonly start: Record<BodyPoint, Vector>;
  private readonly startTurn = {} as Record<JointName, THREE.Quaternion>;
  private readonly startHalves: Record<Half, THREE.Quaternion>;
  private readonly moved = {} as Record<JointName, THREE.Quaternion>;
  private readonly toRoot = new THREE.Quaternion();

  constructor(private readonly joints: Joints, private readonly root: THREE.Object3D) {
    root.updateWorldMatrix(true, false);
    const rootTurn = root.getWorldQuaternion(new THREE.Quaternion());
    const inWorld = (point: THREE.Vector3) => root.localToWorld(point.clone()).toArray() as Vector;
    const { position, turn } = joints;
    this.start = {
      ...Object.fromEntries(JOINT_POINTS.map(([joint, point]) => [point, inWorld(position[joint])])),
      crown: inWorld(CROWN.clone().applyQuaternion(turn.head).add(position.head)),
    } as Record<BodyPoint, Vector>;
    for (const [joint] of JOINT_POINTS) this.startTurn[joint] = rootTurn.clone().multiply(turn[joint]);
    const started = (half: Half) => turnOf(half, (name) => this.start[name]).invert();
    this.startHalves = { torso: started("torso"), chest: started("chest") };
  }

  follow(points: Points): void {
    const { joints, root, moved, startTurn, toRoot } = this;
    root.updateWorldMatrix(true, false);
    root.getWorldQuaternion(toRoot).invert();
    for (const half of ["torso", "chest"] as const) moved[half] = turnOf(half, points).multiply(this.startHalves[half]);
    for (const [part, from, to, parent] of PARTS) {
      const carried = direction((name) => this.start[name], from, to).applyQuaternion(moved[parent]);
      moved[part] = new THREE.Quaternion().setFromUnitVectors(carried, direction(points, from, to)).multiply(moved[parent]);
    }
    for (const [end, parent] of ENDS) moved[end] = moved[parent];
    for (const [joint, point] of JOINT_POINTS) {
      root.worldToLocal(joints.position[joint].set(...points(point)));
      joints.turn[joint].copy(toRoot).multiply(moved[joint]).multiply(startTurn[joint]);
    }
    for (const side of SIDES) joints.placeFingers(side);
  }
}
