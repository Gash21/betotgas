import * as THREE from "three";
import type { Road } from "../road/road";
import type { Models } from "./models";

const WHEEL_RADIUS = 0.28;
const WHEELBASE = 1.32;
const FAR_DISTANCE = 45;
const FALLEN_LEAN = 1.35;

export interface BikePose {
  s: number;
  d: number;
  heading: number;
  lean: number;
  speed: number;
  steer: number;
  frontHeight: number;
  rearHeight: number;
  isBraking: boolean;
  isFallen: boolean;
}

function shadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(32, 32, 4, 32, 32, 32);
  gradient.addColorStop(0, "rgba(0,0,0,0.6)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function jacketPrint(): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff6dc";
  context.textAlign = "center";
  context.font = "italic 900 74px 'Arial Narrow', 'Roboto Condensed', Impact, sans-serif";
  context.fillText("BETOT", 128, 60);
  context.fillText("GAS", 128, 122);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.12),
    new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false }),
  );
  print.position.set(0, 1.2, 0.365);
  print.rotation.x = -0.2;
  return print;
}

let sharedPrint: THREE.Mesh | undefined;
let sharedShadow: THREE.MeshBasicMaterial | undefined;

function nameTag(name: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext("2d")!;
  context.font = "700 34px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = 7;
  context.strokeStyle = "rgba(20,24,26,0.85)";
  context.strokeText(name, 128, 32);
  context.fillStyle = "#fff6dc";
  context.fillText(name, 128, 32);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthWrite: false }),
  );
  sprite.scale.set(2, 0.5, 1);
  sprite.position.y = 2.35;
  return sprite;
}

export class BikeView {
  readonly root = new THREE.Group();
  private readonly leaning = new THREE.Group();
  private readonly near: THREE.Object3D;
  private readonly far: THREE.Object3D;
  private readonly fork: THREE.Object3D;
  private readonly frontWheel: THREE.Object3D;
  private readonly rearWheel: THREE.Object3D;
  private readonly frontWheelHeight: number;
  private readonly rearWheelHeight: number;
  private readonly ownMaterials: THREE.Material[] = [];
  private readonly brakeLight: THREE.MeshStandardMaterial;
  private readonly tag: THREE.Sprite | null;
  private fallenShare = 0;

  constructor(models: Models, color: string, name?: string) {
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35 });
    this.brakeLight = new THREE.MeshStandardMaterial({ color: 0x7a0808, emissive: 0xff1408 });
    this.ownMaterials.push(paint, this.brakeLight);
    const personalize = (source: THREE.Object3D) => {
      const copy = source.clone(true);
      copy.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        if (node.material.name === "paint") node.material = paint;
        if (node.material.name === "brake") node.material = this.brakeLight;
      });
      return copy;
    };

    this.near = personalize(models.bike);
    this.far = personalize(models.bikeFar);
    const part = (partName: string) => {
      const found = this.near.getObjectByName(partName);
      if (!found) throw new Error(`matic.glb has no ${partName} group`);
      return found;
    };
    this.fork = part("fork");
    this.frontWheel = part("wheel_front");
    this.rearWheel = part("wheel_rear");
    this.frontWheelHeight = this.frontWheel.position.y;
    this.rearWheelHeight = this.rearWheel.position.y;

    const model = new THREE.Group();
    model.rotation.y = Math.PI;
    model.add(this.near, this.far, personalize(models.rider));
    sharedPrint ??= jacketPrint();
    this.leaning.add(model, sharedPrint.clone());

    sharedShadow ??= new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.4), sharedShadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.root.rotation.order = "YXZ";
    this.root.add(this.leaning, shadow);

    this.tag = name ? nameTag(name) : null;
    if (this.tag) this.root.add(this.tag);
  }

  update(pose: BikePose, road: Road, seconds: number, camera: THREE.Vector3): void {
    const point = road.at(pose.s);
    const { x, y, z } = road.toWorld(pose.s, pose.d);
    this.root.position.set(x, y, z);
    this.root.rotation.set(Math.atan(point.grade), -(point.heading + pose.heading), 0);

    const fallSpeed = pose.isFallen ? 4 : 8;
    this.fallenShare += ((pose.isFallen ? 1 : 0) - this.fallenShare) * Math.min(seconds * fallSpeed, 1);
    const fallenSide = pose.lean < 0 ? -1 : 1;
    const lean = THREE.MathUtils.lerp(pose.lean, fallenSide * FALLEN_LEAN, this.fallenShare);
    this.leaning.rotation.z = -lean;
    this.leaning.rotation.x = (pose.frontHeight - pose.rearHeight) / WHEELBASE;
    this.leaning.position.y = (pose.frontHeight + pose.rearHeight) / 2 + this.fallenShare * 0.15;

    const isNear = this.root.position.distanceTo(camera) < FAR_DISTANCE;
    this.near.visible = isNear;
    this.far.visible = !isNear;
    if (isNear) {
      const roll = (pose.speed * seconds) / WHEEL_RADIUS;
      this.frontWheel.rotation.x += roll;
      this.rearWheel.rotation.x += roll;
      this.frontWheel.position.y =
        this.frontWheelHeight + road.bumpHeight(pose.s + WHEELBASE / 2) - pose.frontHeight;
      this.rearWheel.position.y =
        this.rearWheelHeight + road.bumpHeight(pose.s - WHEELBASE / 2) - pose.rearHeight;
      this.fork.rotation.y = (-pose.steer * 0.35) / (1 + pose.speed / 4);
    }
    this.brakeLight.emissiveIntensity = pose.isBraking ? 2.5 : 0.4;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const material of this.ownMaterials) material.dispose();
    this.tag?.material.map?.dispose();
    this.tag?.material.dispose();
  }
}
