import * as THREE from "three";
import type { Road } from "../road/road";
import type { Models } from "./models";

const WHEEL_RADIUS = 0.28;
const WHEELBASE = 1.32;
const FAR_DISTANCE = 45;
const FALLEN_LEAN = 1.35;
const STANDING_RISE = 0.17;
const HIDDEN_IN_COCKPIT = ["waist", "chest", "back_stripe", "neck", "helmet", "helmet_stripe", "visor"];
const SEATED_EYE = new THREE.Vector3(0, 1.56, 0.13);
const STANDING_EYE = new THREE.Vector3(0, 1.78, -0.02);

export interface BikePose {
  s: number;
  d: number;
  heading: number;
  lean: number;
  speed: number;
  steer: number;
  frontHeight: number;
  rearHeight: number;
  wheelie: number;
  standing: number;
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
  return print;
}

/** A small sign drawn as text, such as the number plate or the speed on the dashboard. */
class TextPanel {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly context: CanvasRenderingContext2D;
  private shown = "";

  constructor(width: number, height: number, private readonly ink: string, private readonly paper: string) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = Math.round((256 * height) / width);
    this.context = canvas.getContext("2d")!;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
  }

  show(text: string): void {
    if (text === this.shown) return;
    this.shown = text;
    const { context } = this;
    const { width, height } = context.canvas;
    context.fillStyle = this.paper;
    context.fillRect(0, 0, width, height);
    context.fillStyle = this.ink;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `900 ${height * 0.72}px 'Arial Narrow', 'Roboto Condensed', sans-serif`;
    context.fillText(text, width / 2, height * 0.54, width * 0.9);
    this.mesh.material.map!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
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
  /** Turns about the rear axle, which is where a wheelie pivots. */
  private readonly pitching = new THREE.Group();
  private readonly seated = new THREE.Group();
  private readonly standing = new THREE.Group();
  private readonly eye = new THREE.Object3D();
  private readonly plate = new TextPanel(0.19, 0.075, "#15181a", "#f4f1e6");
  private readonly dashboard = new TextPanel(0.14, 0.075, "#fff6dc", "#0c0f11");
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

  constructor(models: Models, color: string, plateText: string, isFriend: boolean) {
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.24, metalness: 0.15 });
    const glass = new THREE.MeshStandardMaterial({
      color: 0x9fb0b6, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false,
    });
    this.brakeLight = new THREE.MeshStandardMaterial({ color: 0x7a0808, emissive: 0xff1408 });
    this.ownMaterials.push(paint, glass, this.brakeLight);
    const personalize = (source: THREE.Object3D) => {
      const copy = source.clone(true);
      copy.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.castShadow = node.material.name !== "glass";
        if (node.material.name === "glass") node.material = glass;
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

    const facingForward = (...parts: THREE.Object3D[]) => {
      const group = new THREE.Group();
      group.rotation.y = Math.PI;
      group.add(...parts);
      return group;
    };
    sharedPrint ??= jacketPrint();
    const seatedPrint = sharedPrint.clone();
    seatedPrint.position.set(0, 1.29, 0.378);
    seatedPrint.rotation.x = -0.12;
    const standingPrint = sharedPrint.clone();
    standingPrint.position.set(0, 1.505, 0.212);
    standingPrint.rotation.x = -0.47;
    this.seated.add(facingForward(personalize(models.rider)), seatedPrint);
    this.standing.add(facingForward(personalize(models.standingRider)), standingPrint);

    this.plate.mesh.position.set(0, 0.62, 1.038);
    this.plate.mesh.rotation.x = 0.28;
    this.plate.show(plateText || "BETOT");
    this.dashboard.mesh.position.set(0, 1.127, -0.396);
    this.dashboard.mesh.rotation.x = -0.56;
    this.dashboard.show("0");

    const bike = new THREE.Group();
    bike.position.set(0, -WHEEL_RADIUS, -WHEELBASE / 2);
    bike.add(
      facingForward(this.near, this.far), this.seated, this.standing, this.plate.mesh, this.dashboard.mesh, this.eye,
    );
    this.pitching.position.set(0, WHEEL_RADIUS, WHEELBASE / 2);
    this.pitching.add(bike);
    this.leaning.add(this.pitching);

    sharedShadow ??= new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.4), sharedShadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.root.rotation.order = "YXZ";
    this.root.add(this.leaning, shadow);

    this.tag = isFriend ? nameTag(plateText) : null;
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

    this.pitching.rotation.x = pose.wheelie;
    this.seated.visible = pose.standing < 0.5;
    this.standing.visible = !this.seated.visible;
    this.seated.position.y = pose.standing * STANDING_RISE;
    this.standing.position.y = (pose.standing - 1) * STANDING_RISE;
    this.eye.position.lerpVectors(SEATED_EYE, STANDING_EYE, pose.standing);
    this.dashboard.show(String(Math.round(pose.speed * 3.6)));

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

  showFromCockpit(isCockpit: boolean): void {
    for (const rider of [this.seated, this.standing]) {
      for (const name of HIDDEN_IN_COCKPIT) rider.getObjectByName(name)!.visible = !isCockpit;
      rider.children[1]!.visible = !isCockpit;
    }
  }

  eyePosition(target: THREE.Vector3): THREE.Vector3 {
    return this.eye.getWorldPosition(target);
  }

  rearWheelPosition(target: THREE.Vector3): THREE.Vector3 {
    return target.set(0, 0, WHEELBASE / 2).applyMatrix4(this.root.matrixWorld);
  }

  dispose(): void {
    this.plate.dispose();
    this.dashboard.dispose();
    this.root.removeFromParent();
    for (const material of this.ownMaterials) material.dispose();
    this.tag?.material.map?.dispose();
    this.tag?.material.dispose();
  }
}
