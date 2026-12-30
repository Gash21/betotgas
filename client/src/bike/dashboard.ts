import * as THREE from "three";

const WIDTH = 512;
const HEIGHT = 274;
const RPM_PER_BAR = 500;
/** The red part of the scale starts at this share of the limiter. */
const RED_FROM = 0.86;
const FUEL_STEPS = 6;
const PAPER = "#0c0f11";
const INK = "#fff6dc";
const UNLIT = "#23292c";
const GREEN = "#3ddc68";
const RED = "#ff4a38";
const BLUE = "#3f8cff";
const AMBER = "#ffbe3d";

/** What the scales need to know about the engine, so that every bike gets its own. */
export interface EngineScale {
  idleRpm: number;
  limiterRpm: number;
  /** 0 on a scooter, which shows no gear. */
  gears: number;
}

/** One bar for every 500 rpm up to the limiter. `engineSpeed` is 0 at idle and 1 at the limiter. */
export function tachometer({ idleRpm, limiterRpm }: EngineScale, engineSpeed: number): { bars: number; lit: number; redFrom: number } {
  const bars = Math.round(limiterRpm / RPM_PER_BAR);
  const rpm = idleRpm + Math.min(Math.max(engineSpeed, 0), 1) * (limiterRpm - idleRpm);
  return { bars, lit: Math.min(Math.round(rpm / RPM_PER_BAR), bars), redFrom: Math.round(bars * RED_FROM) };
}

export interface Readings {
  kilometresPerHour: number;
  /** From 0 to 1. Left out for friends, whose engine is not known. */
  engineSpeed?: number;
  /** 1 is the first gear. Left out for friends. */
  gear?: number;
  isLeftLit: boolean;
  isRightLit: boolean;
  isHighBeam: boolean;
  /** From 0 to 1. Left out for friends, like the time. */
  fuel?: number;
  isFuelLow: boolean;
  /** Hours and minutes, such as 07:45. */
  time?: string;
  /** The engine has stalled, as it does in a fall. */
  hasStalled: boolean;
  isSliding: boolean;
}

/** The instruments. They are drawn again only when something on them changes. */
export class Dashboard {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly context: CanvasRenderingContext2D;
  private shown = "";

  constructor(width: number, height: number, private readonly engine: EngineScale) {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.context = canvas.getContext("2d")!;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }));
  }

  show(readings: Readings): void {
    const { kilometresPerHour, engineSpeed, gear, isLeftLit, isRightLit, isHighBeam, fuel, isFuelLow, time, hasStalled, isSliding } = readings;
    const scale = engineSpeed === undefined ? null : tachometer(this.engine, engineSpeed);
    const shownGear = this.engine.gears > 0 ? gear : undefined;
    const fuelSteps = fuel === undefined ? null : Math.ceil(fuel * FUEL_STEPS);
    const key = [
      kilometresPerHour, scale?.lit, shownGear, isLeftLit, isRightLit, isHighBeam, fuelSteps, isFuelLow, time, hasStalled, isSliding,
    ].join();
    if (key === this.shown) return;
    this.shown = key;
    const { context } = this;
    context.fillStyle = PAPER;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    if (scale) this.drawBars(scale);
    this.drawArrow(62, -1, isLeftLit);
    this.drawArrow(WIDTH - 62, 1, isRightLit);
    this.drawHighBeam(isHighBeam);
    this.drawEngineLamp(hasStalled);
    this.drawSlideLamp(isSliding);
    if (fuelSteps !== null) this.drawFuel(fuelSteps, isFuelLow);
    context.fillStyle = INK;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "italic 800 178px 'Barlow Condensed', sans-serif";
    context.fillText(String(kilometresPerHour), shownGear === undefined ? 290 : 240, 210, 250);
    context.font = "700 62px 'Barlow Condensed', sans-serif";
    if (time) context.fillText(time, WIDTH / 2, 98);
    if (shownGear !== undefined) this.drawGear(shownGear);
    this.mesh.material.map!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
  }

  private drawBars({ bars, lit, redFrom }: ReturnType<typeof tachometer>): void {
    const { context } = this;
    const step = (WIDTH - 40) / bars;
    for (let bar = 0; bar < bars; bar++) {
      const height = 18 + (bar / bars) * 26;
      context.fillStyle = bar >= lit ? UNLIT : bar >= redFrom ? RED : INK;
      context.fillRect(20 + bar * step, 56 - height, step - 6, height);
    }
  }

  /** The gear, next to a ladder with one step for each gear this bike has. */
  private drawGear(gear: number): void {
    const { context } = this;
    context.fillStyle = AMBER;
    context.font = "800 172px 'Barlow Condensed', sans-serif";
    context.fillText(String(gear), 420, 206);
    const step = 118 / this.engine.gears;
    for (let rung = 1; rung <= this.engine.gears; rung++) {
      context.fillStyle = rung <= gear ? AMBER : UNLIT;
      context.fillRect(474, 262 - rung * step, 20, step - 5);
    }
  }

  private drawHighBeam(isLit: boolean): void {
    const { context } = this;
    context.fillStyle = isLit ? BLUE : UNLIT;
    context.beginPath();
    context.arc(82, 160, 16, -Math.PI / 2, Math.PI / 2);
    context.fill();
    for (const y of [145, 157, 169]) context.fillRect(54, y, 22, 6);
  }

  private drawEngineLamp(isLit: boolean): void {
    const { context } = this;
    context.fillStyle = isLit ? RED : UNLIT;
    context.fillRect(60, 192, 32, 24);
    context.fillRect(68, 185, 16, 5);
    context.fillRect(52, 197, 6, 14);
    context.fillRect(94, 197, 6, 14);
  }

  private drawSlideLamp(isLit: boolean): void {
    const { context } = this;
    context.fillStyle = isLit ? AMBER : UNLIT;
    context.beginPath();
    for (const [x, y] of [[76, 226], [98, 263], [54, 263]] as const) context.lineTo(x, y);
    context.fill();
    context.fillStyle = PAPER;
    context.fillRect(74, 238, 4, 12);
    context.fillRect(74, 254, 4, 4);
  }

  private drawFuel(steps: number, isLow: boolean): void {
    const { context } = this;
    const ink = isLow ? RED : INK;
    for (let step = 1; step <= FUEL_STEPS; step++) {
      context.fillStyle = step <= steps ? ink : UNLIT;
      context.fillRect(18, 228 - step * 14, 22, 10);
    }
    context.fillStyle = ink;
    context.fillRect(18, 234, 16, 29);
    context.fillRect(36, 240, 4, 18);
    context.fillStyle = PAPER;
    context.fillRect(21, 238, 10, 8);
  }

  private drawArrow(x: number, way: number, isLit: boolean): void {
    const { context } = this;
    context.fillStyle = isLit ? GREEN : UNLIT;
    context.beginPath();
    for (const [along, up] of [[34, 0], [2, -29], [2, -12], [-28, -12], [-28, 12], [2, 12], [2, 29]] as const) {
      context.lineTo(x + along * way, 100 + up);
    }
    context.fill();
  }
}
