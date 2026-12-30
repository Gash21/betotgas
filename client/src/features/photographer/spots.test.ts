import { describe, expect, it } from "vitest";
import { ROUTES } from "../../content/catalog";
import { startingState, type RideState } from "../../sim/ride/bike";
import { createRoad } from "../../sim/road/road";
import { Judge, spotsOn, type Verdict } from "./spots";

const road = createRoad(ROUTES.get(undefined));
const spots = spotsOn(road);
const first = spots[0]!;

function ride(judge: Judge, change: (s: number) => Partial<RideState> = () => ({}), from = 10, to = first.shotAt + 30): Verdict[] {
  const verdicts: Verdict[] = [];
  for (let s = from; s < to; s += 0.4) {
    const verdict = judge.watch({ ...startingState(s), speed: 12, ...change(s) });
    if (verdict) verdicts.push(verdict);
  }
  return verdicts;
}

describe("spotsOn", () => {
  it("puts a few photographers on the outside of dry bends, away from each other", () => {
    expect(spots.length).toBeGreaterThanOrEqual(3);
    spots.forEach((spot, index) => {
      expect(road.surfaceAt(spot.shotAt, 0)).toBe("dry");
      expect(Math.sign(spot.d)).toBe(-Math.sign(road.at(spot.shotAt).curvature));
      if (index > 0) expect(spot.shotAt - spots[index - 1]!.shotAt).toBeGreaterThanOrEqual(150);
    });
  });
});

describe("Judge", () => {
  it("gives one picture for each spot on a clean ride", () => {
    expect(ride(new Judge(spots), undefined, 10, road.length)).toEqual(spots.map(() => "clean"));
  });

  it("remembers a mistake made on the way to the spot", () => {
    const at = (s: number, flaw: Partial<RideState>) => (now: number) => (Math.abs(now - s) < 1 ? flaw : {});
    expect(ride(new Judge(spots), at(first.shotAt - 20, { rearSlide: 0.6 }))).toEqual(["slid"]);
    expect(ride(new Judge(spots), at(first.shotAt - 20, { d: 4 }))).toEqual(["off-road"]);
    expect(ride(new Judge(spots), at(first.shotAt - 20, { crashSecondsLeft: 1 }))).toEqual(["crashed"]);
    expect(ride(new Judge(spots), () => ({ speed: 5 }))).toEqual(["slow"]);
  });

  it("forgets a mistake made long before the bend", () => {
    expect(ride(new Judge(spots), (s) => (s < first.shotAt - 60 ? { rearSlide: 0.6 } : {}))).toEqual(["clean"]);
  });

  it("takes the picture again after a restart, and none when the bike jumps", () => {
    const judge = new Judge(spots);
    expect(ride(judge)).toEqual(["clean"]);
    expect(ride(judge)).toEqual(["clean"]);
    judge.watch(startingState(10));
    expect(judge.watch({ ...startingState(first.shotAt + 5), speed: 12 })).toBeNull();
  });
});
