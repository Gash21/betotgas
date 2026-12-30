import * as THREE from "three";
import type { Road } from "../road/road";
import type { BikePose } from "./bike-view";

const MAX_PIXEL_RATIO = 1.75;
const MIN_PIXEL_RATIO = 0.75;
const SLOW_FRAME_SECONDS = 1 / 42;
const QUALITY_CHECK_FRAMES = 60;

/** Owns the renderer and the chase camera, and lowers resolution when the phone is slow. */
export class Stage {
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.06, 340);
  readonly renderer: THREE.WebGLRenderer;
  private pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  private measuredFrames = 0;
  private measuredSeconds = 0;
  private cameraD = 0;
  private cameraHeading = 0;
  private shake = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  /** Lets glossy paint and wet tarmac mirror the sky. */
  reflectionsOf(sky: THREE.Object3D): THREE.Texture {
    const generator = new THREE.PMREMGenerator(this.renderer);
    const skyOnly = new THREE.Scene();
    skyOnly.add(sky);
    const { texture } = generator.fromScene(skyOnly, 0, 1, 400);
    generator.dispose();
    return texture;
  }

  rideAlong(pose: BikePose, eye: THREE.Vector3, road: Road): void {
    this.camera.position.copy(eye);
    const speedShare = Math.min(pose.speed / 28, 1);
    this.shake = pose.isFallen ? 0.04 : speedShare ** 2 * 0.006;
    this.camera.position.y += this.jitter();
    const { heading, grade } = road.at(pose.s);
    const { heading: bendHeading } = road.at(pose.s + 6 + pose.speed * 0.6);
    const lookHeading = heading + pose.heading * 0.6 + (bendHeading - heading) * 0.45;
    const lookPitch = Math.atan(grade) - 0.17 + pose.wheelie * 0.45;
    this.camera.rotation.set(lookPitch, -lookHeading, -pose.lean * 0.6, "YXZ");
    this.zoomTo((this.camera.aspect < 1 ? 88 : 74) + speedShare * 8);
  }

  snapTo(pose: BikePose): void {
    this.cameraD = pose.d;
    this.cameraHeading = pose.heading;
  }

  follow(pose: BikePose, road: Road, seconds: number): void {
    const catchUp = 1 - Math.exp(-seconds * 5);
    this.cameraD += (pose.d - this.cameraD) * catchUp;
    this.cameraHeading += (pose.heading - this.cameraHeading) * catchUp;
    const speedShare = Math.min(pose.speed / 28, 1);
    const bike = road.toWorld(pose.s, pose.d);
    const point = road.at(pose.s);
    const heading = point.heading + this.cameraHeading * 0.7;
    const distance = 3.7 + speedShare * 0.9;
    const behind = road.at(pose.s - distance);
    this.shake = pose.isFallen ? 0.05 : speedShare ** 3 * 0.012;
    this.camera.position.set(
      bike.x - Math.sin(heading) * distance + Math.cos(heading) * (this.cameraD - pose.d) + this.jitter(),
      Math.max(behind.y, bike.y) + 1.95 + this.jitter(),
      bike.z + Math.cos(heading) * distance + Math.sin(heading) * (this.cameraD - pose.d),
    );
    const ahead = road.toWorld(pose.s + 9, pose.d * 0.7);
    this.camera.lookAt(
      THREE.MathUtils.lerp(bike.x, ahead.x, 0.5), (bike.y + ahead.y) / 2 + 1, THREE.MathUtils.lerp(bike.z, ahead.z, 0.5),
    );
    this.camera.rotateZ(-pose.lean * 0.12);
    this.zoomTo((this.camera.aspect < 1 ? 74 : 58) + speedShare * 12);
  }

  private zoomTo(fov: number): void {
    if (Math.abs(this.camera.fov - fov) < 0.1) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  render(scene: THREE.Scene, frameSeconds: number): void {
    this.renderer.render(scene, this.camera);
    this.measuredFrames++;
    this.measuredSeconds += frameSeconds;
    if (this.measuredFrames < QUALITY_CHECK_FRAMES) return;
    if (this.measuredSeconds / this.measuredFrames > SLOW_FRAME_SECONDS && this.pixelRatio > MIN_PIXEL_RATIO) {
      this.pixelRatio = Math.max(this.pixelRatio * 0.85, MIN_PIXEL_RATIO);
      this.resize();
    }
    this.measuredFrames = 0;
    this.measuredSeconds = 0;
  }

  private jitter(): number {
    return (Math.random() - 0.5) * this.shake;
  }

  private resize(): void {
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
