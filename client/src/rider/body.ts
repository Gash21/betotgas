import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { OutfitSpec } from "../content/catalog";
import type { Models } from "../content/models";
import { LIMBS, type JointName, type RestJoints } from "./joints";
import { shapeJoints, shapePart } from "./proportions";

export interface Layer {
  geometry: THREE.BufferGeometry;
  material: string;
}

/** Everything about a dressed rider that riders in the same clothes share. */
export interface BodyPlan {
  rest: RestJoints;
  /** Skinned to the bones, in the order of `LIMBS`. */
  limbs: Layer[];
  /** Measured from their own joint. */
  torso: Layer[];
  head: Layer[];
  /** A mesh that wears each material, by the material's name. */
  wornBy: Map<string, { piece: THREE.Object3D; mesh: string }>;
}

const JOINTS: readonly JointName[] = ["torso", "head", ...LIMBS];
const FACING_FORWARD = new THREE.Matrix4().makeRotationY(Math.PI);
const plans = new WeakMap<Models, Map<string, BodyPlan>>();

function pieceOf(models: Models, slot: keyof Models["wardrobe"], name: string): THREE.Object3D {
  const piece = models.wardrobe[slot].get(name);
  if (!piece) throw new Error(`There is no ${slot} called ${name}`);
  return piece;
}

function skinTo(bone: number, part: THREE.BufferGeometry): void {
  const { count } = part.getAttribute("position");
  part.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(new Uint8Array(count * 4).fill(bone), 4));
  const weights = new Float32Array(count * 4);
  for (let vertex = 0; vertex < count; vertex++) weights[vertex * 4] = 1;
  part.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
}

function planBody(models: Models, outfit: OutfitSpec): BodyPlan {
  const pieces = [
    models.rider,
    pieceOf(models, "jacket", outfit.jacket),
    pieceOf(models, "helmet", outfit.helmet),
    pieceOf(models, "gloves", outfit.gloves),
  ];
  const worn = {} as Record<JointName, { piece: THREE.Object3D; group: THREE.Object3D }>;
  const drawn = {} as RestJoints;
  for (const piece of pieces) piece.updateMatrixWorld(true);
  for (const name of JOINTS) {
    // The last piece with this group wins, so a rain suit can cover the trousers.
    const piece = pieces.findLast((candidate) => candidate.getObjectByName(name));
    if (!piece) throw new Error(`No part of the ${outfit.id} outfit has a ${name} group`);
    const group = piece.getObjectByName(name)!;
    worn[name] = { piece, group };
    drawn[name] = new THREE.Vector3().setFromMatrixPosition(group.matrixWorld).applyMatrix4(FACING_FORWARD);
  }
  const rest = shapeJoints(drawn, outfit.body);

  const wornBy: BodyPlan["wornBy"] = new Map();
  const layersOf = (names: readonly JointName[], place: (part: THREE.BufferGeometry, name: JointName) => void): Layer[] => {
    const byMaterial = new Map<string, THREE.BufferGeometry[]>();
    for (const name of names) {
      const { piece, group } = worn[name];
      group.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        const part: THREE.BufferGeometry = node.geometry.clone();
        part.applyMatrix4(node.matrixWorld).applyMatrix4(FACING_FORWARD);
        shapePart(part, name, drawn, rest, outfit.body);
        place(part, name);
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
    limbs: layersOf(LIMBS, (part, name) => skinTo(LIMBS.indexOf(name as (typeof LIMBS)[number]), part)),
    torso: layersOf(["torso"], fromJoint),
    head: layersOf(["head"], fromJoint),
    wornBy,
  };
}

/** Dresses a body. The parts become one geometry per material, so a rider costs few draw calls. */
export function bodyPlanOf(models: Models, outfit: OutfitSpec): BodyPlan {
  const known = plans.get(models) ?? new Map<string, BodyPlan>();
  plans.set(models, known);
  const key = [outfit.body, outfit.jacket, outfit.helmet, outfit.gloves].join();
  const plan = known.get(key) ?? planBody(models, outfit);
  known.set(key, plan);
  return plan;
}
