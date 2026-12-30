import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildOf } from "../content/builds";
import type { Models } from "../content/models";
import type { WornOutfit } from "../content/rider-look";
import { wrapInCloth } from "./cloth";
import { BONES, FINGERS, LIMBS, SIDES, type JointName, type RestJoints } from "./joints";
import { proportionsOf, shapeJoints, shapePart } from "./proportions";

export interface Layer {
  geometry: THREE.BufferGeometry;
  material: string;
}

/** Everything about a dressed rider that riders in the same clothes share. */
export interface BodyPlan {
  rest: RestJoints;
  /** Skinned to the bones, in the order of `BONES`. */
  limbs: Layer[];
  torso: Layer[];
  /** Measured from its own joint. */
  head: Layer[];
  /** A mesh that wears each material, by the material's name. */
  wornBy: Map<string, { piece: THREE.Object3D; mesh: string }>;
}

const JOINTS: readonly JointName[] = ["torso", "head", ...LIMBS];
const NEXT_JOINT: Partial<Record<string, string>> = { upper_arm: "lower_arm", lower_arm: "hand", thigh: "shin", shin: "foot" };
/** From the hips to the waist, along the back as it is drawn. */
const WAIST = new THREE.Vector3(0, 0.24, -0.042);
/** Metres above and below the waist over which the jacket folds. */
const WAIST_FOLD = 0.11;
const FACING_FORWARD = new THREE.Matrix4().makeRotationY(Math.PI);
const plans = new WeakMap<Models, Map<string, BodyPlan>>();

function pieceOf(models: Models, slot: keyof Models["wardrobe"], name: string): THREE.Object3D {
  const piece = models.wardrobe[slot].get(name);
  if (!piece) throw new Error(`There is no ${slot} called ${name}`);
  return piece;
}

function skinTo(bone: JointName, part: THREE.BufferGeometry, second = bone, secondShare = (_height: number) => 0): void {
  const position = part.getAttribute("position");
  const bones = new Uint8Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  for (let vertex = 0; vertex < position.count; vertex++) {
    const share = secondShare(position.getY(vertex));
    bones.set([BONES.indexOf(bone), BONES.indexOf(second)], vertex * 4);
    weights.set([1 - share, share], vertex * 4);
  }
  part.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(bones, 4));
  part.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
}

/** The way the cloth runs along a part. */
function axisOf(name: JointName, rest: RestJoints): THREE.Vector3 {
  const next = NEXT_JOINT[name.replace(/_(left|right)$/, "")];
  if (!next) return new THREE.Vector3(0, 1, 0);
  const end = rest[name.replace(/^.*(?=_(left|right)$)/, next) as JointName];
  return end.clone().sub(rest[name]).normalize();
}

function planBody(models: Models, outfit: WornOutfit): BodyPlan {
  const pieces = [
    models.rider,
    pieceOf(models, "jacket", outfit.jacket),
    pieceOf(models, "helmet", outfit.helmet),
    pieceOf(models, "gloves", outfit.gloves),
  ];
  const hair = outfit.hair ? pieceOf(models, "hair", outfit.hair) : null;
  hair?.updateMatrixWorld(true);
  const worn = {} as Record<JointName, { piece: THREE.Object3D; group: THREE.Object3D }[]>;
  const drawn = {} as RestJoints;
  for (const piece of pieces) piece.updateMatrixWorld(true);
  for (const name of JOINTS) {
    // The last piece with this group wins, so a rain suit can cover the trousers.
    const piece = pieces.findLast((candidate) => candidate.getObjectByName(name));
    if (!piece) throw new Error(`No part of the ${outfit.id} outfit has a ${name} group`);
    const group = piece.getObjectByName(name)!;
    worn[name] = [{ piece, group }];
    const lock = hair?.getObjectByName(name);
    if (hair && lock) worn[name].push({ piece: hair, group: lock });
    drawn[name] = new THREE.Vector3().setFromMatrixPosition(group.matrixWorld).applyMatrix4(FACING_FORWARD);
  }
  drawn.chest = drawn.torso.clone().add(WAIST);
  for (const side of SIDES) {
    const fingers = worn[`hand_${side}`][0]!.group.getObjectByName(`fingers_${side}`);
    drawn[`fingers_${side}`] = fingers
      ? new THREE.Vector3().setFromMatrixPosition(fingers.matrixWorld).applyMatrix4(FACING_FORWARD)
      : drawn[`hand_${side}`].clone();
  }
  const proportions = proportionsOf(outfit);
  const rest = shapeJoints(drawn, proportions);
  const chestShare = (height: number) => THREE.MathUtils.smoothstep(height - rest.chest.y, -WAIST_FOLD, WAIST_FOLD);

  const wornBy: BodyPlan["wornBy"] = new Map();
  const layersOf = (names: readonly JointName[], place: (part: THREE.BufferGeometry, name: JointName) => void): Layer[] => {
    const byMaterial = new Map<string, THREE.BufferGeometry[]>();
    for (const name of names) for (const { piece, group } of worn[name]) {
      group.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        const drawnPart: THREE.BufferGeometry = node.geometry.clone();
        drawnPart.applyMatrix4(node.matrixWorld).applyMatrix4(FACING_FORWARD);
        shapePart(drawnPart, name, drawn, rest, proportions);
        const part = wrapInCloth(drawnPart, rest[name], axisOf(name, rest));
        place(part, FINGERS.find((fingers) => fingers === node.parent?.name) ?? name);
        const material: string = node.material.name;
        if (!wornBy.has(material)) wornBy.set(material, { piece, mesh: node.name });
        byMaterial.set(material, [...(byMaterial.get(material) ?? []), part]);
      });
    }
    return [...byMaterial].map(([material, parts]) => ({ geometry: mergeGeometries(parts), material }));
  };
  const fromJoint = (part: THREE.BufferGeometry, name: JointName) => part.translate(-rest[name].x, -rest[name].y, -rest[name].z);
  return {
    rest,
    limbs: layersOf(LIMBS, (part, name) => skinTo(name, part)),
    torso: layersOf(["torso"], (part) => skinTo("torso", part, "chest", chestShare)),
    head: layersOf(["head"], fromJoint),
    wornBy,
  };
}

/** Dresses a body. The parts become one geometry per material, so a rider costs few draw calls. */
export function bodyPlanOf(models: Models, outfit: WornOutfit): BodyPlan {
  const known = plans.get(models) ?? new Map<string, BodyPlan>();
  plans.set(models, known);
  const key = [outfit.body, buildOf(outfit.build).id, outfit.jacket, outfit.helmet, outfit.gloves, outfit.hair].join();
  const plan = known.get(key) ?? planBody(models, outfit);
  known.set(key, plan);
  return plan;
}
