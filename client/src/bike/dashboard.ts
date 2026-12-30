import * as THREE from "three";

const WIDTH = 512;
const HEIGHT = 274;
const BARS = 16;
const RED_BARS = 3;
const PAPER = "#0c0f11";
const INK = "#fff6dc";
const UNLIT = "#23292c";
const GREEN = "#3ddc68";
const RED = "#ff4a38";
const BLUE = "#3f8cff";

export interface Readings {
  kilometresPerHour: number;
  /** From 0 to 1. Left out for friends, whose engine is not known. */
  engineSpeed?: number;
  /** 1 is the first gear. Left out on a scooter. */
  gear?: number;
  isLeftLit: boolean;
  isRightLit: boolean;
  isHighBeam: boolean;
}

/** The instruments. They are drawn again only when something on them changes. */
export class Dashboard {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly context: CanvasRenderingContext2D;
  private shown = "";

  constructor(width: number, height: number) {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.context = canvas.getContext("2d")!;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
  }

  show({ kilometresPerHour, engineSpeed, gear, isLeftLit, isRightLit, isHighBeam }: Readings): void {
    const bars = engineSpeed === undefined ? null : 1 + Math.round(Math.min(Math.max(engineSpeed, 0), 1) * (BARS - 1));
    const key = [kilometresPerHour, bars, gear, isLeftLit, isRightLit, isHighBeam].join();
    if (key === this.shown) return;
    this.shown = key;
    const { context } = this;
    context.fillStyle = PAPER;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    if (bars !== null) this.drawBars(bars);
    this.drawArrow(62, -1, isLeftLit);
    this.drawArrow(WIDTH - 62, 1, isRightLit);
    this.drawHighBeam(isHighBeam);
    context.fillStyle = INK;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "italic 800 216px 'Barlow Condensed', sans-serif";
    context.fillText(String(kilometresPerHour), WIDTH / 2 - 6, 176, 280);
    context.font = "600 42px 'Barlow Condensed', sans-serif";
    context.fillText("km/h", 62, 236);
    if (gear !== undefined) {
      context.font = "800 92px 'Barlow Condensed', sans-serif";
      context.fillText(String(gear), WIDTH - 62, 216);
    }
    this.mesh.material.map!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }

  private drawBars(lit: number): void {
    const { context } = this;
    const step = (WIDTH - 40) / BARS;
    for (let bar = 0; bar < BARS; bar++) {
      const height = 18 + bar * 1.6;
      context.fillStyle = bar >= lit ? UNLIT : bar >= BARS - RED_BARS ? RED : INK;
      context.fillRect(20 + bar * step, 56 - height, step - 6, height);
    }
  }

  private drawHighBeam(isLit: boolean): void {
    const { context } = this;
    context.fillStyle = isLit ? BLUE : UNLIT;
    context.beginPath();
    context.arc(66, 190, 17, -Math.PI / 2, Math.PI / 2);
    context.fill();
    for (const y of [175, 186, 197]) context.fillRect(30, y, 28, 6);
  }

  private drawArrow(x: number, way: number, isLit: boolean): void {
    const { context } = this;
    context.fillStyle = isLit ? GREEN : UNLIT;
    context.beginPath();
    for (const [along, up] of [[40, 0], [2, -36], [2, -15], [-34, -15], [-34, 15], [2, 15], [2, 36]] as const) {
      context.lineTo(x + along * way, 126 + up);
    }
    context.fill();
  }
}
