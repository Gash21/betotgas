import * as THREE from "three";
import type { OutfitSpec } from "../content/catalog";
import type { Models } from "../content/models";

const STANDING_RISE = 0.17;
const HIDDEN_IN_COCKPIT = ["waist", "chest", "back_stripe", "neck", "helmet", "helmet_stripe", "visor"];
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
  private readonly seated = new THREE.Group();
  private readonly standing = new THREE.Group();
  private readonly eye = new THREE.Object3D();
  private readonly hiddenInCockpit: THREE.Object3D[] = [];

  private readonly clothes: THREE.Material[] = [];

  constructor(models: Models, outfit: OutfitSpec, personalize: (source: THREE.Object3D) => THREE.Object3D) {
    sharedPrint ??= jacketPrint();
    const addPose = (pose: THREE.Group, source: THREE.Object3D, printY: number, printZ: number, printTilt: number) => {
      const body = personalize(source);
      this.dress(body, outfit);
      body.rotation.y = Math.PI;
      const print = sharedPrint!.clone();
      print.position.set(0, printY, printZ);
      print.rotation.x = printTilt;
      pose.add(body, print);
      this.hiddenInCockpit.push(print, ...HIDDEN_IN_COCKPIT.map((name) => body.getObjectByName(name)!));
    };
    addPose(this.seated, models.rider, 1.29, 0.378, -0.12);
    addPose(this.standing, models.standingRider, 1.505, 0.212, -0.47);
    this.root.add(this.seated, this.standing, this.eye);
  }

  update({ standing }: RiderPose): void {
    this.seated.visible = standing < 0.5;
    this.standing.visible = !this.seated.visible;
    this.seated.position.y = standing * STANDING_RISE;
    this.standing.position.y = (standing - 1) * STANDING_RISE;
    this.eye.position.lerpVectors(SEATED_EYE, STANDING_EYE, standing);
  }

  showFromCockpit(isCockpit: boolean): void {
    for (const part of this.hiddenInCockpit) part.visible = !isCockpit;
  }

  dispose(): void {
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
