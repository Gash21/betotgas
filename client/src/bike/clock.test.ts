import { expect, test, vi } from "vitest";
import { Clock } from "./clock";

test("the clock shows the time and writes it again only when the minute changes", () => {
  const write = vi.spyOn(Date.prototype, "toTimeString");
  const clock = new Clock();
  const morning = new Date(2026, 0, 5, 7, 45, 10).getTime();
  expect([clock.read(morning), clock.read(morning + 40_000)]).toEqual(["07:45", "07:45"]);
  expect(write).toHaveBeenCalledTimes(1);
  expect(clock.read(morning + 60_000)).toBe("07:46");
  write.mockRestore();
});
