import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../../content/catalog";
import { createRoad, FINISH_MARGIN } from "../road/road";
import { arrivalInput } from "./autopilot";
import { startingState, step, STEP_SECONDS } from "./bike";

const kmh = (speed: number) => speed / 3.6;

test.each(ROUTES.all)("a finished rider parks beside the plaza of $id, however fast they come", (route) => {
  const road = createRoad(route);
  const { start, end } = road.plazas.finish;
  for (const { id, tuning } of BIKES.all) {
    for (const speed of [0, 8, 45, 80, 110]) {
      let state = { ...startingState(road.length - FINISH_MARGIN), speed: kmh(speed), finished: true };
      let seconds = 0;
      while (seconds < 25 && (seconds < 1 || state.speed > 0)) {
        state = step(state, arrivalInput(state, road, tuning), road, tuning);
        seconds += STEP_SECONDS;
      }
      const name = `${id} at ${speed} km/h`;
      expect(state.crashes, name).toBe(0);
      expect(state.speed, name).toBe(0);
      expect(state.s, name).toBeGreaterThan(start + 5);
      expect(state.s, name).toBeLessThan(end);
      expect(state.d, name).toBeLessThan(speed > 100 ? -2 : -3);
    }
  }
});
