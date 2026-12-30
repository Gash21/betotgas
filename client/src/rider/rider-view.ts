import * as THREE from "three";
import type { OutfitSpec } from "../content/catalog";
import type { Models } from "../content/models";
import { bodyPlanOf } from "./body";
import { Joints, LIMBS } from "./joints";

const BODY_BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.2);
const SEATED_EYE = new THREE.Vector3(0, 1.56, 0.13);
const STANDING_EYE = new THREE.Vector3(0, 1.78, -0.02);

/** Where the bike wants the rider, in the bike's own frame. Hands are on the grips and feet are soles on the board. */
export interface RiderPose {
  leftHand: THREE.Vector3;
  rightHand: THREE.Vector3;
  leftFoot: THREE.Vector3;
  rightFoot: THREE.Vector3;
  /** 0 is seated, 1 is up on the pegs. */
  standing: number;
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
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.12),
    new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false }),
  );
  return print;
}

let sharedPrint: THREE.Mesh | undefined;

/** The rider, placed in the bike's own frame: 0 is the ground between the wheels, and the front is -Z. */
export class RiderView {
  readonly root = new THREE.Group();
  private readonly eye = new THREE.Object3D();
  private readonly joints: Joints;
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly bones = LIMBS.map(() => new THREE.Bone());
  private readonly skeleton: THREE.Skeleton;
  private readonly clothes: THREE.Material[] = [];

  constructor(models: Models, outfit: OutfitSpec, personalize: (source: THREE.Object3D) => THREE.Object3D) {
    const { rest, limbs } = bodyPlanOf(models.rider);
    this.joints = new Joints(rest);
    const body = personalize(models.rider);
    this.dress(body, outfit);
    body.rotation.y = Math.PI;

    sharedPrint ??= jacketPrint();
    const print = sharedPrint.clone();
    print.position.set(0, 1.29, 0.378);
    print.rotation.x = -0.12;
    this.torso.position.copy(rest.torso);
    this.torso.attach(body.getObjectByName("torso")!).attach(print);
    this.head.position.copy(rest.head);
    this.head.attach(body.getObjectByName("head")!);

    const inverses = LIMBS.map((name) => new THREE.Matrix4().makeTranslation(rest[name].clone().negate()));
    this.skeleton = new THREE.Skeleton(this.bones, inverses);
    this.root.add(this.torso, this.head, this.eye, ...this.bones);
    for (const { geometry, wornBy } of limbs) {
      const mesh = new THREE.SkinnedMesh(geometry, (body.getObjectByName(wornBy) as THREE.Mesh).material);
      mesh.castShadow = true;
      mesh.boundingSphere = BODY_BOUNDS;
      mesh.bind(this.skeleton, new THREE.Matrix4());
      this.root.add(mesh);
    }
  }

  update(pose: RiderPose): void {
    const { position, turn } = this.joints;
    this.joints.solve(pose);
    this.torso.position.copy(position.torso);
    this.torso.quaternion.copy(turn.torso);
    this.head.position.copy(position.head);
    this.head.quaternion.copy(turn.head);
    LIMBS.forEach((name, index) => {
      const bone = this.bones[index]!;
      bone.position.copy(position[name]);
      bone.quaternion.copy(turn[name]);
    });
    this.eye.position.lerpVectors(SEATED_EYE, STANDING_EYE, pose.standing);
  }

  showFromCockpit(isCockpit: boolean): void {
    this.torso.visible = this.head.visible = !isCockpit;
  }

  dispose(): void {
    this.skeleton.dispose();
    for (const material of this.clothes) material.dispose();
  }

  private dress(body: THREE.Object3D, { colors }: OutfitSpec): void {
    const own = new Map<string, THREE.Material>();
    body.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const { name } = node.material;
      const color = colors[name as keyof typeof colors];
      if (!color) return;
      if (!own.has(name)) {
        const material = node.material.clone();
        material.color.set(color);
        own.set(name, material);
        this.clothes.push(material);
      }
      node.material = own.get(name);
    });
  }

  eyePosition(target: THREE.Vector3): THREE.Vector3 {
    return this.eye.getWorldPosition(target);
  }
}
