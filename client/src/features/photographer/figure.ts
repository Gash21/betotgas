import * as THREE from "three";
import { OUTFITS, type OutfitSpec } from "../../content/catalog";
import type { Models } from "../../content/models";
import { RiderView } from "../../rider/rider-view";

const LENS_HEIGHT = 1.43;
/** Where the soles are in the rider's frame when the legs hang straight down from the hips. */
const SOLE_HEIGHT = 0.09;
const FLASH_SECONDS = 0.15;
const SHIRT = 0x2f6f73;

function createCamera(): { camera: THREE.Group; flash: THREE.Mesh } {
  const camera = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.07), black);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.17, 14), black);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = -0.11;
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  flash.position.set(0, 0.08, -0.03);
  flash.visible = false;
  camera.add(body, lens, flash);
  return { camera, flash };
}

/** Someone at the roadside with a camera at the eye. */
export class PhotographerFigure {
  readonly root = new THREE.Group();
  readonly lens = new THREE.Vector3();
  private readonly flash: THREE.Mesh;
  private flashLeft = 0;

  constructor(models: Models) {
    const { camera, flash } = createCamera();
    camera.position.set(0, LENS_HEIGHT, -0.13);
    this.flash = flash;
    this.root.add(camera);
    const outfit = OUTFITS.get("classic");
    models.looks.addClothes(outfit).then(
      () => this.addBody(models, outfit),
      (error: unknown) => console.warn("The photographer's clothes did not load", error),
    );
  }

  private addBody(models: Models, outfit: OutfitSpec): void {
    const shirt = new THREE.MeshStandardMaterial({ color: SHIRT, roughness: 0.9 });
    const dressed = (source: THREE.Object3D) => {
      const copy = source.clone(true);
      copy.traverse((node) => {
        if (node instanceof THREE.Mesh && ["paint", "fabric"].includes(node.material.name)) node.material = shirt;
      });
      return copy;
    };
    const body = new RiderView(models, outfit, dressed);
    // The seated pose with straight legs, because standing on the pegs is a deep crouch.
    body.update({
      leftHand: new THREE.Vector3(-0.09, 1.45, -0.16), rightHand: new THREE.Vector3(0.09, 1.45, -0.16),
      leftFoot: new THREE.Vector3(-0.13, SOLE_HEIGHT, 0.31), rightFoot: new THREE.Vector3(0.13, SOLE_HEIGHT, 0.19),
      standing: 0, lean: 0, look: 0,
    });
    body.root.position.y = -SOLE_HEIGHT;
    this.root.add(body.root);
  }

  place(x: number, y: number, z: number): void {
    this.root.position.set(x, y, z);
    this.lens.set(x, y + LENS_HEIGHT, z);
  }

  face(target: THREE.Vector3): void {
    this.root.rotation.y = Math.atan2(this.root.position.x - target.x, this.root.position.z - target.z);
  }

  fire(): void {
    this.flashLeft = FLASH_SECONDS;
  }

  update(seconds: number): void {
    this.flash.visible = this.flashLeft > 0;
    this.flashLeft -= seconds;
  }
}
