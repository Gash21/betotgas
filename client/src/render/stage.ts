import * as THREE from "three";

const MAX_PIXEL_RATIO = 1.75;
const MIN_PIXEL_RATIO = 0.75;
const SLOW_FRAME_SECONDS = 1 / 42;
const QUALITY_CHECK_FRAMES = 60;

/** Owns the canvas and the scene, and lowers resolution when the phone is slow. */
export class Stage {
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.06, 340);
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  private pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  private measuredFrames = 0;
  private measuredSeconds = 0;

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

  private resize(): void {
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
