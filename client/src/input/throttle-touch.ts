export const FULL_RANGE_PIXELS = 88;

/** One finger on the throttle. It lands on full and slides down for less. */
export class ThrottleTouch {
  throttle = 1;
  /** Where the throttle is shut, in pixels from the top of the screen. */
  shutAt: number;

  constructor(readonly pointerId: number, y: number) {
    this.shutAt = y + FULL_RANGE_PIXELS;
  }

  moveTo(y: number): void {
    // The range follows a finger that goes too far, so turning back answers at once.
    this.shutAt = Math.min(Math.max(this.shutAt, y), y + FULL_RANGE_PIXELS);
    this.throttle = (this.shutAt - y) / FULL_RANGE_PIXELS;
  }
}
