import * as THREE from "three";
import { Resolution } from "./resolution";

/** Owns the canvas and the scene, and lowers resolution when the phone is slow. */
export class Stage {
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.06, 340);
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  private readonly resolution = new Resolution(window.devicePixelRatio);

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

  render(frameSeconds: number): void {
    this.renderer.render(this.scene, this.camera);
    if (this.resolution.measure(frameSeconds)) this.resize();
  }

  private resize(): void {
    this.renderer.setPixelRatio(this.resolution.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
