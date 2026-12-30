const MAX_PIXEL_RATIO = 2;
const MIN_PIXEL_RATIO = 1.25;
const CHECK_FRAMES = 60;
const CHANGE = 0.85;
/** Slower than 30 FPS. A phone saving battery is held at exactly 30, which is fine. */
const SLOW_FRAME_SECONDS = 1 / 28;
const FAST_FRAME_SECONDS = 1 / 50;

/** Trades sharpness for speed only when the phone cannot hold 30 FPS. */
export class Resolution {
  pixelRatio: number;
  private readonly lowest: number;
  private highest: number;
  private hasRaised = false;
  private frames: number[] = [];

  constructor(devicePixelRatio: number) {
    this.highest = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    this.lowest = Math.min(this.highest, MIN_PIXEL_RATIO);
    this.pixelRatio = this.highest;
  }

  /** Returns true when the pixel ratio changed. */
  measure(frameSeconds: number): boolean {
    this.frames.push(frameSeconds);
    if (this.frames.length < CHECK_FRAMES) return false;
    // The middle frame ignores single hitches, such as a model that is still loading.
    const typical = this.frames.sort((a, b) => a - b)[CHECK_FRAMES / 2]!;
    this.frames = [];
    const before = this.pixelRatio;
    if (typical > SLOW_FRAME_SECONDS) {
      this.pixelRatio = Math.max(before * CHANGE, this.lowest);
      if (this.hasRaised) this.highest = this.pixelRatio;
    } else if (typical < FAST_FRAME_SECONDS && before < this.highest) {
      this.pixelRatio = Math.min(before / CHANGE, this.highest);
      this.hasRaised = true;
    }
    return this.pixelRatio !== before;
  }
}
