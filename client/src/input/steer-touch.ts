const FULL_STEER_PIXELS = 70;
/** A thumb cannot slide much closer to the side of the screen than this. */
const SCREEN_EDGE_PIXELS = 12;
const SMALLEST_REACH_PIXELS = 24;
const ARROW_STEER_PER_SECOND = 3.5;
const DRAG_STEER_PER_SECOND = 12;

/** One finger on the steering pad. It steers by its distance from where it landed, or from the middle of the arrows. */
export class SteerTouch {
  origin: number;
  steer = 0;
  /** An arrow is all or nothing at first, so it leans the bike more gently than a drag. */
  steerPerSecond = DRAG_STEER_PER_SECOND;
  private readonly landedAt: number;
  private readonly leftReach: number;

  /** `arrowsMiddle` is set when the finger landed on the arrows. All of these are pixels from the left of the screen. */
  constructor(readonly pointerId: number, x: number, arrowsMiddle: number | null) {
    this.landedAt = x;
    this.origin = arrowsMiddle ?? x;
    this.leftReach = Math.min(Math.max(this.origin - SCREEN_EDGE_PIXELS, SMALLEST_REACH_PIXELS), FULL_STEER_PIXELS);
    if (arrowsMiddle !== null) this.steerPerSecond = ARROW_STEER_PER_SECOND;
    this.moveTo(x);
  }

  moveTo(x: number): void {
    if (Math.abs(x - this.landedAt) > SCREEN_EDGE_PIXELS) this.steerPerSecond = DRAG_STEER_PER_SECOND;
    // The middle follows a finger that goes too far, so turning back answers at once.
    this.origin = Math.min(Math.max(this.origin, x - FULL_STEER_PIXELS), x + this.leftReach);
    const moved = x - this.origin;
    this.steer = moved / (moved < 0 ? this.leftReach : FULL_STEER_PIXELS);
  }
}
