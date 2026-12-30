import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LIMBS, type JointName, type RestJoints } from "./joints";

interface LimbGeometry {
  geometry: THREE.BufferGeometry;
  /** A mesh in the model that wears the same material. */
  wornBy: string;
}

export interface BodyPlan {
  rest: RestJoints;
  limbs: LimbGeometry[];
}

const FACING_FORWARD = new THREE.Matrix4().makeRotationY(Math.PI);
const plans = new WeakMap<THREE.Object3D, BodyPlan>();

/** Joins the limbs into one geometry per material, so a rider costs few draw calls. Shared by every rider. */
export function bodyPlanOf(model: THREE.Object3D): BodyPlan {
  const known = plans.get(model);
  if (known) return known;

  model.updateMatrixWorld(true);
  const rest = {} as RestJoints;
  for (const name of ["torso", "head", ...LIMBS] satisfies JointName[]) {
    const node = model.getObjectByName(name);
    if (!node) throw new Error(`The rider model has no ${name} group`);
    rest[name] = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld).applyMatrix4(FACING_FORWARD);
  }

  const byMaterial = new Map<string, { parts: THREE.BufferGeometry[]; wornBy: string }>();
  LIMBS.forEach((name, bone) => {
    model.getObjectByName(name)!.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const part: THREE.BufferGeometry = node.geometry.clone();
      part.applyMatrix4(node.matrixWorld).applyMatrix4(FACING_FORWARD);
      const { count } = part.getAttribute("position");
      part.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(new Uint8Array(count * 4).fill(bone), 4));
      const weights = new Float32Array(count * 4);
      for (let vertex = 0; vertex < count; vertex++) weights[vertex * 4] = 1;
      part.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
      const group = byMaterial.get(node.material.name) ?? { parts: [], wornBy: node.name };
      group.parts.push(part);
      byMaterial.set(node.material.name, group);
    });
  });
  const limbs = [...byMaterial.values()].map(({ parts, wornBy }) => ({ geometry: mergeGeometries(parts), wornBy }));
  const plan = { rest, limbs };
  plans.set(model, plan);
  return plan;
}
