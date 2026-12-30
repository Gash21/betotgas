import * as THREE from "three";
import type { OutfitSpec } from "../content/catalog";
import { SIDES, type JointName, type LimbPart, type RestJoints } from "./joints";

const TORSO_LEAN = Math.tan(THREE.MathUtils.degToRad(10));
const ARM: readonly LimbPart[] = ["upper_arm", "lower_arm", "hand"];
const LEG: readonly LimbPart[] = ["thigh", "shin", "foot"];

interface Proportions {
  /** Metres away from the middle. */
  shoulderShift: number;
  hipShift: number;
  girth: Record<LimbPart, number>;
  /** Width and depth at a height above the hips, from the bottom up. */
  torso: readonly { height: number; width: number; depth: number }[];
}

/** The clothes are drawn on a broad body. These are typical Indonesian builds, about 46 and 42 cm across the jacket. */
const PROPORTIONS: Record<OutfitSpec["body"], Proportions> = {
  male: {
    shoulderShift: -0.03,
    hipShift: -0.004,
    girth: { upper_arm: 0.84, lower_arm: 0.88, hand: 0.94, thigh: 0.88, shin: 0.9, foot: 0.96 },
    torso: [
      { height: 0, width: 0.9, depth: 0.9 },
      { height: 0.16, width: 0.87, depth: 0.9 },
      { height: 0.38, width: 0.85, depth: 0.94 },
      { height: 0.56, width: 0.88, depth: 0.96 },
    ],
  },
  female: {
    shoulderShift: -0.044,
    hipShift: 0,
    girth: { upper_arm: 0.74, lower_arm: 0.8, hand: 0.86, thigh: 0.9, shin: 0.84, foot: 0.92 },
    torso: [
      { height: 0, width: 0.97, depth: 0.92 },
      { height: 0.16, width: 0.74, depth: 0.82 },
      { height: 0.38, width: 0.76, depth: 0.94 },
      { height: 0.56, width: 0.82, depth: 0.96 },
    ],
  },
};

function torsoScaleAt(rows: Proportions["torso"], height: number): { width: number; depth: number } {
  const above = rows.findIndex((row) => row.height > height);
  if (above === -1) return rows.at(-1)!;
  if (above === 0) return rows[0]!;
  const [low, high] = [rows[above - 1]!, rows[above]!];
  const share = (height - low.height) / (high.height - low.height);
  return { width: THREE.MathUtils.lerp(low.width, high.width, share), depth: THREE.MathUtils.lerp(low.depth, high.depth, share) };
}

/** Moves the joints of the drawn body to where this body has them. Limbs keep their length. */
export function shapeJoints(drawn: RestJoints, body: OutfitSpec["body"]): RestJoints {
  const { shoulderShift, hipShift } = PROPORTIONS[body];
  const shaped = Object.fromEntries(Object.entries(drawn).map(([name, joint]) => [name, joint.clone()])) as RestJoints;
  for (const side of SIDES) {
    const outward = side === "left" ? -1 : 1;
    for (const part of ARM) shaped[`${part}_${side}`].x += outward * shoulderShift;
    for (const part of LEG) shaped[`${part}_${side}`].x += outward * hipShift;
  }
  return shaped;
}

/** Fits one drawn part, still in its drawn place, to this body. */
export function shapePart(part: THREE.BufferGeometry, name: JointName, drawn: RestJoints, shaped: RestJoints, body: OutfitSpec["body"]): void {
  if (name === "head") return;
  const { girth, torso } = PROPORTIONS[body];
  const position = part.getAttribute("position");
  const point = new THREE.Vector3();
  const joint = drawn[name];
  const [limb, side] = name === "torso" ? [null, null] : (name.split(/_(?=left|right)/) as [LimbPart, "left" | "right"]);
  const next = limb && ({ upper_arm: "lower_arm", lower_arm: "hand", thigh: "shin", shin: "foot" } as const)[limb as "shin"];
  const along = next ? drawn[`${next}_${side}`].clone().sub(joint).normalize() : new THREE.Vector3();
  const lengthwise = new THREE.Vector3();
  for (let vertex = 0; vertex < position.count; vertex++) {
    point.fromBufferAttribute(position, vertex).sub(joint);
    if (limb) {
      lengthwise.copy(along).multiplyScalar(point.dot(along));
      point.sub(lengthwise).multiplyScalar(girth[limb]).add(lengthwise);
    } else {
      const { width, depth } = torsoScaleAt(torso, point.y);
      const middle = -point.y * TORSO_LEAN;
      point.x *= width;
      point.z = middle + (point.z - middle) * depth;
    }
    point.add(shaped[name]);
    position.setXYZ(vertex, point.x, point.y, point.z);
  }
  part.computeVertexNormals();
}
