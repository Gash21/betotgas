import * as THREE from "three";
import { createSky, HAZE, SUN_DIRECTION } from "./sky";

const SHADOW_REACH = 7;

/** Sky, fog and light. */
export class Atmosphere {
  private readonly sun = new THREE.DirectionalLight(0xffdca4, 3.2);
  private readonly sky = createSky();

  constructor(scene: THREE.Scene, reflectionsOf: (sky: THREE.Object3D) => THREE.Texture) {
    scene.environment = reflectionsOf(createSky());
    scene.environmentIntensity = 0.55;
    scene.fog = new THREE.Fog(HAZE, 14, 210);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(1024);
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.intensity = 0.8;
    Object.assign(this.sun.shadow.camera, {
      left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 60,
    });
    scene.add(new THREE.HemisphereLight(0xe9dfcf, 0x5d5a3c, 2.3), this.sun, this.sun.target, this.sky);
  }

  update(camera: THREE.Vector3, bike: THREE.Vector3): void {
    this.sky.position.copy(camera);
    this.sun.target.position.copy(bike);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(30).add(bike);
  }
}
