import type { RideState } from "../../sim/ride/bike";
import { TARMAC_HALF_WIDTH, type Road } from "../../sim/road/road";

const TIGHT_BEND = 0.013;
const SHORTEST_GAP = 150;
/** Behind the barrier, where the ground is still flat. */
const STAND_OFFSET = 5.4;
const SHOT_DISTANCE = 10;
const WATCHED_METRES = 35;
const SLOWEST_SPEED = 9;
const VISIBLE_SLIDE = 0.35;
const LONGEST_FRAME_METRES = 10;

export interface Spot {
  /** Where the photographer stands. */
  s: number;
  d: number;
  /** Where the bike is when the picture is taken. */
  shotAt: number;
}

export type Flaw = "crashed" | "slid" | "off-road" | "slow";
export type Verdict = "clean" | Flaw;

/** The outside of tight and dry bends, where a leaning bike comes straight at the lens. */
export function spotsOn(road: Road): Spot[] {
  const spots: Spot[] = [];
  let bendStart: number | null = null;
  for (let s = 0; s < road.length; s++) {
    const isTight = Math.abs(road.at(s).curvature) >= TIGHT_BEND;
    if (isTight) bendStart ??= s;
    if (isTight || bendStart === null) continue;
    const middle = Math.round((bendStart + s) / 2);
    bendStart = null;
    if (road.surfaceAt(middle, 0) !== "dry" || middle - (spots.at(-1)?.shotAt ?? -Infinity) < SHORTEST_GAP) continue;
    const outside = road.at(middle).curvature > 0 ? -1 : 1;
    spots.push({ s: middle + SHOT_DISTANCE, d: outside * STAND_OFFSET, shotAt: middle });
  }
  return spots;
}

export function nearestSpot(spots: readonly Spot[], s: number): Spot | undefined {
  return spots.reduce<Spot | undefined>((best, spot) => (!best || Math.abs(spot.s - s) < Math.abs(best.s - s) ? spot : best), undefined);
}

/** Watches the bike come up to each spot and judges it once, when it is time for the picture. */
export class Judge {
  private lastS = Infinity;
  private flaw: Flaw | null = null;

  constructor(private readonly spots: readonly Spot[]) {}

  watch({ s, d, speed, crashSecondsLeft, frontSlide, rearSlide }: RideState): Verdict | null {
    const moved = s - this.lastS;
    const before = this.lastS;
    this.lastS = s;
    if (moved < 0 || moved > LONGEST_FRAME_METRES) {
      this.flaw = null;
      return null;
    }
    const spot = this.spots.find(({ shotAt }) => shotAt > before && shotAt - WATCHED_METRES <= s);
    if (!spot) {
      this.flaw = null;
      return null;
    }
    if (crashSecondsLeft > 0) this.flaw = "crashed";
    else if (Math.max(frontSlide, rearSlide) > VISIBLE_SLIDE) this.flaw ??= "slid";
    else if (Math.abs(d) > TARMAC_HALF_WIDTH) this.flaw ??= "off-road";
    if (s < spot.shotAt) return null;
    const verdict = this.flaw ?? (speed < SLOWEST_SPEED ? "slow" : "clean");
    this.flaw = null;
    return verdict;
  }
}
