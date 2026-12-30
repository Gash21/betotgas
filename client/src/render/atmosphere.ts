import * as THREE from "three";
import type { Quality } from "./graphics";
import { HAZE, Sky, SUN_DIRECTION, SUN_GLOW_GLSL } from "./sky";

const FOG_SHARE_OF_DRAW_DISTANCE = 0.62;
const FOG_START = 14;
const SUNLIGHT = 3.2;

const MIST = new THREE.Color(0xc6cac8);
const MIST_START = 4;
const MIST_END = 85;
const SUNLIGHT_IN_MIST = 0.9;
/** The draw distance the sky was built for. */
const SKY_DRAW_DISTANCE = 340;

/** Metres of height over which the air gets about 2.7 times thinner. */
const AIR_THINS_OVER = 24;
/** Thin air must still hide the edge of the draw distance, so this stays above the fog's share of it. */
const THINNEST_AIR = 0.65;
const THICKEST_AIR = 2.5;

/** The colour of the air, then the height of the road. A plain object, because three.js gives each material a copy of its own classes. */
const air = { x: 0, y: 0, z: 0, w: 0 };
/** How much of the sun gets through the mist. */
const airSun = { x: 1, y: 0 };

/**
 * Gives the fog of every material a height and the colour of the sun.
 * It is worked out for each corner, and mixed in before tone mapping so it matches the sky.
 */
function replaceFog(): void {
  const { ShaderChunk, ShaderLib } = THREE;
  if (ShaderChunk.fog_fragment === "") return;
  for (const { uniforms } of Object.values(ShaderLib)) {
    if (uniforms.fogColor) Object.assign(uniforms, { air: { value: air }, airSun: { value: airSun } });
  }
  ShaderChunk.fog_pars_vertex = `
    #ifdef USE_FOG
      uniform float fogNear, fogFar;
      uniform vec4 air;
      uniform vec2 airSun;
      varying vec4 vFog;
      ${SUN_GLOW_GLSL}
    #endif`;
  ShaderChunk.fog_vertex = `
    #ifdef USE_FOG
      vec3 fogRay = mvPosition.xyz * mat3(viewMatrix);
      float fogLength = length(fogRay);
      float fogClimb = fogRay.y / ${AIR_THINS_OVER.toFixed(1)};
      float fogThickness = exp((air.w - cameraPosition.y) / ${AIR_THINS_OVER.toFixed(1)})
        * (abs(fogClimb) < 0.01 ? 1.0 : (1.0 - exp(-fogClimb)) / fogClimb);
      fogThickness = clamp(fogThickness, ${THINNEST_AIR.toFixed(2)}, ${THICKEST_AIR.toFixed(2)});
      vFog.rgb = air.rgb + airSun.x * sunGlow(fogRay / fogLength);
      vFog.a = smoothstep(fogNear, fogFar, fogLength * fogThickness);
    #endif`;
  ShaderChunk.fog_pars_fragment = `
    #ifdef USE_FOG
      varying vec4 vFog;
    #endif`;
  ShaderChunk.opaque_fragment += `
    #ifdef USE_FOG
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vFog.rgb, vFog.a);
    #endif`;
  ShaderChunk.fog_fragment = "";
}

/** Sky, fog and light. */
export class Atmosphere {
  private readonly sun = new THREE.DirectionalLight(0xffcb80, SUNLIGHT);
  private readonly fog = new THREE.Fog(HAZE, FOG_START);
  private readonly sky = new Sky(this.fog.color);
  private clearFogEnd = this.fog.far;

  constructor(scene: THREE.Scene, reflectionsOf: (sky: THREE.Object3D) => THREE.Texture) {
    replaceFog();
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
    // Only the fastest step has no shadows, so it also goes without clouds.
    this.sky.setClouds(this.sun.castShadow);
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
    const { r, g, b } = this.fog.color;
    Object.assign(air, { x: r, y: g, z: b, w: bike.y });
    airSun.x = 1 - mist;
    this.sky.update(mist, performance.now() / 1000);
    this.sky.position.copy(camera);
    this.sun.target.position.copy(bike);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(30).add(bike);
  }
}
