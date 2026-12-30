import * as THREE from "three";
import type { OutfitSpec } from "../content/catalog";
import type { Models } from "../content/models";
import type { BodyPoint, Ragdoll, Vector } from "../sim/ride/ragdoll";
import { bodyPlanOf, type BodyPlan, type Layer } from "./body";
import { makeCloth } from "./cloth";
import { Joints, LIMBS } from "./joints";
import { LimpBody } from "./limp-body";
import { shapeTorsoPoint } from "./proportions";

const BODY_BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.2);
const BACK_CURVE = 1.1;
const CLOTH: ReadonlySet<string> = new Set(["jacket", "fabric", "denim"]);
/** Measured from the neck of the seated body, so shorter riders see the road from lower down. */
const SEATED_EYE = new THREE.Vector3(0, -0.015, 0.075);
const STANDING_EYE = new THREE.Vector3(0, 0.205, -0.155);
const PRINT_PLACE = new THREE.Vector3(0, 0.385, 0.093);
/** Less than the whole way, so the dashboard stays in view in a bend. */
const EYE_FOLLOWS_HEAD = 0.5;

/** Where the bike wants the rider, in the bike's own frame. Hands are on the grips and feet are soles on the board. */
export interface RiderPose {
  leftHand: THREE.Vector3;
  rightHand: THREE.Vector3;
  leftFoot: THREE.Vector3;
  rightFoot: THREE.Vector3;
  /** 0 is seated, 1 is up on the pegs. */
  standing: number;
  /** Radians the bike leans, positive to the right. */
  lean: number;
  /** Radians the head turns towards the bend ahead, positive to the right. */
  look: number;
}

function jacketPrint(): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff6dc";
  context.textAlign = "center";
  context.font = "italic 800 78px 'Barlow Condensed', sans-serif";
  context.fillText("BETOT", 128, 60);
  context.fillText("GAS", 128, 122);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.PlaneGeometry(0.24, 0.12, 8, 1);
  const position = geometry.getAttribute("position");
  for (let vertex = 0; vertex < position.count; vertex++) position.setZ(vertex, -BACK_CURVE * position.getX(vertex) ** 2);
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false }));
}

let sharedPrint: THREE.Mesh | undefined;

/** The rider, placed in the bike's own frame: 0 is the ground between the wheels, and the front is -Z. */
export class RiderView {
  readonly root = new THREE.Group();
  private readonly eye = new THREE.Object3D();
  private readonly neck: THREE.Vector3;
  private readonly joints: Joints;
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly bones = LIMBS.map(() => new THREE.Bone());
  private readonly skeleton: THREE.Skeleton;
  private readonly clothes: THREE.Material[] = [];
  private readonly limbs: THREE.SkinnedMesh[] = [];
  private limp: LimpBody | null = null;

  constructor(models: Models, outfit: OutfitSpec, personalize: (source: THREE.Object3D) => THREE.Object3D) {
    const plan = bodyPlanOf(models, outfit);
    const { rest } = plan;
    this.neck = rest.head;
    this.joints = new Joints(rest);
    const materials = this.materialsFor(plan, outfit, personalize);
    const addLayers = (parent: THREE.Object3D, layers: readonly Layer[]) => {
      for (const { geometry, material } of layers) {
        const mesh = new THREE.Mesh(geometry, materials.get(material));
        mesh.castShadow = true;
        parent.add(mesh);
      }
    };
    addLayers(this.torso, plan.torso);
    addLayers(this.head, plan.head);

    sharedPrint ??= jacketPrint();
    const print = sharedPrint.clone();
    shapeTorsoPoint(print.position.copy(PRINT_PLACE), outfit.body);
    print.rotation.x = -0.26;
    this.torso.add(print);

    const inverses = LIMBS.map((name) => new THREE.Matrix4().makeTranslation(rest[name].clone().negate()));
    this.skeleton = new THREE.Skeleton(this.bones, inverses);
    this.root.add(this.torso, this.head, this.eye, ...this.bones);
    for (const { geometry, material } of plan.limbs) {
      const mesh = new THREE.SkinnedMesh(geometry, materials.get(material));
      mesh.castShadow = true;
      mesh.boundingSphere = BODY_BOUNDS;
      this.limbs.push(mesh);
      mesh.bind(this.skeleton, new THREE.Matrix4());
      this.root.add(mesh);
    }
  }

  update(pose: RiderPose): void {
    this.joints.solve(pose);
    this.showJoints();
    this.eye.position.lerpVectors(SEATED_EYE, STANDING_EYE, pose.standing).add(this.neck);
    this.eye.position.x = this.joints.position.head.x * EYE_FOLLOWS_HEAD;
  }

  /** Takes the rider off the bike, and gives where their body is in the world. */
  letGo(): Record<BodyPoint, Vector> {
    this.limp = new LimpBody(this.joints, this.root);
    this.setCulling(false);
    return this.limp.start;
  }

  /** Lays a rider who let go where the ragdoll is. Call after the bike has moved. */
  follow(ragdoll: Ragdoll): void {
    this.limp?.follow((name) => ragdoll.point(name));
    this.showJoints();
  }

  holdOn(): void {
    this.limp = null;
    this.setCulling(true);
  }

  /** The bounds of the limbs are only right on the seat. */
  private setCulling(isCulled: boolean): void {
    for (const limb of this.limbs) limb.frustumCulled = isCulled;
  }

  private showJoints(): void {
    const { position, turn } = this.joints;
    this.torso.position.copy(position.torso);
    this.torso.quaternion.copy(turn.torso);
    this.head.position.copy(position.head);
    this.head.quaternion.copy(turn.head);
    LIMBS.forEach((name, index) => {
      const bone = this.bones[index]!;
      bone.position.copy(position[name]);
      bone.quaternion.copy(turn[name]);
    });
  }

  showFromCockpit(isCockpit: boolean): void {
    this.torso.visible = this.head.visible = !isCockpit;
  }

  dispose(): void {
    this.skeleton.dispose();
    for (const material of this.clothes) material.dispose();
  }

  private materialsFor(
    { wornBy }: BodyPlan, { colors }: OutfitSpec, personalize: (source: THREE.Object3D) => THREE.Object3D,
  ): Map<string, THREE.Material> {
    const materials = new Map<string, THREE.Material>();
    for (const [name, { piece, mesh }] of wornBy) {
      const worn = personalize(piece.getObjectByName(mesh)!) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      if (CLOTH.has(name)) makeCloth(worn.material);
      const color = colors[name as keyof typeof colors];
      const material = color ? worn.material.clone() : worn.material;
      if (color) {
        material.color.set(color);
        this.clothes.push(material);
      }
      materials.set(name, material);
    }
    return materials;
  }

  eyePosition(target: THREE.Vector3): THREE.Vector3 {
    return this.eye.getWorldPosition(target);
  }
}
