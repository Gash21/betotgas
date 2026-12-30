import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../../content/catalog";
import { createRoad, FINISH_MARGIN, LANE_CENTER, type Road } from "../road/road";
import { arrivalInput } from "./autopilot";
import { startingState, step, STEP_SECONDS } from "./bike";
import type { BikeTuning } from "./tuning";

const BIKE_LENGTH = 2.1;

function arrive(road: Road, tuning: BikeTuning, kmh: number, spot = 0, d = LANE_CENTER) {
  let state = { ...startingState(road.length - FINISH_MARGIN, d), speed: kmh / 3.6, finished: true };
  for (let seconds = 0; seconds < 25 && (seconds < 1 || state.speed > 0); seconds += STEP_SECONDS) {
    state = step(state, arrivalInput(state, road, tuning, spot), road, tuning);
  }
  return state;
}

test.each(ROUTES.all)("a finished rider parks beside the plaza of $id, however fast they come", (route) => {
  const road = createRoad(route);
  const { start, end } = road.plazas.finish;
  for (const { id, tuning } of BIKES.all) for (const spot of [0, 6, 7]) for (const speed of [0, 8, 45, 80, 110]) {
    const state = arrive(road, tuning, speed, spot);
    const name = `${id} at ${speed} km/h to spot ${spot}`;
    expect(state.crashes, name).toBe(0);
    expect(state.speed, name).toBe(0);
    expect(state.s, name).toBeGreaterThan(start + 5);
    expect(state.s, name).toBeLessThan(end);
    expect(state.d, name).toBeLessThan(speed < 50 ? -3 : -2);
  }
});

test.each(ROUTES.all)("eight riders do not park inside each other at $id", (route) => {
  const road = createRoad(route);
  for (const speeds of [[20, 45, 80], [80, 20, 45]]) {
    const places = Array.from({ length: 8 }, (_, spot) => {
      const { tuning } = BIKES.all[spot % BIKES.all.length]!;
      return arrive(road, tuning, speeds[spot % 3]!, spot, spot % 2 ? -2.6 : -1).s;
    }).sort((a, b) => a - b);
    for (let index = 1; index < places.length; index++) {
      expect(places[index]! - places[index - 1]!).toBeGreaterThan(BIKE_LENGTH);
    }
  }
});
