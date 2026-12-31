const THROTTLE_ON_TOUCH = 0.5;
export const FULL_RANGE_PIXELS = 88;

/** One finger on the throttle. It lands on half, slides up for more and down for less. */
export class ThrottleTouch {
  throttle = THROTTLE_ON_TOUCH;
  /** Where the throttle is shut, in pixels from the top of the screen. */
  shutAt: number;

  constructor(readonly pointerId: number, y: number) {
    this.shutAt = y + THROTTLE_ON_TOUCH * FULL_RANGE_PIXELS;
  }

  moveTo(y: number): void {
    // The range follows a finger that goes too far, so turning back answers at once.
    this.shutAt = Math.min(Math.max(this.shutAt, y), y + FULL_RANGE_PIXELS);
    this.throttle = (this.shutAt - y) / FULL_RANGE_PIXELS;
  }
}
