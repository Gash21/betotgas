/** Much shorter than on a real bike, so that the gauge moves on a road of a few kilometres. */
const FULL_TANK_METRES = 30_000;
const LOW_FROM = 0.2;
/** A longer step back than this is a new ride and not a crash or a slide. */
const NEW_RIDE_METRES = 100;

/** Fuel for the gauge only. An empty tank does not stop the bike. */
export class Tank {
  /** From 0 to 1. */
  level = 1;
  private furthest = -Infinity;

  get isLow(): boolean {
    return this.level < LOW_FROM;
  }

  /** `s` is the place on the road. Full throttle burns three times as much as a closed one, and pushing the bike backwards burns nothing. */
  burn(s: number, speed: number, engineLoad: number, seconds: number): void {
    if (s < this.furthest - NEW_RIDE_METRES) this.fill();
    this.furthest = Math.max(this.furthest, s);
    this.level = Math.max(this.level - (Math.max(speed, 0) * seconds * (0.5 + engineLoad)) / FULL_TANK_METRES, 0);
  }

  private fill(): void {
    this.level = 1;
    this.furthest = -Infinity;
  }
}
