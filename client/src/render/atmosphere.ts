import * as THREE from "three";
import type { Quality } from "./graphics";
import { HAZE, Sky, SUN_DIRECTION } from "./sky";

const FOG_SHARE_OF_DRAW_DISTANCE = 0.62;
const FOG_START = 14;
const SUNLIGHT = 3.2;

const MIST = new THREE.Color(0xc6cac8);
const MIST_START = 4;
const MIST_END = 85;
const SUNLIGHT_IN_MIST = 0.9;
/** The draw distance the sky was built for. */
const SKY_DRAW_DISTANCE = 340;

/** Sky, fog and light. */
export class Atmosphere {
  private readonly sun = new THREE.DirectionalLight(0xffdca4, SUNLIGHT);
  private readonly fog = new THREE.Fog(HAZE, FOG_START);
  private readonly sky = new Sky(this.fog.color);
  private clearFogEnd = this.fog.far;

  constructor(scene: THREE.Scene, reflectionsOf: (sky: THREE.Object3D) => THREE.Texture) {
    scene.environment = reflectionsOf(new Sky());
    scene.environmentIntensity = 0.55;
    scene.fog = this.fog;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.intensity = 0.8;
    scene.add(new THREE.HemisphereLight(0xe9dfcf, 0x5d5a3c, 2.3), this.sun, this.sun.target, this.sky);
  }

  setQuality({ shadowSize, shadowReach, drawDistance }: Quality): void {
    this.clearFogEnd = drawDistance * FOG_SHARE_OF_DRAW_DISTANCE;
    this.sky.scale.setScalar(drawDistance / SKY_DRAW_DISTANCE);
    this.sun.castShadow = shadowSize > 0;
    if (!this.sun.castShadow) return;
    const { shadow } = this.sun;
    if (shadow.mapSize.x !== shadowSize) {
      shadow.mapSize.setScalar(shadowSize);
      shadow.map?.dispose();
      shadow.map = null;
    }
    Object.assign(shadow.camera, {
      left: -shadowReach, right: shadowReach, top: shadowReach, bottom: -shadowReach, near: 1, far: 60,
    });
    shadow.camera.updateProjectionMatrix();
  }

  /** `mist` goes from 0 in clear air to 1. */
  update(camera: THREE.Vector3, bike: THREE.Vector3, mist: number): void {
    const { lerp } = THREE.MathUtils;
    this.fog.color.lerpColors(HAZE, MIST, mist);
    this.fog.near = lerp(FOG_START, MIST_START, mist);
    this.fog.far = lerp(this.clearFogEnd, MIST_END, mist);
    this.sun.intensity = lerp(SUNLIGHT, SUNLIGHT_IN_MIST, mist);
    this.sky.setMist(mist);
    this.sky.position.copy(camera);
    this.sun.target.position.copy(bike);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(30).add(bike);
  }
}
