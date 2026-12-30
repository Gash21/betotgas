import * as THREE from "three";

/** A small sign drawn as text, such as the number plate or the speed on the dashboard. */
export class TextPanel {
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
    context.font = `italic 800 ${height * 0.8}px 'Barlow Condensed', sans-serif`;
    context.fillText(text, width / 2, height * 0.54, width * 0.9);
    this.mesh.material.map!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }
}
